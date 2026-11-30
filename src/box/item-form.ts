import type { AgeGroup, PetType, ReelNumber, SizeGroup } from '@/box/box-types'

/** Everything the item form sends, as plain values. Custom-only fields are 0 or '' for Shopify items. */
export interface BoxItemFields {
  itemKind: 'shopify' | 'custom'
  itemId: string
  variantId: string
  reelNumber: ReelNumber
  petType: PetType
  ageGroups: AgeGroup[]
  sizeGroups: SizeGroup[]
  boxPrice: number
  title: string
  regularPrice: number
  stockCount: number
  weightGrams: number
}

function readText(formData: FormData, fieldName: string): string {
  return String(formData.get(fieldName) ?? '').trim()
}

function readNumber(formData: FormData, fieldName: string): number {
  const fieldText = readText(formData, fieldName)
  return fieldText === '' ? Number.NaN : Number(fieldText)
}

export function readBoxItemFields(formData: FormData): BoxItemFields {
  return {
    itemKind: readText(formData, 'itemKind') === 'custom' ? 'custom' : 'shopify',
    itemId: readText(formData, 'itemId'),
    variantId: readText(formData, 'variantId'),
    reelNumber: readNumber(formData, 'reelNumber') as ReelNumber,
    petType: readText(formData, 'petType') as PetType,
    ageGroups: formData.getAll('ageGroups').map(String) as AgeGroup[],
    sizeGroups: formData.getAll('sizeGroups').map(String) as SizeGroup[],
    boxPrice: readNumber(formData, 'boxPrice'),
    title: readText(formData, 'title'),
    regularPrice: readNumber(formData, 'regularPrice'),
    stockCount: readNumber(formData, 'stockCount'),
    weightGrams: readNumber(formData, 'weightGrams'),
  }
}

type FieldRule = { appliesTo: 'all' | 'shopify' | 'custom'; isBroken: (fields: BoxItemFields) => boolean; message: string }

const FIELD_RULES: FieldRule[] = [
  { appliesTo: 'all', isBroken: (fields) => ![1, 2, 3].includes(fields.reelNumber), message: 'Choose spin 1, 2 or 3' },
  { appliesTo: 'all', isBroken: (fields) => !['cats', 'dogs'].includes(fields.petType), message: 'Choose cats or dogs' },
  { appliesTo: 'all', isBroken: (fields) => fields.ageGroups.length === 0, message: 'Choose at least one age' },
  { appliesTo: 'all', isBroken: (fields) => fields.sizeGroups.length === 0, message: 'Choose at least one size' },
  { appliesTo: 'all', isBroken: (fields) => !(fields.boxPrice > 0), message: 'Enter a box price above 0' },
  { appliesTo: 'shopify', isBroken: (fields) => fields.variantId === '', message: 'Choose a Shopify product' },
  { appliesTo: 'custom', isBroken: (fields) => fields.title === '', message: 'Enter the product name' },
  { appliesTo: 'custom', isBroken: (fields) => !(fields.weightGrams >= 0), message: 'Enter a weight of 0 grams or more' },
  { appliesTo: 'custom', isBroken: (fields) => !(fields.stockCount >= 0), message: 'Enter a stock of 0 or more' },
  { appliesTo: 'custom', isBroken: (fields) => !(fields.regularPrice > 0), message: 'Enter a regular price above 0' },
]

export function validateBoxItemFields(fields: BoxItemFields): string[] {
  return FIELD_RULES
    .filter((fieldRule) => fieldRule.appliesTo === 'all' || fieldRule.appliesTo === fields.itemKind)
    .filter((fieldRule) => fieldRule.isBroken(fields))
    .map((fieldRule) => fieldRule.message)
}
