# Box pricing with Shopify's native fixed bundles — plan

Date: 2026-12-01. Status: approved by the owner on 2026-12-01. Replaces the discount-function plan (2026-12-01-box-pricing-with-discount-function.md).

## Why

Shopify now refuses to activate new functions from custom apps on non-Plus stores. That covers both the cart transform and discount functions: confirmed with our app on Demo2 and with the Smooth Discounts dev app on demo. Native fixed bundles need no function:
- Demo2 (read-only query): `eligibleForBundles: true`.
- The `shopify-variant-bundle` skill records them working on sparklytails.com (2026-08-01).

A bundle variant has its own fixed price, its components' stock is deducted when it sells, and the cart shows **one line**.

## How

Every possible box (one item per reel, for each pet, size and age) becomes one **variant of the Christmas Box product**:
- **Price:** the sum of the three box prices.
- **Components:** the three variants, linked with `productVariantRelationshipBulkUpdate`. A custom item's component is its reel's placeholder variant.

The app keeps these variants in step with the reel items whenever the owner saves or deletes an item. The widget then adds that single variant to the cart.

```mermaid
flowchart LR
  A[Admin save/delete item] --> S[syncBoxBundles]
  S -->|create missing combinations| V[Christmas Box variants: price = sum of box prices]
  S -->|link 3 components each| R[productVariantRelationshipBulkUpdate]
  S -->|remove combinations no longer possible| V
  S --> CFG[(box_config: combination key → variant id)]
  W[Widget Add To Cart] -->|look up variant for the 3 picks| CFG
  W -->|/cart/add.js one line| C[Cart: Christmas Box — A / B / C at the box price]
  C --> O[Order: bundle line + components, stock deducted by Shopify]
  O --> H[orders/create webhook: lowers custom item stock from the variant's custom item ids]
```

- **Combination key:** the three item IDs in reel order. The variant stores them in a metafield (`$app.box_items`), so the webhook knows which custom items to lower. Its title reads "Buzz Bee / Catnip / Felt Robin".
- **How many variants:** for each pet, size and age, the count is (reel 1 items) × (reel 2 items) × (reel 3 items), and an item can belong to several sizes and ages. Today's Cats · Small · Kitten box has 4 × 2 × 2 = 16. Shopify allows up to 2048 variants per product (to confirm while building). The admin shows the total and refuses a save that would go over the limit.
- **Prices change automatically:** editing a box price updates every variant that uses that item.

## Pull requests (≤ 200 lines each)

```mermaid
flowchart TD
  P1[1. Combination maths + sync plan, pure, tests] --> P2[2. Shopify writes: variants, components, metafield; run on save/delete; admin total]
  P2 --> P3[3. Widget adds the combination variant; webhook reads box_items]
  P3 --> P4[4. Remove the discount function and the cart transform leftovers]
```

## What changes for the shopper

The cart shows one "Christmas Box" line, for example "Buzz Bee / Catnip / Felt Robin", at the box price. The order lists the bundle and its items, so packing and stock work the same way as Shopify's own bundles.

## Open points for the owner

- The theme may show the bundle's components under the cart line or not; that depends on the theme.
- PRs #38–#43 (discount function, cart transform removal) are already merged; PR 4 removes the discount function.
