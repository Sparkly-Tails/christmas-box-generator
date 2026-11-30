# Christmas Box Generator Implementation Plan

Steps use checkbox (`- [ ]`) syntax for tracking. Each task is one pull request of at most 200 changed lines (the lockfile doesn't count). Every pull request targets `main`, and nothing is pushed to `main` directly.

**Goal:** A private Shopify app for sparklytails.com with a standalone three-reel "Christmas Box" widget that sells one bundle priced at the sum of admin-set box prices, with Shopify stock taken by Shopify and custom-item stock taken by the app.

**Architecture:** Copies the layout of `Sparkly-Tails/sparkly-tails-product-discounts`: a Next.js admin on Vercel with legacy OAuth and an env-var token, Shopify metafields and metaobjects as the only storage, a theme app extension block for the storefront, and a Rust Shopify Function (cart transform, `lineExpand`) for checkout. One JSON "box config" metafield on a hidden Christmas Box product is the single source that both the widget and the function read.

**Tech Stack:**
- Admin: Next.js 16, React 19, TypeScript, vitest, Admin GraphQL API `2026-10`
- Checkout: Rust `shopify_function` 2.1, Cart Transform API `2026-04`
- Storefront: theme app extension (Liquid + plain JS + CSS, tested with `node:test`)
- Styling: Tailwind v4 CLI, used only to compile the mockup's classes into a static CSS file

**Spec:** `docs/superpowers/specs/2026-11-30-christmas-box-generator-design.md`

## Global Constraints

- GBP only. Prices are numbers in pounds with two decimals (e.g. `12.00`).
- The widget looks exactly like `~/Downloads/code.html`. Its markup, classes, palette (`parchment #F7F3EA`, `ivory #FBF9F4`, `stone #DFD7C8`, `olive #3E4728`, `olive-dark #2C331B`, `sage #55A677`, `ink #2D331E`, `muted #6B6E5E`, `brass #E5B33A`, `brass-hover #D19F28`), fonts (Lora, Plus Jakarta Sans, Material Symbols from Google Fonts) and reel timings are copied as they are. The only addition is the crossed-out regular price on each reel tile.
- Cart line properties carry item IDs only, never prices: `_box_id`, `_pick_1`, `_pick_2`, `_pick_3`.
- Metafield `$app.box_config` (type `json`) on the Christmas Box product. Metaobject type `$app:christmas_box_item`.
- Both hidden products are created by the app (Task 1b), never by hand and never at add-to-cart time.
- Christmas Box product: own SKU and weight (entered on the app's setup panel), price `999.00`, **inventory not tracked**, published to the Online Store, not in any menu or collection.
- Placeholder product "Custom gift item": **three variants, "Reel 1", "Reel 2" and "Reel 3"**, inventory not tracked, weight `0`. A custom pick on reel N uses the "Reel N" variant, so one box never repeats a placeholder variant.
- Code rules for every function written:
  - Names are descriptive nouns of 3+ letters; function names are verbs.
  - A function reads nothing from outside its own scope. Anything it uses (the DOM, `fetch`, the query runner, the clock, env) is passed in.
  - More than 2 parameters are passed as one flat object of plain values and functions.
  - A function has at most 2 branches.
  - Framework signatures (route handlers, React components) are kept, and their logic moves into functions that follow these rules.
- Node 22. Run `nvm use 22` in a fresh shell first.
- Commits and pull requests carry no AI attribution.

## Review Focus

1. **A reel with no matching in-stock items** (for example Dogs · Small · Puppy has nothing on reel 2). That reel's tile reads "Out of stock" and Add To Cart is disabled. The page must not throw an error. Test: Task 6.
2. **A pick that's no longer in the config** (edited, sold out or removed after the page loaded, or a made-up ID). The function leaves the line unexpanded at `999.00` and must not crash. Test: Task 2.
3. **A browser that adds its own price or quantity properties to the cart line.** These are ignored, and prices come only from the config. Test: Task 2.
4. **The same order webhook delivered twice.** Stock goes down once. Test: Task 5.
5. **Box quantity raised to 2 in the cart.** Each custom item's stock goes down by 2. Test: Task 5.

---

## Overview

```mermaid
flowchart TD
  T0[Task 0: owner setup] --> T1[Task 1: config model + publisher]
  T1 --> T2[Task 2: cart transform + dev-store SKU/weight check]
  T1 --> T1b[Task 1b: app creates hidden products]
  T1b --> T4a
  T1 --> T3[Task 3: custom item storage]
  T3 --> T4a[Task 4a: admin list page]
  T4a --> T4b[Task 4b: admin item form]
  T3 --> T5[Task 5: order webhook]
  T1 --> T6[Task 6: widget logic]
  T6 --> T7[Task 7: widget block + styles]
  T2 --> T8[Task 8: end-to-end check on dev store]
  T4b --> T8
  T5 --> T8
  T7 --> T8
```

Task 2 and Task 8 include a stop point: if the dev-store check shows shipping uses the components' weights, not the box's, stop and report to the owner (spec 5.4).

## File Structure

| Path | Responsibility |
|---|---|
| `src/box/box-types.ts` | Shared types: `PetType`, `AgeGroup`, `SizeGroup`, `BoxItem`, `BoxConfig` |
| `src/box/box-config.ts` | Pure: build the published config from Shopify assignments + custom items |
| `src/box/publish-box-config.ts` | Read assignments and custom items, write `$app.box_config` |
| `src/box/box-setup.ts` | Create the two hidden products once and store their IDs |
| `src/box/custom-items.ts` | Metaobject list, save and stock change |
| `src/box/order-stock.ts` | Pure: custom stock changes from order line items |
| `src/lib/webhook-hmac.ts` | Verify webhook HMAC |
| `src/app/api/webhooks/orders-create/route.ts` | Webhook handler |
| `src/app/box/page.tsx`, `src/app/box/items/[itemId]/page.tsx`, `src/box/box-actions.ts` | Admin pages + server actions |
| `extensions/christmas-box-transform/` | Rust cart transform |
| `extensions/christmas-box/blocks/christmas-box.liquid` | Theme app block |
| `extensions/christmas-box/assets/christmas-box.js`, `christmas-box.css` | Widget logic + compiled styles |
| `extensions/christmas-box-tests/christmas-box.test.js` | Widget logic tests (`node:test`) |
| `scripts/create-box-definitions.mjs`, `scripts/activate-cart-transform.mjs` | One-off setup scripts |

---

### Task 0: Owner setup (no code, done by the owner)

- [ ] Create a new GitHub repo, `Sparkly-Tails/sparkly-tails-christmas-box` (proposed name). Its initial commit is a pruned copy of the base app, made by the owner: `package.json`, the configs, `src/lib/shopify-auth.ts`, `src/lib/shopify-client.ts`, `src/lib/auth-*.ts`, `src/proxy.ts`, `src/app/api/auth/*`, `src/app/layout.tsx`, `globals.css`. This is the one commit that doesn't go through a 200-line pull request, because it's a copy of code that has already been reviewed.
- [ ] Create a new app in the Shopify Dev Dashboard with scopes `read_products,write_products,read_orders,write_orders,write_cart_transforms,read_metaobjects,write_metaobjects,write_files,read_publications,write_publications` and `use_legacy_install_flow = true`. Add a Vercel project with the same env vars as the base app (`SHOPIFY_SHOP`, `SHOPIFY_API_SECRET_KEY`, `NEXT_PUBLIC_SHOPIFY_API_KEY`, `SHOPIFY_ACCESS_TOKEN`).
- [ ] In the app's dashboard, request **protected customer data** access for order data (needed for `orders/create` webhooks; confirm what a private app needs there). If Shopify won't deliver the webhook without it, Task 5 can't work, so check this first.
- [ ] No products to create by hand: the app's setup panel (Task 1b, shown on the Task 4a page) creates both hidden products. You only type the Christmas Box SKU and weight there.

### Task 1: Config model and publisher

**Files:** create `src/box/box-types.ts`, `src/box/box-config.ts`, `src/box/publish-box-config.ts`; test `tests/box/box-config.test.ts`, `tests/box/publish-box-config.test.ts`

**Interfaces:**
- Produces types:
  - `type PetType = 'cats' | 'dogs'`
  - `type AgeGroup = 'young' | 'adult'`
  - `type SizeGroup = 'small' | 'regular'`
  - `type ReelNumber = 1 | 2 | 3`
- Produces `BoxItem`: `{ itemId: string; itemKind: 'shopify' | 'custom'; title: string; imageUrl: string; regularPrice: number; boxPrice: number; reelNumber: ReelNumber; petType: PetType; ageGroups: AgeGroup[]; sizeGroups: SizeGroup[]; productHandle: string | null; stockCount: number | null }`
  - `itemId` is a variant GID or a metaobject GID.
  - `stockCount` is set only for custom items.
- Produces `BoxConfig`: `{ boxVariantId: string; placeholderVariantIds: string[]; items: BoxItem[] }`. `placeholderVariantIds` has exactly 3 entries, and index `reelNumber - 1` is that reel's placeholder.
- Produces `buildBoxConfig({ shopifyItems, customItems, boxVariantId, placeholderVariantIds }): BoxConfig`. Custom items with `stockCount <= 0` are left out.
- Produces `publishBoxConfig({ boxProductId, boxVariantId, placeholderVariantIds, runQuery, listCustomItems }): Promise<BoxConfig>`
  - It reads `$app.box_assignments` (a JSON array of the `shopify` `BoxItem`s, stored on the box product) and calls the injected `listCustomItems` (Task 3; tests stub it).
  - It writes the same JSON twice in one `metafieldsSet`:
    - `$app.box_config` on the box product, which the cart function reads.
    - `$app.box_config` on the app installation (`currentAppInstallation { id }`), which the theme block reads as `app.metafields`.
  - `runQuery` has the shape of the base app's `shopifyQuery`.

- [ ] **Step 1: Write the failing tests**
  - `buildBoxConfig drops custom items with zero stock`: a custom item with `stockCount: 0` is not in `items`.
  - `buildBoxConfig keeps shopify and custom items together`: `items.length === 2` and `placeholderVariantIds` passes through unchanged, with 3 entries.
  - `publishBoxConfig writes the config to the box product and the app installation`: the stubbed `runQuery` receives one `metafieldsSet` with two entries. Their `ownerId`s are `boxProductId` and the installation GID, each with `namespace: '$app'`, `key: 'box_config'`, `type: 'json'`.
- [ ] **Step 2:** `npx vitest run tests/box` → FAIL (module not found)
- [ ] **Step 3:** Implement the types and the two functions above.
- [ ] **Step 4:** `npx vitest run tests/box` → PASS
- [ ] **Step 5:** Commit `feat: add box config model and publisher`, open the pull request, and read CI.

### Task 1b: App creates the hidden products

**Files:** create `src/box/box-setup.ts`; modify `src/box/box-actions.ts` (add `setUpBoxAction`); test `tests/box/box-setup.test.ts`

**Interfaces:**
- Produces `BoxSetup`: `{ boxProductId: string; boxVariantId: string; placeholderVariantIds: string[] }`. Stored as JSON in metafield `$app.box_setup` on the app installation.
- Produces `readBoxSetup({ runQuery }): Promise<BoxSetup | null>`
- Produces `ensureBoxProducts({ runQuery, boxSku, boxWeightGrams }): Promise<BoxSetup>`. If `readBoxSetup` returns a setup, it returns that and creates nothing. Otherwise it creates two products with `productSet`:
  - "Christmas Box": status `ACTIVE`, one variant at `999.00`, the given SKU and weight, inventory `tracked: false`.
  - "Custom gift item": options "Reel 1", "Reel 2" and "Reel 3", each at `0.00`, inventory `tracked: false`, weight `0`.

  It publishes both to the Online Store publication with `publishablePublish`, writes `$app.box_setup`, and returns the IDs.
- `setUpBoxAction(formData: FormData): Promise<void>` validates that the SKU isn't empty and the weight is ≥ 0, then calls `ensureBoxProducts`.
- From here on, `publishBoxConfig` callers pass the IDs from `readBoxSetup`. There are no product-ID env vars.

- [ ] **Step 1: Write the failing tests** (stubbed `runQuery`):
  - `ensureBoxProducts creates nothing when setup exists`: `productSet` is never called and the stored IDs are returned.
  - `ensureBoxProducts creates both products untracked`: two `productSet` calls; the box variant has `sku` equal to the given SKU and `inventoryItem.tracked === false`; the placeholder has 3 variants.
  - `ensureBoxProducts stores the ids`: one `metafieldsSet` with `key: 'box_setup'`, whose value has 3 `placeholderVariantIds`.
- [ ] **Step 2:** `npx vitest run tests/box/box-setup.test.ts` → FAIL
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command → PASS
- [ ] **Step 5:** Commit `feat: create christmas box products from the app`, open the pull request, and read CI.

### Task 2: Cart transform function

**Files:** create `extensions/christmas-box-transform/{shopify.extension.toml,Cargo.toml,schema.graphql,src/main.rs,src/cart_transform_run.rs,src/cart_transform_run.graphql}` and `scripts/activate-cart-transform.mjs`

**Interfaces:**
- Consumes: the `BoxConfig` JSON shape from Task 1. In Rust, use serde structs with `#[serde(rename_all = "camelCase")]`.
- Produces: the extension handle `christmas-box-transform`, with target `cart.transform.run` and export `cart_transform_run`.
- Copy `Cargo.toml` and the toml build section from `extensions/product-discount` in the base app.
- Input query: `cart.lines { id quantity pickOne: attribute(key: "_pick_1") { value } pickTwo: attribute(key: "_pick_2") { value } pickThree: attribute(key: "_pick_3") { value } merchandise { ... on ProductVariant { id product { boxConfig: metafield(namespace: "$app", key: "box_config") { jsonValue } } } } }`, with `jsonValue` overridden to `BoxConfig`.
- Functions:
  - `find_box_item(items: &[BoxItem], item_id: &str) -> Option<&BoxItem>`
  - `build_expanded_item(box_item: &BoxItem, placeholder_variant_ids: &[String]) -> Option<ExpandedItem>`. A `shopify` item uses `merchandise_id = item_id`. A `custom` item uses `placeholder_variant_ids[reel_number - 1]`, with attributes `_custom_item_id = item_id` and `Gift = title`, and returns `None` if that entry is missing. The quantity is 1, and the price is `FixedPricePerUnit(box_price)`.
  - `build_line_expand(line: &Line) -> Option<LineExpandOperation>`. It returns `None` when the line has no config or when any of the three picks is missing or unknown.

- [ ] **Step 1: Write the failing Rust tests** (`#[cfg(test)]` in `cart_transform_run.rs`, using `run_function_with_input`):
  - `expands_three_valid_picks_at_box_prices`: three components, priced `12.00`, `14.00` and `12.00`.
  - `custom_pick_uses_placeholder_with_item_attribute`: a reel-2 custom pick gets `merchandise_id == placeholder_variant_ids[1]`, and the attribute `_custom_item_id` equals the metaobject GID.
  - `three_custom_picks_use_three_different_placeholders`: the three `merchandise_id`s are all different.
  - `unknown_pick_leaves_line_unchanged` (Review Focus 2): `operations` is empty.
  - `extra_price_property_is_ignored` (Review Focus 3): the line carries `_price: "0.01"` and the prices still come from the config.
  - `line_without_config_is_ignored`: `operations` is empty.
- [ ] **Step 2:** `cargo test` in the extension → FAIL
- [ ] **Step 3:** Implement the three functions and `cart_transform_run`.
- [ ] **Step 4:** `cargo test` → PASS. Then `cargo build --target=wasm32-unknown-unknown --release` → builds.
- [ ] **Step 5:** Write `scripts/activate-cart-transform.mjs`. It runs `cartTransformCreate(functionHandle: "christmas-box-transform")` once, using the env token, the same way as the base app's `scripts/activate-discount.mjs`.
- [ ] **Step 6 (stop point): check on the dev store.** Deploy, activate, and publish a hand-written `box_config` with one Shopify item and two custom items. Add the box with `/cart/add.js` and place a test order. Write down three things:
  - the SKU shown on the order lines
  - the weight used for the shipping rate
  - with the box quantity set to 2 in the cart, the quantity on each component line of the order (2, or still 1)

  If shipping uses the components' weights, stop and report to the owner before Task 8. If components stay at quantity 1 when the box quantity is 2, tell the owner too: Task 5's stock math assumes component quantity follows box quantity.
- [ ] **Step 7:** Commit `feat: add christmas box cart transform`, open the pull request, and read CI.

### Task 3: Custom item storage

**Files:** create `src/box/custom-items.ts` and `scripts/create-box-definitions.mjs`; test `tests/box/custom-items.test.ts`

**Interfaces:**
- Produces `listCustomItems({ runQuery }): Promise<BoxItem[]>` (custom items only)
- Produces `saveCustomItem({ runQuery, customItem }): Promise<string>`, which returns the metaobject GID (upsert by handle)
- Produces `changeCustomStock({ runQuery, itemId, stockDelta }): Promise<number>`, which reads, adds `stockDelta` and writes, then returns the new stock. Negative results are allowed.
- Metaobject `$app:christmas_box_item` fields: `title` (text), `image` (file_reference), `regular_price` (number_decimal), `box_price` (number_decimal), `stock_count` (number_integer), `reel_number` (number_integer), `pet_type` (text), `age_groups` (list.single_line_text_field), `size_groups` (list.single_line_text_field).
- The script creates this definition once with `metaobjectDefinitionCreate`, plus the `box_assignments` and `box_config` metafield definitions.

- [ ] **Step 1: Write the failing tests** (stubbed `runQuery`):
  - `listCustomItems maps metaobject fields to BoxItem`: `itemKind === 'custom'`, `boxPrice === 12`, and `ageGroups` deep-equals `['young']`.
  - `changeCustomStock subtracts and writes`: stock 5 with delta -2 writes `"3"` and returns 3.
  - `changeCustomStock allows negative`: stock 0 with delta -1 returns -1.
- [ ] **Step 2:** `npx vitest run tests/box/custom-items.test.ts` → FAIL
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command → PASS
- [ ] **Step 5:** Commit `feat: store custom box items as metaobjects`, open the pull request, and read CI.

### Task 4a: Admin list page

**Files:** create `src/app/box/page.tsx` and `src/box/box-actions.ts` (`listBoxItemsAction`, `deleteBoxItemAction`); test `tests/box/box-actions.test.ts`

**Interfaces:**
- Consumes: `listCustomItems`, `publishBoxConfig`, the `box_assignments` read from Task 1, and `readBoxSetup` / `setUpBoxAction` from Task 1b.
- When `readBoxSetup` returns `null`, the page shows only a setup panel: SKU and weight (grams) fields and a "Create box products" button that calls `setUpBoxAction`. After setup, the panel is replaced by the table.
- Produces: `listBoxItemsAction(): Promise<BoxItem[]>` and `deleteBoxItemAction(itemId: string): Promise<void>`. Delete removes the item from assignments or deletes the metaobject, then calls `publishBoxConfig`.
- The page is a table grouped by pet, then by reel, with columns kind, title, ages, sizes, regular price, box price and stock. Stock under 0 shows in red. Follow the layout of the base app's `src/app/page.tsx`.

- [ ] **Step 1: Write the failing tests:**
  - `deleteBoxItemAction republishes config`: `publishBoxConfig` is called once.
  - `listBoxItemsAction returns shopify and custom items`.
- [ ] **Step 2:** FAIL → **Step 3:** implement → **Step 4:** `npx vitest run tests/box` PASS
- [ ] **Step 5:** Commit `feat: add christmas box items admin list`, open the pull request, and read CI.

### Task 4b: Admin item form

**Files:** create `src/app/box/items/[itemId]/page.tsx` (where `new` means create) and `src/box/BoxItemForm.tsx`; modify `src/box/box-actions.ts` (add `saveBoxItemAction`); test `tests/box/box-actions.test.ts`

**Interfaces:**
- Produces `saveBoxItemAction(formData: FormData): Promise<void>`. It validates, saves to assignments (Shopify) or to the metaobject (custom), then calls `publishBoxConfig`.
- Validation helper: `validateBoxItemForm(fields: Record<string, string>): string[]`, which returns error messages. The rules:
  - exactly one pet
  - at least one age and one size
  - reel is 1–3
  - box price > 0
  - custom items: title, image and a regular price > 0
- Shopify items: reuse the base app's variant picker (`MemberPicker` + `searchProductsAction`). The regular price, title, image and handle come from the chosen variant.
- Custom item image: a file input uploaded with `stagedUploadsCreate` → `fileCreate`. Store the file GID on the metaobject and the CDN URL in the config.

- [ ] **Step 1: Write the failing tests:**
  - `validateBoxItemForm rejects no age`: the result contains `'Choose at least one age'`.
  - `validateBoxItemForm rejects two pets`.
  - `saveBoxItemAction republishes config after save`.
- [ ] **Step 2:** FAIL → **Step 3:** implement → **Step 4:** PASS
- [ ] **Step 5:** Commit `feat: add christmas box item form`, open the pull request, and read CI. If the pull request goes over 200 lines, move the image upload into its own pull request.

### Task 5: Order webhook

**Files:** create `src/lib/webhook-hmac.ts`, `src/box/order-stock.ts` and `src/app/api/webhooks/orders-create/route.ts`; modify `shopify.app.toml` (add a `[[webhooks.subscriptions]]` entry for `orders/create`); test `tests/box/order-stock.test.ts` and `tests/lib/webhook-hmac.test.ts`

**Interfaces:**
- Produces `verifyWebhookHmac({ rawBody, hmacHeader, secret }): Promise<boolean>`: base64 HMAC-SHA256 of the raw body, compared in constant time. Reuse the helpers from `shopify-auth.ts`.
- Produces `collectCustomStockChanges(lineItems: { quantity: number; properties: { name: string; value: string }[] }[]): { itemId: string; stockDelta: number }[]`. It merges lines for the same item, and `stockDelta = -quantity`.
- Produces `applyOrderStock({ orderId, orderTags, lineItems, runQuery, changeCustomStock, publishBoxConfig }): Promise<'skipped' | 'applied'>`. If the tags contain `xmas-box-stock-done`, it returns `'skipped'`. Otherwise it applies the changes, republishes, and adds the tag with `tagsAdd`.
- The route returns 401 when the HMAC check fails and 200 otherwise.

- [ ] **Step 1: Write the failing tests:**
  - `collectCustomStockChanges uses line quantity` (Review Focus 5): a quantity-2 line returns `stockDelta: -2`.
  - `collectCustomStockChanges ignores lines without _custom_item_id`.
  - `applyOrderStock skips already tagged order` (Review Focus 4): returns `'skipped'`, and `changeCustomStock` is never called.
  - `verifyWebhookHmac accepts a valid signature and rejects a changed body`.
- [ ] **Step 2:** FAIL → **Step 3:** implement → **Step 4:** `npx vitest run tests` PASS
- [ ] **Step 5:** Commit `feat: lower custom item stock from order webhook`, open the pull request, and read CI.

### Task 6: Widget logic

**Files:** create `extensions/christmas-box/assets/christmas-box.js` (pure functions plus `module.exports` when `module` exists, like `tier-pricing.js` in the base app) and `extensions/christmas-box-tests/christmas-box.test.js`

**Interfaces:**
- Consumes: the `BoxConfig` JSON (Task 1).
- Produces:
  - `filterReelItems({ items, petType, ageGroup, sizeGroup, reelNumber, soldOutIds }): BoxItem[]`
  - `sumBoxPrices(pickedItems: BoxItem[]): number`
  - `pickRandomIndex({ itemCount, currentIndex, randomNumber }): number`. It never returns `currentIndex` when `itemCount > 1`, matching the mockup's spin rule.
  - `stepIndex({ itemCount, currentIndex, direction }): number` (wraps around)
  - `buildCartAddBody({ boxVariantId, pickedIds, boxId }): object`
  - `readLiveVariants(productJsonList: object[]): { soldOutIds: string[]; regularPrices: Record<string, number> }`. It takes the results of `/products/<handle>.js` and returns the variant GIDs with `available: false`, plus each variant's live price in pounds (`/products.js` gives pence, so divide by 100).
  - `applyLivePrices({ items, regularPrices }): BoxItem[]`. It replaces `regularPrice` on Shopify items that have a live price and leaves custom items unchanged. Box prices are never touched.
  - `formatPounds(amount: number): string`, so `12` gives `'£12.00'`.

- [ ] **Step 1: Write the failing tests** (`node --test`):
  - `filterReelItems keeps only matching pet age size and reel`.
  - `filterReelItems drops sold out shopify items`.
  - `filterReelItems returns empty for a reel with no match` (Review Focus 1).
  - `sumBoxPrices adds box prices not regular prices`: `12 + 14 + 12 = 38`.
  - `readLiveVariants converts pence to pounds`: price `1500` gives `15`.
  - `applyLivePrices updates shopify regular price only`: a Shopify item saved at `14` with live `15` gives `15`; a custom item is unchanged; `boxPrice` is unchanged.
  - `pickRandomIndex never repeats current index`.
  - `stepIndex wraps from last to first`.
  - `buildCartAddBody carries ids only`: `properties` has exactly the keys `_box_id`, `_pick_1`, `_pick_2` and `_pick_3`.
- [ ] **Step 2:** `node --test extensions/christmas-box-tests` → FAIL
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command → PASS
- [ ] **Step 5:** Commit `feat: add christmas box widget logic`, open the pull request, and read CI.

### Task 7: Widget block and styles

**Files:** create `extensions/christmas-box/{shopify.extension.toml,blocks/christmas-box.liquid,assets/christmas-box.css,assets/christmas-box-ui.js}` and `scripts/build-widget-css.mjs`; test `extensions/christmas-box-tests/christmas-box-ui.test.js`

**Interfaces:**
- Consumes: every function from Task 6.
- The block has no settings and `"target": "section"`, so it can be added to any page any number of times. Liquid prints `app.metafields.box_config` (written in Task 1) into `<script type="application/json" data-christmas-box-config>`. The box variant ID comes from that config.
- `christmas-box-ui.js` wires the DOM. Its entry is `mountChristmasBox({ rootElement, configJson, fetchJson, randomNumber, setTimer })`. On mount, it fetches `/products/<handle>.js` for each distinct Shopify handle with `Promise.all`, then runs `readLiveVariants` and `applyLivePrices`, then renders. It opens with the mockup's preselected defaults (Cats · Small · Kitten) and the first matching item on each reel, as the mockup does. The markup is copied from the mockup, with element IDs scoped per block instance (so two blocks on one page don't clash). The pet, size and age button groups keep the mockup's `role="radiogroup"` and `aria-pressed` pattern, and the age button reads "Kitten" or "Puppy" depending on the pet. Reel tiles show `<s>regular</s> box`. A reel with no items shows one "Out of stock" tile and disables Add To Cart. Add To Cart posts `buildCartAddBody` to `/cart/add.js` with a new `crypto.randomUUID()` box ID, then shows the mockup's "Added …" message.
- `christmas-box.css`: run the Tailwind v4 CLI over the mockup's markup (copied into `christmas-box.liquid`) with the mockup's theme colors and fonts as `@theme` tokens, minified. Keep the mockup's custom `.reel-drum-overlay` and `.material-symbols-outlined` rules.

- [ ] **Step 1: Write the failing test** `mountChristmasBox shows out of stock for an empty reel` (Review Focus 1, end to end). It uses a plain stub `rootElement` whose `querySelector` returns stub elements that record `textContent`, `innerHTML` and `disabled`. No jsdom and no new packages. `fetchJson` resolves `[]`, and the config has no cats items on reel 2. Assert that reel 2's tile contains "Out of stock" and that the Add To Cart button has `disabled === true`.
- [ ] **Step 2:** `node --test extensions/christmas-box-tests` → FAIL (module not found)
- [ ] **Step 3:** Implement `christmas-box-ui.js` and `christmas-box.liquid` as described above. `node --test extensions/christmas-box-tests` → PASS
- [ ] **Step 4:** `node scripts/build-widget-css.mjs` → writes `assets/christmas-box.css` with no errors.
- [ ] **Step 5:** `shopify app dev` on the dev store. Add the block to two different pages.
- [ ] **Step 6: Visual check against the mockup:** screenshot both at 760px and 375px wide and compare them with the mockup screenshot. Header, controls, machine housing, reels, arrows and footer should match. The only intended difference is the crossed-out price.
- [ ] **Step 7:** Click through Cats → Small → Kitten → Generate → nudge each reel → Add To Cart. The cart shows one Christmas Box line priced at the sum of the box prices.
- [ ] **Step 8:** Commit `feat: add christmas box theme block`, open the pull request, and read CI. The minified CSS is one line; if the pull request still goes over 200 lines, split the Liquid markup from the UI script.

### Task 8: End-to-end check on the dev store

- [ ] Add 3 Shopify items and 3 custom items for each pet across the reels in the admin, with different ages and sizes.
- [ ] Place two test orders through the widget: one with box quantity 1, and one with quantity 2.
- [ ] Check each of these:
  - The Shopify items' stock went down in Shopify.
  - The custom items' stock went down by 1 and by 2 in the admin.
  - The order shows the box SKU and weight as recorded in Task 2.
  - A custom item that reaches 0 disappears from the reels after a reload.
  - Resending the webhook from the Shopify admin doesn't lower stock again.
- [ ] Repeat on the live store with one real order, then refund it.
