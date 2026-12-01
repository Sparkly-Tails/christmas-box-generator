# Box pricing with a discount function instead of a cart transform — plan

Date: 2026-12-01. Status: waiting for owner approval.

## Why

Shopify refuses to activate the cart transform: "Shop must be on a Shopify Plus plan to activate functions from a custom app." The owner confirmed that discount functions from their custom discounts app do run on a non-Plus store, so box pricing moves to a discount function. Everything else stays as it is: the admin, the product data, the reels and the stock webhook.

## What the shopper gets (trade-off accepted by choosing this path)

The cart and checkout show the box as separate lines that share one `_box_id`. The box line carries the bundle's SKU and weight, and each of the three gifts sits on its own line. A discount brings each line to its box price. The cart can't show a single "Christmas Box" line without Plus.

```mermaid
flowchart LR
  W[Widget: Add To Cart] -->|4 lines, same _box_id| C[Cart]
  C --> D[Discount function: christmas-box-discount]
  CFG[(Box config metafield on the shop)] --> D
  D -->|each line down to its box price; box line to 0| C
  C --> O[Order]
  O --> H[orders/create webhook: lowers custom stock, unchanged]
```

## Cart lines the widget adds

| Line | Variant | Properties | Discounted to |
|---|---|---|---|
| Box | Christmas Box (price 999.00, own SKU and weight) | `_box_id`, `_box_line=box` | 0.00 |
| Shopify pick | the product's variant | `_box_id`, `_box_item=<variant GID>` | its box price |
| Custom pick | placeholder "Reel N" variant (price 999.00) | `_box_id`, `_box_item=<metaobject GID>`, `_custom_item_id`, `Gift=<name>` | its box price |

The discount applies only to complete groups: one box line plus three item lines with the same `_box_id`, every item in the published config. Prices come only from the config. A line that is missing, unknown or edited gets no discount, so it stays at full price (999.00 for the box and placeholders).

## Pull requests (each ≤ 200 lines; unchanged copies from dev may go over)

```mermaid
flowchart TD
  P1[1. Discount function: Rust, grouped lines → per-line fixed-amount discounts, tests] --> P2
  P2[2. Setup: write box config to the shop too; create the automatic app discount; placeholder price 999; replace the cart-transform status with discount status] --> P3
  P3[3. Widget: add the 4 lines with properties; tests] --> P4
  P4[4. Remove the cart transform extension and its setup]
```

1. **Discount function** (`extensions/christmas-box-discount`, Rust, `cart.lines.discounts.generate.run`). The layout copies dev's `extensions/product-discount`. Input: the cart lines with `_box_id`, `_box_item` and `_box_line`, merchandise ID, unit cost, and the shop's `$app.box_config`. Output: a product discount with a `fixedAmount` per unit for each line in a complete group. Tests (Rust, run in Shopify's function runner): a complete group gets box prices; an incomplete group gets nothing; an unknown item gets nothing; a tampered `_price` property is ignored; two boxes are discounted separately.
2. **Setup.** `publishBoxConfig` also writes the config to the shop. Setup creates the automatic discount (`discountAutomaticAppCreate` with `functionHandle: "christmas-box-discount"`, combining with other product discounts: off) and sets the placeholder variants to 999.00. The admin status line shows whether the discount is active, and Shopify's reason if not.
3. **Widget.** Add To Cart posts the 4 lines in one `/cart/add.js` call, then opens `/cart`. The tests check the lines and properties.
4. **Cleanup.** Remove `extensions/christmas-box-transform` and the cart-transform setup and status code.

## Open points for the owner

- Should box discounts combine with your other automatic discounts (the tiered discounts app)? My proposal: no, so a box can't be discounted twice.
- Owner step after PR 2: open the admin once, so setup creates the discount on Demo2. The status line confirms it.
