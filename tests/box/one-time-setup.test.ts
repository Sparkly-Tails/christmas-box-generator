import { describe, it, expect, vi } from 'vitest'
import { runOneTimeSetup } from '@/box/one-time-setup'
import type { RunQuery } from '@/box/box-types'

describe('runOneTimeSetup', () => {
  it('creates the definitions and activates the cart transform', async () => {
    const queryTexts: string[] = []
    const runQuery = vi.fn(async (queryText: string) => { queryTexts.push(queryText); return { metaobjectDefinitionByType: { id: 'gid://shopify/MetaobjectDefinition/1' } } }) as unknown as RunQuery
    await runOneTimeSetup({ runQuery })
    expect(queryTexts.filter((queryText) => queryText.includes('metaobjectDefinitionCreate'))).toHaveLength(1)
    expect(queryTexts.filter((queryText) => queryText.includes('metafieldDefinitionCreate'))).toHaveLength(2)
    expect(queryTexts.some((queryText) => queryText.includes('metaobjectDefinitionUpdate'))).toBe(true)
    expect(queryTexts.some((queryText) => queryText.includes('cartTransformCreate(functionHandle: "christmas-box-transform"'))).toBe(true)
  })
})
