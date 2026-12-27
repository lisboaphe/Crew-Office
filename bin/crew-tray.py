#!/usr/bin/python3
# Crew Office's tray icon on Linux: the white Hub in the panel, with Open and Quit.
#
#   /usr/bin/python3 bin/crew-tray.py <icon.png>
#
# Started by bin/crew-app.cjs, which reads what it prints, one word a line:
#   ready  the icon is up, so the office may outlive its window
#   open   Open Crew Office was chosen (or the icon clicked, where the panel allows it)
#   quit   Quit was chosen; this program exits straight after
# Anything else, or exiting without "ready", means there is no tray here, and the office goes on
# stopping when its window closes, so nobody is left with an office they cannot quit.
#
# It uses the system's Python with GObject and Ayatana AppIndicator, which speak the tray protocol
# today's panels use (StatusNotifierItem), on Wayland as well as X11.
import os
import signal
import sys

try:
    import gi
    gi.require_version('Gtk', '3.0')
    gi.require_version('AyatanaAppIndicator3', '0.1')
    from gi.repository import AyatanaAppIndicator3 as AppIndicator, Gtk, GLib
except Exception as err:  # noqa: BLE001 - any failure here just means "no tray"
    print(f'no-tray {err}', flush=True)
    sys.exit(3)


def say(word):
    print(word, flush=True)


def main():
    icon = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else ''
    ind = AppIndicator.Indicator.new('crew-office', icon, AppIndicator.IndicatorCategory.APPLICATION_STATUS)
    ind.set_title('Crew Office')
    ind.set_status(AppIndicator.IndicatorStatus.ACTIVE)

    menu = Gtk.Menu()
    open_item = Gtk.MenuItem(label='Open Crew Office')
    open_item.connect('activate', lambda _: say('open'))
    quit_item = Gtk.MenuItem(label='Quit Crew Office')
    quit_item.connect('activate', lambda _: (say('quit'), Gtk.main_quit()))
    menu.append(open_item)
    menu.append(Gtk.SeparatorMenuItem())
    menu.append(quit_item)
    menu.show_all()
    ind.set_menu(menu)
    ind.set_secondary_activate_target(open_item)

    # The office going away (its end of the pipe closing) takes the icon with it.
    def on_stdin(channel, cond):
        if cond & GLib.IOCondition.HUP or not channel.readline():
            Gtk.main_quit()
            return False
        return True
    GLib.io_add_watch(GLib.IOChannel.unix_new(sys.stdin.fileno()), GLib.PRIORITY_DEFAULT, GLib.IOCondition.HUP | GLib.IOCondition.IN, on_stdin)
    signal.signal(signal.SIGTERM, lambda *_: Gtk.main_quit())
    say('ready')
    Gtk.main()


main()
