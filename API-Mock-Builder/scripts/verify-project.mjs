#!/usr/bin/env node
/**
 * Structural integrity check for the API Mock Builder repository.
 * Run with `npm run verify`.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const failures = []
const warnings = []

function check(relativePath, label = relativePath) {
  if (!existsSync(path.join(root, relativePath))) failures.push(`Missing ${label}`)
}

const requiredFiles = [
  'README.md',
  'LICENSE',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  '.env.example',
  '.gitignore',
  'index.html',
  'package.json',
  'package-lock.json',
  'vite.config.ts',
  'vitest.config.ts',
  'tsconfig.json',
  'tsconfig.app.json',
  'tsconfig.node.json',
  'public/sw.js',
  'public/manifest.webmanifest',
  'public/favicon.svg',
  'src/main.tsx',
  'src/App.tsx',
  'src/types.ts',
  'src/store/mockStore.ts',
  'src/lib/db.ts',
  'src/lib/generateJson.ts',
  'src/lib/swBridge.ts',
  'src/lib/exporters.ts',
  'src/components/Canvas.tsx',
  'src/components/FieldNode.tsx',
  'src/components/Palette.tsx',
  'src/components/JsonPreview.tsx',
  'src/components/TesterPanel.tsx',
  'assets/banners/hero-banner.svg',
  'assets/banners/handbook-banner.svg',
  'assets/banners/og-banner.svg',
  'assets/screenshots/workspace-dark.png',
  'assets/screenshots/workspace-light.png',
  'public/images/og-banner.png',
]

const requiredDirectories = [
  'docs',
  'assets/images',
  'assets/banners',
  'assets/diagrams',
  'assets/screenshots',
  'assets/branding',
  'tests/components',
  'tests/integration',
  'tests/service-worker',
  'tests/json-generation',
  'tests/persistence',
  'scripts',
]

const docs = [
  'README.md',
  'PROJECT_OVERVIEW.md',
  'SYSTEM_ARCHITECTURE.md',
  'TECHNICAL_ARCHITECTURE.md',
  'DRAG_AND_DROP.md',
  'API_MOCKING.md',
  'JSON_GENERATION.md',
  'SERVICE_WORKER.md',
  'STATE_MANAGEMENT.md',
  'DATABASE_DESIGN.md',
  'API_DOCUMENTATION.md',
  'DATA_PERSISTENCE.md',
  'IMPORT_EXPORT.md',
  'OPENAPI_INTEGRATION.md',
  'EXPRESS_EXPORT.md',
  'TESTING.md',
  'SECURITY.md',
  'DEPLOYMENT.md',
  'TROUBLESHOOTING.md',
]

requiredFiles.forEach((file) => check(file))
requiredDirectories.forEach((directory) => {
  if (!existsSync(path.join(root, directory)) || !statSync(path.join(root, directory)).isDirectory()) {
    failures.push(`Missing directory ${directory}/`)
  }
})
docs.forEach((file) => check(`docs/${file}`, `docs/${file}`))

if (existsSync(path.join(root, '.git'))) failures.push('Nested .git directory found inside API-Mock-Builder/')

const packageJson = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
if (packageJson.name !== 'api-mock-builder') failures.push('package.json name must be "api-mock-builder"')
for (const script of ['dev', 'build', 'preview', 'lint', 'test', 'test:sw', 'verify', 'screenshots']) {
  if (!packageJson.scripts?.[script]) failures.push(`package.json is missing the "${script}" script`)
}
if (!String(packageJson.license).includes('MIT')) failures.push('package.json license must be MIT')

const swSource = readFileSync(path.join(root, 'public/sw.js'), 'utf8')
for (const marker of ['SYNC_ENDPOINTS', 'matchPath', 'interpolate', 'respondWith']) {
  if (!swSource.includes(marker)) failures.push(`public/sw.js is missing "${marker}"`)
}
const bridge = readFileSync(path.join(root, 'src/lib/swBridge.ts'), 'utf8')
if (!bridge.includes('import.meta.env.BASE_URL')) failures.push('swBridge must derive the worker scope from import.meta.env.BASE_URL')
if (!bridge.includes('sw.js')) failures.push('swBridge must register the sw.js worker')

const localLinkPattern = /\]\((?!https?:|mailto:|#)([^)\s]+)\)/g
function checkMarkdownLinks(file) {
  const absolute = path.join(root, file)
  const content = readFileSync(absolute, 'utf8')
  for (const match of content.matchAll(localLinkPattern)) {
    const target = decodeURIComponent(match[1].split('#')[0])
    if (!target || target.startsWith('/')) continue
    const resolved = path.resolve(path.dirname(absolute), target)
    if (!existsSync(resolved)) warnings.push(`${file} links to missing ${match[1]}`)
  }
}
checkMarkdownLinks('README.md')
for (const file of ['README.md', ...docs.map((doc) => `docs/${doc}`)]) {
  if (existsSync(path.join(root, file))) checkMarkdownLinks(file)
}

const screenshots = path.join(root, 'assets', 'screenshots')
if (existsSync(screenshots) && readdirSync(screenshots).length === 0) {
  warnings.push('assets/screenshots/ is empty — run `npm run screenshots` with a preview server')
}

if (warnings.length) {
  console.warn(`\n${warnings.length} warning(s):`)
  warnings.forEach((warning) => console.warn(`  ! ${warning}`))
}
if (failures.length) {
  console.error(`\n${failures.length} problem(s):`)
  failures.forEach((failure) => console.error(`  x ${failure}`))
  process.exit(1)
}
console.log(`\nStructure OK — ${requiredFiles.length} files, ${docs.length} docs, ${requiredDirectories.length} directories verified.`)
