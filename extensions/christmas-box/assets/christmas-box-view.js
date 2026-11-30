// Drawing helpers for the Christmas Box block: choice buttons, reel strips and tiles. No state, no events.
const SPIN_EASING = 'cubic-bezier(0.16, 1, 0.3, 1)'
// Tailwind utilities carry the cbx: prefix so the store theme's own class names (.grid, .hidden...) never collide.
const ACTIVE_CLASSES = ['cbx:bg-olive', 'cbx:text-ivory']
const INACTIVE_CLASSES = ['cbx:text-ink', 'cbx:hover:text-olive']
const CHOICE_LABELS = { cats: 'Cats', dogs: 'Dogs', small: 'Small', regular: 'Regular', adult: 'Adult' }
const DEFAULT_FEEDBACK = 'Includes 3 hand-picked natural pet gifts'

function readYoungLabel(petType) {
  return petType === 'dogs' ? 'Puppy' : 'Kitten'
}

function describeChoice(boxState) {
  const ageLabel = boxState.ageGroup === 'young' ? readYoungLabel(boxState.petType) : CHOICE_LABELS.adult
  return `${CHOICE_LABELS[boxState.petType]} · ${CHOICE_LABELS[boxState.sizeGroup]} · ${ageLabel}`
}

function paintChoiceButton(choiceButton, boxState) {
  const isActive = boxState[choiceButton.dataset.choice] === choiceButton.dataset.value
  choiceButton.setAttribute('aria-pressed', String(isActive))
  choiceButton.classList.remove(...ACTIVE_CLASSES, ...INACTIVE_CLASSES)
  choiceButton.classList.add(...(isActive ? ACTIVE_CLASSES : INACTIVE_CLASSES))
}

/** The reel window's inner height: every tile is set to it, and the strip moves by it, so they can never drift apart. */
function readFrameHeight(stripElement) {
  return stripElement.parentElement.clientHeight || 172
}

function positionStrip(stripElement, placement) {
  const frameHeight = readFrameHeight(stripElement)
  stripElement.style.transition = placement.durationMs ? `transform ${placement.durationMs}ms ${SPIN_EASING}` : 'none'
  stripElement.style.transform = `translateY(-${placement.frameIndex * frameHeight}px)`
}

/** Shopify names single-variant items "Product - Default Title"; the reels show the product name only. */
function readItemTitle(boxItem) {
  return boxItem.title.replace(/ - Default Title$/, '')
}

function buildTile(tileParts) {
  const tileNode = tileParts.tileTemplate.content.firstElementChild.cloneNode(true)
  const tileImage = tileNode.querySelector('[data-tile-image]')
  tileImage.src = tileParts.boxItem.imageUrl
  tileImage.alt = readItemTitle(tileParts.boxItem)
  tileNode.querySelector('[data-tile-regular]').textContent = tileParts.formatPounds(tileParts.boxItem.regularPrice)
  tileNode.querySelector('[data-tile-box]').textContent = tileParts.formatPounds(tileParts.boxItem.boxPrice)
  return tileNode
}

/** Draws one reel: its items three times over (so spins and nudges have room) or a single "Out of stock" tile. */
function drawReel(reelParts) {
  const stripElement = reelParts.reelElement.querySelector('[data-reel-strip]')
  const titleElement = reelParts.reelElement.querySelector('[data-reel-title]')
  if (reelParts.reelItems.length === 0) {
    stripElement.replaceChildren(reelParts.emptyTemplate.content.firstElementChild.cloneNode(true))
    titleElement.textContent = '—'
    return positionStrip(stripElement, { frameIndex: 0, durationMs: 0 })
  }
  const tiles = [0, 1, 2].flatMap(() => reelParts.reelItems.map((boxItem) => buildTile({ tileTemplate: reelParts.tileTemplate, boxItem, formatPounds: reelParts.formatPounds })))
  const frameHeight = readFrameHeight(stripElement)
  tiles.forEach((tileNode) => { tileNode.style.height = `${frameHeight}px` })
  stripElement.replaceChildren(...tiles)
  titleElement.textContent = readItemTitle(reelParts.reelItems[reelParts.currentIndex])
  positionStrip(stripElement, { frameIndex: reelParts.reelItems.length + reelParts.currentIndex, durationMs: 0 })
}

const christmasBoxView = { readItemTitle, readYoungLabel, describeChoice, paintChoiceButton, positionStrip, drawReel, DEFAULT_FEEDBACK }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = christmasBoxView
} else {
  window.christmasBoxView = christmasBoxView
}
