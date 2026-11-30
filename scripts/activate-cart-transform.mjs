// One-off, after `shopify app deploy`: turns on the Christmas Box cart transform for the store.
// Run: SHOPIFY_SHOP=... SHOPIFY_ACCESS_TOKEN=... node scripts/activate-cart-transform.mjs
const API_VERSION = '2026-10'
const ACTIVATE_MUTATION = `mutation ActivateBoxTransform {
  cartTransformCreate(functionHandle: "christmas-box-transform", blockOnFailure: false) {
    cartTransform { id }
    userErrors { field message }
  }
}`

async function activateCartTransform({ shopDomain, accessToken }) {
  const response = await fetch(`https://${shopDomain}/admin/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': accessToken },
    body: JSON.stringify({ query: ACTIVATE_MUTATION }),
  })
  const responseJson = await response.json()
  console.log(JSON.stringify(responseJson.data?.cartTransformCreate ?? responseJson.errors, null, 2))
}

await activateCartTransform({ shopDomain: process.env.SHOPIFY_SHOP, accessToken: process.env.SHOPIFY_ACCESS_TOKEN })
