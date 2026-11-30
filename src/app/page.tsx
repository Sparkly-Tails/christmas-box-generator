import { readBoxSetup } from '@/box/box-setup'
import { listBoxItemsAction, deleteBoxItemAction, setUpBoxAction } from '@/box/box-actions'
import { shopifyQuery } from '@/lib/shopify-client'
import type { BoxItem, RunQuery } from '@/box/box-types'

const PET_LABELS = { cats: 'Cats', dogs: 'Dogs' } as const
const REEL_NUMBERS = [1, 2, 3] as const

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
      <td className="py-1">{boxItem.itemKind}</td>
      <td>{boxItem.title}</td>
      <td>{boxItem.ageGroups.join(', ')}</td>
      <td>{boxItem.sizeGroups.join(', ')}</td>
      <td>£{boxItem.regularPrice.toFixed(2)}</td>
      <td>£{boxItem.boxPrice.toFixed(2)}</td>
      <td>{formatStock(boxItem)}</td>
      <td><form action={deleteBoxItemAction.bind(null, boxItem.itemId)}><button type="submit" className="text-red-600 text-xs">Delete</button></form></td>
    </tr>
  )
}

function ReelTable({ boxItems }: { boxItems: BoxItem[] }) {
  return (
    <table className="w-full text-sm mb-4">
      <thead><tr className="text-left text-muted"><th>Kind</th><th>Title</th><th>Ages</th><th>Sizes</th><th>Regular</th><th>Box</th><th>Stock</th><th /></tr></thead>
      <tbody>{boxItems.map((boxItem) => <ItemRow key={boxItem.itemId} boxItem={boxItem} />)}</tbody>
    </table>
  )
}

export default async function HomePage() {
  const boxSetup = await readBoxSetup({ runQuery: shopifyQuery as RunQuery })
  const boxItems = boxSetup ? await listBoxItemsAction() : []
  return (
    <main className="p-8 max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold mb-6">Christmas Box items</h1>
      {!boxSetup && <SetupPanel />}
      {boxSetup && (Object.keys(PET_LABELS) as (keyof typeof PET_LABELS)[]).map((petType) => (
        <section key={petType} className="mb-6">
          <h2 className="text-lg font-semibold mb-2">{PET_LABELS[petType]}</h2>
          {REEL_NUMBERS.map((reelNumber) => (
            <div key={reelNumber}>
              <h3 className="text-sm font-semibold">Reel {reelNumber}</h3>
              <ReelTable boxItems={boxItems.filter((boxItem) => boxItem.petType === petType && boxItem.reelNumber === reelNumber)} />
            </div>
          ))}
        </section>
      ))}
    </main>
  )
}
