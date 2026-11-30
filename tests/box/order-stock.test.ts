import { describe, it, expect, vi } from 'vitest'
import { collectCustomStockChanges, applyOrderStock } from '@/box/order-stock'
import type { RunQuery } from '@/box/box-types'

const customLine = (itemId: string, quantity: number) => ({ quantity, properties: [{ name: '_custom_item_id', value: itemId }, { name: 'Gift', value: 'Felt Robin' }] })

describe('collectCustomStockChanges', () => {
  it('uses line quantity', () => {
    expect(collectCustomStockChanges([customLine('gid://shopify/Metaobject/7', 2)])).toEqual([{ itemId: 'gid://shopify/Metaobject/7', stockDelta: -2 }])
  })

  it('merges lines for the same item', () => {
    const lineItems = [customLine('gid://shopify/Metaobject/7', 1), customLine('gid://shopify/Metaobject/7', 1)]
    expect(collectCustomStockChanges(lineItems)).toEqual([{ itemId: 'gid://shopify/Metaobject/7', stockDelta: -2 }])
  })

  it('ignores lines without _custom_item_id', () => {
    expect(collectCustomStockChanges([{ quantity: 1, properties: [] }])).toEqual([])
  })
})

describe('applyOrderStock', () => {
  function makeOrderParts(orderTags: string[]) {
    const changeCustomStock = vi.fn(async () => 0)
    const publishBoxConfig = vi.fn(async () => undefined)
    const runQuery = vi.fn(async () => ({ tagsAdd: { userErrors: [] } })) as unknown as RunQuery
    return { orderId: 'gid://shopify/Order/1', orderTags, lineItems: [customLine('gid://shopify/Metaobject/7', 1)], runQuery, changeCustomStock, publishBoxConfig }
  }

  it('skips already tagged order', async () => {
    const orderParts = makeOrderParts(['xmas-box-stock-done'])
    expect(await applyOrderStock(orderParts)).toBe('skipped')
    expect(orderParts.changeCustomStock).not.toHaveBeenCalled()
  })

  it('lowers stock, republishes and tags a new order', async () => {
    const orderParts = makeOrderParts([])
    expect(await applyOrderStock(orderParts)).toBe('applied')
    expect(orderParts.changeCustomStock).toHaveBeenCalledWith({ itemId: 'gid://shopify/Metaobject/7', stockDelta: -1 })
    expect(orderParts.publishBoxConfig).toHaveBeenCalledOnce()
    expect(orderParts.runQuery).toHaveBeenCalledWith(expect.stringContaining('tagsAdd'), { orderId: 'gid://shopify/Order/1', tags: ['xmas-box-stock-done'] })
  })
})
