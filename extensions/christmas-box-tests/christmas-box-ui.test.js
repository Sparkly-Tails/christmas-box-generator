const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { JSDOM } = require('jsdom')
const logic = require('../christmas-box/assets/christmas-box.js')
const view = require('../christmas-box/assets/christmas-box-view.js')
const { mountChristmasBox } = require('../christmas-box/assets/christmas-box-ui.js')

/** The block's markup with its Liquid resolved: the reel loop repeated three times and the config tag left empty. */
function renderBlockMarkup() {
  const liquidSource = fs.readFileSync(path.join(__dirname, '../christmas-box/blocks/christmas-box.liquid'), 'utf8')
  const blockMarkup = liquidSource.slice(liquidSource.indexOf('<div data-christmas-box'), liquidSource.indexOf('<script src='))
  const reelMatch = blockMarkup.match(/\{%- for reel_number in \(1\.\.3\) -%\}([\s\S]*?)\{%- endfor -%\}/)
  const reels = [1, 2, 3].map((reelNumber) => reelMatch[1].replaceAll('{{ reel_number }}', String(reelNumber))).join('')
  return blockMarkup.replace(reelMatch[0], reels).replace('{{ box_config | json }}', '')
}

function makeItem(overrides) {
  return { itemId: 'gid://shopify/ProductVariant/11', itemKind: 'shopify', title: 'Mouse', imageUrl: 'https://cdn.shopify.com/m.jpg', regularPrice: 14, boxPrice: 12, reelNumber: 1, petType: 'cats', ageGroups: ['young'], sizeGroups: ['small'], productHandle: null, stockCount: null, ...overrides }
}

async function mountWith(items, postedBodies = [], openedCarts = []) {
  const browserWindow = new JSDOM(`<!doctype html><body>${renderBlockMarkup()}</body>`).window
  const rootElement = browserWindow.document.querySelector('[data-christmas-box]')
  await mountChristmasBox({
    rootElement, logic, view,
    configJson: JSON.stringify({ boxVariantId: 'gid://shopify/ProductVariant/500', placeholderVariantIds: [], items }),
    fetchJson: async () => ({ variants: [] }),
    postCart: async (cartBody) => { postedBodies.push(cartBody); return {} },
    openCart: () => openedCarts.push('/cart'),
    onResize: () => {},
    randomNumber: () => 0.5, setTimer: (timerCallback) => timerCallback(), makeId: () => 'box-1',
  })
  return rootElement
}

test('mountChristmasBox shows out of stock for an empty reel', async () => {
  const rootElement = await mountWith([makeItem({ reelNumber: 1 }), makeItem({ itemId: 'b', reelNumber: 2 })])
  const thirdReel = rootElement.querySelector('[data-reel="3"]')
  assert.match(thirdReel.querySelector('[data-reel-strip]').textContent, /Out of stock/)
  assert.equal(rootElement.querySelector('[data-add-cart]').disabled, true)
})

test('a full box shows the summed box price and adds item ids only', async () => {
  const postedBodies = []
  const openedCarts = []
  const items = [makeItem({ itemId: 'a', reelNumber: 1, boxPrice: 12 }), makeItem({ itemId: 'b', reelNumber: 2, boxPrice: 14 }), makeItem({ itemId: 'c', reelNumber: 3, boxPrice: 12 })]
  const rootElement = await mountWith(items, postedBodies, openedCarts)
  assert.equal(rootElement.querySelector('[data-add-cart-label]').textContent, 'Add To Cart — £38.00')
  assert.equal(rootElement.querySelector('[data-reel="2"] [data-reel-title]').textContent, 'Mouse')
  rootElement.querySelector('[data-add-cart]').click()
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(postedBodies[0].items.map((cartItem) => cartItem.properties._box_item ?? cartItem.properties._box_line), ['box', 'a', 'b', 'c'])
  assert.ok(postedBodies[0].items.every((cartItem) => cartItem.properties._box_id === 'box-1'))
  assert.deepEqual(openedCarts, ['/cart'])
})

test('choosing dogs relabels the young age as Puppy and filters the reels', async () => {
  const rootElement = await mountWith([makeItem({ itemId: 'a', reelNumber: 1 })])
  rootElement.querySelector('[data-choice="petType"][data-value="dogs"]').click()
  assert.equal(rootElement.querySelector('[data-young-label]').textContent, 'Puppy')
  assert.equal(rootElement.querySelector('[data-combo-summary]').textContent, 'Dogs · Small · Puppy')
  assert.match(rootElement.querySelector('[data-reel="1"] [data-reel-strip]').textContent, /Out of stock/)
})
