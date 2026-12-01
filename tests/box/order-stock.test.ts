import { describe, it, expect, vi } from 'vitest'
import { collectCustomStockChanges, applyOrderStock } from '@/box/order-stock'
import type { RunQuery } from '@/box/box-types'

const BOX_ITEMS = { 'gid://shopify/ProductVariant/700': ['gid://shopify/ProductVariant/11', 'gid://shopify/ProductVariant/12', 'gid://shopify/Metaobject/7'] }

describe('collectCustomStockChanges', () => {
  it('lowers each custom item in a bought box by the number of boxes', () => {
    const boughtBundles = [{ variantId: 'gid://shopify/ProductVariant/700', quantity: 2 }, { variantId: 'gid://shopify/ProductVariant/700', quantity: 1 }]
    expect(collectCustomStockChanges({ boughtBundles, boxItemsByVariant: BOX_ITEMS })).toEqual([{ itemId: 'gid://shopify/Metaobject/7', stockDelta: -3 }])
  })

  it('ignores bundles that are not Christmas Boxes', () => {
    expect(collectCustomStockChanges({ boughtBundles: [{ variantId: 'gid://shopify/ProductVariant/1', quantity: 1 }], boxItemsByVariant: BOX_ITEMS })).toEqual([])
  })
})

describe('applyOrderStock', () => {
  function makeOrderParts(orderTags: string[]) {
    const changeCustomStock = vi.fn(async () => 0)
    const publishBoxConfig = vi.fn(async () => undefined)
    const componentLine = { lineItemGroup: { id: 'gid://shopify/LineItemGroup/1', variantId: 'gid://shopify/ProductVariant/700', quantity: 1 } }
    const runQuery = vi.fn(async (queryText: string) => ({
      order: { lineItems: { nodes: [componentLine, componentLine, componentLine, { lineItemGroup: null }] } },
      nodes: [{ id: 'gid://shopify/ProductVariant/700', boxItems: { jsonValue: BOX_ITEMS['gid://shopify/ProductVariant/700'] } }],
      tagsAdd: queryText.includes('tagsAdd') ? { userErrors: [] } : undefined,
    })) as unknown as RunQuery
    return { orderId: 'gid://shopify/Order/1', orderTags, runQuery, changeCustomStock, publishBoxConfig }
  }

  it('skips already tagged order', async () => {
    const orderParts = makeOrderParts(['xmas-box-stock-done'])
    expect(await applyOrderStock(orderParts)).toBe('skipped')
    expect(orderParts.changeCustomStock).not.toHaveBeenCalled()
  })

  it('lowers custom stock once per bought box, republishes and tags a new order', async () => {
    const orderParts = makeOrderParts([])
    expect(await applyOrderStock(orderParts)).toBe('applied')
    expect(orderParts.changeCustomStock).toHaveBeenCalledExactlyOnceWith({ itemId: 'gid://shopify/Metaobject/7', stockDelta: -1 })
    expect(orderParts.publishBoxConfig).toHaveBeenCalledOnce()
    expect(orderParts.runQuery).toHaveBeenCalledWith(expect.stringContaining('tagsAdd'), { orderId: 'gid://shopify/Order/1', tags: ['xmas-box-stock-done'] })
  })
})
