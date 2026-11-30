import type { BoxItem, PetType, ReelNumber, RunQuery } from '@/box/box-types'

export const CUSTOM_ITEM_TYPE = '$app:christmas_box_item'

const LIST_QUERY = `#graphql
  query CustomBoxItems($itemType: String!) {
    metaobjects(type: $itemType, first: 250) {
      nodes { id fields { key value reference { ... on MediaImage { image { url } } } } }
    }
  }
`
const UPSERT_MUTATION = `#graphql
  mutation CustomBoxItemSave($handle: MetaobjectHandleInput!, $metaobject: MetaobjectUpsertInput!) {
    metaobjectUpsert(handle: $handle, metaobject: $metaobject) { metaobject { id } userErrors { message } }
  }
`
const STOCK_QUERY = `#graphql
  query CustomBoxItemStock($itemId: ID!) { metaobject(id: $itemId) { stockField: field(key: "stock_count") { value } } }
`
const STOCK_MUTATION = `#graphql
  mutation CustomBoxItemStockSave($itemId: ID!, $metaobject: MetaobjectUpdateInput!) {
    metaobjectUpdate(id: $itemId, metaobject: $metaobject) { userErrors { message } }
  }
`

type MetaobjectField = { key: string; value: string | null; reference: { image?: { url: string } } | null }
type UserErrors = { message: string }[]

export type CustomItemInput = Omit<BoxItem, 'itemId' | 'itemKind' | 'imageUrl' | 'productHandle' | 'stockCount' | 'weightGrams'> & {
  weightGrams: number
  handle: string
  imageFileId: string
  stockCount: number
}

function assertNoUserErrors(userErrors: UserErrors, actionLabel: string): void {
  if (userErrors.length > 0) throw new Error(`${actionLabel} failed: ${userErrors.map((userError) => userError.message).join('; ')}`)
}

export function mapCustomItem(metaobjectId: string, metaobjectFields: MetaobjectField[]): BoxItem {
  const fieldsByKey = new Map(metaobjectFields.map((metaobjectField) => [metaobjectField.key, metaobjectField]))
  const readText = (fieldKey: string) => fieldsByKey.get(fieldKey)?.value ?? ''
  return {
    itemId: metaobjectId,
    itemKind: 'custom',
    title: readText('title'),
    imageUrl: fieldsByKey.get('image')?.reference?.image?.url ?? '',
    regularPrice: Number(readText('regular_price')),
    boxPrice: Number(readText('box_price')),
    reelNumber: Number(readText('reel_number')) as ReelNumber,
    petType: readText('pet_type') as PetType,
    ageGroups: JSON.parse(readText('age_groups') || '[]'),
    sizeGroups: JSON.parse(readText('size_groups') || '[]'),
    productHandle: null,
    stockCount: Number(readText('stock_count')),
    weightGrams: Number(readText('weight_grams')),
  }
}

export async function listCustomItems(listParts: { runQuery: RunQuery }): Promise<BoxItem[]> {
  const listResult = await listParts.runQuery<{ metaobjects: { nodes: { id: string; fields: MetaobjectField[] }[] } }>(LIST_QUERY, { itemType: CUSTOM_ITEM_TYPE })
  return listResult.metaobjects.nodes.map((metaobjectNode) => mapCustomItem(metaobjectNode.id, metaobjectNode.fields))
}

export function buildCustomItemFields(customItem: CustomItemInput) {
  return [
    { key: 'title', value: customItem.title },
    { key: 'image', value: customItem.imageFileId },
    { key: 'regular_price', value: customItem.regularPrice.toFixed(2) },
    { key: 'box_price', value: customItem.boxPrice.toFixed(2) },
    { key: 'stock_count', value: String(customItem.stockCount) },
    { key: 'reel_number', value: String(customItem.reelNumber) },
    { key: 'pet_type', value: customItem.petType },
    { key: 'age_groups', value: JSON.stringify(customItem.ageGroups) },
    { key: 'size_groups', value: JSON.stringify(customItem.sizeGroups) },
    { key: 'weight_grams', value: String(customItem.weightGrams) },
  ]
}

export async function saveCustomItem(saveParts: { runQuery: RunQuery; customItem: CustomItemInput }): Promise<string> {
  const saveResult = await saveParts.runQuery<{ metaobjectUpsert: { metaobject: { id: string } | null; userErrors: UserErrors } }>(UPSERT_MUTATION, {
    handle: { type: CUSTOM_ITEM_TYPE, handle: saveParts.customItem.handle },
    metaobject: { fields: buildCustomItemFields(saveParts.customItem) },
  })
  assertNoUserErrors(saveResult.metaobjectUpsert.userErrors, 'Saving the custom item')
  return saveResult.metaobjectUpsert.metaobject?.id ?? ''
}

export async function changeCustomStock(stockParts: { runQuery: RunQuery; itemId: string; stockDelta: number }): Promise<number> {
  const stockResult = await stockParts.runQuery<{ metaobject: { stockField: { value: string } | null } | null }>(STOCK_QUERY, { itemId: stockParts.itemId })
  const newStock = Number(stockResult.metaobject?.stockField?.value ?? 0) + stockParts.stockDelta
  const updateResult = await stockParts.runQuery<{ metaobjectUpdate: { userErrors: UserErrors } }>(STOCK_MUTATION, {
    itemId: stockParts.itemId,
    metaobject: { fields: [{ key: 'stock_count', value: String(newStock) }] },
  })
  assertNoUserErrors(updateResult.metaobjectUpdate.userErrors, 'Updating custom item stock')
  return newStock
}
