import type { BoxConfig, BoxItem } from '@/box/box-types'

export function buildBoxConfig(configParts: {
  shopifyItems: BoxItem[]
  customItems: BoxItem[]
  boxVariantId: string
  placeholderVariantIds: string[]
}): BoxConfig {
  return {
    boxVariantId: configParts.boxVariantId,
    placeholderVariantIds: configParts.placeholderVariantIds,
    items: [...configParts.shopifyItems, ...configParts.customItems.filter((customItem: BoxItem) => (customItem.stockCount ?? 0) > 0)],
  }
}
