import { listBoxCombinations, planBundleSync, BUNDLE_VARIANT_LIMIT, type BoxCombination, type ExistingBundle } from '@/box/box-combinations'
import type { BoxItem, RunQuery } from '@/box/box-types'

// Every possible box is a fixed-price bundle variant of the Christmas Box product (option "Box"), made of its three
// items. A custom item's component is its reel's placeholder variant. Shopify deducts component stock on each sale.
const OPTION_NAME = 'Box'
const WRITE_CHUNK_SIZE = 100

const VARIANTS_QUERY = `query BoxBundleVariants($productId: ID!, $after: String) {
  product(id: $productId) {
    hasOnlyDefaultVariant
    variants(first: 250, after: $after) {
      nodes { id title price boxItems: metafield(namespace: "$app", key: "box_items") { jsonValue } }
      pageInfo { hasNextPage endCursor }
    }
  }
}`
const OPTION_MUTATION = `mutation BoxBundleOption($productId: ID!) {
  productOptionsCreate(productId: $productId, options: [{ name: "${OPTION_NAME}", values: [{ name: "Empty box" }] }], variantStrategy: LEAVE_AS_IS) { userErrors { message } }
}`
const CREATE_MUTATION = `mutation BoxBundleCreate($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
  productVariantsBulkCreate(productId: $productId, variants: $variants, strategy: PRESERVE_STANDALONE_VARIANT) { productVariants { id title } userErrors { message } }
}`
const LINK_MUTATION = `mutation BoxBundleComponents($input: [ProductVariantRelationshipUpdateInput!]!) {
  productVariantRelationshipBulkUpdate(input: $input) { userErrors { message } }
}`
const UPDATE_MUTATION = `mutation BoxBundleUpdate($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
  productVariantsBulkUpdate(productId: $productId, variants: $variants) { userErrors { message } }
}`
const DELETE_MUTATION = `mutation BoxBundleDelete($productId: ID!, $variantsIds: [ID!]!) {
  productVariantsBulkDelete(productId: $productId, variantsIds: $variantsIds) { userErrors { message } }
}`

