// One-off: creates the custom item metaobject definition and the box product metafield definitions.
// Run once per store: SHOPIFY_SHOP=... SHOPIFY_ACCESS_TOKEN=... node scripts/create-box-definitions.mjs
const API_VERSION = '2026-10'

async function runAdminQuery({ shopDomain, accessToken, queryText, queryVariables }) {
  const response = await fetch(`https://${shopDomain}/admin/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': accessToken },
    body: JSON.stringify({ query: queryText, variables: queryVariables }),
  })
  return response.json()
}

const textField = (fieldKey, fieldName, fieldType) => ({ key: fieldKey, name: fieldName, type: fieldType, required: true })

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

const DEFINITION_MUTATIONS = [
  ['metaobjectDefinitionCreate', 'MetaobjectDefinitionCreateInput!', METAOBJECT_DEFINITION],
  ...METAFIELD_DEFINITIONS.map((metafieldDefinition) => ['metafieldDefinitionCreate', 'MetafieldDefinitionInput!', metafieldDefinition]),
]

async function createDefinitions({ shopDomain, accessToken }) {
  for (const [mutationName, inputType, definition] of DEFINITION_MUTATIONS) {
    const queryText = `mutation ($definition: ${inputType}) { ${mutationName}(definition: $definition) { userErrors { message } } }`
    const createResult = await runAdminQuery({ shopDomain, accessToken, queryText, queryVariables: { definition } })
    console.log(`${definition.type ?? definition.key}:`, JSON.stringify(createResult.data?.[mutationName] ?? createResult.errors))
  }
}

await createDefinitions({ shopDomain: process.env.SHOPIFY_SHOP, accessToken: process.env.SHOPIFY_ACCESS_TOKEN })
