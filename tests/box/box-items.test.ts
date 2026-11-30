import { describe, it, expect, vi } from 'vitest'
import { listBoxItems, deleteBoxItem } from '@/box/box-items'
import type { BoxItem, RunQuery } from '@/box/box-types'

const shopifyItem = { itemId: 'gid://shopify/ProductVariant/11', itemKind: 'shopify' } as BoxItem
const customItem = { itemId: 'gid://shopify/Metaobject/7', itemKind: 'custom' } as BoxItem

function makeRunQuery(recordedQueries: string[]) {
  return vi.fn(async (queryText: string) => {
    recordedQueries.push(queryText)
    return { product: { boxAssignments: { jsonValue: [shopifyItem] } }, metafieldsSet: { userErrors: [] }, metaobjectDelete: { userErrors: [] } }
  }) as unknown as RunQuery
}

describe('listBoxItemsAction core', () => {
  it('listBoxItemsAction returns shopify and custom items', async () => {
    const boxItems = await listBoxItems({ runQuery: makeRunQuery([]), boxProductId: 'gid://shopify/Product/500', listCustomItems: async () => [customItem] })
    expect(boxItems.map((boxItem) => boxItem.itemId)).toEqual([shopifyItem.itemId, customItem.itemId])
  })
})

describe('deleteBoxItemAction core', () => {
  it('deleteBoxItemAction republishes config', async () => {
    const republish = vi.fn(async () => undefined)
    await deleteBoxItem({ runQuery: makeRunQuery([]), boxProductId: 'gid://shopify/Product/500', itemId: shopifyItem.itemId, republish })
    expect(republish).toHaveBeenCalledOnce()
  })

  it('deletes the metaobject for a custom item', async () => {
    const recordedQueries: string[] = []
    await deleteBoxItem({ runQuery: makeRunQuery(recordedQueries), boxProductId: 'gid://shopify/Product/500', itemId: customItem.itemId, republish: async () => undefined })
    expect(recordedQueries.some((queryText) => queryText.includes('metaobjectDelete'))).toBe(true)
  })
})
