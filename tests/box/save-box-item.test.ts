import { describe, it, expect, vi } from 'vitest'
import { saveShopifyItem, saveCustomBoxItem } from '@/box/save-box-item'
import type { BoxItem, RunQuery } from '@/box/box-types'

describe('saveShopifyItem', () => {
  it('replaces an existing assignment with fresh Shopify details and the form values', async () => {
    const writtenAssignments: BoxItem[][] = []
    const existingItem = { itemId: 'gid://shopify/ProductVariant/11', boxPrice: 9 } as BoxItem
    const runQuery = vi.fn(async (queryText: string, queryVariables?: Record<string, unknown>) => {
      if (queryText.includes('metafieldsSet')) {
        writtenAssignments.push(JSON.parse((queryVariables?.metafields as { value: string }[])[0].value))
        return { metafieldsSet: { userErrors: [] } }
      }
      if (queryText.includes('productVariant(')) {
        return { productVariant: { displayName: 'Mouse - Grey', price: '14.00', image: null, product: { handle: 'mouse', featuredImage: { url: 'https://cdn.shopify.com/mouse.jpg' } } } }
      }
      return { product: { boxAssignments: { jsonValue: [existingItem] } } }
    }) as unknown as RunQuery

    await saveShopifyItem({
      runQuery,
      boxProductId: 'gid://shopify/Product/500',
      variantId: 'gid://shopify/ProductVariant/11',
      itemValues: { reelNumber: 2, petType: 'cats', ageGroups: ['young'], sizeGroups: ['small'], boxPrice: 12 },
    })

    expect(writtenAssignments[0]).toHaveLength(1)
    expect(writtenAssignments[0][0]).toMatchObject({ itemKind: 'shopify', title: 'Mouse - Grey', regularPrice: 14, boxPrice: 12, productHandle: 'mouse', imageUrl: 'https://cdn.shopify.com/mouse.jpg', reelNumber: 2 })
  })
})

describe('saveCustomBoxItem', () => {
  it('keeps the existing handle and image when editing without a new image', async () => {
    const savedVariables: Record<string, unknown>[] = []
    const runQuery = vi.fn(async (queryText: string, queryVariables?: Record<string, unknown>) => {
      if (queryText.includes('metaobjectUpsert')) {
        savedVariables.push(queryVariables ?? {})
        return { metaobjectUpsert: { metaobject: { id: 'gid://shopify/Metaobject/7' }, userErrors: [] } }
      }
      return { metaobject: { handle: 'felt-robin-1', imageField: { value: 'gid://shopify/MediaImage/3' } } }
    }) as unknown as RunQuery

    await saveCustomBoxItem({
      runQuery,
      itemId: 'gid://shopify/Metaobject/7',
      newImageFileId: '',
      nowMs: 99,
      customValues: { title: 'Felt Robin', regularPrice: 15, stockCount: 4, weightGrams: 250, reelNumber: 2, petType: 'cats', ageGroups: ['young'], sizeGroups: ['small'], boxPrice: 12 },
    })

    expect(savedVariables[0].handle).toEqual({ type: '$app:christmas_box_item', handle: 'felt-robin-1' })
    const savedFields = (savedVariables[0].metaobject as { fields: { key: string; value: string }[] }).fields
    expect(savedFields.find((savedField) => savedField.key === 'image')?.value).toBe('gid://shopify/MediaImage/3')
  })

  it('refuses a new custom item without an image', async () => {
    const runQuery = vi.fn(async () => ({})) as unknown as RunQuery
    await expect(saveCustomBoxItem({
      runQuery, itemId: '', newImageFileId: '', nowMs: 99,
      customValues: { title: 'Felt Robin', regularPrice: 15, stockCount: 4, weightGrams: 250, reelNumber: 2, petType: 'cats', ageGroups: ['young'], sizeGroups: ['small'], boxPrice: 12 },
    })).rejects.toThrow('Add an image')
  })
})
