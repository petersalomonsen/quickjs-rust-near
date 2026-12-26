use near_sdk::near;
use quickjs_rust_near::jslib::{js_call_function, load_js_bytecode};

#[near(contract_state)]
#[derive(Default)]
pub struct Contract {}

#[near]
impl Contract {
    pub fn some_js_function(&self) {
        unsafe {
            let jsmod = load_js_bytecode(123456789 as *const u8, 987654321);
            js_call_function(jsmod, 456123987 as i32);
        }
    }
}
