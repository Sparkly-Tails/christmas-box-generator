import { readBoxAssignments, writeBoxAssignments } from '@/box/box-items'
import { saveCustomItem } from '@/box/custom-items'
import type { AgeGroup, BoxItem, PetType, ReelNumber, RunQuery, SizeGroup } from '@/box/box-types'

const VARIANT_QUERY = `#graphql
  query BoxVariantDetails($variantId: ID!) {
    productVariant(id: $variantId) { displayName price image { url } product { handle featuredImage { url } } }
  }
`

type VariantDetails = { displayName: string; price: string; image: { url: string } | null; product: { handle: string; featuredImage: { url: string } | null } }

export type ItemValues = { reelNumber: ReelNumber; petType: PetType; ageGroups: AgeGroup[]; sizeGroups: SizeGroup[]; boxPrice: number }

async function readVariantDetails(runQuery: RunQuery, variantId: string): Promise<VariantDetails> {
  const variantResult = await runQuery<{ productVariant: VariantDetails | null }>(VARIANT_QUERY, { variantId })
  if (!variantResult.productVariant) throw new Error('That Shopify product no longer exists')
  return variantResult.productVariant
}

/** Adds the Shopify variant to the reels, or replaces its earlier entry, with fresh title, image and price from Shopify. */
export async function saveShopifyItem(saveParts: { runQuery: RunQuery; boxProductId: string; variantId: string; itemValues: ItemValues }): Promise<void> {
  const variantDetails = await readVariantDetails(saveParts.runQuery, saveParts.variantId)
  const shopifyItem: BoxItem = {
    itemId: saveParts.variantId,
    itemKind: 'shopify',
    title: variantDetails.displayName,
    imageUrl: variantDetails.image?.url ?? variantDetails.product.featuredImage?.url ?? '',
    regularPrice: Number(variantDetails.price),
    productHandle: variantDetails.product.handle,
    stockCount: null,
    ...saveParts.itemValues,
  }
  const currentItems = await readBoxAssignments(saveParts)
  const otherItems = currentItems.filter((currentItem) => currentItem.itemId !== saveParts.variantId)
  await writeBoxAssignments({ runQuery: saveParts.runQuery, boxProductId: saveParts.boxProductId, shopifyItems: [...otherItems, shopifyItem] })
}

const CUSTOM_DETAILS_QUERY = `#graphql
  query CustomBoxItemDetails($itemId: ID!) { metaobject(id: $itemId) { handle imageField: field(key: "image") { value } } }
`

type CustomValues = ItemValues & { title: string; regularPrice: number; stockCount: number; weightGrams: number }

export function buildCustomHandle(title: string, nowMs: number): string {
  const titleSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${titleSlug || 'item'}-${nowMs}`
}

async function readCustomDetails(runQuery: RunQuery, itemId: string): Promise<{ handle: string; imageFileId: string } | null> {
  if (!itemId) return null
  const detailsResult = await runQuery<{ metaobject: { handle: string; imageField: { value: string } | null } | null }>(CUSTOM_DETAILS_QUERY, { itemId })
  return detailsResult.metaobject && { handle: detailsResult.metaobject.handle, imageFileId: detailsResult.metaobject.imageField?.value ?? '' }
}

/** Creates a custom item, or updates it when `itemId` is set; a new image replaces the old one, otherwise the old one stays. */
export async function saveCustomBoxItem(saveParts: { runQuery: RunQuery; itemId: string; newImageFileId: string; nowMs: number; customValues: CustomValues }): Promise<void> {
  const existingDetails = await readCustomDetails(saveParts.runQuery, saveParts.itemId)
  const imageFileId = saveParts.newImageFileId || existingDetails?.imageFileId || ''
  if (!imageFileId) throw new Error('Add an image for the custom product')
  await saveCustomItem({
    runQuery: saveParts.runQuery,
    customItem: { ...saveParts.customValues, handle: existingDetails?.handle ?? buildCustomHandle(saveParts.customValues.title, saveParts.nowMs), imageFileId },
  })
}
