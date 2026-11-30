'use server'

import { ensureBoxProducts, readBoxSetup, type BoxSetup } from '@/box/box-setup'
import { listBoxItems, deleteBoxItem } from '@/box/box-items'
import { listCustomItems } from '@/box/custom-items'
import { publishBoxConfig } from '@/box/publish-box-config'
import { runOneTimeSetup } from '@/box/one-time-setup'
import { shopifyQuery } from '@/lib/shopify-client'
import type { BoxItem, RunQuery } from '@/box/box-types'
import { revalidatePath } from 'next/cache'

export async function validateSetupForm(boxSku: string, weightText: string): Promise<string[]> {
  const setupErrors: string[] = []
  if (boxSku.trim() === '') setupErrors.push('Enter the Christmas Box SKU')
  if (!(Number(weightText) >= 0) || weightText.trim() === '') setupErrors.push('Enter a weight of 0 grams or more')
  return setupErrors
}

export async function setUpBoxAction(formData: FormData): Promise<void> {
  const boxSku = String(formData.get('boxSku') ?? '')
  const weightText = String(formData.get('boxWeightGrams') ?? '')
  const setupErrors = await validateSetupForm(boxSku, weightText)
  if (setupErrors.length > 0) throw new Error(setupErrors.join('. '))
  await runOneTimeSetup({ runQuery: shopifyQuery as RunQuery })
  await ensureBoxProducts({ runQuery: shopifyQuery as RunQuery, boxSku: boxSku.trim(), boxWeightGrams: Number(weightText) })
  revalidatePath('/')
}

async function requireBoxSetup(runQuery: RunQuery): Promise<BoxSetup> {
  const boxSetup = await readBoxSetup({ runQuery })
  if (!boxSetup) throw new Error('Create the box products first')
  return boxSetup
}

export async function listBoxItemsAction(): Promise<BoxItem[]> {
  const runQuery = shopifyQuery as RunQuery
  const boxSetup = await requireBoxSetup(runQuery)
  return listBoxItems({ runQuery, boxProductId: boxSetup.boxProductId, listCustomItems: () => listCustomItems({ runQuery }) })
}

export async function deleteBoxItemAction(itemId: string): Promise<void> {
  const runQuery = shopifyQuery as RunQuery
  const boxSetup = await requireBoxSetup(runQuery)
  const republish = () => publishBoxConfig({ ...boxSetup, runQuery, listCustomItems: () => listCustomItems({ runQuery }) })
  await deleteBoxItem({ runQuery, boxProductId: boxSetup.boxProductId, itemId, republish })
  revalidatePath('/')
}
