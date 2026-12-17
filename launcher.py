import io
import zipfile
import hashlib
import json
import logging
import os
import re
import secrets
import subprocess
import threading
import webbrowser
from pathlib import Path
from uuid import uuid4

import minecraft_launcher_lib as mc
import requests
from flask import Flask, abort, render_template, request

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 256 * 1024 * 1024
app.config["TRUSTED_HOSTS"] = ["localhost", "127.0.0.1"]
logging.getLogger("werkzeug").setLevel(logging.ERROR)
root = Path(os.getenv("ABSOLUTE_HOME", Path.home() / ".absolute"))
root.mkdir(parents=True, exist_ok=True)
config = root / "profiles.json"
def load_profiles():
    if not config.exists():
        return []
    # Only untouched sample entries from 0.1–0.2 without local data are hidden.
    samples = [
        dict(id="survival", name="Survival", version="1.21.1", loader="Fabric", icon=0),
        dict(id="vanilla", name="Vanilla", version="1.21.4", loader="Vanilla", icon=1),
        dict(id="creative", name="Creative", version="1.20.1", loader="Fabric", icon=2)]
    return [p for p in json.loads(config.read_text("utf8"))
            if p not in samples or (root / p["id"]).exists()]


profiles = load_profiles()
key = secrets.token_hex()
client_file = root / "client-id"
client = os.getenv("ABSOLUTE_CLIENT_ID") or (
    client_file.read_text().strip() if client_file.exists() else None)
callback = "http://localhost:47831/callback"
auth = {}
account = {}
lock = threading.Lock()
status = ""
api = "https://api.modrinth.com/v2"
release_id = re.compile(r"(?:1|[2-9]\d)\.\d{1,2}(?:\.\d{1,2})?")


def fetch(path, **params):
    response = requests.get(api + path, params=params, timeout=15,
                            headers={"User-Agent": "Absolute-creator/Absolute-launcher/0.1"})
    response.raise_for_status()
    return response.json()


@app.get("/")
def index():
    return render_template("index.html", key=key)


@app.get("/callback")
def login():
    global account
    if not auth or request.args.get("state") != auth.get("state"):
        abort(403)
    verifier = auth.pop("verifier")
    auth.clear()
    try:
        account = mc.microsoft_account.complete_login(client, None, callback,
                                                      request.args["code"], verifier)
    except Exception:
        return "Не удалось войти. Проверьте лицензию Minecraft Java и настройки Microsoft.", 400
    return "Вход выполнен. Вернитесь в окно Absolute."


def installed(profile):
    folder = root / profile["id"]
    marker = folder / ".installed"
    if marker.is_file():
        name = marker.read_text().strip()
        if (re.fullmatch(r"[a-zA-Z0-9._+-]+", name) and
                (folder / "versions" / name / (name + ".json")).is_file() and
                (folder / "versions" / profile["version"] / (profile["version"] + ".jar")).is_file()):
            return name


def install(profile, folder):
    global status
    version = profile["version"]
    total = 0

    def maximum(value):
        nonlocal total
        total = value

    def progress(value):
        global status
        status = f"Установка {version} · {value} / {total}"

    def update(message):
        global status
        status = str(message)[:100]

    callbacks = dict(setStatus=update, setMax=maximum, setProgress=progress)
    if profile["loader"] == "Fabric":
        loader = mc.fabric.get_latest_loader_version()
        mc.fabric.install_fabric(version, folder, loader, callback=callbacks)
        version = f"fabric-loader-{loader}-{version}"
    else:
        mc.install.install_minecraft_version(version, folder, callback=callbacks)
    (folder / ".installed").write_text(version)
    return version


def launch(profile, user):
    global status
    try:
        folder = root / profile["id"]
        folder.mkdir(exist_ok=True)
        status = "Подготовка Minecraft…"
        version = installed(profile) or install(profile, folder)
        if user is None:
            status = f"Установлено · {profile['name']} · {version}"
            return
        options = dict(username=user["name"], uuid=user["id"], token=user["access_token"],
                       jvmArguments=[f"-Xmx{profile.get('ram', 4)}G"])
        command = mc.command.get_minecraft_command(version, folder, options)
        status = "Игра запущена"
        with (folder / "game.log").open("wb") as log:
            code = subprocess.call(command, cwd=folder, stdout=log, stderr=log)
        status = "Ошибка игры. Проверьте game.log" if code else "Игра закрыта"
    except Exception as error:
        status = f"Ошибка запуска ({type(error).__name__}). Проверьте сеть и Java."
    finally:
        lock.release()


