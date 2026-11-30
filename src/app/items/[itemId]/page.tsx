import { listBoxItemsAction } from '@/box/box-actions'
import BoxItemForm from '@/box/components/BoxItemForm'

export default async function BoxItemPage({ params, searchParams }: { params: Promise<{ itemId: string }>; searchParams: Promise<{ kind?: string }> }) {
  const { itemId } = await params
  const { kind } = await searchParams
  const decodedItemId = decodeURIComponent(itemId)
  const boxItem = decodedItemId === 'new' ? null : (await listBoxItemsAction()).find((listedItem) => listedItem.itemId === decodedItemId) ?? null
  const itemKind = boxItem?.itemKind ?? (kind === 'custom' ? 'custom' : 'shopify')
  const pageTitle = `${boxItem ? 'Edit' : 'Add'} ${itemKind === 'custom' ? 'custom product' : 'Shopify product'}`
  return (
    <main className="p-8 max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold mb-6">{pageTitle}</h1>
      {boxItem && <p className="text-sm mb-4">{boxItem.title}</p>}
      <BoxItemForm itemKind={itemKind} boxItem={boxItem} />
    </main>
  )
}
