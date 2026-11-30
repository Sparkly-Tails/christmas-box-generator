import type { RunQuery } from '@/box/box-types'

const STAGE_MUTATION = `#graphql
  mutation BoxImageStage($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) { stagedTargets { url resourceUrl parameters { name value } } userErrors { message } }
  }
`
const FILE_CREATE_MUTATION = `#graphql
  mutation BoxImageCreate($files: [FileCreateInput!]!) { fileCreate(files: $files) { files { id } userErrors { message } } }
`

type StagedTarget = { url: string; resourceUrl: string; parameters: { name: string; value: string }[] }
type UserErrors = { message: string }[]

function assertNoUserErrors(userErrors: UserErrors, actionLabel: string): void {
  if (userErrors.length > 0) throw new Error(`${actionLabel} failed: ${userErrors.map((userError) => userError.message).join('; ')}`)
}

function buildUploadForm(stagedTarget: StagedTarget, imageFile: File): FormData {
  const uploadForm = new FormData()
  for (const stagedParameter of stagedTarget.parameters) uploadForm.append(stagedParameter.name, stagedParameter.value)
  uploadForm.append('file', imageFile)
  return uploadForm
}

/** Uploads an image to Shopify Files and returns its file GID (Shopify's staged upload, then fileCreate). */
export async function uploadImageFile(uploadParts: {
  runQuery: RunQuery
  postForm: (uploadUrl: string, uploadForm: FormData) => Promise<{ ok: boolean; status: number }>
  imageFile: File
}): Promise<string> {
  const stageResult = await uploadParts.runQuery<{ stagedUploadsCreate: { stagedTargets: StagedTarget[]; userErrors: UserErrors } }>(STAGE_MUTATION, {
    input: [{ resource: 'IMAGE', filename: uploadParts.imageFile.name, mimeType: uploadParts.imageFile.type, httpMethod: 'POST', fileSize: String(uploadParts.imageFile.size) }],
  })
  assertNoUserErrors(stageResult.stagedUploadsCreate.userErrors, 'Preparing the image upload')
  const stagedTarget = stageResult.stagedUploadsCreate.stagedTargets[0]
  const uploadResponse = await uploadParts.postForm(stagedTarget.url, buildUploadForm(stagedTarget, uploadParts.imageFile))
  if (!uploadResponse.ok) throw new Error(`Uploading the image failed (HTTP ${uploadResponse.status})`)
  const createResult = await uploadParts.runQuery<{ fileCreate: { files: { id: string }[]; userErrors: UserErrors } }>(FILE_CREATE_MUTATION, {
    files: [{ originalSource: stagedTarget.resourceUrl, contentType: 'IMAGE' }],
  })
  assertNoUserErrors(createResult.fileCreate.userErrors, 'Saving the image')
  return createResult.fileCreate.files[0].id
}
