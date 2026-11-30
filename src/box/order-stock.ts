import type { RunQuery } from '@/box/box-types'

export const STOCK_DONE_TAG = 'xmas-box-stock-done'

const TAG_ORDER_MUTATION = `#graphql
  mutation TagBoxOrder($orderId: ID!, $tags: [String!]!) { tagsAdd(id: $orderId, tags: $tags) { userErrors { message } } }
`

type OrderLineItem = { quantity: number; properties: { name: string; value: string }[] }
type StockChange = { itemId: string; stockDelta: number }

function readCustomItemId(lineItem: OrderLineItem): string | undefined {
  return lineItem.properties.find((lineProperty) => lineProperty.name === '_custom_item_id')?.value
}

export function collectCustomStockChanges(lineItems: OrderLineItem[]): StockChange[] {
  const deltasByItem = new Map<string, number>()
  for (const lineItem of lineItems) {
    const itemId = readCustomItemId(lineItem)
    if (itemId) deltasByItem.set(itemId, (deltasByItem.get(itemId) ?? 0) - lineItem.quantity)
  }
  return [...deltasByItem].map(([itemId, stockDelta]) => ({ itemId, stockDelta }))
}

export async function applyOrderStock(orderParts: {
  orderId: string
  orderTags: string[]
  lineItems: OrderLineItem[]
  runQuery: RunQuery
  changeCustomStock: (stockChange: StockChange) => Promise<number>
  publishBoxConfig: () => Promise<unknown>
}): Promise<'skipped' | 'applied'> {
  if (orderParts.orderTags.includes(STOCK_DONE_TAG)) return 'skipped'
  for (const stockChange of collectCustomStockChanges(orderParts.lineItems)) await orderParts.changeCustomStock(stockChange)
  await orderParts.publishBoxConfig()
  await orderParts.runQuery(TAG_ORDER_MUTATION, { orderId: orderParts.orderId, tags: [STOCK_DONE_TAG] })
  return 'applied'
}
