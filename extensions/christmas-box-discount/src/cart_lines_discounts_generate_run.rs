use super::schema;
use shopify_function::prelude::*;
use shopify_function::Result;
use std::collections::BTreeMap;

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

type CartLine = schema::cart_lines_discounts_generate_run::input::cart::Lines;
type Merchandise = schema::cart_lines_discounts_generate_run::input::cart::lines::Merchandise;

const BOX_MESSAGE: &str = "Christmas Box price";

fn read_variant_id(line: &CartLine) -> Option<&String> {
    let Merchandise::ProductVariant(variant) = line.merchandise() else { return None };
    Some(variant.id())
}

/// The variant a box item must be sold as: its own variant (Shopify item) or its reel's placeholder (custom item).
fn expected_variant<'a>(box_item: &'a BoxItem, box_config: &'a BoxConfig) -> Option<&'a String> {
    if box_item.item_kind == "shopify" {
        return Some(&box_item.item_id);
    }
    box_config.placeholder_variant_ids.get((box_item.reel_number - 1) as usize)
}

/// One line of a box: its target unit price and, for item lines, its reel. None when the line isn't a valid box line.
fn read_box_line(line: &CartLine, box_config: &BoxConfig) -> Option<(f64, i64)> {
    let variant_id = read_variant_id(line)?;
    if line.box_line().and_then(|attribute| attribute.value()).map(String::as_str) == Some("box") {
        return (variant_id == &box_config.box_variant_id).then_some((0.0, 0));
    }
    let item_id = line.box_item().and_then(|attribute| attribute.value())?;
    let box_item = box_config.items.iter().find(|candidate| &candidate.item_id == item_id)?;
    (expected_variant(box_item, box_config)? == variant_id).then_some((box_item.box_price, box_item.reel_number))
}

/// A complete box is one box line plus one item line for each of reels 1, 2 and 3, all with the same quantity.
fn is_complete_box(box_lines: &[(&CartLine, f64, i64)]) -> bool {
    let mut reels: Vec<i64> = box_lines.iter().map(|(_, _, reel_number)| *reel_number).collect();
    reels.sort_unstable();
    let quantity = box_lines.first().map(|(line, _, _)| *line.quantity());
    reels == vec![0, 1, 2, 3] && box_lines.iter().all(|(line, _, _)| Some(*line.quantity()) == quantity)
}

fn build_candidate(line: &CartLine, target_price: f64) -> Option<schema::ProductDiscountCandidate> {
    let unit_price = line.cost().amount_per_quantity().amount().0;
    let discount_per_unit = ((unit_price - target_price) * 100.0).round() / 100.0;
    (discount_per_unit > 0.0).then(|| schema::ProductDiscountCandidate {
        targets: vec![schema::ProductDiscountCandidateTarget::CartLine(schema::CartLineTarget { id: line.id().clone(), quantity: None })],
        message: Some(BOX_MESSAGE.to_string()),
        value: schema::ProductDiscountCandidateValue::FixedAmount(schema::ProductDiscountCandidateFixedAmount {
            amount: Decimal(discount_per_unit),
            applies_to_each_item: Some(true),
        }),
        associated_discount_code: None,
        prerequisites: None,
    })
}

/// Groups the cart's box lines by `_box_id` and prices every complete box from the published config only.
pub fn build_box_candidates(lines: &[CartLine], box_config: &BoxConfig) -> Vec<schema::ProductDiscountCandidate> {
    let mut boxes: BTreeMap<&String, Vec<(&CartLine, f64, i64)>> = BTreeMap::new();
    for line in lines {
        let Some(box_id) = line.box_id().and_then(|attribute| attribute.value()) else { continue };
        let Some((target_price, reel_number)) = read_box_line(line, box_config) else { continue };
        boxes.entry(box_id).or_default().push((line, target_price, reel_number));
    }
    boxes
        .values()
        .filter(|box_lines| is_complete_box(box_lines))
        .flat_map(|box_lines| box_lines.iter().filter_map(|(line, target_price, _)| build_candidate(line, *target_price)))
        .collect()
}

#[shopify_function]
fn cart_lines_discounts_generate_run(input: schema::cart_lines_discounts_generate_run::Input) -> Result<schema::CartLinesDiscountsGenerateRunResult> {
    let has_product_class = input.discount().discount_classes().contains(&schema::DiscountClass::Product);
    let candidates = match (has_product_class, input.shop().box_config()) {
        (true, Some(box_config)) => build_box_candidates(input.cart().lines(), box_config.json_value()),
        _ => vec![],
    };
    let operations = if candidates.is_empty() {
        vec![]
    } else {
        vec![schema::CartOperation::ProductDiscountsAdd(schema::ProductDiscountsAddOperation {
            selection_strategy: schema::ProductDiscountSelectionStrategy::All,
            candidates,
        })]
    };
    Ok(schema::CartLinesDiscountsGenerateRunResult { operations })
}

#[cfg(test)]
mod tests {
    use super::*;
    use shopify_function::run_function_with_input;

