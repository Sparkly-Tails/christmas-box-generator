'use server'

import { ensureBoxProducts, readBoxSetup, type BoxSetup } from '@/box/box-setup'
import { listBoxItems, deleteBoxItem } from '@/box/box-items'
import { listCustomItems } from '@/box/custom-items'
import { republishBox } from '@/box/republish-box'
import { runOneTimeSetup } from '@/box/one-time-setup'
import { shopifyQuery } from '@/lib/shopify-client'
import type { BoxItem, RunQuery } from '@/box/box-types'
import { revalidatePath } from 'next/cache'
import { readBoxItemFields, validateBoxItemFields, type BoxItemFields } from '@/box/item-form'
import { saveCustomBoxItem, saveShopifyItem } from '@/box/save-box-item'
import { uploadImageFile } from '@/box/image-upload'
import { getProductVariantOptions, listProducts, type ProductSearchResult, type ProductVariantOption } from '@/lib/products'
import { searchProductsAction } from '@/actions/productSearchAction'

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

/** The admin's "Update boxes" button: rebuilds the bundle variants without editing an item. */
export async function rebuildBoxesAction(): Promise<void> {
  const runQuery = shopifyQuery as RunQuery
  await republishBox(runQuery, await requireBoxSetup(runQuery))
  revalidatePath('/')
}

export async function listBoxItemsAction(): Promise<BoxItem[]> {
  const runQuery = shopifyQuery as RunQuery
  const boxSetup = await requireBoxSetup(runQuery)
  return listBoxItems({ runQuery, boxProductId: boxSetup.boxProductId, listCustomItems: () => listCustomItems({ runQuery }) })
}

export async function deleteBoxItemAction(itemId: string): Promise<void> {
  const runQuery = shopifyQuery as RunQuery
  const boxSetup = await requireBoxSetup(runQuery)
  const republish = () => republishBox(runQuery, boxSetup)
  await deleteBoxItem({ runQuery, boxProductId: boxSetup.boxProductId, itemId, republish })
  revalidatePath('/')
}

export type SaveItemState = { errors: string[]; saved?: boolean }

async function uploadIfChosen(runQuery: RunQuery, imageEntry: FormDataEntryValue | null): Promise<string> {
  const hasImage = imageEntry instanceof File && imageEntry.size > 0
  if (!hasImage) return ''
  const postForm = (uploadUrl: string, uploadForm: FormData) => fetch(uploadUrl, { method: 'POST', body: uploadForm })
  return uploadImageFile({ runQuery, postForm, imageFile: imageEntry })
}

async function saveCustomFields(runQuery: RunQuery, fields: BoxItemFields, imageEntry: FormDataEntryValue | null): Promise<void> {
  // Adds the weight field on stores set up before it existed; repeat runs change nothing.
  await runOneTimeSetup({ runQuery })
  const customValues = {
    title: fields.title, regularPrice: fields.regularPrice, stockCount: fields.stockCount, weightGrams: fields.weightGrams,
    reelNumber: fields.reelNumber, petType: fields.petType, ageGroups: fields.ageGroups, sizeGroups: fields.sizeGroups, boxPrice: fields.boxPrice,
  }
  await saveCustomBoxItem({ runQuery, itemId: fields.itemId, newImageFileId: await uploadIfChosen(runQuery, imageEntry), nowMs: Date.now(), customValues })
}

async function saveItemByKind(saveParts: { runQuery: RunQuery; boxSetup: BoxSetup; fields: BoxItemFields; imageEntry: FormDataEntryValue | null }): Promise<void> {
  const { reelNumber, petType, ageGroups, sizeGroups, boxPrice } = saveParts.fields
  if (saveParts.fields.itemKind === 'custom') return saveCustomFields(saveParts.runQuery, saveParts.fields, saveParts.imageEntry)
  await saveShopifyItem({ runQuery: saveParts.runQuery, boxProductId: saveParts.boxSetup.boxProductId, variantId: saveParts.fields.variantId, itemValues: { reelNumber, petType, ageGroups, sizeGroups, boxPrice } })
}

/** Form action for add and edit. Field problems come back to the form; on success it republishes the reels and returns home. */
export async function saveBoxItemAction(_previousState: SaveItemState, formData: FormData): Promise<SaveItemState> {
  const fields = readBoxItemFields(formData)
  const fieldErrors = validateBoxItemFields(fields)
  if (fieldErrors.length > 0) return { errors: fieldErrors }
  const runQuery = shopifyQuery as RunQuery
  const boxSetup = await requireBoxSetup(runQuery)
  await saveItemByKind({ runQuery, boxSetup, fields, imageEntry: formData.get('imageFile') })
  await republishBox(runQuery, boxSetup)
  revalidatePath('/')
  // The form navigates home itself (router.push, as dev's TierDiscountForm does): a server redirect made the admin
  // iframe reload / without its ID token, and the proxy answered 403.
  return { errors: [], saved: true }
}

export async function listVariantsAction(productId: string): Promise<ProductVariantOption[]> {
  return getProductVariantOptions(productId)
}

/** The item form's search box: dev's search action, as dev's products card uses it. */
export async function searchBoxProductsAction(searchText: string): Promise<ProductSearchResult[]> {
  return searchProductsAction(searchText)
}

/** The search's Browse button: the shop's first 8 products (dev's listProductsAction). */
export async function listShopProductsAction(): Promise<ProductSearchResult[]> {
  try {
    return await listProducts({ limit: 8 })
  } catch (err) {
    console.error('[listShopProductsAction] lookup failed:', err)
    return []
  }
}
