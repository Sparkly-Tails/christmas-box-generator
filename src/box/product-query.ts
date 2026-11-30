/**
 * Shopify's product search reads the raw text as search syntax: " - Eco" excludes "Eco" and a full title rarely matches
 * as typed. Each word becomes a title prefix (`title:mouse*`), so partial words and pasted titles both find the product.
 */
export function buildTitleQuery(searchText: string): string {
  return searchText
    .split(/\s+/)
    .map((searchWord) => searchWord.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter((searchWord) => searchWord !== '')
    .map((searchWord) => `title:${searchWord}*`)
    .join(' ')
}
