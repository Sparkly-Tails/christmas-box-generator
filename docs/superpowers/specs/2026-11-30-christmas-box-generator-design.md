# Christmas Box Generator — Design

Date: 2026-11-30
Status: draft, waiting for owner approval

## 1. Intent

Sparkly Tails (sparklytails.com, Shopify) sells natural pet gifts. For Christmas, shoppers should be able to build a gift box for a cat or a dog in a playful way: a three-reel "slot machine" suggests one item per reel, and the shopper can change any of them. The box goes into the cart as **one bundle**. Its price is the sum of box prices the owner sets in the app, and every item's stock goes down when it sells.

**Delivery priorities from the owner:** build it with the least time and resources, and match the shared mockup exactly (`~/Downloads/code.html`, also shown as a screenshot in the conversation).

## 2. Goals, non-goals, anti-goals

**Goals**
- Shopper flow like a short form: 1. Pet (Cats/Dogs) → 2. Size (Small/Regular) → 3. Age (Kitten or Puppy/Adult) → Generate spins three reels → nudge arrows change any reel → Add To Cart.
- The widget is standalone: the owner can place it on any page of the theme, and on several pages.
- Reel items come in two kinds, both added in the app admin:
  - **Shopify items:** an existing product variant picked in the admin.
  - **Custom items:** created only in the app admin, with title, image, regular price and stock.
- For every reel item (either kind) the owner sets:
  - **reel:** 1, 2 or 3
  - **pet:** cats or dogs (exactly one)
  - **ages:** young and/or adult (one or more)
  - **sizes:** small and/or regular (one or more)
  - **box price:** the price inside a box
- A reel shows only the items that match the chosen pet, size and age and are in stock.
- Each reel tile shows the item's **regular price crossed out**, next to its **box price**. The Add To Cart total is the **sum of the three box prices**.
- One bundle line in the cart, using a "Christmas Box" product that has its own SKU and weight.
- Shopify items' stock is handled by Shopify. Custom items' stock is lowered by the app when an order arrives.

**Non-goals**
- Custom items are not turned into Shopify products.
- No grouping by product tags. Reel membership is set in the admin (this replaces the earlier tag idea).
- No currency other than GBP.
- Not added to the existing discounts app; this is a new private app.
- Not built for the App Store or for other shops.

**Anti-goals (counts as failure even if it technically works)**
- The look differs from the mockup.
- The shopper can change the price by editing cart data in the browser.
- The cart shows three loose lines instead of one box.
- A sold-out item shows on a reel.

## 3. Constraints (checked)

- **Base codebase:** `github.com/Sparkly-Tails/sparkly-tails-product-discounts` (public). It has a Next.js 16 admin on Vercel, stores settings as Shopify metafields (no database), uses a theme app extension block (`extensions/product-tier-pricing`) that reads metafields in Liquid and calls `/cart.js`, and has Rust Shopify Functions in `extensions/`. The new app copies this layout and its install method: legacy OAuth, with the admin token kept in the `SHOPIFY_ACCESS_TOKEN` Vercel env var.
- **Cart Transform API (Shopify docs, checked 2026-11-30):**
  - `lineExpand` turns one cart line into components, each with its own `fixedPricePerUnit`. Either every component has a price or none does.
  - A component must be an existing product variant.
  - One cart transform per app per store. `lineUpdate` is Plus-only and isn't used here.
  - The function can read metafields on the cart line's product.
  - Per-component pricing isn't available on every shop. The owner confirms their shop has it.

## 4. Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | One Christmas Box cart line, expanded by a cart transform into the real variants plus a placeholder variant for each custom item; the app lowers custom stock from the order webhook | Custom items stay out of the Shopify product list. The last custom unit can sell twice before the webhook runs | **Chosen** |
| B | Three separate cart lines linked by a box ID, plus a discount | Not one bundle in the cart | Rejected |
| C | The app keeps a hidden Shopify product for each custom item | Stock fully in Shopify, but the Shopify admin fills with hidden products | Rejected |

## 5. How it works

### 5.1 Parts

```mermaid
flowchart LR
  subgraph Admin["New app admin (Next.js on Vercel)"]
    A1[Reel items list + form]
    A3[orders/create webhook]
  end
  subgraph Shopify
    MO[(Custom item metaobjects)]
    M1[(Box config metafield on the Christmas Box product)]
    P1[Christmas Box product: own SKU + weight, Online Store, not in menus]
    P2[Custom gift item placeholder: stock not tracked]
    F1[Cart transform - Rust]
  end
  subgraph Store["Any theme page"]
    W[Slot machine app block]
  end
  A1 --> MO
  A1 --> M1
  M1 --> W
  W -->|/cart/add.js: box variant + picked item IDs| P1
  P1 --> F1
  M1 --> F1
  F1 -->|components at box prices| Checkout
  Checkout --> A3
  A3 -->|lower stock| MO
  A3 -->|republish| M1
```

### 5.2 Admin

Two pages, built the same way as the base app's discount pages:

