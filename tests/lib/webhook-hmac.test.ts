import { describe, it, expect } from 'vitest'
import { createHmac } from 'node:crypto'
import { verifyWebhookHmac } from '@/lib/webhook-hmac'

describe('verifyWebhookHmac', () => {
  const secret = 'test-secret'
  const rawBody = '{"id":1}'
  const hmacHeader = createHmac('sha256', secret).update(rawBody).digest('base64')

  it('accepts a valid signature and rejects a changed body', async () => {
    expect(await verifyWebhookHmac({ rawBody, hmacHeader, secret })).toBe(true)
    expect(await verifyWebhookHmac({ rawBody: '{"id":2}', hmacHeader, secret })).toBe(false)
  })
})
