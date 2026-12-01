use super::schema;
use shopify_function::prelude::*;
use shopify_function::Result;

// Mirrors the BoxConfig JSON the admin publishes to the shop's `$app.box_config` (src/box/box-types.ts).
#[derive(Deserialize, Default, PartialEq, Clone)]
#[shopify_function(rename_all = "camelCase")]
pub struct BoxItem {
    pub item_id: String,
    pub item_kind: String,
    pub box_price: f64,
    pub reel_number: i64,
}

#[derive(Deserialize, Default, PartialEq)]
#[shopify_function(rename_all = "camelCase")]
pub struct BoxConfig {
    pub box_variant_id: String,
    pub placeholder_variant_ids: Vec<String>,
    pub items: Vec<BoxItem>,
}

#[shopify_function]
fn cart_lines_discounts_generate_run(_input: schema::cart_lines_discounts_generate_run::Input) -> Result<schema::CartLinesDiscountsGenerateRunResult> {
    // Box pricing lands in the next pull request.
    Ok(schema::CartLinesDiscountsGenerateRunResult { operations: vec![] })
}
