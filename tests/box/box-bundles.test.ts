import { describe, it, expect } from 'vitest'
import { syncBoxBundles } from '@/box/box-bundles'
import type { BoxItem, RunQuery } from '@/box/box-types'

type Call = { queryText: string; queryVariables: Record<string, unknown> }
type Variant = { id: string; title: string; price: string; boxItems: { jsonValue: string[] } | null }

function makeItem(overrides: Partial<BoxItem>): BoxItem {
  return {
    itemId: 'gid://shopify/ProductVariant/11', itemKind: 'shopify', title: 'Toy', imageUrl: '', regularPrice: 6, boxPrice: 5,
    reelNumber: 1, petType: 'cats', ageGroups: ['young'], sizeGroups: ['small'], productHandle: 'toy', stockCount: null, ...overrides,
  }
}

const ITEMS = [
  makeItem({ itemId: 'gid://shopify/ProductVariant/11', title: 'Buzz Bee', boxPrice: 5 }),
  makeItem({ itemId: 'gid://shopify/ProductVariant/12', title: 'Catnip', boxPrice: 3.5, reelNumber: 2 }),
  makeItem({ itemId: 'gid://shopify/Metaobject/7', itemKind: 'custom', title: 'Felt Robin', boxPrice: 2.5, reelNumber: 3 }),
]
const PLACEHOLDERS = ['gid://shopify/ProductVariant/901', 'gid://shopify/ProductVariant/902', 'gid://shopify/ProductVariant/903']
const KEY = 'gid://shopify/ProductVariant/11|gid://shopify/ProductVariant/12|gid://shopify/Metaobject/7'

function makeShop(shopParts: { hasOnlyDefaultVariant: boolean; variants: Variant[] }) {
  const calls: Call[] = []
  const runQuery = async (queryText: string, queryVariables: Record<string, unknown> = {}) => {
    calls.push({ queryText, queryVariables })
    const createdVariants = ((queryVariables.variants as { optionValues: { name: string }[] }[]) ?? []).map((variantInput, variantIndex) => ({ id: `gid://shopify/ProductVariant/new${variantIndex}`, title: variantInput.optionValues[0].name }))
    return {
      product: { hasOnlyDefaultVariant: shopParts.hasOnlyDefaultVariant, variants: { nodes: shopParts.variants, pageInfo: { hasNextPage: false, endCursor: null } } },
      productOptionsCreate: { userErrors: [] },
      productVariantsBulkCreate: { productVariants: createdVariants, userErrors: [] },
      productVariantsBulkUpdate: { userErrors: [] },
      productVariantsBulkDelete: { userErrors: [] },
      productVariantRelationshipBulkUpdate: { userErrors: [] },
    }
  }
  const findCall = (operationName: string) => calls.find((call) => call.queryText.includes(operationName))
  return { calls, findCall, runQuery: runQuery as unknown as RunQuery }
}

describe('syncBoxBundles', () => {
  it('turns the default box into fixed-price bundle variants made of the three picks', async () => {
    const shop = makeShop({ hasOnlyDefaultVariant: true, variants: [{ id: 'gid://shopify/ProductVariant/500', title: 'Default Title', price: '999.00', boxItems: null }] })
    const bundleVariantIds = await syncBoxBundles({ runQuery: shop.runQuery, boxProductId: 'gid://shopify/Product/5', items: ITEMS, placeholderVariantIds: PLACEHOLDERS })

    expect(shop.findCall('productOptionsCreate')).toBeDefined()
    expect(shop.findCall('productVariantsBulkCreate')?.queryVariables.variants).toEqual([{
      optionValues: [{ optionName: 'Box', name: 'Buzz Bee / Catnip / Felt Robin' }],
      price: '11.00',
      requiresComponents: true,
      metafields: [{ namespace: '$app', key: 'box_items', type: 'json', value: JSON.stringify(KEY.split('|')) }],
    }])
    expect(shop.findCall('productVariantRelationshipBulkUpdate')?.queryVariables.input).toEqual([{
      parentProductVariantId: 'gid://shopify/ProductVariant/new0',
      productVariantRelationshipsToCreate: ['gid://shopify/ProductVariant/11', 'gid://shopify/ProductVariant/12', PLACEHOLDERS[2]].map((componentId) => ({ id: componentId, quantity: 1 })),
      // Without FIXED, Shopify may price the box at its items' sum, including the £999 placeholder.
      priceInput: { calculation: 'FIXED', price: '11.00' },
    }])
    // The old £999 variant is removed once a bundle exists.
    expect(shop.findCall('productVariantsBulkDelete')?.queryVariables.variantsIds).toEqual(['gid://shopify/ProductVariant/500'])
    expect(bundleVariantIds).toEqual({ [KEY]: 'gid://shopify/ProductVariant/new0' })
  })

  it('reprices kept bundles and removes ones the reels no longer allow', async () => {
    const shop = makeShop({ hasOnlyDefaultVariant: false, variants: [
      { id: 'gid://shopify/ProductVariant/601', title: 'Buzz Bee / Catnip / Felt Robin', price: '12.00', boxItems: { jsonValue: KEY.split('|') } },
      { id: 'gid://shopify/ProductVariant/602', title: 'Old / Catnip / Felt Robin', price: '9.00', boxItems: { jsonValue: ['gone', 'gid://shopify/ProductVariant/12', 'gid://shopify/Metaobject/7'] } },
    ] })
    const bundleVariantIds = await syncBoxBundles({ runQuery: shop.runQuery, boxProductId: 'gid://shopify/Product/5', items: ITEMS, placeholderVariantIds: PLACEHOLDERS })

    expect(shop.findCall('productOptionsCreate')).toBeUndefined()
    expect(shop.findCall('productVariantsBulkCreate')).toBeUndefined()
    expect(shop.findCall('productVariantsBulkUpdate')?.queryVariables.variants).toEqual([{ id: 'gid://shopify/ProductVariant/601', price: '11.00', optionValues: [{ optionName: 'Box', name: 'Buzz Bee / Catnip / Felt Robin' }] }])
    expect(shop.findCall('productVariantsBulkDelete')?.queryVariables.variantsIds).toEqual(['gid://shopify/ProductVariant/602'])
    expect(bundleVariantIds).toEqual({ [KEY]: 'gid://shopify/ProductVariant/601' })
  })

  it('keeps the last variants when no box is possible, because a product needs one', async () => {
    const shop = makeShop({ hasOnlyDefaultVariant: false, variants: [{ id: 'gid://shopify/ProductVariant/601', title: 'A / B / C', price: '9.00', boxItems: { jsonValue: ['a', 'b', 'c'] } }] })
    expect(await syncBoxBundles({ runQuery: shop.runQuery, boxProductId: 'gid://shopify/Product/5', items: [], placeholderVariantIds: PLACEHOLDERS })).toEqual({})
    expect(shop.findCall('productVariantsBulkDelete')).toBeUndefined()
  })
})
