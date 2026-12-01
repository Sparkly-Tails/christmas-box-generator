import { describe, it, expect } from 'vitest'
import { listBoxCombinations, planBundleSync, BUNDLE_VARIANT_LIMIT } from '@/box/box-combinations'
import type { BoxItem } from '@/box/box-types'

function makeItem(overrides: Partial<BoxItem>): BoxItem {
  return {
    itemId: 'gid://shopify/ProductVariant/1', itemKind: 'shopify', title: 'Mouse - Default Title', imageUrl: '', regularPrice: 6, boxPrice: 5,
    reelNumber: 1, petType: 'cats', ageGroups: ['young'], sizeGroups: ['small'], productHandle: 'mouse', stockCount: null, ...overrides,
  }
}

describe('listBoxCombinations', () => {
  it('makes one combination per reel 1 × reel 2 × reel 3 item, priced at the summed box prices', () => {
    const items = [
      makeItem({ itemId: 'a', reelNumber: 1, boxPrice: 5, title: 'Buzz Bee - Default Title' }),
      makeItem({ itemId: 'b', reelNumber: 1, boxPrice: 4.5 }),
      makeItem({ itemId: 'c', reelNumber: 2, boxPrice: 3.5, title: 'Catnip' }),
      makeItem({ itemId: 'd', reelNumber: 3, boxPrice: 2.5, title: 'Felt Robin' }),
    ]
    const combinations = listBoxCombinations(items)
    expect(combinations.map((combination) => combination.key)).toEqual(['a|c|d', 'b|c|d'])
    expect(combinations[0]).toMatchObject({ itemIds: ['a', 'c', 'd'], price: '11.00', title: 'Buzz Bee / Catnip / Felt Robin' })
  })

  it('only combines items a shopper can see together: same pet and at least one shared age and size', () => {
    const items = [
      makeItem({ itemId: 'a', reelNumber: 1, ageGroups: ['young'], sizeGroups: ['small'] }),
      makeItem({ itemId: 'b', reelNumber: 2, ageGroups: ['adult'], sizeGroups: ['small'] }),
      makeItem({ itemId: 'c', reelNumber: 2, ageGroups: ['young', 'adult'], sizeGroups: ['small', 'regular'] }),
      makeItem({ itemId: 'd', reelNumber: 3, ageGroups: ['young'], sizeGroups: ['small'] }),
      makeItem({ itemId: 'e', reelNumber: 3, petType: 'dogs' }),
    ]
    expect(listBoxCombinations(items).map((combination) => combination.key)).toEqual(['a|c|d'])
  })

  it('gives each combination a unique title when product names repeat', () => {
    const items = [
      makeItem({ itemId: 'a', reelNumber: 1, title: 'Toy' }), makeItem({ itemId: 'b', reelNumber: 1, title: 'Toy' }),
      makeItem({ itemId: 'c', reelNumber: 2, title: 'Treat' }), makeItem({ itemId: 'd', reelNumber: 3, title: 'Chew' }),
    ]
    const titles = listBoxCombinations(items).map((combination) => combination.title)
    expect(new Set(titles).size).toBe(2)
  })
})
describe('planBundleSync', () => {
  const wanted = [
    { key: 'a|c|d', itemIds: ['a', 'c', 'd'], price: '11.00', title: 'A / C / D' },
    { key: 'b|c|d', itemIds: ['b', 'c', 'd'], price: '10.50', title: 'B / C / D' },
  ]

  it('creates missing combinations, updates changed ones and removes ones no longer possible', () => {
    const existing = [
      { variantId: 'v1', key: 'a|c|d', price: '12.00', title: 'A / C / D' },
      { variantId: 'v2', key: 'x|c|d', price: '9.00', title: 'X / C / D' },
    ]
    expect(planBundleSync({ wanted, existing })).toEqual({
      create: [wanted[1]],
      update: [{ variantId: 'v1', price: '11.00', title: 'A / C / D' }],
      remove: ['v2'],
      overLimit: false,
    })
  })

  it('flags a box catalogue above the variant limit', () => {
    const tooMany = Array.from({ length: BUNDLE_VARIANT_LIMIT + 1 }, (_, combinationIndex) => ({ key: String(combinationIndex), itemIds: [], price: '1.00', title: String(combinationIndex) }))
    expect(planBundleSync({ wanted: tooMany, existing: [] }).overLimit).toBe(true)
  })
})