type UserErrors = { message: string }[]
type VariantNode = { id: string; title: string; price: string; boxItems: { jsonValue: string[] } | null }
type VariantsResult = { product: { hasOnlyDefaultVariant: boolean; variants: { nodes: VariantNode[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } } }
type BundleVariants = { hasOnlyDefaultVariant: boolean; bundles: ExistingBundle[]; strayIds: string[] }

function assertNoUserErrors(userErrors: UserErrors, actionLabel: string): void {
  if (userErrors.length > 0) throw new Error(`${actionLabel} failed: ${userErrors.map((userError) => userError.message).join('; ')}`)
}

function splitIntoChunks<ListEntry>(listEntries: ListEntry[]): ListEntry[][] {
  return Array.from({ length: Math.ceil(listEntries.length / WRITE_CHUNK_SIZE) }, (_, chunkIndex) => listEntries.slice(chunkIndex * WRITE_CHUNK_SIZE, (chunkIndex + 1) * WRITE_CHUNK_SIZE))
}

/** Bundle variants carry their item IDs in `$app.box_items`; any other variant (the original £999 one) is a stray. */
async function readBundleVariants(readParts: { runQuery: RunQuery; boxProductId: string }): Promise<BundleVariants> {
  const variantNodes: VariantNode[] = []
  let pageCursor: string | null = null
  let readResult: VariantsResult
  do {
    readResult = await readParts.runQuery<VariantsResult>(VARIANTS_QUERY, { productId: readParts.boxProductId, after: pageCursor })
    variantNodes.push(...readResult.product.variants.nodes)
    pageCursor = readResult.product.variants.pageInfo.endCursor
  } while (readResult.product.variants.pageInfo.hasNextPage)
  return {
    hasOnlyDefaultVariant: readResult.product.hasOnlyDefaultVariant,
    bundles: variantNodes.filter((variantNode) => variantNode.boxItems).map((variantNode) => ({ variantId: variantNode.id, key: (variantNode.boxItems as { jsonValue: string[] }).jsonValue.join('|'), price: variantNode.price, title: variantNode.title })),
    strayIds: variantNodes.filter((variantNode) => !variantNode.boxItems).map((variantNode) => variantNode.id),
  }
}

function buildCreateInput(combination: BoxCombination) {
  return {
    optionValues: [{ optionName: OPTION_NAME, name: combination.title }],
    price: combination.price,
    requiresComponents: true,
    metafields: [{ namespace: '$app', key: 'box_items', type: 'json', value: JSON.stringify(combination.itemIds) }],
  }
}

/** Creates the missing bundle variants, links their three components and returns key → new variant id. */
async function createBundles(createParts: { runQuery: RunQuery; boxProductId: string; combinations: BoxCombination[]; componentIds: Map<string, string> }): Promise<Record<string, string>> {
  const createdIds: Record<string, string> = {}
  for (const combinationChunk of splitIntoChunks(createParts.combinations)) {
    const createResult = await createParts.runQuery<{ productVariantsBulkCreate: { productVariants: { id: string; title: string }[]; userErrors: UserErrors } }>(CREATE_MUTATION, { productId: createParts.boxProductId, variants: combinationChunk.map(buildCreateInput) })
    assertNoUserErrors(createResult.productVariantsBulkCreate.userErrors, 'Creating box bundles')
    const variantIdByTitle = new Map(createResult.productVariantsBulkCreate.productVariants.map((createdVariant) => [createdVariant.title, createdVariant.id]))
    const linkInput = combinationChunk.map((combination) => ({
      parentProductVariantId: variantIdByTitle.get(combination.title) as string,
      productVariantRelationshipsToCreate: combination.itemIds.map((itemId) => ({ id: createParts.componentIds.get(itemId) as string, quantity: 1 })),
      // Linking components sets the bundle price; FIXED keeps the box price instead of the items' sum (£999 placeholders).
      priceInput: { calculation: 'FIXED', price: combination.price },
    }))
    const linkResult = await createParts.runQuery<{ productVariantRelationshipBulkUpdate: { userErrors: UserErrors } }>(LINK_MUTATION, { input: linkInput })
    assertNoUserErrors(linkResult.productVariantRelationshipBulkUpdate.userErrors, 'Linking box bundle items')
    linkInput.forEach((linkEntry, linkIndex) => { createdIds[combinationChunk[linkIndex].key] = linkEntry.parentProductVariantId })
  }
  return createdIds
}

async function runVariantWrite(writeParts: { runQuery: RunQuery; mutationText: string; variables: Record<string, unknown>; resultKey: string; actionLabel: string }): Promise<void> {
  const writeResult = await writeParts.runQuery<Record<string, { userErrors: UserErrors }>>(writeParts.mutationText, writeParts.variables)
  assertNoUserErrors(writeResult[writeParts.resultKey].userErrors, writeParts.actionLabel)
}

/** Brings the Christmas Box variants in step with the reel items. Returns combination key → bundle variant id. */
export async function syncBoxBundles(syncParts: { runQuery: RunQuery; boxProductId: string; items: BoxItem[]; placeholderVariantIds: string[] }): Promise<Record<string, string>> {
  const { runQuery, boxProductId } = syncParts
  const wanted = listBoxCombinations(syncParts.items)
  if (wanted.length > BUNDLE_VARIANT_LIMIT) throw new Error(`These items make ${wanted.length} boxes; Shopify allows ${BUNDLE_VARIANT_LIMIT} variants per product`)
  const current = await readBundleVariants({ runQuery, boxProductId })
  const syncPlan = planBundleSync({ wanted, existing: current.bundles })
  if (current.hasOnlyDefaultVariant) await runVariantWrite({ runQuery, mutationText: OPTION_MUTATION, variables: { productId: boxProductId }, resultKey: 'productOptionsCreate', actionLabel: 'Adding the Box option' })
  const componentIds = new Map(syncParts.items.map((boxItem) => [boxItem.itemId, boxItem.itemKind === 'shopify' ? boxItem.itemId : syncParts.placeholderVariantIds[boxItem.reelNumber - 1]]))
  const createdIds = await createBundles({ runQuery, boxProductId, combinations: syncPlan.create, componentIds })
  for (const updateChunk of splitIntoChunks(syncPlan.update)) {
    const variants = updateChunk.map((bundleUpdate) => ({ id: bundleUpdate.variantId, price: bundleUpdate.price, optionValues: [{ optionName: OPTION_NAME, name: bundleUpdate.title }] }))
    await runVariantWrite({ runQuery, mutationText: UPDATE_MUTATION, variables: { productId: boxProductId, variants }, resultKey: 'productVariantsBulkUpdate', actionLabel: 'Updating box bundles' })
  }
  // A product must keep one variant, so nothing is removed while no box is possible.
  const removeIds = wanted.length > 0 ? [...syncPlan.remove, ...current.strayIds] : []
  for (const removeChunk of splitIntoChunks(removeIds)) {
    await runVariantWrite({ runQuery, mutationText: DELETE_MUTATION, variables: { productId: boxProductId, variantsIds: removeChunk }, resultKey: 'productVariantsBulkDelete', actionLabel: 'Removing box bundles' })
  }
  const keptIds = Object.fromEntries(current.bundles.filter((bundle) => !syncPlan.remove.includes(bundle.variantId)).map((bundle) => [bundle.key, bundle.variantId]))
  return { ...keptIds, ...createdIds }
}
