'use server'

import { ensureBoxProducts } from '@/box/box-setup'
import { shopifyQuery } from '@/lib/shopify-client'
import type { RunQuery } from '@/box/box-types'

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
  await ensureBoxProducts({ runQuery: shopifyQuery as RunQuery, boxSku: boxSku.trim(), boxWeightGrams: Number(weightText) })
}
