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
from flask import Flask, abort, redirect, render_template, request

app = Flask(__name__)
app.config["TRUSTED_HOSTS"] = ["localhost", "127.0.0.1"]
logging.getLogger("werkzeug").setLevel(logging.ERROR)
root = Path(os.getenv("ABSOLUTE_HOME", Path.home() / ".absolute"))
root.mkdir(parents=True, exist_ok=True)
config = root / "profiles.json"
profiles = json.loads(config.read_text("utf8")) if config.exists() else [
    dict(id="survival", name="Survival", version="1.21.1", loader="Fabric", icon=0),
    dict(id="vanilla", name="Vanilla", version="1.21.4", loader="Vanilla", icon=1),
    dict(id="creative", name="Creative", version="1.20.1", loader="Fabric", icon=2)]
key = secrets.token_hex()
client = os.getenv("ABSOLUTE_CLIENT_ID")
callback = "http://localhost:47831/callback"
auth = {}
account = {}
lock = threading.Lock()
status = ""
api = "https://api.modrinth.com/v2"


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
    return redirect("/")


def launch(profile, user):
    global status
    folder = root / profile["id"]
    folder.mkdir(exist_ok=True)
    version = profile["version"]
    def update(message):
        global status
        status = str(message)[:100]
    progress = {"setStatus": update}
    try:
        status = "Подготовка Minecraft…"
        if profile["loader"] == "Fabric":
            loader = mc.fabric.get_latest_loader_version()
            mc.fabric.install_fabric(version, folder, loader, callback=progress)
            version = f"fabric-loader-{loader}-{version}"
        else:
            mc.install.install_minecraft_version(version, folder, callback=progress)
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
    global auth
    if request.headers.get("X-Absolute") != key:
        abort(403)
    data = request.get_json()
    if action == "state":
        return dict(profiles=profiles, user=account.get("name"), status=status, busy=lock.locked())
    if action == "login":
        if not client:
            return dict(error="Для входа задайте ABSOLUTE_CLIENT_ID по инструкции в README.")
        url, state, verifier = mc.microsoft_account.get_secure_login_data(client, callback)
        auth = dict(state=state, verifier=verifier)
        return dict(url=url)
    if action == "logout":
        account.clear()
        return {}
    if action == "search":
        hits = fetch("/search", query=data["query"], facets='[["project_type:mod"],["categories:fabric"]]', limit=24)["hits"]
        return dict(items=[h["slug"] for h in hits])
    profile = next((p for p in profiles if p["id"] == data.get("id")), None)
    if action == "play":
        if not profile or not account:
            return dict(error="Войдите через Microsoft для запуска игры.")
        if not lock.acquire(False):
            return dict(error="Игра уже запущена или устанавливается.")
        threading.Thread(target=launch, args=(profile.copy(), account.copy()), daemon=True).start()
        return {}
    if not lock.acquire(False):
        return dict(error="Дождитесь завершения текущей операции.")
    try:
        if action == "save":
            if not (re.fullmatch(r"1\.\d{1,2}(\.\d{1,2})?", data["version"])
                    and data["loader"] in ("Fabric", "Vanilla")
                    and data["name"].strip() and 1 <= int(data["ram"]) <= 32):
                return dict(error="Проверьте название, версию и память.")
            if not profile:
                profile = dict(id=uuid4().hex, icon=len(profiles) % 3)
                profiles.insert(0, profile)
            profile.update({k: data[k] for k in ("name", "version", "loader", "ram")})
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
            (mods / (slug + ".jar")).write_bytes(response.content)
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
    return dict(error="Modrinth недоступен. Проверьте подключение к сети."), 502


if __name__ == "__main__":
    threading.Timer(1, webbrowser.open, args=("http://localhost:47831",)).start()
    app.run(port=47831)
