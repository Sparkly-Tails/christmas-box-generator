const test = require('node:test')
const assert = require('node:assert/strict')
const {
  filterReelItems, sumBoxPrices, pickRandomIndex, stepIndex, buildCartAddBody, readLiveVariants, applyLivePrices, formatPounds,
} = require('../christmas-box/assets/christmas-box.js')

function makeItem(overrides) {
  return {
    itemId: 'gid://shopify/ProductVariant/11', itemKind: 'shopify', title: 'Mouse', imageUrl: '', regularPrice: 14, boxPrice: 12,
    reelNumber: 1, petType: 'cats', ageGroups: ['young'], sizeGroups: ['small'], productHandle: 'mouse', stockCount: null, ...overrides,
  }
}
const choice = { petType: 'cats', ageGroup: 'young', sizeGroup: 'small', reelNumber: 1, soldOutIds: [] }

test('filterReelItems keeps only matching pet age size and reel', () => {
  const items = [
    makeItem({ itemId: 'match' }),
    makeItem({ itemId: 'dog', petType: 'dogs' }),
    makeItem({ itemId: 'adult', ageGroups: ['adult'] }),
    makeItem({ itemId: 'regular', sizeGroups: ['regular'] }),
    makeItem({ itemId: 'reel2', reelNumber: 2 }),
    makeItem({ itemId: 'both-ages', ageGroups: ['young', 'adult'] }),
  ]
  const kept = filterReelItems({ items, ...choice }).map((item) => item.itemId)
  assert.deepEqual(kept, ['match', 'both-ages'])
})

test('filterReelItems drops sold out shopify items', () => {
  const items = [makeItem({ itemId: 'gid://shopify/ProductVariant/11' }), makeItem({ itemId: 'gid://shopify/ProductVariant/12' })]
  const kept = filterReelItems({ items, ...choice, soldOutIds: ['gid://shopify/ProductVariant/11'] })
  assert.deepEqual(kept.map((item) => item.itemId), ['gid://shopify/ProductVariant/12'])
})

test('filterReelItems returns empty for a reel with no match', () => {
  assert.deepEqual(filterReelItems({ items: [makeItem({ petType: 'dogs' })], ...choice }), [])
})

test('sumBoxPrices adds box prices not regular prices', () => {
  const picked = [makeItem({ boxPrice: 12 }), makeItem({ boxPrice: 14 }), makeItem({ boxPrice: 12 })]
  assert.equal(sumBoxPrices(picked), 38)
})

test('readLiveVariants converts pence to pounds', () => {
  const liveVariants = readLiveVariants([{ variants: [{ id: 11, price: 1500, available: true }, { id: 12, price: 900, available: false }] }])
  assert.equal(liveVariants.regularPrices['gid://shopify/ProductVariant/11'], 15)
  assert.deepEqual(liveVariants.soldOutIds, ['gid://shopify/ProductVariant/12'])
})

test('applyLivePrices updates shopify regular price only', () => {
  const items = [makeItem({ regularPrice: 14 }), makeItem({ itemId: 'gid://shopify/Metaobject/7', itemKind: 'custom', regularPrice: 9 })]
  const updated = applyLivePrices({ items, regularPrices: { 'gid://shopify/ProductVariant/11': 15, 'gid://shopify/Metaobject/7': 99 } })
  assert.equal(updated[0].regularPrice, 15)
  assert.equal(updated[0].boxPrice, 12)
  assert.equal(updated[1].regularPrice, 9)
})

test('pickRandomIndex never repeats current index', () => {
  for (const randomNumber of [0, 0.25, 0.5, 0.99]) {
    assert.notEqual(pickRandomIndex({ itemCount: 3, currentIndex: 1, randomNumber }), 1)
  }
  assert.equal(pickRandomIndex({ itemCount: 1, currentIndex: 0, randomNumber: 0.7 }), 0)
})

test('stepIndex wraps from last to first', () => {
  assert.equal(stepIndex({ itemCount: 3, currentIndex: 2, direction: 1 }), 0)
  assert.equal(stepIndex({ itemCount: 3, currentIndex: 0, direction: -1 }), 2)
})

test('buildCartAddBody adds the one bundle variant for the three picks', () => {
  const pickedItems = [{ itemId: 'gid://shopify/ProductVariant/11' }, { itemId: 'gid://shopify/ProductVariant/12' }, { itemId: 'gid://shopify/Metaobject/7' }]
  const bundleVariantIds = { 'gid://shopify/ProductVariant/11|gid://shopify/ProductVariant/12|gid://shopify/Metaobject/7': 'gid://shopify/ProductVariant/700' }
  assert.deepEqual(buildCartAddBody({ bundleVariantIds, pickedItems }), { items: [{ id: 700, quantity: 1 }] })
})

test('buildCartAddBody refuses a box the admin has not created', () => {
  assert.throws(() => buildCartAddBody({ bundleVariantIds: {}, pickedItems: [{ itemId: 'a' }] }), /not on sale/)
})

test('formatPounds shows two decimals', () => {
  assert.equal(formatPounds(12), '£12.00')
})
