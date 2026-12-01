// Wires the Christmas Box block (blocks/christmas-box.liquid) to the pure logic in christmas-box.js.
// Everything outside the block (fetch, timers, random numbers, ids, the logic) is passed in to mountChristmasBox.
function mountChristmasBox(mountParts) {
  const { rootElement, logic, view } = mountParts
  const { readItemTitle, readYoungLabel, describeChoice, paintChoiceButton, positionStrip, drawReel, DEFAULT_FEEDBACK } = view
  const boxConfig = JSON.parse(mountParts.configJson || 'null') || { boxVariantId: '', items: [] }
  const boxState = { petType: 'cats', sizeGroup: 'small', ageGroup: 'young', indexes: [0, 0, 0], items: boxConfig.items, soldOutIds: [], isBusy: false }
  const reelElements = [...rootElement.querySelectorAll('[data-reel]')]
  const templates = { tileTemplate: rootElement.querySelector('[data-tile-template]'), emptyTemplate: rootElement.querySelector('[data-empty-template]') }
  const addCartButton = rootElement.querySelector('[data-add-cart]')
  const feedbackElement = rootElement.querySelector('[data-cart-feedback]')

  const listReelItems = (reelNumber) => logic.filterReelItems({ items: boxState.items, petType: boxState.petType, ageGroup: boxState.ageGroup, sizeGroup: boxState.sizeGroup, reelNumber, soldOutIds: boxState.soldOutIds })
  const pickedItems = () => reelElements.map((reelElement, reelIndex) => listReelItems(reelIndex + 1)[boxState.indexes[reelIndex]]).filter(Boolean)

  function paintTotals() {
    const picks = pickedItems()
    const isComplete = picks.length === reelElements.length
    addCartButton.disabled = !isComplete
    // The bundle total is always shown; the button stays disabled until all three reels have a product.
    rootElement.querySelector('[data-add-cart-label]').textContent = `Add To Cart — ${logic.formatPounds(logic.sumBoxPrices(picks))}`
  }

  function paintAll() {
    rootElement.querySelectorAll('[data-choice]').forEach((choiceButton) => paintChoiceButton(choiceButton, boxState))
    rootElement.querySelector('[data-young-label]').textContent = readYoungLabel(boxState.petType)
    rootElement.querySelector('[data-combo-summary]').textContent = describeChoice(boxState)
    reelElements.forEach((reelElement, reelIndex) => drawReel({ reelElement, reelItems: listReelItems(reelIndex + 1), currentIndex: boxState.indexes[reelIndex], ...templates, formatPounds: logic.formatPounds }))
    paintTotals()
  }

  function moveReel(reelIndex, moveParts) {
    const reelItems = listReelItems(reelIndex + 1)
    if (reelItems.length === 0) return
    const stripElement = reelElements[reelIndex].querySelector('[data-reel-strip]')
    positionStrip(stripElement, { frameIndex: moveParts.animateToFrame(reelItems.length), durationMs: moveParts.durationMs })
    boxState.indexes[reelIndex] = moveParts.nextIndex
    mountParts.setTimer(() => {
      positionStrip(stripElement, { frameIndex: reelItems.length + moveParts.nextIndex, durationMs: 0 })
      reelElements[reelIndex].querySelector('[data-reel-title]').textContent = readItemTitle(reelItems[moveParts.nextIndex])
      paintTotals()
    }, moveParts.durationMs + 20)
  }

  function nudgeReel(reelIndex, direction) {
    const itemCount = listReelItems(reelIndex + 1).length
    const currentIndex = boxState.indexes[reelIndex]
    const nextIndex = logic.stepIndex({ itemCount, currentIndex, direction })
    moveReel(reelIndex, { nextIndex, durationMs: 240, animateToFrame: (reelLength) => reelLength + currentIndex + direction })
  }

  function spinReels() {
    if (boxState.isBusy) return
    boxState.isBusy = true
    feedbackElement.textContent = 'Spinning your custom gift box...'
    reelElements.forEach((reelElement, reelIndex) => {
      const itemCount = listReelItems(reelIndex + 1).length
      const nextIndex = logic.pickRandomIndex({ itemCount, currentIndex: boxState.indexes[reelIndex], randomNumber: mountParts.randomNumber() })
      moveReel(reelIndex, { nextIndex, durationMs: 550 + reelIndex * 180, animateToFrame: (reelLength) => reelLength * 2 + nextIndex })
    })
    mountParts.setTimer(() => { boxState.isBusy = false; feedbackElement.textContent = DEFAULT_FEEDBACK }, 1000)
  }

  async function addBoxToCart() {
    const picks = pickedItems()
    const cartBody = logic.buildCartAddBody({ boxVariantId: boxConfig.boxVariantId, placeholderVariantIds: boxConfig.placeholderVariantIds || [], pickedItems: picks, boxId: mountParts.makeId() })
    try {
      await mountParts.postCart(cartBody)
      feedbackElement.textContent = `Added ${describeChoice(boxState)} Box (${picks.map(readItemTitle).join(', ')})!`
      // Store themes don't refresh their cart icon for adds made by other scripts, so show the cart itself.
      mountParts.openCart()
    } catch {
      feedbackElement.textContent = 'Sorry, the box could not be added. Please try again.'
    }
  }

  function chooseOption(choiceButton) {
    boxState[choiceButton.dataset.choice] = choiceButton.dataset.value
    boxState.indexes = [0, 0, 0]
    feedbackElement.textContent = DEFAULT_FEEDBACK
    paintAll()
  }

  rootElement.querySelectorAll('[data-choice]').forEach((choiceButton) => choiceButton.addEventListener('click', () => chooseOption(choiceButton)))
  rootElement.querySelector('[data-generate]').addEventListener('click', spinReels)
  reelElements.forEach((reelElement, reelIndex) => reelElement.querySelectorAll('[data-nudge]').forEach((nudgeButton) => nudgeButton.addEventListener('click', () => nudgeReel(reelIndex, Number(nudgeButton.dataset.nudge)))))
  addCartButton.addEventListener('click', addBoxToCart)
  // The reel window is shorter on mobile: redraw so tile heights follow it when the viewport changes.
  mountParts.onResize(paintAll)
  paintAll()

  // Live stock and regular prices for Shopify items, then repaint; a failed lookup keeps the published values.
  const productHandles = [...new Set(boxState.items.map((boxItem) => boxItem.productHandle).filter(Boolean))]
  return Promise.all(productHandles.map((productHandle) => mountParts.fetchJson(`/products/${productHandle}.js`).catch(() => null))).then((productJsonList) => {
    const liveVariants = logic.readLiveVariants(productJsonList.filter(Boolean))
    boxState.soldOutIds = liveVariants.soldOutIds
    boxState.items = logic.applyLivePrices({ items: boxState.items, regularPrices: liveVariants.regularPrices })
    paintAll()
  })
}

