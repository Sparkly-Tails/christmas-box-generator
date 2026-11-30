use shopify_function::prelude::*;
use std::process;

pub mod cart_transform_run;

#[typegen("schema.graphql")]
pub mod schema {
    #[query(
        "src/cart_transform_run.graphql",
        custom_scalar_overrides = {
            "CartTransformRunInput.cart.lines.merchandise.product.boxConfig.jsonValue" => super::cart_transform_run::BoxConfig
        }
    )]
    pub mod cart_transform_run {}
}

fn main() {
    log!("Please invoke a named export.");
    process::abort();
}
