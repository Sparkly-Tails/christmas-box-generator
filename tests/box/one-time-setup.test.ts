import { describe, it, expect, vi } from 'vitest'
import { runOneTimeSetup } from '@/box/one-time-setup'
import type { RunQuery } from '@/box/box-types'

describe('runOneTimeSetup', () => {
  it('creates the definitions and activates the cart transform', async () => {
    const queryTexts: string[] = []
    const runQuery = vi.fn(async (queryText: string) => { queryTexts.push(queryText); return {} }) as unknown as RunQuery
    await runOneTimeSetup({ runQuery })
    expect(queryTexts.filter((queryText) => queryText.includes('metaobjectDefinitionCreate'))).toHaveLength(1)
    expect(queryTexts.filter((queryText) => queryText.includes('metafieldDefinitionCreate'))).toHaveLength(2)
    expect(queryTexts.at(-1)).toContain('cartTransformCreate(functionHandle: "christmas-box-transform"')
  })
})
