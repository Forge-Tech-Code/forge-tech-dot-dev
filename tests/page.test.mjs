// Checks that belong to this site only. The shared ones are in general.test.mjs and browser.test.mjs.
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'
import { site, DIST, loadPage, cssFiles, serveDist, textOf } from './lib.mjs'

const LANGS = ['en', 'de', 'hr']

describe('page: Forge-Tech', () => {
  test('P01 the switcher reads EN, DE, HR on every page, with this language marked', () => {
    for (const { path: p, lang } of site.pages) {
      const switcher = loadPage(p).document.querySelector('.language-switcher')
      assert.equal(textOf(switcher).replace(/[\s·]+/g, ' '), 'EN DE HR', p)
      assert.equal(textOf(switcher.querySelector('[aria-current]')), lang.toUpperCase(), p)
    }
  })

  test('P02 every page lists all three languages in hreflang, with English as the default', () => {
    for (const { path: p, lang } of site.pages.filter((p) => p.indexable)) {
      const links = [...loadPage(p).document.querySelectorAll('link[hreflang]')]
      const set = Object.fromEntries(links.map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')]))
      const url = (l) => site.origin + p.replace(`/${lang}/`, `/${l}/`)
      assert.deepEqual(set, { ...Object.fromEntries(LANGS.map((l) => [l, url(l)])), 'x-default': url('en') }, p)
    }
  })

  test('P03 the root sends visitors to English', () => {
    assert.match(readFileSync(path.join(DIST, 'index.html'), 'utf8'), /http-equiv=["']?refresh["']? content=["']0; url=https:\/\/forge-tech\.dev\/en\/["']/)
  })

  test('P04 no Sass function is left in the CSS (Dart Sass passes the ones it dropped straight through)', () => {
    assert.equal(cssFiles().length, LANGS.length)
    for (const css of cssFiles()) assert.doesNotMatch(readFileSync(css, 'utf8'), /\b(darken|lighten|saturate|desaturate|map-get|rgba)\((#|\$)/)
  })

  test('P05 every language shows the same projects', () => {
    const projects = (l) => [...loadPage(`/${l}/projects/`).document.querySelectorAll('.project a')].map((a) => a.getAttribute('href'))
    assert.ok(projects('en').length > 0)
    for (const l of LANGS) assert.deepEqual(projects(l), projects('en'), l)
  })
})

describe('page: Forge-Tech in the browser', () => {
  let server
  let browser
  before(async () => {
    server = await serveDist()
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
  })
  after(async () => {
    await browser?.close()
    await server?.close()
  })

  test('P06 the site is dark until the visitor flips it, and the choice sticks', async () => {
    const page = await browser.newPage()
    await page.route('**/*', (r) => (r.request().url().startsWith(server.origin) ? r.continue() : r.abort()))
    const theme = () => page.evaluate(() => document.documentElement.dataset.theme)
    await page.goto(`${server.origin}/en/`)
    assert.equal(await theme(), 'dark')
    await page.locator('#theme-toggle').first().click()
    assert.equal(await theme(), 'light')
    await page.goto(`${server.origin}/en/about/`)
    assert.equal(await theme(), 'light', 'the choice is lost on the next page')
    await page.close()
  })
})
