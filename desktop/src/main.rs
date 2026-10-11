// Sense consola negra a Windows en la versió final
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    mestral_desktop_lib::run()
}
