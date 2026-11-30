'use client'

import { useState } from 'react'
import ProductSearch, { type ProductSearchTools } from '@/form/components/ProductSearch'
import type { SelectedMember } from '@/form/memberSelection'
import { listShopProductsAction, listVariantsAction, searchBoxProductsAction } from '@/box/box-actions'

// dev's product search, unchanged. A box item is one variant, so choosing a product replaces the earlier choice,
// and a single-variant product resolves to its only variant.
const SEARCH_TOOLS: ProductSearchTools = {
  findProducts: ({ query }) => searchBoxProductsAction(query),
  listProducts: () => listShopProductsAction(),
  findVariants: ({ productId }) => listVariantsAction(productId),
  checkMember: async () => ({ ok: true }),
}

async function resolveVariantId(chosenMember: SelectedMember): Promise<string> {
  if (chosenMember.variantId) return chosenMember.variantId
  const [onlyVariant] = await listVariantsAction(chosenMember.productId)
  return onlyVariant?.variantId ?? ''
}

export default function ProductSearchBox() {
  const [chosenMember, setChosenMember] = useState<SelectedMember | null>(null)
  const [chosenVariantId, setChosenVariantId] = useState('')

  async function chooseMember(pickedMember: SelectedMember) {
    setChosenMember(pickedMember)
    setChosenVariantId(await resolveVariantId(pickedMember))
  }

  return (
    <div className="space-y-2">
      <input type="hidden" name="variantId" value={chosenVariantId} />
      <p className="text-sm">Product: <strong>{chosenMember ? [chosenMember.productTitle, chosenMember.variantTitle].filter(Boolean).join(' — ') : 'none chosen yet'}</strong></p>
      <ProductSearch members={chosenMember ? [chosenMember] : []} currencyCode="GBP" delayMs={300} tools={SEARCH_TOOLS} onAddMember={chooseMember} />
    </div>
  )
}
