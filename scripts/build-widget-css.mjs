// Builds extensions/christmas-box/assets/christmas-box.css from styles/christmas-box-widget.css (theme app extensions only allow assets, blocks, locales and snippets).
// Run: node scripts/build-widget-css.mjs
import { readFile, writeFile } from 'node:fs/promises'
import postcss from 'postcss'
import tailwindPostcss from '@tailwindcss/postcss'

const SOURCE_PATH = new URL('../styles/christmas-box-widget.css', import.meta.url)
const OUTPUT_PATH = new URL('../extensions/christmas-box/assets/christmas-box.css', import.meta.url)

async function buildWidgetCss({ sourcePath, outputPath }) {
  const sourceCss = await readFile(sourcePath, 'utf8')
  const builtCss = await postcss([tailwindPostcss({ optimize: { minify: true } })]).process(sourceCss, { from: sourcePath.pathname, to: outputPath.pathname })
  await writeFile(outputPath, builtCss.css)
  console.log(`wrote ${outputPath.pathname} (${builtCss.css.length} bytes)`)
}

await buildWidgetCss({ sourcePath: SOURCE_PATH, outputPath: OUTPUT_PATH })
