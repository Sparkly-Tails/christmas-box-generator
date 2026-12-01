import { readBoxSetup } from '@/box/box-setup'
import { ensureBoxDiscount, raisePlaceholderPrices, type BoxDiscountStatus } from '@/box/box-discount'
import { listBoxItemsAction, deleteBoxItemAction, setUpBoxAction, rebuildBoxesAction } from '@/box/box-actions'
import { listBoxCombinations, BUNDLE_VARIANT_LIMIT } from '@/box/box-combinations'
import { shopifyQuery } from '@/lib/shopify-client'
import type { BoxItem, RunQuery } from '@/box/box-types'
import Link from 'next/link'
import { AGE_LABELS, PET_LABELS, SIZE_LABELS } from '@/box/labels'


function SetupPanel() {
  return (
    <form action={setUpBoxAction} className="space-y-3 max-w-sm">
      <p className="text-sm text-muted">Create the hidden Christmas Box and Custom gift item products once.</p>
      <label className="block text-sm">Christmas Box SKU<input name="boxSku" required className="block w-full border rounded px-2 py-1" /></label>
      <label className="block text-sm">Weight (grams)<input name="boxWeightGrams" type="number" min="0" required className="block w-full border rounded px-2 py-1" /></label>
      <button type="submit" className="bg-accent hover:bg-accent-hover text-white px-4 py-2 rounded">Create box products</button>
    </form>
  )
}

function formatStock(boxItem: BoxItem) {
  const stockClass = (boxItem.stockCount ?? 0) < 0 ? 'text-red-600 font-semibold' : ''
  return <span className={stockClass}>{boxItem.stockCount ?? 'Shopify'}</span>
}

function ItemRow({ boxItem }: { boxItem: BoxItem }) {
  return (
    <tr className="border-t">
      <td className="py-2">{PET_LABELS[boxItem.petType]}</td>
      <td>{boxItem.reelNumber}</td>
      <td>{boxItem.title}<div className="text-xs text-muted">{boxItem.itemKind === 'custom' ? `Custom · ${boxItem.weightGrams ?? 0} g` : 'Shopify'}</div></td>
      <td>{boxItem.ageGroups.map((ageGroup) => AGE_LABELS[ageGroup]).join(', ')}</td>
      <td>{boxItem.sizeGroups.map((sizeGroup) => SIZE_LABELS[sizeGroup]).join(', ')}</td>
      <td>£{boxItem.regularPrice.toFixed(2)}</td>
      <td>£{boxItem.boxPrice.toFixed(2)}</td>
      <td>{formatStock(boxItem)}</td>
      <td className="whitespace-nowrap text-xs">
        <Link href={`/items/${encodeURIComponent(boxItem.itemId)}`} className="mr-3 underline">Edit</Link>
        <form action={deleteBoxItemAction.bind(null, boxItem.itemId)} className="inline"><button type="submit" className="text-red-600">Delete</button></form>
      </td>
    </tr>
  )
}

/** How many boxes (bundle variants) the in-stock items make, against Shopify's per-product limit. */
function BoxCount({ boxItems }: { boxItems: BoxItem[] }) {
  const sellableItems = boxItems.filter((boxItem) => boxItem.itemKind === 'shopify' || (boxItem.stockCount ?? 0) > 0)
  const boxCount = listBoxCombinations(sellableItems).length
  return (
    <form action={rebuildBoxesAction} className="mb-4 flex items-center gap-3 text-xs text-muted">
      <span className={boxCount > BUNDLE_VARIANT_LIMIT ? 'text-red-600 font-semibold' : ''}>Boxes for sale: {boxCount} of {BUNDLE_VARIANT_LIMIT} allowed</span>
      <button type="submit" className="border px-2 py-1 rounded">Update boxes</button>
    </form>
  )
}

function ItemsTable({ boxItems }: { boxItems: BoxItem[] }) {
  if (boxItems.length === 0) return <p className="text-sm text-muted">No products on the reels yet. Add a Shopify product or a custom product to start.</p>
  const sortedItems = [...boxItems].sort((leftItem, rightItem) => leftItem.petType.localeCompare(rightItem.petType) || leftItem.reelNumber - rightItem.reelNumber)
  return (
    <table className="w-full text-sm">
      <thead><tr className="text-left text-muted"><th>Animal</th><th>Spin</th><th>Product</th><th>Age</th><th>Size</th><th>Regular</th><th>Box</th><th>Stock</th><th /></tr></thead>
      <tbody>{sortedItems.map((boxItem) => <ItemRow key={boxItem.itemId} boxItem={boxItem} />)}</tbody>
    </table>
  )
}

export default async function HomePage() {
  const boxSetup = await readBoxSetup({ runQuery: shopifyQuery as RunQuery })
  const boxItems = boxSetup ? await listBoxItemsAction() : []
  const runQuery = shopifyQuery as RunQuery
  if (boxSetup) await raisePlaceholderPrices({ runQuery, placeholderVariantIds: boxSetup.placeholderVariantIds })
  const boxDiscount: BoxDiscountStatus = boxSetup ? await ensureBoxDiscount({ runQuery, nowIso: new Date().toISOString() }) : { isActive: true, problem: '' }
  return (
    <main className="p-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">Christmas Box products</h1>
        {boxSetup && (
          <div className="flex gap-3 text-sm">
            <Link href="/items/new?kind=shopify" className="bg-accent hover:bg-accent-hover text-white px-4 py-2 rounded">Add Shopify product</Link>
            <Link href="/items/new?kind=custom" className="border px-4 py-2 rounded">Add custom product</Link>
          </div>
        )}
      </div>
      {boxSetup && <p className="mb-2 text-xs text-muted">Box price discount: {boxDiscount.isActive ? 'on' : 'off'}</p>}
      {!boxDiscount.isActive && <p className="mb-4 text-sm text-red-600">The Christmas Box price discount could not be set up, so boxes show full prices in the cart. Shopify said: {boxDiscount.problem}</p>}
      {boxSetup && <BoxCount boxItems={boxItems} />}
      {boxSetup ? <ItemsTable boxItems={boxItems} /> : <SetupPanel />}
    </main>
  )
}
