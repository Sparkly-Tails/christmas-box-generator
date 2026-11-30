'use client'

import Link from 'next/link'
import { useActionState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { saveBoxItemAction, type SaveItemState } from '@/box/box-actions'
import ProductSearchBox from '@/box/components/ProductSearchBox'
import { AGE_LABELS, PET_LABELS, SIZE_LABELS, SPIN_NUMBERS } from '@/box/labels'
import type { BoxItem } from '@/box/box-types'

const INPUT_CLASS = 'block w-full border rounded px-2 py-1'

function NumberField({ fieldName, label, defaultValue, step }: { fieldName: string; label: string; defaultValue?: number | null; step: string }) {
  return <label className="block text-sm">{label}<input name={fieldName} type="number" min="0" step={step} defaultValue={defaultValue ?? ''} className={INPUT_CLASS} /></label>
}

function CheckGroup({ fieldName, label, choices, checkedValues }: { fieldName: string; label: string; choices: Record<string, string>; checkedValues: string[] }) {
  return (
    <fieldset className="text-sm"><legend>{label}</legend>
      {Object.entries(choices).map(([choiceValue, choiceLabel]) => (
        <label key={choiceValue} className="mr-4"><input type="checkbox" name={fieldName} value={choiceValue} defaultChecked={checkedValues.includes(choiceValue)} /> {choiceLabel}</label>
      ))}
    </fieldset>
  )
}

function CustomFields({ boxItem }: { boxItem: BoxItem | null }) {
  return (
    <>
      <label className="block text-sm">Product name<input name="title" defaultValue={boxItem?.title ?? ''} className={INPUT_CLASS} /></label>
      <NumberField fieldName="weightGrams" label="Weight (grams)" defaultValue={boxItem?.weightGrams} step="1" />
      <NumberField fieldName="regularPrice" label="Regular price (£, shown crossed out)" defaultValue={boxItem?.regularPrice} step="0.01" />
      <NumberField fieldName="stockCount" label="Stock" defaultValue={boxItem?.stockCount} step="1" />
      <label className="block text-sm">Image{boxItem ? ' (leave empty to keep the current one)' : ''}<input name="imageFile" type="file" accept="image/*" className={INPUT_CLASS} /></label>
    </>
  )
}

export default function BoxItemForm({ itemKind, boxItem }: { itemKind: 'shopify' | 'custom'; boxItem: BoxItem | null }) {
  const [saveState, formAction, isSaving] = useActionState<SaveItemState, FormData>(saveBoxItemAction, { errors: [] })
  const router = useRouter()
  useEffect(() => {
    if (saveState.saved) router.push('/')
  }, [saveState.saved, router])
  return (
    <form action={formAction} className="space-y-4 max-w-lg">
      <input type="hidden" name="itemKind" value={itemKind} />
      <input type="hidden" name="itemId" value={boxItem?.itemId ?? ''} />
      {itemKind === 'shopify' && (boxItem ? <input type="hidden" name="variantId" value={boxItem.itemId} /> : <ProductSearchBox />)}
      {itemKind === 'custom' && <CustomFields boxItem={boxItem} />}
      <label className="block text-sm">Spin<select name="reelNumber" defaultValue={boxItem?.reelNumber ?? 1} className={INPUT_CLASS}>{SPIN_NUMBERS.map((spinNumber) => <option key={spinNumber} value={spinNumber}>{spinNumber}</option>)}</select></label>
      <label className="block text-sm">Animal<select name="petType" defaultValue={boxItem?.petType ?? 'cats'} className={INPUT_CLASS}>{Object.entries(PET_LABELS).map(([petValue, petLabel]) => <option key={petValue} value={petValue}>{petLabel}</option>)}</select></label>
      <CheckGroup fieldName="ageGroups" label="Age" choices={AGE_LABELS} checkedValues={boxItem?.ageGroups ?? []} />
      <CheckGroup fieldName="sizeGroups" label="Size" choices={SIZE_LABELS} checkedValues={boxItem?.sizeGroups ?? []} />
      <NumberField fieldName="boxPrice" label="Box price (£)" defaultValue={boxItem?.boxPrice} step="0.01" />
      {saveState.errors.length > 0 && <ul className="text-sm text-red-600">{saveState.errors.map((errorText) => <li key={errorText}>{errorText}</li>)}</ul>}
      <div className="flex gap-3">
        <button type="submit" disabled={isSaving} className="bg-accent hover:bg-accent-hover text-white px-4 py-2 rounded">{isSaving ? 'Saving…' : 'Save'}</button>
        <Link href="/" className="px-4 py-2 border rounded">Cancel</Link>
      </div>
    </form>
  )
}