@app.post("/api/<action>")
def handle(action):
    global auth, client
    if request.headers.get("X-Absolute") != key:
        abort(403)
    data = request.form if action == "import" else request.get_json()
    if action == "versions":
        response = requests.get("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json", timeout=15)
        response.raise_for_status()
        return dict(items=[v["id"] for v in response.json()["versions"]
                           if v["type"] == "release" and release_id.fullmatch(v["id"])])
    if action == "client":
        value = data["client"].strip()
        if not re.fullmatch(r"[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}", value):
            return dict(error="Нужен корректный Client ID приложения Microsoft.")
        client_file.write_text(value)
        client = value
        return {}
    if action == "state":
        return dict(profiles=[dict(p, installed=bool(installed(p))) for p in profiles],
                    configured=bool(client), user=account.get("name"), status=status, busy=lock.locked())
    if action == "login":
        if not client:
            return dict(error="Для входа задайте ABSOLUTE_CLIENT_ID по инструкции в README.")
        url, state, verifier = mc.microsoft_account.get_secure_login_data(client, callback)
        auth = dict(state=state, verifier=verifier)
        if not webbrowser.open(url, new=2):
            return dict(error="Не удалось открыть браузер для входа.")
        return {}
    if action == "logout":
        account.clear()
        return {}
    if action == "search":
        hits = fetch("/search", query=data["query"], facets='[["project_type:mod"],["categories:fabric"]]', limit=24)["hits"]
        return dict(items=[dict(slug=h["slug"], title=h["title"], author=h["author"],
                                downloads=h["downloads"]) for h in hits])
    profile = next((p for p in profiles if p["id"] == data.get("id")), None)
    if action in ("play", "install"):
        if not profile or (action == "play" and not account):
            return dict(error="Войдите через Microsoft для запуска игры.")
        if not lock.acquire(False):
            return dict(error="Игра уже запущена или устанавливается.")
        threading.Thread(target=launch, args=(profile.copy(), account.copy() if action == "play" else None), daemon=True).start()
        return {}
    if not lock.acquire(False):
        return dict(error="Дождитесь завершения текущей операции.")
    try:
        if action == "folder" and profile:
            folder = root / profile["id"]
            folder.mkdir(exist_ok=True)
            if subprocess.run(["xdg-open", str(folder)]).returncode:
                return dict(error="Не удалось открыть папку сборки.")
            return {}
        if action == "save":
            if str(data.get("icon", 0)) not in ("0", "1", "2"):
                abort(400)
            if not (release_id.fullmatch(data["version"])
                    and data["loader"] in ("Fabric", "Vanilla")
                    and data["name"].strip() and 1 <= int(data["ram"]) <= 32):
                return dict(error="Проверьте название, версию и память.")
            if profile and any(profile[k] != data[k] for k in ("version", "loader")):
                return dict(error="Для другой версии или загрузчика создайте новую сборку.")
            if not profile:
                profile = dict(id=uuid4().hex, icon=len(profiles) % 3)
                profiles.insert(0, profile)
            profile["icon"] = int(data.get("icon", profile["icon"]))
            profile.update({k: data[k] for k in ("name", "version", "loader", "ram")})
        elif action in ("remove", "import") and profile and profile["loader"] == "Fabric":
            mods = root / profile["id"] / "mods"
            records = profile.setdefault("mods", {})
            if action == "remove":
                slug = data["slug"]
                if slug not in records or not re.fullmatch(r"[a-zA-Z0-9_-]+", slug):
                    abort(400)
                (mods / (slug + ".jar")).unlink(missing_ok=True)
                del records[slug]
            else:
                file = request.files["file"]
                content = file.read()
                if not file.filename.lower().endswith(".jar"):
                    return dict(error="Выберите файл .jar")
                try:
                    with zipfile.ZipFile(io.BytesIO(content)) as jar:
                        info = jar.getinfo("fabric.mod.json")
                        if info.file_size > 1048576:
                            abort(400)
                        meta = json.loads(jar.read(info))
                        slug = meta["id"]
                        if not re.fullmatch("[a-zA-Z0-9_-]+", slug):
                            abort(400)
                except (zipfile.BadZipFile, KeyError, ValueError, RuntimeError):
                    return dict(error="Не удалось прочитать мод Fabric.")
                if slug in records or (mods / (slug + ".jar")).exists():
                    return dict(error="Мод уже установлен. Сначала удалите старую версию.")
                mods.mkdir(parents=True, exist_ok=True)
                (mods / (slug + ".jar")).write_bytes(content)
                records[slug] = str(meta.get("version", "локальный"))
        elif action == "mod" and profile and profile["loader"] == "Fabric":
            slug = data["slug"]
            if not re.fullmatch("[a-zA-Z0-9_-]+", slug):
                abort(400)
            versions = fetch(f"/project/{slug}/version", loaders='["fabric"]',
                             game_versions=json.dumps([profile["version"]]))
            if not versions:
                return dict(error="Нет совместимой версии для этой сборки.")
            files = versions[0]["files"]
            file = next((f for f in files if f.get("primary")), files[0])
            if not file["url"].startswith("https://cdn.modrinth.com/"):
                abort(400)
            response = requests.get(file["url"], timeout=60)
            response.raise_for_status()
            if hashlib.sha512(response.content).hexdigest() != file["hashes"]["sha512"]:
                return dict(error="Контрольная сумма не совпала.")
            mods = root / profile["id"] / "mods"
            mods.mkdir(parents=True, exist_ok=True)
            target = mods / (slug + ".jar")
            if target.exists() and slug not in profile.get("mods", {}):
                return dict(error="Файл с этим именем уже есть в папке mods.")
            temp = target.with_suffix(".jar.part")
            temp.write_bytes(response.content)
            temp.replace(target)
            profile.setdefault("mods", {})[slug] = versions[0]["version_number"]
        else:
            return dict(error="Для модов выберите сборку Fabric.")
        tmp = config.with_suffix(".tmp")
        tmp.write_text(json.dumps(profiles), "utf8")
        tmp.replace(config)
        return dict(id=profile["id"])
    finally:
        lock.release()


@app.errorhandler(requests.RequestException)
def network_error(error):
    return dict(error="Сервер недоступен. Проверьте подключение к сети."), 502


if __name__ == "__main__":
    threading.Timer(1, webbrowser.open, args=("http://localhost:47831",)).start()
    app.run(port=47831)
