// The system functions that QuickJS and the C library of Emscripten expect, for running in a
// NEAR contract, where there is no system. Most only log that they were called.
//
// These are in C rather than Rust, since Rust exports every `no_mangle` function from the
// contract, so that anyone could call them. The linker also leaves out the ones not used.
//
// The unit tests, which are built for the wasi target, replace the weak ones. See
// ../src/wasimock.rs
#include <stddef.h>
#include <stdint.h>

#define NEAR_IMPORT(name) __attribute__((import_module("env"), import_name(#name))) extern
#define WEAK __attribute__((weak))

NEAR_IMPORT(log_utf8) void log_utf8(uint64_t len, uint64_t ptr);
NEAR_IMPORT(block_timestamp) uint64_t block_timestamp(void);

#define LOG(text) log_utf8(sizeof(text) - 1, (uint64_t)(uintptr_t)(text))

typedef struct
{
    const uint8_t *buf;
    size_t len;
} iovec;

void _tzset_js(int timezone, int daylight, int tzname) { LOG("_tzset_js"); }
void _localtime_js(int t, int tm) { LOG("_localtime_js"); }
void _gmtime_js(int t, int tm) {}

int _timegm_js(int tm)
{
    LOG("_timegm_js");
    return 0;
}

int _mktime_js(int tm)
{
    LOG("_mktime_js");
    return 0;
}

double _emscripten_date_now(void) { return 0; }
int _emscripten_get_now_is_monotonic(void) { return 0; }
double emscripten_get_now_res(void) { return 0; }
void _emscripten_get_progname(int buf, int size) {}
void emscripten_asm_const_async_on_main_thread(int code, int sig, int args) {}

// The time in a contract is the time of the block
int __wasi_clock_time_get(int clock_id, uint64_t precision, uint64_t *time)
{
    *time = block_timestamp();
    return 0;
}

int __wasi_clock_res_get(int clock_id, int resolution)
{
    LOG("__wasi_clock_res_get");
    return 0;
}

// Printing writes to the log
WEAK int __wasi_fd_write(int fd, const iovec *iovs, size_t iovs_len, size_t *result)
{
    size_t written = 0;
    for (size_t n = 0; n < iovs_len; n++)
    {
        log_utf8(iovs[n].len, (uint64_t)(uintptr_t)iovs[n].buf);
        written += iovs[n].len;
    }
    *result = written;
    return 0;
}

int imported__wasi_fd_write(int fd, const iovec *iovs, size_t iovs_len, size_t *result)
{
    LOG("imported__wasi_fd_write");
    return __wasi_fd_write(fd, iovs, iovs_len, result);
}

int __wasi_fd_close(int fd)
{
    LOG("__wasi_fd_close");
    return 0;
}

int __wasi_fd_seek(int fd, int64_t offset, int whence, int result)
{
    LOG("__wasi_fd_seek");
    return 0;
}

int __wasi_fd_fdstat_get(int fd, int stat) { return 0; }

WEAK void __wasi_proc_exit(int code) { LOG("__wasi_proc_exit"); }

int __syscall_getcwd(int buf, int size)
{
    LOG("__syscall_getcwd");
    return 0;
}

int __wasi_environ_sizes_get(int count, int size) { return 0; }
int __wasi_environ_get(int environ, int buf) { return 0; }

int __wasi_random_get(int buf, int size)
{
    LOG("__wasi_random_get");
    return 0;
}

int __wasilibc_find_relpath(int path, int abs_prefix, int relative_path, int len) { return -1; }
void __wasm_call_dtors(void) {}
