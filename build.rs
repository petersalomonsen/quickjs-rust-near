use std::env;
use std::path::Path;
use std::process::Command;

fn main() {
    let dir = env::var("CARGO_MANIFEST_DIR").unwrap();

    // For verifiable builds, and for contracts in other repositories: download the emscripten and
    // QuickJS versions to build with, instead of using what is installed.
    if env::var_os("CARGO_FEATURE_PINNED_EMSCRIPTEN").is_some() {
        println!("cargo:rerun-if-changed=quickjslib/build-pinned.sh");
        println!("cargo:rerun-if-changed=quickjslib/libjseval.c");
        println!("cargo:rerun-if-changed=quickjslib/nearsystem.c");
        let out = env::var("OUT_DIR").unwrap();
        let status = Command::new("bash")
            .arg("quickjslib/build-pinned.sh")
            .arg(&out)
            .status()
            .expect("Failed to execute bash script");
        if !status.success() {
            panic!("build-pinned.sh failed");
        }
        println!(
            "cargo:rustc-link-search=native={}",
            Path::new(&out).join("lib").display()
        );
        link_libraries();
        return;
    }

    // Call the bash script
    let status = Command::new("bash")
        .current_dir("./quickjslib")
        .arg("build.sh") // adjust the path to your bash script
        // Build QuickJS for size rather than speed, unless the caller chose a level
        .env(
            "QUICKJS_OPT",
            env::var("QUICKJS_OPT").unwrap_or("-Oz".to_string()),
        )
        .status()
        .expect("Failed to execute bash script");

    // Check if the script succeeded
    if !status.success() {
        panic!("Bash script failed");
    }
    println!(
        "cargo:rustc-link-search=native={}",
        Path::new(&dir)
            .join("emsdk/upstream/emscripten/cache/sysroot/lib/wasm32-emscripten")
            .display()
    );
    println!(
        "cargo:rustc-link-search=native={}",
        Path::new(&dir).join("quickjslib").display()
    );
    println!(
        "cargo:rustc-link-search=native={}",
        Path::new(&dir).join("quickjs-2026-06-04").display()
    );
    link_libraries();
}

fn link_libraries() {
    println!("cargo:rustc-link-lib=static=quickjs");
    println!("cargo:rustc-link-lib=static=jseval");
    // Before the libraries of emscripten, which have some of the same functions
    println!("cargo:rustc-link-lib=static=nearsystem");

    println!("cargo:rustc-link-lib=static=emmalloc");
    println!("cargo:rustc-link-lib=static=compiler_rt");
    println!("cargo:rustc-link-lib=static=standalonewasm");
    println!("cargo:rustc-link-lib=static=c");
}
