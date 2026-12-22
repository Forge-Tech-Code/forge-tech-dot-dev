// Browser checks, in headless Chromium against dist/ served locally. Every
// request to another origin (maps, social embeds) is blocked, so the run never
// depends on the network and only this site's own code can fail it.
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { chromium } from 'playwright'
import { site, serveDist } from './lib.mjs'

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js')

let server
let browser

before(async () => {
  server = await serveDist()
  // CHROMIUM_PATH lets a machine with its own Chromium skip `playwright install`.
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
})

after(async () => {
  await browser?.close()
  await server?.close()
})

async function open(urlPath, width, colorScheme = 'light') {
  const page = await browser.newPage({ viewport: { width, height: 800 }, colorScheme })
  const problems = []
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin === server.origin) return route.continue()
    if (url.origin !== site.origin) return route.abort()
    // A file named by the site's full address (Hugo does this): serve the build's copy.
    const response = await route.fetch({ url: server.origin + url.pathname })
    return route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } })
  })
  page.on('pageerror', (e) => problems.push(`uncaught: ${e.message}`))
  page.on('console', (m) => {
    // Blocked third-party requests log "Failed to load resource"; local
    // failures are caught by the response check below instead.
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`console: ${m.text()}`)
  })
  page.on('response', (r) => {
    if ([server.origin, site.origin].includes(new URL(r.url()).origin) && r.status() >= 400) problems.push(`${r.status()} ${r.url()}`)
  })
  await page.goto(server.origin + urlPath, { waitUntil: 'networkidle' })
  return { page, problems }
}

for (const p of site.pages) {
  describe(`browser: ${p.path}`, () => {
    test('23 loads and hydrates with no errors and no failed local requests', async () => {
      const { page, problems } = await open(p.path, 1280)
      // Scroll the whole page so lazy images and scroll-triggered code run.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) {
          window.scrollTo(0, y)
          await new Promise((r) => setTimeout(r, 30))
        }
      })
      await page.waitForLoadState('networkidle')
      await page.close()
      assert.deepEqual(problems, [])
    })

    for (const width of [320, 390, 768, 1280]) {
      test(`24 no horizontal scroll at ${width}px`, async () => {
        const { page } = await open(p.path, width)
        // Freeze animations so a pulsing or sliding element can't make the
        // measurement depend on timing.
        await page.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; }' })
        const overflow = await page.evaluate(() => {
          const W = document.documentElement.clientWidth
          const culprits = [...document.querySelectorAll('body *')]
            .filter((el) => el.getBoundingClientRect().right > W + 1 && el.getBoundingClientRect().width > 0)
            .filter((el) => !el.closest('[class*="overflow-hidden"]'))
            .slice(0, 3)
            .map((el) => `<${el.tagName.toLowerCase()} class="${String(el.className.baseVal ?? el.className).slice(0, 60)}">`)
          return { by: document.documentElement.scrollWidth - W, culprits }
        })
        await page.close()
        assert.ok(overflow.by <= 0, `page scrolls sideways by ${overflow.by}px; widest: ${overflow.culprits.join(' ')}`)
      })
    }

    test('27 axe finds no serious accessibility problem, on a phone or a desktop, light or dark', async () => {
      const found = []
      for (const [width, scheme] of [[390, 'light'], [1280, 'light'], [1280, 'dark']]) {
        const { page } = await open(p.path, width, scheme)
        // End every animation: text that is still fading in has no real contrast.
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; }' })
        await page.addScriptTag({ path: AXE })
        const violations = await page.evaluate(async (off) => {
          const rules = Object.fromEntries(off.map((id) => [id, { enabled: false }]))
          return (await window.axe.run(document, { resultTypes: ['violations'], rules })).violations
        }, Object.keys(site.axeOff ?? {}))
        await page.close()
        for (const v of violations.filter((v) => ['serious', 'critical'].includes(v.impact))) {
          found.push(`${width}px ${scheme} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')} (${v.nodes.length}) ${v.nodes[0].any[0]?.message ?? v.help}`)
        }
      }
      assert.deepEqual(found, [])
    })
  })
}
