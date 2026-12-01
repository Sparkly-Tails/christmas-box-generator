import { publishBoxConfig } from '@/box/publish-box-config'
import { syncBoxBundles } from '@/box/box-bundles'
import { listCustomItems } from '@/box/custom-items'
import type { BoxSetup } from '@/box/box-setup'
import type { BoxItem, RunQuery } from '@/box/box-types'

/** Publishes the reels for the widget and syncs the Christmas Box bundle variants they allow. */
export function republishBox(runQuery: RunQuery, boxSetup: BoxSetup) {
  const syncBundles = (items: BoxItem[]) => syncBoxBundles({ runQuery, boxProductId: boxSetup.boxProductId, items, placeholderVariantIds: boxSetup.placeholderVariantIds })
  return publishBoxConfig({ ...boxSetup, runQuery, listCustomItems: () => listCustomItems({ runQuery }), syncBundles })
}
