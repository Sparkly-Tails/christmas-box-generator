'use client'

import { useState } from 'react'
import { searchProductsAction } from '@/actions/productSearchAction'
import { listVariantsAction } from '@/box/box-actions'
import type { ProductSearchResult, ProductVariantOption } from '@/lib/products'

/** Search the shop's products, then pick one variant; the chosen variant ID goes in the hidden `variantId` field. */
export default function ProductSearchBox({ initialLabel }: { initialLabel: string }) {
  const [searchResults, setSearchResults] = useState<ProductSearchResult[]>([])
  const [variantOptions, setVariantOptions] = useState<ProductVariantOption[]>([])
  const [chosenVariant, setChosenVariant] = useState({ variantId: '', label: initialLabel })

  async function chooseProduct(product: ProductSearchResult) {
    const productVariants = await listVariantsAction(product.id)
    setSearchResults([])
    setVariantOptions(productVariants.length > 1 ? productVariants : [])
    setChosenVariant({ variantId: productVariants[0]?.variantId ?? '', label: `${product.title} — ${productVariants[0]?.title ?? ''}` })
  }

  return (
    <div className="space-y-2">
      <input type="hidden" name="variantId" value={chosenVariant.variantId} />
      <p className="text-sm">Product: <strong>{chosenVariant.label || 'none chosen yet'}</strong></p>
      <input type="search" placeholder="Search Shopify products" className="block w-full border rounded px-2 py-1"
        onChange={async (changeEvent) => setSearchResults(await searchProductsAction(changeEvent.target.value))} />
      <ul className="border rounded divide-y empty:hidden">
        {searchResults.map((product) => (
          <li key={product.id}><button type="button" className="w-full text-left px-2 py-1 hover:bg-line" onClick={() => chooseProduct(product)}>{product.title}</button></li>
        ))}
      </ul>
      {variantOptions.length > 0 && (
        <select className="border rounded px-2 py-1" onChange={(changeEvent) => setChosenVariant({ variantId: changeEvent.target.value, label: changeEvent.target.selectedOptions[0].text })}>
          {variantOptions.map((variant) => <option key={variant.variantId} value={variant.variantId}>{variant.title} (£{variant.price.toFixed(2)})</option>)}
        </select>
      )}
    </div>
  )
}
