// Builds extensions/christmas-box/assets/christmas-box.css from the Tailwind source next to the block.
// Run: node scripts/build-widget-css.mjs
import { readFile, writeFile } from 'node:fs/promises'
import postcss from 'postcss'
import tailwindPostcss from '@tailwindcss/postcss'

const SOURCE_PATH = new URL('../extensions/christmas-box/src/christmas-box.css', import.meta.url)
const OUTPUT_PATH = new URL('../extensions/christmas-box/assets/christmas-box.css', import.meta.url)

async function buildWidgetCss({ sourcePath, outputPath }) {
  const sourceCss = await readFile(sourcePath, 'utf8')
  const builtCss = await postcss([tailwindPostcss({ optimize: { minify: true } })]).process(sourceCss, { from: sourcePath.pathname, to: outputPath.pathname })
  await writeFile(outputPath, builtCss.css)
  console.log(`wrote ${outputPath.pathname} (${builtCss.css.length} bytes)`)
}

await buildWidgetCss({ sourcePath: SOURCE_PATH, outputPath: OUTPUT_PATH })
