import { handleWebhook } from '@/lib/webhookHandler'
import { shopifyQuery } from '@/lib/shopify-client'
import { applyOrderStock } from '@/box/order-stock'
import { changeCustomStock, listCustomItems } from '@/box/custom-items'
import { publishBoxConfig } from '@/box/publish-box-config'
import { readBoxSetup } from '@/box/box-setup'
import type { RunQuery } from '@/box/box-types'

type OrderPayload = { admin_graphql_api_id: string; tags: string; line_items: { quantity: number; properties: { name: string; value: string }[] }[] }

/** Lowers custom item stock for a new order. A failure answers 500, so Shopify delivers the order again; a tagged order is skipped. */
export async function POST(request: Request) {
  return handleWebhook(request, {
    secret: process.env.SHOPIFY_API_SECRET_KEY,
    topics: ['orders/create'],
    onVerified: async ({ shop, body }) => {
      // Webhooks carry no ID token: every query names the verified shop.
      const runQuery = ((queryText: string, queryVariables?: Record<string, unknown>) => shopifyQuery(queryText, queryVariables, shop)) as RunQuery
      const orderPayload = JSON.parse(body) as OrderPayload
      const boxSetup = await readBoxSetup({ runQuery })
      const stockResult = await applyOrderStock({
        orderId: orderPayload.admin_graphql_api_id,
        orderTags: orderPayload.tags.split(',').map((orderTag) => orderTag.trim()),
        lineItems: orderPayload.line_items,
        runQuery,
        changeCustomStock: (stockChange) => changeCustomStock({ runQuery, ...stockChange }),
        publishBoxConfig: async () => boxSetup && publishBoxConfig({ ...boxSetup, runQuery, listCustomItems: () => listCustomItems({ runQuery }) }),
      })
      console.log(`Received orders/create for ${shop}: ${stockResult}`)
    },
  })
}
