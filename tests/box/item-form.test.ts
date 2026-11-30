import { describe, it, expect } from 'vitest'
import { readBoxItemFields, validateBoxItemFields } from '@/box/item-form'

function makeForm(entries: [string, string][]): FormData {
  const formData = new FormData()
  for (const [fieldName, fieldValue] of entries) formData.append(fieldName, fieldValue)
  return formData
}

const shopifyEntries: [string, string][] = [
  ['itemKind', 'shopify'], ['variantId', 'gid://shopify/ProductVariant/11'], ['reelNumber', '2'], ['petType', 'cats'],
  ['ageGroups', 'young'], ['sizeGroups', 'small'], ['sizeGroups', 'regular'], ['boxPrice', '12.50'],
]

describe('readBoxItemFields', () => {
  it('reads several ages and sizes and numbers', () => {
    const fields = readBoxItemFields(makeForm(shopifyEntries))
    expect(fields).toMatchObject({ itemKind: 'shopify', reelNumber: 2, sizeGroups: ['small', 'regular'], ageGroups: ['young'], boxPrice: 12.5 })
  })
})

describe('validateBoxItemFields', () => {
  it('accepts a complete shopify item', () => {
    expect(validateBoxItemFields(readBoxItemFields(makeForm(shopifyEntries)))).toEqual([])
  })

  it('rejects no age', () => {
    const fields = readBoxItemFields(makeForm(shopifyEntries.filter(([fieldName]) => fieldName !== 'ageGroups')))
    expect(validateBoxItemFields(fields)).toContain('Choose at least one age')
  })

  it('rejects a shopify item with no product chosen', () => {
    const fields = readBoxItemFields(makeForm(shopifyEntries.filter(([fieldName]) => fieldName !== 'variantId')))
    expect(validateBoxItemFields(fields)).toContain('Choose a Shopify product')
  })

  it('needs name, weight, stock and regular price for a custom item', () => {
    const fields = readBoxItemFields(makeForm([...shopifyEntries.filter(([fieldName]) => fieldName !== 'itemKind'), ['itemKind', 'custom']]))
    expect(validateBoxItemFields(fields)).toEqual(expect.arrayContaining(['Enter the product name', 'Enter a weight of 0 grams or more', 'Enter a stock of 0 or more', 'Enter a regular price above 0']))
  })
})
