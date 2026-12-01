import { describe, it, expect, vi } from 'vitest'
import { ensureBoxDiscount, raisePlaceholderPrices } from '@/box/box-discount'
import type { RunQuery } from '@/box/box-types'

function makeRunQuery(answers: { discounts: { id: string }[]; functions: { id: string; title: string }[]; createErrors?: { message: string }[] }) {
  const calls: { queryText: string; queryVariables?: Record<string, unknown> }[] = []
  const runQuery = vi.fn(async (queryText: string, queryVariables?: Record<string, unknown>) => {
    calls.push({ queryText, queryVariables })
    if (queryText.includes('discountAutomaticAppCreate')) return { discountAutomaticAppCreate: { userErrors: answers.createErrors ?? [] } }
    return { discountNodes: { nodes: answers.discounts }, shopifyFunctions: { nodes: answers.functions } }
  }) as unknown as RunQuery
  return { runQuery, calls }
}

const discountFunction = { id: 'fn-1', title: 'christmas-box-discount' }

describe('ensureBoxDiscount', () => {
  it('creates nothing when the box discount exists', async () => {
    const { runQuery, calls } = makeRunQuery({ discounts: [{ id: 'gid://shopify/DiscountAutomaticNode/1' }], functions: [discountFunction] })
    expect(await ensureBoxDiscount({ runQuery, nowIso: '2026-12-01T00:00:00Z' })).toEqual({ isActive: true, problem: '' })
    expect(calls.some((call) => call.queryText.includes('discountAutomaticAppCreate'))).toBe(false)
  })

  it('creates the automatic discount with our function, product class, not combining with product discounts', async () => {
    const { runQuery, calls } = makeRunQuery({ discounts: [], functions: [discountFunction] })
    expect(await ensureBoxDiscount({ runQuery, nowIso: '2026-12-01T00:00:00Z' })).toEqual({ isActive: true, problem: '' })
    const created = calls.find((call) => call.queryText.includes('discountAutomaticAppCreate'))?.queryVariables?.automaticAppDiscount
    expect(created).toMatchObject({ title: 'Christmas Box price', functionId: 'fn-1', discountClasses: ['PRODUCT'], combinesWith: { productDiscounts: false } })
  })

  it('reports a missing function or a refusal instead of hiding it', async () => {
    expect(await ensureBoxDiscount({ runQuery: makeRunQuery({ discounts: [], functions: [] }).runQuery, nowIso: 'x' })).toEqual({ isActive: false, problem: 'The christmas-box-discount function is not deployed' })
    const refused = makeRunQuery({ discounts: [], functions: [discountFunction], createErrors: [{ message: 'Not allowed' }] })
    expect(await ensureBoxDiscount({ runQuery: refused.runQuery, nowIso: 'x' })).toEqual({ isActive: false, problem: 'Not allowed' })
  })
})

describe('raisePlaceholderPrices', () => {
  it('sets placeholder variants below 999 to 999.00, grouped by product', async () => {
    const calls: { queryText: string; queryVariables?: Record<string, unknown> }[] = []
    const runQuery = vi.fn(async (queryText: string, queryVariables?: Record<string, unknown>) => {
      calls.push({ queryText, queryVariables })
      if (queryText.includes('productVariantsBulkUpdate')) return { productVariantsBulkUpdate: { userErrors: [] } }
      return { nodes: [{ id: 'v1', price: '0.00', product: { id: 'p1' } }, { id: 'v2', price: '999.00', product: { id: 'p1' } }, { id: 'v3', price: '0.00', product: { id: 'p1' } }] }
    }) as unknown as RunQuery
    await raisePlaceholderPrices({ runQuery, placeholderVariantIds: ['v1', 'v2', 'v3'] })
    const update = calls.find((call) => call.queryText.includes('productVariantsBulkUpdate'))
    expect(update?.queryVariables).toEqual({ productId: 'p1', variants: [{ id: 'v1', price: '999.00' }, { id: 'v3', price: '999.00' }] })
  })
})
