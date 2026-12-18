fn main() {
    println!("cargo:rerun-if-changed=../dist");
    println!("cargo:rerun-if-changed=../package.json");
    println!("cargo:rerun-if-changed=icons/icon.ico");
    tauri_build::build()
}
