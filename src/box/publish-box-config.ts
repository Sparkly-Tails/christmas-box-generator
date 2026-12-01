import { buildBoxConfig } from '@/box/box-config'
import type { BoxConfig, BoxItem, RunQuery } from '@/box/box-types'

const PUBLISH_INPUTS_QUERY = `#graphql
  query BoxPublishInputs($boxProductId: ID!) {
    product(id: $boxProductId) {
      boxAssignments: metafield(namespace: "$app", key: "box_assignments") { jsonValue }
    }
    currentAppInstallation { id }
    shop { id }
  }
`

const WRITE_CONFIG_MUTATION = `#graphql
  mutation WriteBoxConfig($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      userErrors { field message }
    }
  }
`

interface PublishInputs {
  product: { boxAssignments: { jsonValue: BoxItem[] } | null } | null
  currentAppInstallation: { id: string }
  shop: { id: string }
}

interface WriteResult {
  metafieldsSet: { userErrors: { field: string[] | null; message: string }[] }
}

function buildConfigMetafield(ownerId: string, configJson: string) {
  return { ownerId, namespace: '$app', key: 'box_config', type: 'json', value: configJson }
}

function assertNoUserErrors(writeResult: WriteResult): void {
  const userErrors = writeResult.metafieldsSet.userErrors
  if (userErrors.length > 0) {
    throw new Error('Saving the box config failed: ' + userErrors.map((userError) => userError.message).join('; '))
  }
}

export async function publishBoxConfig(publishParts: {
  boxProductId: string
  boxVariantId: string
  placeholderVariantIds: string[]
  runQuery: RunQuery
  listCustomItems: () => Promise<BoxItem[]>
  /** Brings the bundle variants in step with the items and returns combination key → variant id. */
  syncBundles: (items: BoxItem[]) => Promise<Record<string, string>>
}): Promise<BoxConfig> {
  const publishInputs = await publishParts.runQuery<PublishInputs>(PUBLISH_INPUTS_QUERY, {
    boxProductId: publishParts.boxProductId,
  })
  const reelConfig = buildBoxConfig({
    shopifyItems: publishInputs.product?.boxAssignments?.jsonValue ?? [],
    customItems: await publishParts.listCustomItems(),
    boxVariantId: publishParts.boxVariantId,
    placeholderVariantIds: publishParts.placeholderVariantIds,
  })
  const boxConfig = { ...reelConfig, bundleVariantIds: await publishParts.syncBundles(reelConfig.items) }
  const configJson = JSON.stringify(boxConfig)
  const writeResult = await publishParts.runQuery<WriteResult>(WRITE_CONFIG_MUTATION, {
    metafields: [
      buildConfigMetafield(publishParts.boxProductId, configJson),
      buildConfigMetafield(publishInputs.currentAppInstallation.id, configJson),
      // The box discount function reads the config from the shop.
      buildConfigMetafield(publishInputs.shop.id, configJson),
    ],
  })
  assertNoUserErrors(writeResult)
  return boxConfig
}
