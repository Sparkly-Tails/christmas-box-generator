import type { RunQuery } from '@/box/box-types'

const LIST_QUERY = 'query BoxCartTransforms { cartTransforms(first: 5) { nodes { functionId } } }'
const CREATE_MUTATION = 'mutation BoxCartTransformCreate { cartTransformCreate(functionHandle: "christmas-box-transform", blockOnFailure: false) { cartTransform { id } userErrors { message } } }'

export type CartTransformStatus = { isActive: boolean; problem: string }

/**
 * Switches the box cart function on when the store has no cart transform. Without it the box stays at its £999 fallback
 * in the cart. Shopify's refusal is returned (and logged) instead of being swallowed, so the admin can show it.
 */
export async function ensureCartTransform(checkParts: { runQuery: RunQuery }): Promise<CartTransformStatus> {
  const listResult = await checkParts.runQuery<{ cartTransforms: { nodes: { functionId: string }[] } }>(LIST_QUERY)
  if (listResult.cartTransforms.nodes.length > 0) return { isActive: true, problem: '' }
  const createResult = await checkParts.runQuery<{ cartTransformCreate: { userErrors: { message: string }[] } }>(CREATE_MUTATION)
  const problem = createResult.cartTransformCreate.userErrors.map((userError) => userError.message).join('; ')
  console.log(`[cart-transform] activation ${problem ? 'refused: ' + problem : 'succeeded'}`)
  return { isActive: problem === '', problem }
}