function mountEveryBox(browserParts) {
  browserParts.documentElement.querySelectorAll('[data-christmas-box]').forEach((rootElement) => mountChristmasBox({
    rootElement,
    logic: browserParts.logic,
    view: browserParts.view,
    configJson: rootElement.querySelector('[data-christmas-box-config]').textContent,
    fetchJson: (requestUrl) => browserParts.fetchFunction(requestUrl).then((fetchResponse) => fetchResponse.json()),
    postCart: (cartBody) => browserParts.fetchFunction('/cart/add.js', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cartBody) }).then((fetchResponse) => (fetchResponse.ok ? fetchResponse.json() : Promise.reject(new Error(String(fetchResponse.status))))),
    openCart: browserParts.openCart,
    onResize: browserParts.onResize,
    randomNumber: browserParts.randomNumber,
    setTimer: browserParts.setTimer,
    makeId: browserParts.makeId,
  }))
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { mountChristmasBox }
} else {
  mountEveryBox({ documentElement: document, logic: window.christmasBoxLogic, view: window.christmasBoxView, fetchFunction: window.fetch.bind(window), randomNumber: Math.random, setTimer: window.setTimeout.bind(window), makeId: () => crypto.randomUUID(), openCart: () => window.location.assign('/cart'), onResize: (resizeCallback) => window.addEventListener('resize', resizeCallback) })
}
