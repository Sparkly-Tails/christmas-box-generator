import { describe, it, expect, vi } from 'vitest'
import { listCustomItems, changeCustomStock } from '@/box/custom-items'
import type { RunQuery } from '@/box/box-types'

function asRunQuery(stubQuery: (queryText: string, queryVariables?: Record<string, unknown>) => Promise<unknown>): RunQuery {
  return vi.fn(stubQuery) as unknown as RunQuery
}

describe('listCustomItems', () => {
  it('maps metaobject fields to BoxItem', async () => {
    const runQuery = asRunQuery(async () => ({
      metaobjects: { nodes: [{ id: 'gid://shopify/Metaobject/7', fields: [
        { key: 'title', value: 'Felt Robin', reference: null },
        { key: 'image', value: 'gid://shopify/MediaImage/3', reference: { image: { url: 'https://cdn.shopify.com/robin.jpg' } } },
        { key: 'regular_price', value: '15.00', reference: null },
        { key: 'box_price', value: '12.00', reference: null },
        { key: 'stock_count', value: '4', reference: null },
        { key: 'reel_number', value: '2', reference: null },
        { key: 'pet_type', value: 'cats', reference: null },
        { key: 'age_groups', value: '["young"]', reference: null },
        { key: 'size_groups', value: '["small","regular"]', reference: null },
        { key: 'weight_grams', value: '250', reference: null },
      ] }] },
    }))
    const [customItem] = await listCustomItems({ runQuery })
    expect(customItem).toMatchObject({ itemKind: 'custom', boxPrice: 12, ageGroups: ['young'], itemId: 'gid://shopify/Metaobject/7', imageUrl: 'https://cdn.shopify.com/robin.jpg', reelNumber: 2, stockCount: 4, productHandle: null, weightGrams: 250, sizeGroups: ['small', 'regular'] })
  })
})

describe('changeCustomStock', () => {
  function makeStockQuery(currentStock: string, writtenValues: string[]) {
    return asRunQuery(async (queryText, queryVariables) => {
      if (queryText.includes('metaobjectUpdate')) {
        const fields = (queryVariables?.metaobject as { fields: { value: string }[] }).fields
        writtenValues.push(fields[0].value)
        return { metaobjectUpdate: { userErrors: [] } }
      }
      return { metaobject: { stockField: { value: currentStock } } }
    })
  }

  it('subtracts and writes', async () => {
    const writtenValues: string[] = []
    const newStock = await changeCustomStock({ runQuery: makeStockQuery('5', writtenValues), itemId: 'gid://shopify/Metaobject/7', stockDelta: -2 })
    expect(writtenValues).toEqual(['3'])
    expect(newStock).toBe(3)
  })

  it('allows negative', async () => {
    const newStock = await changeCustomStock({ runQuery: makeStockQuery('0', []), itemId: 'gid://shopify/Metaobject/7', stockDelta: -1 })
    expect(newStock).toBe(-1)
  })
})
