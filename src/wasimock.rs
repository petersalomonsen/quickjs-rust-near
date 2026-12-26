// The unit tests are built for the wasi target. Its standard library uses the libc of
// Emscripten there, since that is the one QuickJS is linked with, and so ends up in the
// functions of ../quickjslib/nearsystem.c. These two replace the ones there: logging would print,
// and get back here, and without exiting, failing tests would not give a failing exit code.
#[no_mangle]
pub extern "C" fn __wasi_fd_write(fd: i32, iovs: i32, iovs_len: usize, result: i32) -> i32 {
    unsafe { wasi::fd_write(fd, iovs, iovs_len, result) }
}

#[no_mangle]
pub extern "C" fn __wasi_proc_exit(rval: i32) {
    unsafe { wasi::proc_exit(rval) };
}

// The standard library also expects these from wasi-libc, which Emscripten does not have.
mod wasi {
    #[no_mangle]
    #[allow(non_upper_case_globals)]
    static mut errno: i32 = 0;
    #[no_mangle]
    static _CLOCK_MONOTONIC: u8 = 0;
    #[no_mangle]
    static _CLOCK_REALTIME: u8 = 0;

    #[link(wasm_import_module = "wasi_snapshot_preview1")]
    extern "C" {
        pub fn fd_write(fd: i32, iovs: i32, iovs_len: usize, result: i32) -> i32;
        pub fn proc_exit(rval: i32) -> !;
        fn clock_time_get(clock_id: i32, precision: u64, time: *mut u64) -> i32;
    }

    // Emscripten does not know the clocks of the standard library, which are the addresses of
    // the statics above. Contract code asks for clock 0, and gets the block time.
    #[no_mangle]
    unsafe extern "C" fn clock_gettime(clock: *const u8, timespec: *mut (i64, i32)) -> i32 {
        let mut time = 0;
        if clock == &raw const _CLOCK_MONOTONIC {
            clock_time_get(1, 0, &mut time);
        } else if clock == &raw const _CLOCK_REALTIME {
            clock_time_get(0, 0, &mut time);
        } else {
            time = near_sdk::env::block_timestamp();
        }
        *timespec = ((time / 1_000_000_000) as i64, (time % 1_000_000_000) as i32);
        0
    }
}
