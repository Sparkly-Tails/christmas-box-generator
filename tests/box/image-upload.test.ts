import { describe, it, expect, vi } from 'vitest'
import { uploadImageFile } from '@/box/image-upload'
import type { RunQuery } from '@/box/box-types'

describe('uploadImageFile', () => {
  it('stages the upload, posts the file with the staged parameters, then creates the file', async () => {
    const runQuery = vi.fn(async (queryText: string) => {
      if (queryText.includes('stagedUploadsCreate')) {
        return { stagedUploadsCreate: { stagedTargets: [{ url: 'https://upload.example/bucket', resourceUrl: 'https://upload.example/bucket/robin.jpg', parameters: [{ name: 'key', value: 'robin.jpg' }] }], userErrors: [] } }
      }
      return { fileCreate: { files: [{ id: 'gid://shopify/MediaImage/3' }], userErrors: [] } }
    }) as unknown as RunQuery
    const postForm = vi.fn(async () => ({ ok: true, status: 204 }))
    const imageFile = new File(['image-bytes'], 'robin.jpg', { type: 'image/jpeg' })

    const fileId = await uploadImageFile({ runQuery, postForm, imageFile })

    expect(fileId).toBe('gid://shopify/MediaImage/3')
    const [uploadUrl, uploadForm] = postForm.mock.calls[0] as unknown as [string, FormData]
    expect(uploadUrl).toBe('https://upload.example/bucket')
    expect(uploadForm.get('key')).toBe('robin.jpg')
    expect(uploadForm.get('file')).toBeInstanceOf(File)
  })
})
