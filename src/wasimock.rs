use near_sdk::env;

#[no_mangle]
//pub extern "C" fn _tzset_js(_timezone: *const libc::c_long, _daylight: *const libc::c_int, _tzname: *const libc::c_char) {
pub extern "C" fn _tzset_js(_timezone: i32, _daylight: i32, _tzname: i32) {
    env::log_str("_tzset_js");
}

#[no_mangle]
//pub extern "C" fn _localtime_js(_t: *const libc::time_t, _tm: *const libc::tm) {
pub extern "C" fn _localtime_js(_t: i32, _tm: i32) {
    env::log_str("_localtime_js");
}

#[no_mangle]
pub extern "C" fn _emscripten_date_now() -> f64 {
    //env::log_str("_emscripten_date_now");
    return 0.0;
}

#[no_mangle]
pub extern "C" fn __wasi_clock_time_get(
    _clock_id: i32,     // Unused, but included for signature correctness
    _precision: u64,      // Precision parameter (u64), part of the spec but unused here
    time: *mut u64       // Pointer where the time will be written
) -> i32 {
    // Get the block timestamp (mocking the actual time function using NEAR's block timestamp)
    let block_timestamp = env::block_timestamp();

    // Store the block timestamp in the provided memory location
    unsafe {
        *time = block_timestamp;
    }

    // Return 0 to indicate success
    return 0;
}

#[no_mangle]
pub extern "C" fn _emscripten_get_progname(_p1: i32, _p2: i32) {}

#[no_mangle]
//pub extern "C" fn __wasi_fd_write(_fd: i32, _iovs: i32, _iovs_len: usize, _result: *const libc::size_t) -> libc::size_t {
pub extern "C" fn __wasi_fd_write(_fd: i32, _iovs: i32, _iovs_len: usize, _result: i32) -> i32 {
    // Logging would print, and get back here
    #[cfg(target_os = "wasi")]
    return unsafe { wasi::fd_write(_fd, _iovs, _iovs_len, _result) };

    #[cfg(not(target_os = "wasi"))]
    log_iovs(_iovs, _iovs_len, _result)
}

#[cfg(not(target_os = "wasi"))]
fn log_iovs(_iovs: i32, _iovs_len: usize, _result: i32) -> i32 {
    let mut written = 0;
    for n in 0.._iovs_len {
        unsafe {
            let bufptrptr: *const usize = (_iovs + n as i32 * 8) as *const usize;
            let buflenptr: *const usize = (_iovs + n as i32 * 8 + 4) as *const usize;

            let bufptr: *const u8 = usize::from_le(*bufptrptr) as *const u8;
            let buflen = usize::from_le(*buflenptr);
            env::log_str(std::str::from_utf8_unchecked(std::slice::from_raw_parts(
                bufptr, buflen,
            )));

            written += buflen;
        }
    }
    unsafe {
        let written_ptr: *mut usize = _result as *mut usize;
        *written_ptr = written;
    }
    return 0;
}

#[no_mangle]
//pub extern "C" fn __wasi_fd_write(_fd: i32, _iovs: i32, _iovs_len: usize, _result: *const libc::size_t) -> libc::size_t {
pub extern "C" fn imported__wasi_fd_write(
    _fd: i32,
    _iovs: i32,
    _iovs_len: usize,
    _result: i32,
) -> i32 {
    env::log_str("imported__wasi_fd_write");
    return __wasi_fd_write(_fd, _iovs, _iovs_len, _result);
}

#[no_mangle]
pub extern "C" fn __wasi_fd_close(_fd: i32) -> i32 {
    env::log_str("__wasi_fd_close");
    return 0;
}

#[no_mangle]
//pub extern "C" fn __wasi_fd_seek(_fd: i32, _offset: i64, _whence: i32, _result: *const libc::size_t) -> i32 {
pub extern "C" fn __wasi_fd_seek(_fd: i32, _offset: i64, _whence: i32, _result: i32) -> i32 {
    env::log_str("__wasi_fd_seek");
    return 0;
}

#[no_mangle]
pub extern "C" fn __wasi_proc_exit(_rval: i32) {
    // Without this, failing tests would not give a failing exit code
    #[cfg(target_os = "wasi")]
    unsafe {
        wasi::proc_exit(_rval)
    };
    #[cfg(not(target_os = "wasi"))]
    env::log_str("__wasi_proc_exit");
}

#[no_mangle]
//pub extern "C" fn __syscall_getcwd(_buf: i32, _size: libc::size_t) -> i32 {
pub extern "C" fn __syscall_getcwd(_buf: i32, _size: i32) -> i32 {
    env::log_str("__syscall_getcwd");
    return 0;
}

#[no_mangle]
//pub extern "C" fn __wasi_environ_sizes_get(_environ_count: libc::size_t, _environ_buf_size: libc::size_t) -> i32 {
pub extern "C" fn __wasi_environ_sizes_get(_environ_count: i32, _environ_buf_size: i32) -> i32 {
    //env::log_str("__wasi_environ_sizes_get");
    return 0;
}

#[no_mangle]
//pub extern "C" fn __wasi_environ_get(_environ: *const libc::c_char, _environ_buf: *const libc::c_char) -> i32 {
pub extern "C" fn __wasi_environ_get(_environ: i32, _environ_buf: i32) -> i32 {
    //env::log_str("__wasi_environ_get");
    return 0;
}

#[no_mangle]
//pub extern "C" fn __wasi_random_get(_buf: i32, _size: libc::size_t) -> i32 {
pub extern "C" fn __wasi_random_get(_buf: i32, _size: i32) -> i32 {
    env::log_str("__wasi_environ_get");
    return 0;
}

#[no_mangle]
pub extern "C" fn _timegm_js(_p1: i32) -> i32 {
    env::log_str("_timegm_js");
    return 0;
}

#[no_mangle]
pub extern "C" fn _mktime_js(_p1: i32) -> i32 {
    env::log_str("_mktime_js");
    return 0;
}

#[no_mangle]
pub extern "C" fn _gmtime_js(_p1: i32, _p2: i32) {}

#[no_mangle]
pub extern "C" fn _emscripten_get_now_is_monotonic() -> i32 {
    return 0;
}

#[no_mangle]
pub extern "C" fn emscripten_get_now_res() -> f64 {
    return 0.0;
}

#[no_mangle]
pub extern "C" fn __wasi_fd_fdstat_get(_p1: i32, _p2: i32) -> i32 {
    // env::log_str("__wasi_fd_fdstat_get");
    return 0;
}

#[no_mangle]
pub extern "C" fn emscripten_asm_const_async_on_main_thread(_p1: i32, _p2: i32, _p3: i32) {}

#[no_mangle]
pub extern "C" fn __wasi_clock_res_get(_p1: i32, _p2: i32) -> i32 {
    env::log_str("__wasi_clock_res_get");
    return 0;
}

#[no_mangle]
pub extern "C" fn __wasilibc_find_relpath(_p1: i32, _p2: i32, _p3: i32, _p4: i32) -> i32 {
    return -1;
}

#[no_mangle]
pub extern "C" fn __wasm_call_dtors() {}

// The unit tests are built for the wasi target. Its standard library uses the libc of
// Emscripten there, since that is the one QuickJS is linked with, and so ends up in the
// functions above. It also expects these from wasi-libc, which Emscripten does not have.
#[cfg(target_os = "wasi")]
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
