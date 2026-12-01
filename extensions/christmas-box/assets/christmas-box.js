// Pure widget logic for the Christmas Box block. No DOM access here; christmas-box-ui.js wires the page.
const VARIANT_GID_PREFIX = 'gid://shopify/ProductVariant/'

function matchesChoice(boxItem, reelChoice) {
  return boxItem.petType === reelChoice.petType
    && boxItem.reelNumber === reelChoice.reelNumber
    && boxItem.ageGroups.includes(reelChoice.ageGroup)
    && boxItem.sizeGroups.includes(reelChoice.sizeGroup)
    && !reelChoice.soldOutIds.includes(boxItem.itemId)
}

function filterReelItems(reelChoice) {
  return reelChoice.items.filter((boxItem) => matchesChoice(boxItem, reelChoice))
}

function sumBoxPrices(pickedItems) {
  return pickedItems.reduce((runningTotal, pickedItem) => runningTotal + pickedItem.boxPrice, 0)
}

function pickRandomIndex(spinState) {
  if (spinState.itemCount <= 1) return 0
  const stepCount = 1 + Math.floor(spinState.randomNumber * (spinState.itemCount - 1))
  return (spinState.currentIndex + stepCount) % spinState.itemCount
}

function stepIndex(stepState) {
  return (stepState.currentIndex + stepState.direction + stepState.itemCount) % stepState.itemCount
}

function toNumericVariantId(variantGid) {
  return Number(variantGid.replace(VARIANT_GID_PREFIX, ''))
}

/**
 * A box is one cart line: the Christmas Box bundle variant for the three picks (key = their item ids in reel order).
 * Shopify prices it and deducts its items' stock. Throws when the admin has not created that box yet.
 */
function buildCartAddBody(cartParts) {
  const comboKey = cartParts.pickedItems.map((pickedItem) => pickedItem.itemId).join('|')
  const bundleVariantId = (cartParts.bundleVariantIds || {})[comboKey]
  if (!bundleVariantId) throw new Error('This box is not on sale yet')
  return { items: [{ id: toNumericVariantId(bundleVariantId), quantity: 1 }] }
}

function readLiveVariants(productJsonList) {
  const liveVariants = productJsonList.flatMap((productJson) => productJson.variants)
  return {
    soldOutIds: liveVariants.filter((liveVariant) => !liveVariant.available).map((liveVariant) => VARIANT_GID_PREFIX + liveVariant.id),
    regularPrices: Object.fromEntries(liveVariants.map((liveVariant) => [VARIANT_GID_PREFIX + liveVariant.id, liveVariant.price / 100])),
  }
}

function applyLivePrices(priceParts) {
  return priceParts.items.map((boxItem) => {
    const livePrice = priceParts.regularPrices[boxItem.itemId]
    const usesLivePrice = boxItem.itemKind === 'shopify' && livePrice !== undefined
    return usesLivePrice ? { ...boxItem, regularPrice: livePrice } : boxItem
  })
}

function formatPounds(amount) {
  return '£' + amount.toFixed(2)
}

const christmasBoxLogic = {
  filterReelItems, sumBoxPrices, pickRandomIndex, stepIndex, buildCartAddBody, readLiveVariants, applyLivePrices, formatPounds,
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = christmasBoxLogic
} else {
  window.christmasBoxLogic = christmasBoxLogic
}
