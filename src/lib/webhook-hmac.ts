// Shopify signs webhook bodies with base64 HMAC-SHA256 of the raw body, keyed by the app's client secret.

async function signBase64(secret: string, rawBody: string): Promise<string> {
  const textEncoder = new TextEncoder()
  const signingKey = await crypto.subtle.importKey('raw', textEncoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', signingKey, textEncoder.encode(rawBody))
  return Buffer.from(signature).toString('base64')
}

function equalsInConstantTime(leftText: string, rightText: string): boolean {
  if (leftText.length !== rightText.length) return false
  let differenceBits = 0
  for (let charIndex = 0; charIndex < leftText.length; charIndex++) differenceBits |= leftText.charCodeAt(charIndex) ^ rightText.charCodeAt(charIndex)
  return differenceBits === 0
}

export async function verifyWebhookHmac(signedRequest: { rawBody: string; hmacHeader: string; secret: string }): Promise<boolean> {
  const expectedSignature = await signBase64(signedRequest.secret, signedRequest.rawBody)
  return equalsInConstantTime(expectedSignature, signedRequest.hmacHeader)
}
