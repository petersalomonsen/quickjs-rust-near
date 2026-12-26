use std::env;
use std::path::Path;
use std::process::Command;

fn main() {
    let dir = env::var("CARGO_MANIFEST_DIR").unwrap();

    // Contracts that do not have emscripten and the QuickJS sources, see quickjslib/build-prebuilt.sh
    if env::var_os("CARGO_FEATURE_PREBUILT").is_some() {
        let prebuilt = Path::new(&dir).join("quickjslib/prebuilt");
        println!("cargo:rerun-if-changed={}", prebuilt.display());
        println!("cargo:rustc-link-search=native={}", prebuilt.display());
        println!("cargo:rustc-link-lib=static=quickjsnear");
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
    println!("cargo:rustc-link-lib=static=quickjs");
    println!("cargo:rustc-link-lib=static=jseval");

    println!("cargo:rustc-link-lib=static=emmalloc");
    println!("cargo:rustc-link-lib=static=compiler_rt");
    println!("cargo:rustc-link-lib=static=standalonewasm");
    println!("cargo:rustc-link-lib=static=c");
}
