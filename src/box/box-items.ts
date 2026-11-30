import type { BoxItem, RunQuery } from '@/box/box-types'

const ASSIGNMENTS_QUERY = `#graphql
  query BoxAssignments($boxProductId: ID!) {
    product(id: $boxProductId) { boxAssignments: metafield(namespace: "$app", key: "box_assignments") { jsonValue } }
  }
`
const ASSIGNMENTS_MUTATION = `#graphql
  mutation BoxAssignmentsSave($metafields: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $metafields) { userErrors { message } } }
`
const DELETE_CUSTOM_MUTATION = `#graphql
  mutation CustomBoxItemDelete($itemId: ID!) { metaobjectDelete(id: $itemId) { userErrors { message } } }
`

export async function readBoxAssignments(readParts: { runQuery: RunQuery; boxProductId: string }): Promise<BoxItem[]> {
  const readResult = await readParts.runQuery<{ product: { boxAssignments: { jsonValue: BoxItem[] } | null } | null }>(ASSIGNMENTS_QUERY, { boxProductId: readParts.boxProductId })
  return readResult.product?.boxAssignments?.jsonValue ?? []
}

export async function writeBoxAssignments(writeParts: { runQuery: RunQuery; boxProductId: string; shopifyItems: BoxItem[] }): Promise<void> {
  await writeParts.runQuery(ASSIGNMENTS_MUTATION, {
    metafields: [{ ownerId: writeParts.boxProductId, namespace: '$app', key: 'box_assignments', type: 'json', value: JSON.stringify(writeParts.shopifyItems) }],
  })
}

export async function listBoxItems(listParts: { runQuery: RunQuery; boxProductId: string; listCustomItems: () => Promise<BoxItem[]> }): Promise<BoxItem[]> {
  const shopifyItems = await readBoxAssignments(listParts)
  return [...shopifyItems, ...(await listParts.listCustomItems())]
}

export async function deleteBoxItem(deleteParts: { runQuery: RunQuery; boxProductId: string; itemId: string; republish: () => Promise<unknown> }): Promise<void> {
  if (deleteParts.itemId.startsWith('gid://shopify/Metaobject/')) {
    await deleteParts.runQuery(DELETE_CUSTOM_MUTATION, { itemId: deleteParts.itemId })
  } else {
    const shopifyItems = await readBoxAssignments(deleteParts)
    await writeBoxAssignments({ ...deleteParts, shopifyItems: shopifyItems.filter((shopifyItem) => shopifyItem.itemId !== deleteParts.itemId) })
  }
  await deleteParts.republish()
}
