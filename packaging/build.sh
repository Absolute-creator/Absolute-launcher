#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
app=$stage/usr/share/absolute-launcher
install -d "$stage/DEBIAN" "$app"
cat > "$stage/DEBIAN/control" <<CONTROL
Package: absolute-launcher
Version: 0.3.0
Architecture: all
Section: games
Priority: optional
Maintainer: Absolute-creator <Absolute-creator@users.noreply.github.com>
Depends: util-linux, python3 (>= 3.10), openjdk-21-jre, xdg-utils, python3-gi, gir1.2-gtk-3.0, gir1.2-webkit2-4.1, ca-certificates
Description: Absolute launcher for Minecraft Java Edition
 Manage Minecraft Java installations and Fabric mods in a GTK window.
CONTROL
python3 -m pip install --no-compile --no-deps --target "$app" -r packaging/requirements.lock
# Both projects supply portable Python implementations alongside optional accelerators.
find "$app/markupsafe" "$app/charset_normalizer" -name '*.so' -delete
rm -rf "$app/bin"
cp -r desktop.py launcher.py static templates "$app/"
install -Dm644 README.md "$stage/usr/share/doc/absolute-launcher/README.md"
install -Dm644 static/icon.svg "$stage/usr/share/icons/hicolor/scalable/apps/absolute-launcher.svg"
install -Dm644 packaging/absolute-launcher.desktop "$stage/usr/share/applications/absolute-launcher.desktop"
install -Dm755 packaging/absolute-launcher "$stage/usr/bin/absolute-launcher"
chmod -R a+rX "$stage"
dpkg-deb --root-owner-group --build "$stage" absolute-launcher_0.3.0_all.deb
