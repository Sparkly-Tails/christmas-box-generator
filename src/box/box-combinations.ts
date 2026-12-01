import type { BoxItem } from './box-types'

// Shopify's documented variant limit per product (to re-check against the live store in PR 2).
export const BUNDLE_VARIANT_LIMIT = 2048

export type BoxCombination = { key: string; itemIds: string[]; price: string; title: string }
export type ExistingBundle = { variantId: string; key: string; price: string; title: string }
export type BundleUpdate = { variantId: string; price: string; title: string }
export type BundleSyncPlan = { create: BoxCombination[]; update: BundleUpdate[]; remove: string[]; overLimit: boolean }
const DEFAULT_TITLE_SUFFIX = ' - Default Title'
function cleanItemTitle(itemTitle: string): string {
  return itemTitle.endsWith(DEFAULT_TITLE_SUFFIX) ? itemTitle.slice(0, -DEFAULT_TITLE_SUFFIX.length) : itemTitle
}

function shareOneValue(valueLists: string[][]): boolean {
  return valueLists[0].some((candidateValue) => valueLists.every((valueList) => valueList.includes(candidateValue)))
}

/** A shopper can only land on three items together when they share the pet, one age and one size. */
function canShareBox(boxItems: BoxItem[]): boolean {
  const samePet = boxItems.every((boxItem) => boxItem.petType === boxItems[0].petType)
  return samePet && shareOneValue(boxItems.map((boxItem) => boxItem.ageGroups)) && shareOneValue(boxItems.map((boxItem) => boxItem.sizeGroups))
}

function formatPrice(priceAmount: number): string {
  return (Math.round(priceAmount * 100) / 100).toFixed(2)
}

function buildCombination(boxItems: BoxItem[]): BoxCombination {
  return {
    key: boxItems.map((boxItem) => boxItem.itemId).join('|'),
    itemIds: boxItems.map((boxItem) => boxItem.itemId),
    price: formatPrice(boxItems.reduce((priceTotal, boxItem) => priceTotal + boxItem.boxPrice, 0)),
    title: boxItems.map((boxItem) => cleanItemTitle(boxItem.title)).join(' / '),
  }
}

/** Shopify needs a unique option value per variant, so repeated titles get a " (2)", " (3)"... suffix. */
function makeTitlesUnique(combinations: BoxCombination[]): BoxCombination[] {
  const titleCounts = new Map<string, number>()
  return combinations.map((combination) => {
    const seenCount = (titleCounts.get(combination.title) ?? 0) + 1
    titleCounts.set(combination.title, seenCount)
    return seenCount === 1 ? combination : { ...combination, title: `${combination.title} (${seenCount})` }
  })
}

/** Every box a shopper can build: one item per reel, priced at the sum of the box prices. */
export function listBoxCombinations(items: BoxItem[]): BoxCombination[] {
  const reelItems = [1, 2, 3].map((reelNumber) => items.filter((boxItem) => boxItem.reelNumber === reelNumber))
  const combinations = reelItems[0].flatMap((firstItem) =>
    reelItems[1].flatMap((secondItem) => reelItems[2].map((thirdItem) => [firstItem, secondItem, thirdItem])),
  )
  return makeTitlesUnique(combinations.filter(canShareBox).map(buildCombination))
}

function isChanged(existingBundle: ExistingBundle, wantedCombination: BoxCombination): boolean {
  return existingBundle.price !== wantedCombination.price || existingBundle.title !== wantedCombination.title
}

/** Compares the boxes the reels allow with the bundle variants already on the Christmas Box product. */
export function planBundleSync(syncParts: { wanted: BoxCombination[]; existing: ExistingBundle[] }): BundleSyncPlan {
  const wantedByKey = new Map(syncParts.wanted.map((combination) => [combination.key, combination]))
  const existingKeys = new Set(syncParts.existing.map((existingBundle) => existingBundle.key))
  const keptBundles = syncParts.existing.filter((existingBundle) => wantedByKey.has(existingBundle.key))
  return {
    create: syncParts.wanted.filter((combination) => !existingKeys.has(combination.key)),
    update: keptBundles
      .filter((existingBundle) => isChanged(existingBundle, wantedByKey.get(existingBundle.key) as BoxCombination))
      .map((existingBundle) => {
        const wantedCombination = wantedByKey.get(existingBundle.key) as BoxCombination
        return { variantId: existingBundle.variantId, price: wantedCombination.price, title: wantedCombination.title }
      }),
    remove: syncParts.existing.filter((existingBundle) => !wantedByKey.has(existingBundle.key)).map((existingBundle) => existingBundle.variantId),
    overLimit: syncParts.wanted.length > BUNDLE_VARIANT_LIMIT,
  }
}
