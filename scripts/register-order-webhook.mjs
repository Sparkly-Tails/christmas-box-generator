// One-off per shop, after installing the app: subscribes the shop's orders/create webhook to the app.
// Needed because shopify.app.toml can't hold webhook subscriptions while use_legacy_install_flow is on.
// Run: SHOPIFY_SHOP=... SHOPIFY_ACCESS_TOKEN=... APP_URL=https://christmas-box-generator.vercel.app node scripts/register-order-webhook.mjs
const API_VERSION = '2026-10'
const SUBSCRIBE_MUTATION = `mutation SubscribeOrderWebhook($topic: WebhookSubscriptionTopic!, $webhookSubscription: WebhookSubscriptionInput!) {
  webhookSubscriptionCreate(topic: $topic, webhookSubscription: $webhookSubscription) {
    webhookSubscription { id topic uri }
    userErrors { field message }
  }
}`

async function registerOrderWebhook({ shopDomain, accessToken, appUrl }) {
  const response = await fetch(`https://${shopDomain}/admin/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': accessToken },
    body: JSON.stringify({
      query: SUBSCRIBE_MUTATION,
      variables: { topic: 'ORDERS_CREATE', webhookSubscription: { uri: `${appUrl}/api/webhooks/orders-create` } },
    }),
  })
  const responseJson = await response.json()
  console.log(JSON.stringify(responseJson.data?.webhookSubscriptionCreate ?? responseJson.errors, null, 2))
}

await registerOrderWebhook({ shopDomain: process.env.SHOPIFY_SHOP, accessToken: process.env.SHOPIFY_ACCESS_TOKEN, appUrl: process.env.APP_URL })
