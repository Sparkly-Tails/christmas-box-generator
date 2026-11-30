import type { RunQuery } from '@/box/box-types'

// One-time store setup that used to be scripts run with a hand-copied token. Runs from the admin's
// "Create box products" step. Errors from a second run ("already taken", "already exists") are ignored.

const textField = (fieldKey: string, fieldName: string, fieldType: string) => ({ key: fieldKey, name: fieldName, type: fieldType, required: true })

const METAOBJECT_DEFINITION = {
  type: '$app:christmas_box_item',
  name: 'Christmas box item',
  fieldDefinitions: [
    textField('title', 'Title', 'single_line_text_field'),
    textField('image', 'Image', 'file_reference'),
    textField('regular_price', 'Regular price', 'number_decimal'),
    textField('box_price', 'Box price', 'number_decimal'),
    textField('stock_count', 'Stock', 'number_integer'),
    textField('reel_number', 'Reel', 'number_integer'),
    textField('pet_type', 'Pet', 'single_line_text_field'),
    textField('age_groups', 'Ages', 'list.single_line_text_field'),
    textField('size_groups', 'Sizes', 'list.single_line_text_field'),
  ],
}

const METAFIELD_DEFINITIONS = ['box_assignments', 'box_config'].map((metafieldKey) => ({
  namespace: '$app', key: metafieldKey, name: metafieldKey, type: 'json', ownerType: 'PRODUCT',
}))

export const SETUP_MUTATIONS: { queryText: string; queryVariables: Record<string, unknown> }[] = [
  {
    queryText: 'mutation BoxItemDefinition($definition: MetaobjectDefinitionCreateInput!) { metaobjectDefinitionCreate(definition: $definition) { userErrors { message } } }',
    queryVariables: { definition: METAOBJECT_DEFINITION },
  },
  ...METAFIELD_DEFINITIONS.map((definition) => ({
    queryText: 'mutation BoxMetafieldDefinition($definition: MetafieldDefinitionInput!) { metafieldDefinitionCreate(definition: $definition) { userErrors { message } } }',
    queryVariables: { definition },
  })),
  {
    queryText: 'mutation ActivateBoxTransform { cartTransformCreate(functionHandle: "christmas-box-transform", blockOnFailure: false) { userErrors { message } } }',
    queryVariables: {},
  },
]

export async function runOneTimeSetup(setupParts: { runQuery: RunQuery }): Promise<void> {
  for (const setupMutation of SETUP_MUTATIONS) await setupParts.runQuery(setupMutation.queryText, setupMutation.queryVariables)
}
