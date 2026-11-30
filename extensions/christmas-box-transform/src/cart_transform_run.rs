use super::schema;
use shopify_function::prelude::*;
use shopify_function::Result;

// Mirrors the BoxConfig JSON the admin publishes to `$app.box_config` (src/box/box-types.ts).
#[derive(Deserialize, Default, PartialEq, Clone)]
#[shopify_function(rename_all = "camelCase")]
pub struct BoxItem {
    pub item_id: String,
    pub item_kind: String,
    pub title: String,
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

type CartLine = schema::cart_transform_run::cart_transform_run_input::cart::Lines;
type Merchandise = schema::cart_transform_run::cart_transform_run_input::cart::lines::Merchandise;

pub fn find_box_item<'a>(items: &'a [BoxItem], item_id: &str) -> Option<&'a BoxItem> {
    items.iter().find(|box_item| box_item.item_id == item_id)
}

pub fn build_expanded_item(box_item: &BoxItem, placeholder_variant_ids: &[String]) -> Option<schema::ExpandedItem> {
    let fixed_price = schema::ExpandedItemPriceAdjustment {
        adjustment: schema::ExpandedItemPriceAdjustmentValue::FixedPricePerUnit(schema::ExpandedItemFixedPricePerUnitAdjustment {
            amount: Decimal(box_item.box_price),
        }),
    };
    if box_item.item_kind == "shopify" {
        return Some(schema::ExpandedItem { merchandise_id: box_item.item_id.clone(), quantity: 1, price: Some(fixed_price), attributes: None });
    }
    let placeholder_id = placeholder_variant_ids.get((box_item.reel_number - 1) as usize)?;
    let item_attributes = vec![
        schema::AttributeOutput { key: "_custom_item_id".to_string(), value: box_item.item_id.clone() },
        schema::AttributeOutput { key: "Gift".to_string(), value: box_item.title.clone() },
    ];
    Some(schema::ExpandedItem { merchandise_id: placeholder_id.clone(), quantity: 1, price: Some(fixed_price), attributes: Some(item_attributes) })
}

fn read_picked_ids(line: &CartLine) -> Option<Vec<String>> {
    let picked_values = [
        line.pick_one().and_then(|attribute| attribute.value().cloned()),
        line.pick_two().and_then(|attribute| attribute.value().cloned()),
        line.pick_three().and_then(|attribute| attribute.value().cloned()),
    ];
    picked_values.into_iter().collect()
}

pub fn build_line_expand(line: &CartLine) -> Option<schema::LineExpandOperation> {
    let Merchandise::ProductVariant(variant) = line.merchandise() else { return None };
    let box_config = variant.product().box_config().as_ref()?.json_value();
    let expanded_items = read_picked_ids(line)?
        .iter()
        .map(|picked_id| build_expanded_item(find_box_item(&box_config.items, picked_id)?, &box_config.placeholder_variant_ids))
        .collect::<Option<Vec<_>>>()?;
    Some(schema::LineExpandOperation { cart_line_id: line.id().clone(), expanded_cart_items: expanded_items, image: None, price: None, title: None })
}

#[shopify_function]
fn cart_transform_run(input: schema::cart_transform_run::CartTransformRunInput) -> Result<schema::CartTransformRunResult> {
    let operations = input.cart().lines().iter().filter_map(build_line_expand).map(schema::Operation::LineExpand).collect();
    Ok(schema::CartTransformRunResult { operations })
}

#[cfg(test)]
mod tests {
    use super::*;
    use shopify_function::run_function_with_input;

