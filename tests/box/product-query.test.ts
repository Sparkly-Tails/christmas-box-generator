import { describe, it, expect } from 'vitest'
import { buildTitleQuery } from '@/box/product-query'

describe('buildTitleQuery', () => {
  it('turns a pasted full title into title word prefixes, dropping the dash that Shopify reads as "exclude"', () => {
    expect(buildTitleQuery('Natalia Mouse - Eco Cat Toy with Catnip')).toBe('title:Natalia* title:Mouse* title:Eco* title:Cat* title:Toy* title:with* title:Catnip*')
  })

  it('handles a partial word and stray punctuation', () => {
    expect(buildTitleQuery('  nat ')).toBe('title:nat*')
    expect(buildTitleQuery('mouse, (catnip)')).toBe('title:mouse* title:catnip*')
  })

  it('gives an empty query for empty text', () => {
    expect(buildTitleQuery(' - ')).toBe('')
  })
})
