"""Ubuntu desktop entry point. OAuth alone uses the system browser."""
import threading
from pathlib import Path
import gi

gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gio, Gtk, WebKit2, GLib
from werkzeug.serving import make_server
import launcher


class Absolute(Gtk.Application):
    def __init__(self):
        super().__init__(application_id="io.github.AbsoluteCreator.Absolute",
                         flags=Gio.ApplicationFlags.FLAGS_NONE)

    def do_activate(self):
        if self.get_active_window():
            self.get_active_window().present()
            return
        window = Gtk.ApplicationWindow(application=self, title="Absolute")
        window.set_default_size(1200, 820)
        Gtk.Settings.get_default().set_property("gtk-application-prefer-dark-theme", True)
        window.set_icon_from_file(str(Path(__file__).parent / "static" / "icon.svg"))
        window.connect("delete-event", self.confirm_close)
        view = WebKit2.WebView.new_with_context(WebKit2.WebContext.new_ephemeral())
        window.add(view)
        try:
            self.server = make_server("127.0.0.1", 47831, launcher.app, threaded=True)
        except (OSError, SystemExit):
            self.server = make_server("127.0.0.1", 0, launcher.app, threaded=True)
        port = self.server.server_port
        launcher.callback = f"http://localhost:{port}/callback"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        view.load_uri(f"http://127.0.0.1:{port}/")
        window.show_all()

    def message(self, window, text):
        dialog = Gtk.MessageDialog(transient_for=window, modal=True,
                                   buttons=Gtk.ButtonsType.OK, text=text)
        dialog.run()
        dialog.destroy()

    def confirm_close(self, window, event):
        if launcher.lock.locked():
            self.message(window, "Дождитесь окончания загрузки или закройте игру.")
            return True
        self.server.shutdown()
        return False


if __name__ == "__main__":
    GLib.set_prgname("Absolute")
    Absolute().run()
