import { describe, it, expect, vi } from 'vitest'
import { ensureBoxProducts } from '@/box/box-setup'
import type { RunQuery } from '@/box/box-types'

const storedSetup = {
  boxProductId: 'gid://shopify/Product/500',
  boxVariantId: 'gid://shopify/ProductVariant/500',
  placeholderVariantIds: ['gid://shopify/ProductVariant/901', 'gid://shopify/ProductVariant/902', 'gid://shopify/ProductVariant/903'],
}

type RecordedCall = { queryText: string; queryVariables: Record<string, unknown> }

function makeRunQuery(existingSetup: typeof storedSetup | null) {
  const recordedCalls: RecordedCall[] = []
  let createdCount = 0
  const runQuery = vi.fn(async (queryText: string, queryVariables: Record<string, unknown> = {}) => {
    recordedCalls.push({ queryText, queryVariables })
    if (queryText.includes('BoxSetupRead')) return { currentAppInstallation: { id: 'gid://shopify/AppInstallation/42', boxSetup: existingSetup && { jsonValue: existingSetup } } }
    if (queryText.includes('productSet')) {
      createdCount += 1
      const variantIds = createdCount === 1 ? ['gid://shopify/ProductVariant/500'] : storedSetup.placeholderVariantIds
      return { productSet: { product: { id: `gid://shopify/Product/${499 + createdCount}`, variants: { nodes: variantIds.map((variantId) => ({ id: variantId })) } }, userErrors: [] } }
    }
    if (queryText.includes('OnlineStorePublication')) return { publications: { nodes: [{ id: 'gid://shopify/Publication/1', name: 'Online Store' }] } }
    return { publishablePublish: { userErrors: [] }, metafieldsSet: { userErrors: [] } }
  })
  return { runQuery: runQuery as unknown as RunQuery, recordedCalls }
}

describe('ensureBoxProducts', () => {
  it('creates nothing when setup exists', async () => {
    const { runQuery, recordedCalls } = makeRunQuery(storedSetup)
    const boxSetup = await ensureBoxProducts({ runQuery, boxSku: 'XMAS-BOX', boxWeightGrams: 900 })
    expect(boxSetup).toEqual(storedSetup)
    expect(recordedCalls.some((call) => call.queryText.includes('productSet'))).toBe(false)
  })

  it('creates both products untracked', async () => {
    const { runQuery, recordedCalls } = makeRunQuery(null)
    await ensureBoxProducts({ runQuery, boxSku: 'XMAS-BOX', boxWeightGrams: 900 })
    const productInputs = recordedCalls.filter((call) => call.queryText.includes('productSet')).map((call) => call.queryVariables.productInput as { variants: { inventoryItem: { sku?: string; tracked: boolean } }[] })
    expect(productInputs).toHaveLength(2)
    expect(productInputs[0].variants[0].inventoryItem).toMatchObject({ sku: 'XMAS-BOX', tracked: false })
    expect(productInputs[1].variants).toHaveLength(3)
    expect(productInputs[1].variants.every((variant) => variant.inventoryItem.tracked === false)).toBe(true)
  })

  it('stores the ids', async () => {
    const { runQuery, recordedCalls } = makeRunQuery(null)
    const boxSetup = await ensureBoxProducts({ runQuery, boxSku: 'XMAS-BOX', boxWeightGrams: 900 })
    const metafieldCalls = recordedCalls.filter((call) => call.queryText.includes('metafieldsSet'))
    expect(metafieldCalls).toHaveLength(1)
    const [metafield] = metafieldCalls[0].queryVariables.metafields as { key: string; value: string }[]
    expect(metafield.key).toBe('box_setup')
    expect(JSON.parse(metafield.value).placeholderVariantIds).toHaveLength(3)
    expect(boxSetup.boxVariantId).toBe('gid://shopify/ProductVariant/500')
  })
})
