import { describe, it, expect, vi } from 'vitest'
import { publishBoxConfig } from '@/box/publish-box-config'
import type { RunQuery } from '@/box/box-types'

type MetafieldInput = { ownerId: string; namespace: string; key: string; type: string; value: string }

describe('publishBoxConfig', () => {
  it('writes the config to the box product and the app installation', async () => {
    const writtenBatches: MetafieldInput[][] = []
    const runQuery = vi.fn(async (queryText: string, queryVariables?: Record<string, unknown>) => {
      if (queryText.includes('metafieldsSet')) {
        writtenBatches.push(queryVariables?.metafields as MetafieldInput[])
        return { metafieldsSet: { userErrors: [] } }
      }
      return {
        product: { boxAssignments: { jsonValue: [] } },
        currentAppInstallation: { id: 'gid://shopify/AppInstallation/42' },
        shop: { id: 'gid://shopify/Shop/7' },
      }
    })

    await publishBoxConfig({
      boxProductId: 'gid://shopify/Product/500',
      boxVariantId: 'gid://shopify/ProductVariant/500',
      placeholderVariantIds: ['gid://shopify/ProductVariant/901', 'gid://shopify/ProductVariant/902', 'gid://shopify/ProductVariant/903'],
      runQuery: runQuery as unknown as RunQuery,
      listCustomItems: async () => [],
      syncBundles: async () => ({ 'a|b|c': 'gid://shopify/ProductVariant/700' }),
    })

    expect(writtenBatches).toHaveLength(1)
    const ownerIds = writtenBatches[0].map((metafield) => metafield.ownerId)
    expect(ownerIds).toEqual(['gid://shopify/Product/500', 'gid://shopify/AppInstallation/42', 'gid://shopify/Shop/7'])
    for (const metafield of writtenBatches[0]) {
      expect(metafield).toMatchObject({ namespace: '$app', key: 'box_config', type: 'json' })
    }
    expect(writtenBatches[0][0].value).toBe(writtenBatches[0][1].value)
    expect(JSON.parse(writtenBatches[0][0].value).bundleVariantIds).toEqual({ 'a|b|c': 'gid://shopify/ProductVariant/700' })
  })
})