- **Reel items:** a table grouped by pet and reel showing each item's kind, ages, sizes, regular price, box price and stock.
- **Add/edit item:** pick a Shopify variant (reuse the base app's product/variant picker), or fill in a custom item's title, image upload, regular price and stock. Then set reel, pet, ages, sizes and box price.

Storage, with no database:

- **Assignments for Shopify items** go in the box config.
- **Custom items** are metaobjects (`$app:christmas_box_item`: title, image file, regular price, stock).
- **Box config:** after every save, the admin rebuilds one JSON metafield (namespace `$app`) on the Christmas Box product. For every item it holds the ID (variant GID or metaobject GID), kind, title, image URL, regular price, box price, reel, pet, ages and sizes. For custom items it holds stock, and for Shopify items the variant ID. The widget and the cart function both read only this.

### 5.3 Storefront widget

- **New theme app extension block.** The owner can add it to any page in the theme editor, any number of times. Liquid prints the box config into a JSON `<script>` tag. For Shopify items, Liquid reads each variant's live stock with `all_products`/variant data, so sold-out items are left out at render.
- **Look:** a straight port of the mockup's HTML, classes and reel JS. Tailwind is compiled into one static CSS file instead of loading the Tailwind CDN script. The mockup's Google Fonts (Lora, Plus Jakarta Sans, Material Symbols) stay as they are, so it looks identical. The only visual change is the crossed-out regular price next to the box price on each reel tile.
- **Flow:** the mockup's preselected defaults stay. Generate picks a random matching item per reel, the arrows step through matching items, and the total sums the box prices. If a reel has no matching in-stock items, the reel shows "Out of stock" and Add To Cart is disabled.
- **Add To Cart** posts the Christmas Box variant with properties `_box_id` (new and unique on each add), `_pick_1`, `_pick_2` and `_pick_3` (item IDs only, never prices).

### 5.4 Cart and checkout

```mermaid
sequenceDiagram
  participant W as Widget
  participant C as Cart
  participant F as Cart transform
  participant H as App webhook
  W->>C: add Christmas Box, properties _box_id, _pick_1.._pick_3
  C->>F: line + box config metafield
  F->>F: look up each pick in config
  alt all picks valid
    F-->>C: lineExpand: Shopify pick -> its variant at box price; custom pick -> placeholder variant at box price with _custom_item_id + title
  else any pick unknown
    F-->>C: no change (line stays at the Christmas Box product's own price)
  end
  C->>H: orders/create
  H->>H: skip if order already tagged xmas-box-stock-done
  H->>H: lower each custom item's stock by line quantity, republish config, tag order
```

- Prices come only from the config, so editing the cart can't change them.
- Set the Christmas Box product's own price high enough (for example £999) that an unexpanded line can't become a cheap loophole. This is my call.
- **SKU and weight on the order:** the owner wants the bundle to carry its own SKU and weight, and those are set on the Christmas Box product. I haven't confirmed from the docs which SKU and weight Shopify shows on the order and uses for shipping after expansion: the parent's or the components'. **The builder checks this first on a development store.** If shipping uses the components' weights instead, give the placeholder product a weight of 0 and tell the owner before going further.

### 5.5 Order webhook

- `orders/create` only, HMAC-verified. It finds placeholder components by their `_custom_item_id` attribute and lowers the metaobject's stock by the line quantity. Then it rebuilds the config, so an item that hits 0 drops off the reels.
- Duplicate webhooks are caught by tagging the order `xmas-box-stock-done` (no database needed).
- Not handled, to save time: putting stock back on cancellation or refund (the owner edits the stock in the admin), and overselling the last custom unit (the admin shows negative stock).

## 6. Calls made without the owner (check these)

- Install and auth copy the base app (legacy OAuth, token in an env var), because that's the quickest given "least time".
- Custom items are stored as metaobjects, and the box config lives in one metafield on the Christmas Box product.
- The Christmas Box product's own price is a high fallback (5.4).
- Each add gets a unique `_box_id`, so identical boxes stay as separate lines.
- No stock is restored on cancellation, and there's no live re-check of stock before adding (Shopify's checkout already blocks sold-out variants).
- Existing discount codes and the other discount app follow Shopify's default behaviour on box components. Nothing is excluded.
- Fonts load from Google, exactly as in the mockup.

### Changes after plan review (owner approved, 2026-11-30)

- The placeholder product has three variants (Reel 1–3), so the custom picks in one box never share a variant.
- The Christmas Box product doesn't track inventory.
- Order webhooks may need protected customer data access; this is checked during setup.
- The dev-store check also confirms that component quantities follow the box quantity.
- The crossed-out regular price for Shopify items comes from live product data, not from the saved settings.
- The app creates both hidden products itself in a one-time setup step (owner approved): the owner types the box SKU and weight in the app, and the IDs are stored by the app. They are never created at add-to-cart time.

## 7. Left to the builder

- Exact field names, admin page layout (follow the base app), and the widget's accessibility (keep the mockup's `aria-pressed` pattern).
- Tests, following the base app's vitest layout:
  - Rust function: expands valid picks, ignores unknown picks, never uses prices from the browser.
  - Widget logic: filtering by pet, size and age, and summing the box prices.
  - Webhook: lowers stock, and doesn't lower it twice for the same order.
