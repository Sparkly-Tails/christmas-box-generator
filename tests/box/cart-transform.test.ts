import { describe, it, expect, vi } from 'vitest'
import { ensureCartTransform } from '@/box/cart-transform'
import type { RunQuery } from '@/box/box-types'

function makeRunQuery(answers: { existing: { functionId: string }[]; createErrors?: { message: string }[] }) {
  const queryTexts: string[] = []
  const runQuery = vi.fn(async (queryText: string) => {
    queryTexts.push(queryText)
    if (queryText.includes('cartTransformCreate')) return { cartTransformCreate: { cartTransform: answers.createErrors?.length ? null : { id: 'gid://shopify/CartTransform/1' }, userErrors: answers.createErrors ?? [] } }
    return { cartTransforms: { nodes: answers.existing }, shopifyFunctions: { nodes: [{ id: 'f-1', title: 'christmas-box-transform', apiType: 'cart_transform' }] } }
  }) as unknown as RunQuery
  return { runQuery, queryTexts }
}

describe('ensureCartTransform', () => {
  it('does nothing when a cart transform is already active', async () => {
    const { runQuery, queryTexts } = makeRunQuery({ existing: [{ functionId: 'f-1' }] })
    expect(await ensureCartTransform({ runQuery })).toMatchObject({ isActive: true, problem: '', activeFunctionIds: ['f-1'], functions: ['christmas-box-transform (cart_transform, f-1)'] })
    expect(queryTexts.some((queryText) => queryText.includes('cartTransformCreate'))).toBe(false)
  })

  it('activates the function when none is active', async () => {
    const { runQuery, queryTexts } = makeRunQuery({ existing: [] })
    expect(await ensureCartTransform({ runQuery })).toMatchObject({ isActive: true, problem: '' })
    expect(queryTexts.some((queryText) => queryText.includes('cartTransformCreate(functionHandle: "christmas-box-transform"'))).toBe(true)
  })

  it('reports Shopify refusing the activation instead of hiding it', async () => {
    const { runQuery } = makeRunQuery({ existing: [], createErrors: [{ message: 'Function not found' }] })
    expect(await ensureCartTransform({ runQuery })).toMatchObject({ isActive: false, problem: 'Function not found' })
  })
})
