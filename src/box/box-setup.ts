import type { RunQuery } from '@/box/box-types'

export interface BoxSetup {
  boxProductId: string
  boxVariantId: string
  placeholderVariantIds: string[]
}

const READ_SETUP_QUERY = `#graphql
  query BoxSetupRead {
    currentAppInstallation { id boxSetup: metafield(namespace: "$app", key: "box_setup") { jsonValue } }
  }
`
const PRODUCT_SET_MUTATION = `#graphql
  mutation BoxProductCreate($productInput: ProductSetInput!) {
    productSet(input: $productInput, synchronous: true) {
      product { id variants(first: 3) { nodes { id } } }
      userErrors { message }
    }
  }
`
const PUBLICATIONS_QUERY = `#graphql
  query OnlineStorePublication { publications(first: 20) { nodes { id name } } }
`
const PUBLISH_MUTATION = `#graphql
  mutation BoxProductPublish($productId: ID!, $publicationId: ID!) {
    publishablePublish(id: $productId, input: [{ publicationId: $publicationId }]) { userErrors { message } }
  }
`
const SAVE_SETUP_MUTATION = `#graphql
  mutation BoxSetupSave($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) { userErrors { message } }
  }
`

type UserErrors = { message: string }[]
type ProductSetResult = { productSet: { product: { id: string; variants: { nodes: { id: string }[] } }; userErrors: UserErrors } }
type ReadSetupResult = { currentAppInstallation: { id: string; boxSetup: { jsonValue: BoxSetup } | null } }

function assertNoUserErrors(userErrors: UserErrors, actionLabel: string): void {
  if (userErrors.length > 0) throw new Error(`${actionLabel} failed: ${userErrors.map((userError) => userError.message).join('; ')}`)
}

function buildVariantInput(variantParts: { optionName: string; optionValue: string; price: string; sku: string; weightGrams: number }) {
  return {
    optionValues: [{ optionName: variantParts.optionName, name: variantParts.optionValue }],
    price: variantParts.price,
    inventoryItem: { sku: variantParts.sku, tracked: false, measurement: { weight: { value: variantParts.weightGrams, unit: 'GRAMS' } } },
  }
}

export function buildBoxProductInput(boxSku: string, boxWeightGrams: number) {
  return {
    title: 'Christmas Box',
    status: 'ACTIVE',
    productOptions: [{ name: 'Title', values: [{ name: 'Default Title' }] }],
    variants: [buildVariantInput({ optionName: 'Title', optionValue: 'Default Title', price: '999.00', sku: boxSku, weightGrams: boxWeightGrams })],
  }
}

export function buildPlaceholderProductInput() {
  const reelNames = ['Reel 1', 'Reel 2', 'Reel 3']
  return {
    title: 'Custom gift item',
    status: 'ACTIVE',
    productOptions: [{ name: 'Reel', values: reelNames.map((reelName) => ({ name: reelName })) }],
    variants: reelNames.map((reelName) => buildVariantInput({ optionName: 'Reel', optionValue: reelName, price: '999.00', sku: '', weightGrams: 0 })),
  }
}

async function createPublishedProduct(creationParts: { runQuery: RunQuery; productInput: object; publicationId: string }) {
  const createResult = await creationParts.runQuery<ProductSetResult>(PRODUCT_SET_MUTATION, { productInput: creationParts.productInput })
  assertNoUserErrors(createResult.productSet.userErrors, 'Creating a box product')
  const createdProduct = createResult.productSet.product
  const publishResult = await creationParts.runQuery<{ publishablePublish: { userErrors: UserErrors } }>(PUBLISH_MUTATION, { productId: createdProduct.id, publicationId: creationParts.publicationId })
  assertNoUserErrors(publishResult.publishablePublish.userErrors, 'Publishing a box product')
  return { productId: createdProduct.id, variantIds: createdProduct.variants.nodes.map((variantNode) => variantNode.id) }
}

async function findOnlineStorePublicationId(runQuery: RunQuery): Promise<string> {
  const publicationsResult = await runQuery<{ publications: { nodes: { id: string; name: string }[] } }>(PUBLICATIONS_QUERY)
  const onlineStore = publicationsResult.publications.nodes.find((publication) => publication.name === 'Online Store')
  if (!onlineStore) throw new Error('The Online Store sales channel was not found')
  return onlineStore.id
}

export async function readBoxSetup(setupParts: { runQuery: RunQuery }): Promise<BoxSetup | null> {
  const readResult = await setupParts.runQuery<ReadSetupResult>(READ_SETUP_QUERY)
  return readResult.currentAppInstallation.boxSetup?.jsonValue ?? null
}

export async function ensureBoxProducts(setupParts: { runQuery: RunQuery; boxSku: string; boxWeightGrams: number }): Promise<BoxSetup> {
  const readResult = await setupParts.runQuery<ReadSetupResult>(READ_SETUP_QUERY)
  const existingSetup = readResult.currentAppInstallation.boxSetup?.jsonValue
  if (existingSetup) return existingSetup
  const publicationId = await findOnlineStorePublicationId(setupParts.runQuery)
  const boxProduct = await createPublishedProduct({ runQuery: setupParts.runQuery, productInput: buildBoxProductInput(setupParts.boxSku, setupParts.boxWeightGrams), publicationId })
  const placeholderProduct = await createPublishedProduct({ runQuery: setupParts.runQuery, productInput: buildPlaceholderProductInput(), publicationId })
  const boxSetup = { boxProductId: boxProduct.productId, boxVariantId: boxProduct.variantIds[0], placeholderVariantIds: placeholderProduct.variantIds }
  const saveResult = await setupParts.runQuery<{ metafieldsSet: { userErrors: UserErrors } }>(SAVE_SETUP_MUTATION, {
    metafields: [{ ownerId: readResult.currentAppInstallation.id, namespace: '$app', key: 'box_setup', type: 'json', value: JSON.stringify(boxSetup) }],
  })
  assertNoUserErrors(saveResult.metafieldsSet.userErrors, 'Saving the box setup')
  return boxSetup
}
