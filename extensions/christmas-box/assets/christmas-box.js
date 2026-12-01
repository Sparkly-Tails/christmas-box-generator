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

/** The variant a pick is sold as: its own variant, or its reel's placeholder for a custom item (named on the order by Gift). */
function buildPickLine(pickParts) {
  const properties = { _box_id: pickParts.boxId, _box_item: pickParts.pickedItem.itemId }
  if (pickParts.pickedItem.itemKind !== 'custom') return { id: toNumericVariantId(pickParts.pickedItem.itemId), quantity: 1, properties }
  const placeholderVariantId = pickParts.placeholderVariantIds[pickParts.pickedItem.reelNumber - 1]
  return { id: toNumericVariantId(placeholderVariantId), quantity: 1, properties: { ...properties, _custom_item_id: pickParts.pickedItem.itemId, Gift: pickParts.pickedItem.title } }
}

/**
 * One box is four cart lines with the same `_box_id`: the Christmas Box line (bundle SKU and weight) and one line per pick.
 * Only item ids go in; the box discount function prices complete groups from the published config.
 */
function buildCartAddBody(cartParts) {
  const boxLine = { id: toNumericVariantId(cartParts.boxVariantId), quantity: 1, properties: { _box_id: cartParts.boxId, _box_line: 'box' } }
  const pickLines = cartParts.pickedItems.map((pickedItem) => buildPickLine({ pickedItem, boxId: cartParts.boxId, placeholderVariantIds: cartParts.placeholderVariantIds }))
  return { items: [boxLine, ...pickLines] }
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