    const CONFIG_JSON: &str = r#"{"boxVariantId":"gid://shopify/ProductVariant/500",
      "placeholderVariantIds":["gid://shopify/ProductVariant/901","gid://shopify/ProductVariant/902","gid://shopify/ProductVariant/903"],
      "items":[
        {"itemId":"gid://shopify/ProductVariant/11","itemKind":"shopify","title":"Mouse","boxPrice":12.0,"reelNumber":1},
        {"itemId":"gid://shopify/Metaobject/7","itemKind":"custom","title":"Felt Robin","boxPrice":14.0,"reelNumber":2},
        {"itemId":"gid://shopify/Metaobject/8","itemKind":"custom","title":"Salmon Bites","boxPrice":12.0,"reelNumber":3},
        {"itemId":"gid://shopify/Metaobject/9","itemKind":"custom","title":"Star Toy","boxPrice":9.0,"reelNumber":1}]}"#;

    fn run_with_picks(picks: [&str; 3], extra_attribute: &str, with_config: bool) -> schema::CartTransformRunResult {
        let config_part = if with_config { format!(r#"{{"jsonValue":{}}}"#, CONFIG_JSON) } else { "null".to_string() };
        let input_json = format!(
            r#"{{"cart":{{"lines":[{{"id":"gid://shopify/CartLine/1",
              "pickOne":{{"value":"{}"}},"pickTwo":{{"value":"{}"}},"pickThree":{{"value":"{}"}}{},
              "merchandise":{{"__typename":"ProductVariant","id":"gid://shopify/ProductVariant/500","product":{{"boxConfig":{}}}}}}}]}}}}"#,
            picks[0], picks[1], picks[2], extra_attribute, config_part
        );
        run_function_with_input(cart_transform_run, &input_json).unwrap()
    }

    fn expanded_items(run_result: &schema::CartTransformRunResult) -> &Vec<schema::ExpandedItem> {
        let schema::Operation::LineExpand(line_expand) = &run_result.operations[0] else { panic!("expected lineExpand") };
        &line_expand.expanded_cart_items
    }

    fn price_of(expanded_item: &schema::ExpandedItem) -> f64 {
        let schema::ExpandedItemPriceAdjustmentValue::FixedPricePerUnit(fixed_price) = &expanded_item.price.as_ref().unwrap().adjustment;
        fixed_price.amount.0
    }

    const VALID_PICKS: [&str; 3] = ["gid://shopify/ProductVariant/11", "gid://shopify/Metaobject/7", "gid://shopify/Metaobject/8"];

    #[test]
    fn expands_three_valid_picks_at_box_prices() {
        let run_result = run_with_picks(VALID_PICKS, "", true);
        let prices: Vec<f64> = expanded_items(&run_result).iter().map(price_of).collect();
        assert_eq!(prices, vec![12.0, 14.0, 12.0]);
    }

    #[test]
    fn custom_pick_uses_placeholder_with_item_attribute() {
        let run_result = run_with_picks(VALID_PICKS, "", true);
        let robin_item = &expanded_items(&run_result)[1];
        assert_eq!(robin_item.merchandise_id, "gid://shopify/ProductVariant/902");
        let item_attributes = robin_item.attributes.as_ref().unwrap();
        assert_eq!((item_attributes[0].key.as_str(), item_attributes[0].value.as_str()), ("_custom_item_id", "gid://shopify/Metaobject/7"));
    }

    #[test]
    fn three_custom_picks_use_three_different_placeholders() {
        let run_result = run_with_picks(["gid://shopify/Metaobject/9", "gid://shopify/Metaobject/7", "gid://shopify/Metaobject/8"], "", true);
        let merchandise_ids: Vec<&String> = expanded_items(&run_result).iter().map(|expanded_item| &expanded_item.merchandise_id).collect();
        assert_eq!(merchandise_ids, vec!["gid://shopify/ProductVariant/901", "gid://shopify/ProductVariant/902", "gid://shopify/ProductVariant/903"]);
    }

    #[test]
    fn unknown_pick_leaves_line_unchanged() {
        let run_result = run_with_picks(["gid://shopify/ProductVariant/11", "gid://shopify/Metaobject/7", "gid://shopify/Metaobject/404"], "", true);
        assert!(run_result.operations.is_empty());
    }

    #[test]
    fn extra_price_property_is_ignored() {
        let run_result = run_with_picks(VALID_PICKS, r#","_price":{"value":"0.01"}"#, true);
        let prices: Vec<f64> = expanded_items(&run_result).iter().map(price_of).collect();
        assert_eq!(prices, vec![12.0, 14.0, 12.0]);
    }

    #[test]
    fn line_without_config_is_ignored() {
        let run_result = run_with_picks(VALID_PICKS, "", false);
        assert!(run_result.operations.is_empty());
    }
}
