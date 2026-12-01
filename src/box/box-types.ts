export type PetType = 'cats' | 'dogs'
export type AgeGroup = 'young' | 'adult'
export type SizeGroup = 'small' | 'regular'
export type ReelNumber = 1 | 2 | 3

/** One reel item. `itemId` is a variant GID (shopify) or a metaobject GID (custom). */
export interface BoxItem {
  itemId: string
  itemKind: 'shopify' | 'custom'
  title: string
  imageUrl: string
  regularPrice: number
  boxPrice: number
  reelNumber: ReelNumber
  petType: PetType
  ageGroups: AgeGroup[]
  sizeGroups: SizeGroup[]
  productHandle: string | null
  /** Set only for custom items; Shopify tracks stock for shopify items. */
  stockCount: number | null
  /** Set only for custom items (grams); Shopify holds the weight of shopify items. */
  weightGrams?: number | null
}

/** Published JSON read by the widget and the cart function. Index `reelNumber - 1` of `placeholderVariantIds` is that reel's placeholder. */
export interface BoxConfig {
  boxVariantId: string
  placeholderVariantIds: string[]
  items: BoxItem[]
  /** Combination key (the three item IDs joined with "|", reel order) → its Christmas Box bundle variant. */
  bundleVariantIds?: Record<string, string>
}

export type RunQuery = <ResultShape>(queryText: string, queryVariables?: Record<string, unknown>) => Promise<ResultShape>
