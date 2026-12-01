import type { RunQuery } from '@/box/box-types'

const LIST_QUERY = 'query BoxCartTransforms { cartTransforms(first: 5) { nodes { functionId } } shopifyFunctions(first: 10) { nodes { id title apiType } } }'
const CREATE_MUTATION = 'mutation BoxCartTransformCreate { cartTransformCreate(functionHandle: "christmas-box-transform", blockOnFailure: false) { cartTransform { id } userErrors { message } } }'

/** `functions` lists this app's deployed functions and `activeFunctionIds` the ones switched on as cart transforms, for the admin's status line. */
export type CartTransformStatus = { isActive: boolean; problem: string; functions: string[]; activeFunctionIds: string[] }

type ListResult = { cartTransforms: { nodes: { functionId: string }[] }; shopifyFunctions: { nodes: { id: string; title: string; apiType: string }[] } }

/**
 * Switches the box cart function on when the store has no cart transform. Without it the box stays at its £999 fallback
 * in the cart. Shopify's refusal is returned (and logged) instead of being swallowed, so the admin can show it.
 */
export async function ensureCartTransform(checkParts: { runQuery: RunQuery }): Promise<CartTransformStatus> {
  const listResult = await checkParts.runQuery<ListResult>(LIST_QUERY)
  const functions = listResult.shopifyFunctions.nodes.map((shopifyFunction) => `${shopifyFunction.title} (${shopifyFunction.apiType}, ${shopifyFunction.id})`)
  const activeFunctionIds = listResult.cartTransforms.nodes.map((cartTransform) => cartTransform.functionId)
  if (activeFunctionIds.length > 0) return { isActive: true, problem: '', functions, activeFunctionIds }
  const createResult = await checkParts.runQuery<{ cartTransformCreate: { cartTransform: { id: string } | null; userErrors: { message: string }[] } }>(CREATE_MUTATION)
  const problem = createResult.cartTransformCreate.userErrors.map((userError) => userError.message).join('; ')
  console.log(`[cart-transform] activation ${problem ? 'refused: ' + problem : 'succeeded'}; functions: ${functions.join(', ') || 'none'}`)
  return { isActive: problem === '', problem, functions, activeFunctionIds }
}
