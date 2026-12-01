import type { RunQuery } from '@/box/box-types'

// The automatic discount that prices Christmas Boxes (extensions/christmas-box-discount). Custom-app cart transforms need
// Shopify Plus; discount functions don't, so the box price is applied as a discount on the box's grouped cart lines.
export const BOX_DISCOUNT_TITLE = 'Christmas Box price'
const FUNCTION_TITLE = 'christmas-box-discount'
const PLACEHOLDER_PRICE = '999.00'

const STATUS_QUERY = `query BoxDiscountStatus {
  discountNodes(first: 5, query: "title:'${BOX_DISCOUNT_TITLE}'") { nodes { id } }
  shopifyFunctions(first: 20) { nodes { id title } }
}`
const CREATE_MUTATION = `mutation BoxDiscountCreate($automaticAppDiscount: DiscountAutomaticAppInput!) {
  discountAutomaticAppCreate(automaticAppDiscount: $automaticAppDiscount) { userErrors { message } }
}`
const PLACEHOLDER_QUERY = `query BoxPlaceholders($variantIds: [ID!]!) { nodes(ids: $variantIds) { ... on ProductVariant { id price product { id } } } }`
const PRICE_MUTATION = `mutation BoxPlaceholderPrice($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
  productVariantsBulkUpdate(productId: $productId, variants: $variants) { userErrors { message } }
}`

export type BoxDiscountStatus = { isActive: boolean; problem: string }
type StatusResult = { discountNodes: { nodes: { id: string }[] }; shopifyFunctions: { nodes: { id: string; title: string }[] } }

function readProblem(userErrors: { message: string }[]): string {
  return userErrors.map((userError) => userError.message).join('; ')
}

/** Creates the box discount when it doesn't exist yet. Shopify's refusal is returned (and logged), never swallowed. */
export async function ensureBoxDiscount(checkParts: { runQuery: RunQuery; nowIso: string }): Promise<BoxDiscountStatus> {
  const statusResult = await checkParts.runQuery<StatusResult>(STATUS_QUERY)
  if (statusResult.discountNodes.nodes.length > 0) return { isActive: true, problem: '' }
  const discountFunction = statusResult.shopifyFunctions.nodes.find((shopifyFunction) => shopifyFunction.title === FUNCTION_TITLE)
  if (!discountFunction) return { isActive: false, problem: `The ${FUNCTION_TITLE} function is not deployed` }
  const createResult = await checkParts.runQuery<{ discountAutomaticAppCreate: { userErrors: { message: string }[] } }>(CREATE_MUTATION, {
    automaticAppDiscount: {
      title: BOX_DISCOUNT_TITLE,
      functionId: discountFunction.id,
      discountClasses: ['PRODUCT'],
      startsAt: checkParts.nowIso,
      combinesWith: { productDiscounts: false, orderDiscounts: false, shippingDiscounts: true },
    },
  })
  const problem = readProblem(createResult.discountAutomaticAppCreate.userErrors)
  console.log(`[box-discount] creation ${problem ? 'refused: ' + problem : 'succeeded'}`)
  return { isActive: problem === '', problem }
}

/** The placeholder variants must cost at least the highest box price, because a discount can only lower a price. */
export async function raisePlaceholderPrices(priceParts: { runQuery: RunQuery; placeholderVariantIds: string[] }): Promise<void> {
  const placeholderResult = await priceParts.runQuery<{ nodes: { id: string; price: string; product: { id: string } }[] }>(PLACEHOLDER_QUERY, { variantIds: priceParts.placeholderVariantIds })
  const cheapVariants = placeholderResult.nodes.filter((placeholder) => Number(placeholder.price) < Number(PLACEHOLDER_PRICE))
  if (cheapVariants.length === 0) return
  await priceParts.runQuery(PRICE_MUTATION, {
    productId: cheapVariants[0].product.id,
    variants: cheapVariants.map((placeholder) => ({ id: placeholder.id, price: PLACEHOLDER_PRICE })),
  })
}
