const test = require('node:test')
const assert = require('node:assert/strict')
const { JSDOM } = require('jsdom')
const { describeChoice, drawReel } = require('../christmas-box/assets/christmas-box-view.js')

test('describeChoice says Kitten for young cats and Puppy for young dogs', () => {
  assert.equal(describeChoice({ petType: 'cats', sizeGroup: 'small', ageGroup: 'young' }), 'Cats · Small · Kitten')
  assert.equal(describeChoice({ petType: 'dogs', sizeGroup: 'regular', ageGroup: 'adult' }), 'Dogs · Regular · Adult')
})

test('drawReel draws an out of stock tile for an empty reel and three copies otherwise', () => {
  const { document } = new JSDOM(`<div data-reel><h3 data-reel-title></h3><div style="height:172px"><div data-reel-strip></div></div></div>
    <template data-tile><div><img data-tile-image><s data-tile-regular></s><span data-tile-box></span></div></template>
    <template data-empty><div>Out of stock</div></template>`).window
  const reelParts = { reelElement: document.querySelector('[data-reel]'), tileTemplate: document.querySelector('[data-tile]'), emptyTemplate: document.querySelector('[data-empty]'), formatPounds: (amount) => '£' + amount.toFixed(2), currentIndex: 0 }
  drawReel({ ...reelParts, reelItems: [] })
  assert.equal(reelParts.reelElement.querySelector('[data-reel-strip]').textContent, 'Out of stock')
  drawReel({ ...reelParts, reelItems: [{ title: 'Mouse', imageUrl: 'm.jpg', regularPrice: 14, boxPrice: 12 }] })
  assert.equal(reelParts.reelElement.querySelectorAll('[data-reel-strip] > div').length, 3)
  // jsdom has no layout (clientHeight 0), so the 172px fallback applies; in a browser it is the window's inner height.
  for (const tileNode of reelParts.reelElement.querySelectorAll('[data-reel-strip] > div')) assert.equal(tileNode.style.height, '172px')
  assert.equal(reelParts.reelElement.querySelector('[data-tile-box]').textContent, '£12.00')
  assert.equal(reelParts.reelElement.querySelector('[data-reel-title]').textContent, 'Mouse')
})
