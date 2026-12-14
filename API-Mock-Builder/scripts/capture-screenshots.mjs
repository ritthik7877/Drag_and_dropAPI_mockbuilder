/**
 * Captures real screenshots of the running production build and rasterises the
 * SVG brand assets. Requires a preview server:
 *
 *   npm run build
 *   npm run preview -- --port 4173
 *   npm run screenshots
 *
 * Set CHROME_PATH to override the detected Chrome/Edge binary and BASE_URL to
 * point at a different preview origin.
 */
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import puppeteer from 'puppeteer-core'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const baseUrl = process.env.BASE_URL ?? 'http://localhost:4173'
const screenshotDir = path.join(root, 'assets', 'screenshots')
const publicImages = path.join(root, 'public', 'images')
const publicIcons = path.join(root, 'public', 'icons')

const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean)

const executablePath = chromeCandidates.find((candidate) => existsSync(candidate))
if (!executablePath) {
  console.error('No Chrome/Edge binary found. Set CHROME_PATH and retry.')
  process.exit(1)
}

for (const directory of [screenshotDir, publicImages, publicIcons]) mkdirSync(directory, { recursive: true })

const field = (type, key, extra = {}) => ({
  id: crypto.randomUUID(),
  key,
  type,
  mode: 'fixed',
  fixedValue: type === 'boolean' ? 'true' : type === 'number' ? '0' : '',
  repeatCount: 3,
  children: [],
  ...extra,
})

const demoEndpoints = [
  {
    id: crypto.randomUUID(),
    name: 'Users',
    method: 'GET',
    path: '/api/users',
    statusCode: 200,
    delayMs: 240,
    enabled: true,
    fields: [field('array', 'users', {
      repeatCount: 4,
      children: [
        field('uuid', 'id', { mode: 'random' }),
        field('name', 'name', { mode: 'random' }),
        field('email', 'email', { mode: 'random' }),
        field('string', 'role', { fixedValue: 'Developer' }),
        field('boolean', 'active', { mode: 'random' }),
        field('date', 'joined', { mode: 'random' }),
      ],
    })],
  },
  {
    id: crypto.randomUUID(),
    name: 'User detail',
    method: 'GET',
    path: '/api/users/:id',
    statusCode: 200,
    delayMs: 180,
    enabled: true,
    fields: [
      field('string', 'id', { fixedValue: '{{id}}' }),
      field('name', 'name', { fixedValue: 'Ritthik R B' }),
      field('string', 'role', { fixedValue: 'Developer' }),
      field('string', 'status', { fixedValue: 'online' }),
    ],
  },
  {
    id: crypto.randomUUID(),
    name: 'Create user',
    method: 'POST',
    path: '/api/users',
    statusCode: 201,
    delayMs: 320,
    enabled: true,
    fields: [
      field('string', 'message', { fixedValue: 'User created successfully' }),
      field('uuid', 'id', { mode: 'random' }),
    ],
  },
  {
    id: crypto.randomUUID(),
    name: 'Products',
    method: 'GET',
    path: '/api/products',
    statusCode: 200,
    delayMs: 300,
    enabled: true,
    fields: [field('array', 'products', {
      repeatCount: 5,
      children: [
        field('uuid', 'id', { mode: 'random' }),
        field('name', 'name', { mode: 'random' }),
        field('number', 'price', { fixedValue: '49' }),
        field('image', 'image', { mode: 'random' }),
      ],
    })],
  },
]

const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})

const page = await browser.newPage()
await page.setViewport({ width: 1600, height: 1050, deviceScaleFactor: 1 })
await page.goto(baseUrl, { waitUntil: 'networkidle0' })

await page.evaluate(async (endpoints) => {
  await new Promise((resolve, reject) => {
    const request = indexedDB.open('api-mock-builder', 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('endpoints')) {
        request.result.createObjectStore('endpoints', { keyPath: 'id' })
      }
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('endpoints', 'readwrite')
      const store = tx.objectStore('endpoints')
      store.clear()
      endpoints.forEach((endpoint, index) => store.put({ ...endpoint, _order: index }))
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onerror = () => reject(tx.error)
    }
  })
}, demoEndpoints)

async function loadTheme(theme) {
  await page.evaluate((value) => localStorage.setItem('amb-theme', value), theme)
  await page.reload({ waitUntil: 'networkidle0' })
  await page.waitForSelector('.field-node', { timeout: 15000 })
  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), { timeout: 15000 }).catch(() => {})
}

await loadTheme('dark')
await page.screenshot({ path: path.join(screenshotDir, 'workspace-dark.png'), fullPage: true })
await page.$eval('.preview', (element) => element.scrollIntoView({ block: 'center' }))
await (await page.$('.preview')).screenshot({ path: path.join(screenshotDir, 'json-preview-dark.png') })
await (await page.$('.endpoint-form')).screenshot({ path: path.join(screenshotDir, 'endpoint-configuration.png') })

const testerButton = await page.$('.tester .primary')
if (testerButton) {
  await testerButton.click()
  await page.waitForFunction(() => /^2\d\d/.test(document.querySelector('.response-meta span')?.textContent ?? ''), { timeout: 15000 }).catch(() => {})
  await (await page.$('.bottom-grid')).screenshot({ path: path.join(screenshotDir, 'request-tester.png') })
  const status = await page.$eval('.response-meta span', (element) => element.textContent)
  console.log(`Tester response: ${status}`)
}

await loadTheme('light')
await page.screenshot({ path: path.join(screenshotDir, 'workspace-light.png'), fullPage: true })

await page.setViewport({ width: 420, height: 900, deviceScaleFactor: 1 })
await loadTheme('dark')
await page.screenshot({ path: path.join(screenshotDir, 'workspace-mobile.png'), fullPage: true })

// Rasterise brand assets from their SVG sources.
const assetPage = await browser.newPage()
async function renderSvg(source, output, width, height, transparent = false) {
  await assetPage.setViewport({ width, height, deviceScaleFactor: 1 })
  await assetPage.goto(pathToFileURL(path.join(root, source)).href, { waitUntil: 'load' })
  await assetPage.screenshot({ path: output, omitBackground: transparent, clip: { x: 0, y: 0, width, height } })
  console.log(`Rendered ${path.relative(root, output)}`)
}

await renderSvg('assets/banners/og-banner.svg', path.join(publicImages, 'og-banner.png'), 1200, 630)
await renderSvg('public/icons/app-icon.svg', path.join(publicIcons, 'icon-512.png'), 512, 512)
await renderSvg('public/icons/app-icon.svg', path.join(publicIcons, 'icon-192.png'), 192, 192)

await browser.close()
console.log('Screenshots and brand assets captured.')