    const CONFIG_JSON: &str = r#"{"boxVariantId":"gid://shopify/ProductVariant/500",
      "placeholderVariantIds":["gid://shopify/ProductVariant/901","gid://shopify/ProductVariant/902","gid://shopify/ProductVariant/903"],
      "items":[
        {"itemId":"gid://shopify/ProductVariant/11","itemKind":"shopify","title":"Buzz Bee","boxPrice":5.0,"reelNumber":1},
        {"itemId":"gid://shopify/ProductVariant/12","itemKind":"shopify","title":"Catnip","boxPrice":3.5,"reelNumber":2},
        {"itemId":"gid://shopify/Metaobject/7","itemKind":"custom","title":"Felt Robin","boxPrice":2.5,"reelNumber":3}]}"#;

    fn cart_line(line_number: u32, variant_id: &str, unit_price: f64, attributes: &str) -> String {
        format!(
            r#"{{"id":"gid://shopify/CartLine/{line_number}","quantity":1,"cost":{{"amountPerQuantity":{{"amount":"{unit_price}"}}}},{attributes}
              "merchandise":{{"__typename":"ProductVariant","id":"{variant_id}"}}}}"#
        )
    }

    fn box_attributes(box_id: &str, item_id: Option<&str>) -> String {
        let item_part = item_id.map(|item| format!(r#""boxItem":{{"value":"{item}"}},"boxLine":null,"#)).unwrap_or(r#""boxItem":null,"boxLine":{"value":"box"},"#.to_string());
        format!(r#""boxId":{{"value":"{box_id}"}},{item_part}"#)
    }

    fn full_box(box_id: &str, first_line: u32) -> Vec<String> {
        vec![
            cart_line(first_line, "gid://shopify/ProductVariant/500", 999.0, &box_attributes(box_id, None)),
            cart_line(first_line + 1, "gid://shopify/ProductVariant/11", 5.95, &box_attributes(box_id, Some("gid://shopify/ProductVariant/11"))),
            cart_line(first_line + 2, "gid://shopify/ProductVariant/12", 3.99, &box_attributes(box_id, Some("gid://shopify/ProductVariant/12"))),
            cart_line(first_line + 3, "gid://shopify/ProductVariant/903", 999.0, &box_attributes(box_id, Some("gid://shopify/Metaobject/7"))),
        ]
    }

    fn run_with_lines(lines: Vec<String>) -> schema::CartLinesDiscountsGenerateRunResult {
        let input_json = format!(
            r#"{{"cart":{{"lines":[{}]}},"shop":{{"boxConfig":{{"jsonValue":{}}}}},"discount":{{"discountClasses":["PRODUCT"]}}}}"#,
            lines.join(","),
            CONFIG_JSON
        );
        run_function_with_input(cart_lines_discounts_generate_run, &input_json).unwrap()
    }

    fn discounts_by_line(run_result: &schema::CartLinesDiscountsGenerateRunResult) -> Vec<(String, f64)> {
        let Some(schema::CartOperation::ProductDiscountsAdd(product_discounts)) = run_result.operations.first() else { return vec![] };
        product_discounts.candidates.iter().map(|candidate| {
            let schema::ProductDiscountCandidateTarget::CartLine(line_target) = &candidate.targets[0];
            let schema::ProductDiscountCandidateValue::FixedAmount(fixed_amount) = &candidate.value else { panic!("expected fixed amount") };
            (line_target.id.clone(), fixed_amount.amount.0)
        }).collect()
    }

    #[test]
    fn complete_box_is_priced_at_box_prices() {
        let discounts = discounts_by_line(&run_with_lines(full_box("box-1", 1)));
        assert_eq!(discounts, vec![
            ("gid://shopify/CartLine/1".to_string(), 999.0),
            ("gid://shopify/CartLine/2".to_string(), 0.95),
            ("gid://shopify/CartLine/3".to_string(), 0.49),
            ("gid://shopify/CartLine/4".to_string(), 996.5),
        ]);
    }

    #[test]
    fn incomplete_box_gets_no_discount() {
        let mut lines = full_box("box-1", 1);
        lines.pop();
        assert!(run_with_lines(lines).operations.is_empty());
    }

    #[test]
    fn unknown_item_gets_no_discount() {
        let mut lines = full_box("box-1", 1);
        lines[2] = cart_line(3, "gid://shopify/ProductVariant/12", 3.99, &box_attributes("box-1", Some("gid://shopify/ProductVariant/404")));
        assert!(run_with_lines(lines).operations.is_empty());
    }

    #[test]
    fn custom_item_on_the_wrong_placeholder_gets_no_discount() {
        let mut lines = full_box("box-1", 1);
        lines[3] = cart_line(4, "gid://shopify/ProductVariant/901", 999.0, &box_attributes("box-1", Some("gid://shopify/Metaobject/7")));
        assert!(run_with_lines(lines).operations.is_empty());
    }

    #[test]
    fn extra_price_property_is_ignored() {
        let mut lines = full_box("box-1", 1);
        lines[1] = cart_line(2, "gid://shopify/ProductVariant/11", 5.95, &format!(r#""_price":{{"value":"0.01"}},{}"#, box_attributes("box-1", Some("gid://shopify/ProductVariant/11"))));
        assert_eq!(discounts_by_line(&run_with_lines(lines))[1].1, 0.95);
    }

    #[test]
    fn two_boxes_are_priced_separately() {
        let mut lines = full_box("box-1", 1);
        lines.extend(full_box("box-2", 11));
        assert_eq!(discounts_by_line(&run_with_lines(lines)).len(), 8);
    }
}
