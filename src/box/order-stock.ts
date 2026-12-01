import type { RunQuery } from '@/box/box-types'

export const STOCK_DONE_TAG = 'xmas-box-stock-done'

const TAG_ORDER_MUTATION = `#graphql
  mutation TagBoxOrder($orderId: ID!, $tags: [String!]!) { tagsAdd(id: $orderId, tags: $tags) { userErrors { message } } }
`

// An order lists a bundle's component items; each points to its bundle (the Christmas Box variant) through lineItemGroup.
const ORDER_BUNDLES_QUERY = `#graphql
  query BoxOrderBundles($orderId: ID!) { order(id: $orderId) { lineItems(first: 250) { nodes { lineItemGroup { id variantId quantity } } } } }
`
const BUNDLE_ITEMS_QUERY = `#graphql
  query BoxBundleItems($variantIds: [ID!]!) { nodes(ids: $variantIds) { ... on ProductVariant { id boxItems: metafield(namespace: "$app", key: "box_items") { jsonValue } } } }
`
const CUSTOM_ITEM_PREFIX = 'gid://shopify/Metaobject/'

type LineItemGroup = { id: string; variantId: string; quantity: number }
type BoughtBundle = { variantId: string; quantity: number }
type StockChange = { itemId: string; stockDelta: number }

/** Each bought box lowers its custom items' stock by the number of boxes. Shopify items are left to Shopify. */
export function collectCustomStockChanges(stockParts: { boughtBundles: BoughtBundle[]; boxItemsByVariant: Record<string, string[]> }): StockChange[] {
  const deltasByItem = new Map<string, number>()
  for (const boughtBundle of stockParts.boughtBundles) {
    const customItemIds = (stockParts.boxItemsByVariant[boughtBundle.variantId] ?? []).filter((itemId) => itemId.startsWith(CUSTOM_ITEM_PREFIX))
    customItemIds.forEach((itemId) => deltasByItem.set(itemId, (deltasByItem.get(itemId) ?? 0) - boughtBundle.quantity))
  }
  return [...deltasByItem].map(([itemId, stockDelta]) => ({ itemId, stockDelta }))
}

async function readBoughtBoxes(readParts: { runQuery: RunQuery; orderId: string }) {
  const orderResult = await readParts.runQuery<{ order: { lineItems: { nodes: { lineItemGroup: LineItemGroup | null }[] } } }>(ORDER_BUNDLES_QUERY, { orderId: readParts.orderId })
  const groupsById = new Map(orderResult.order.lineItems.nodes.flatMap((lineNode) => (lineNode.lineItemGroup ? [[lineNode.lineItemGroup.id, lineNode.lineItemGroup] as const] : [])))
  const boughtBundles = [...groupsById.values()].map((lineGroup) => ({ variantId: lineGroup.variantId, quantity: lineGroup.quantity }))
  const variantIds = [...new Set(boughtBundles.map((boughtBundle) => boughtBundle.variantId))]
  const itemsResult = variantIds.length > 0 ? await readParts.runQuery<{ nodes: ({ id: string; boxItems: { jsonValue: string[] } | null } | null)[] }>(BUNDLE_ITEMS_QUERY, { variantIds }) : { nodes: [] }
  const boxItemsByVariant = Object.fromEntries(itemsResult.nodes.filter((variantNode) => variantNode?.boxItems).map((variantNode) => [variantNode!.id, variantNode!.boxItems!.jsonValue]))
  return { boughtBundles, boxItemsByVariant }
}

export async function applyOrderStock(orderParts: {
  orderId: string
  orderTags: string[]
  runQuery: RunQuery
  changeCustomStock: (stockChange: StockChange) => Promise<number>
  publishBoxConfig: () => Promise<unknown>
}): Promise<'skipped' | 'applied'> {
  if (orderParts.orderTags.includes(STOCK_DONE_TAG)) return 'skipped'
  const boughtBoxes = await readBoughtBoxes({ runQuery: orderParts.runQuery, orderId: orderParts.orderId })
  for (const stockChange of collectCustomStockChanges(boughtBoxes)) await orderParts.changeCustomStock(stockChange)
  await orderParts.publishBoxConfig()
  await orderParts.runQuery(TAG_ORDER_MUTATION, { orderId: orderParts.orderId, tags: [STOCK_DONE_TAG] })
  return 'applied'
}
