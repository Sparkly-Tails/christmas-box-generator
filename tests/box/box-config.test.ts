import { describe, it, expect } from 'vitest'
import { buildBoxConfig } from '@/box/box-config'
import type { BoxItem } from '@/box/box-types'

const placeholderVariantIds = ['gid://shopify/ProductVariant/901', 'gid://shopify/ProductVariant/902', 'gid://shopify/ProductVariant/903']

function makeItem(overrides: Partial<BoxItem>): BoxItem {
  return {
    itemId: 'gid://shopify/ProductVariant/1',
    itemKind: 'shopify',
    title: 'Festive Catnip Mouse',
    imageUrl: 'https://cdn.shopify.com/mouse.jpg',
    regularPrice: 14,
    boxPrice: 12,
    reelNumber: 1,
    petType: 'cats',
    ageGroups: ['young'],
    sizeGroups: ['small'],
    productHandle: 'festive-catnip-mouse',
    stockCount: null,
    ...overrides,
  }
}

describe('buildBoxConfig', () => {
  it('drops custom items with zero stock', () => {
    const soldOutCustom = makeItem({ itemId: 'gid://shopify/Metaobject/7', itemKind: 'custom', productHandle: null, stockCount: 0 })
    const boxConfig = buildBoxConfig({
      shopifyItems: [],
      customItems: [soldOutCustom],
      boxVariantId: 'gid://shopify/ProductVariant/500',
      placeholderVariantIds,
    })
    expect(boxConfig.items).toEqual([])
  })

  it('keeps shopify and custom items together', () => {
    const shopifyItem = makeItem({})
    const customItem = makeItem({ itemId: 'gid://shopify/Metaobject/8', itemKind: 'custom', productHandle: null, stockCount: 3 })
    const boxConfig = buildBoxConfig({
      shopifyItems: [shopifyItem],
      customItems: [customItem],
      boxVariantId: 'gid://shopify/ProductVariant/500',
      placeholderVariantIds,
    })
    expect(boxConfig.items).toHaveLength(2)
    expect(boxConfig.placeholderVariantIds).toEqual(placeholderVariantIds) // 3 entries, unchanged
    expect(boxConfig.boxVariantId).toBe('gid://shopify/ProductVariant/500')
  })
})
