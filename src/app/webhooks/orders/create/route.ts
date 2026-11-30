import { NextRequest, NextResponse } from 'next/server'
import { verifyWebhookHmac } from '@/lib/webhook-hmac'
import { shopifyQuery } from '@/lib/shopify-client'
import { applyOrderStock } from '@/box/order-stock'
import { changeCustomStock, listCustomItems } from '@/box/custom-items'
import { publishBoxConfig } from '@/box/publish-box-config'
import { readBoxSetup } from '@/box/box-setup'
import type { RunQuery } from '@/box/box-types'

type OrderPayload = { admin_graphql_api_id: string; tags: string; line_items: { quantity: number; properties: { name: string; value: string }[] }[] }

export async function POST(req: NextRequest) {
  const rawBody = await req.text()
  const isSigned = await verifyWebhookHmac({ rawBody, hmacHeader: req.headers.get('x-shopify-hmac-sha256') ?? '', secret: process.env.SHOPIFY_API_SECRET_KEY ?? '' })
  if (!isSigned) return new NextResponse('Invalid HMAC', { status: 401 })

  // Webhooks carry no ID token: the shop comes from Shopify's signed header and is passed to every query.
  const shopDomain = req.headers.get('x-shopify-shop-domain') ?? ''
  const runQuery = ((queryText: string, queryVariables?: Record<string, unknown>) => shopifyQuery(queryText, queryVariables, shopDomain)) as RunQuery
  const orderPayload = JSON.parse(rawBody) as OrderPayload
  const boxSetup = await readBoxSetup({ runQuery })
  await applyOrderStock({
    orderId: orderPayload.admin_graphql_api_id,
    orderTags: orderPayload.tags.split(',').map((orderTag) => orderTag.trim()),
    lineItems: orderPayload.line_items,
    runQuery,
    changeCustomStock: (stockChange) => changeCustomStock({ runQuery, ...stockChange }),
    publishBoxConfig: async () => boxSetup && publishBoxConfig({ ...boxSetup, runQuery, listCustomItems: () => listCustomItems({ runQuery }) }),
  })
  return new NextResponse('ok', { status: 200 })
}
