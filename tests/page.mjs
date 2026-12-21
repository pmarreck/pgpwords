import {checkEdits} from './edit.mjs'
import {checkCursor} from './pulse.mjs'
import {checkSelection} from './selection.mjs'
import {checkGuide, edit} from './guide.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const { chromium } = await import(process.env.PLAYWRIGHT + '/index.mjs')
const url = new URL(process.argv[2], pathToFileURL(process.cwd() + '/'))
const rows = readFileSync('tests/fixtures/pgp_wordlist.tsv', 'utf8').trim().split('\n').slice(1).map(line => line.split('\t'))
assert.equal(rows.length, 256)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })

const errors = []

try {
  const checked = {
    async newPage(options) {
      const page = await browser.newPage(options)
      page.on('pageerror', e => errors.push(e.message))
      page.on('console', e => { if (e.type() === 'error') errors.push(e.text()) })
      return page
    }
  }
  await checkSelection(checked, url)
  await checkEdits(checked, url)
  await checkCursor(checked, url)
  await checkGuide(browser, url)
  for (const [width, mode] of [[1280, 'live'], [360, 'live'], [320, 'static'], [390, 'no-wasm']]) {
    const page = await browser.newPage({ viewport: {width, height: 850}, javaScriptEnabled: mode !== 'static', hasTouch: width < 600 })
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
    page.on('pageerror', e => errors.push(e.message))
    if (mode === 'no-wasm') await page.addInitScript(() => { window.WebAssembly = undefined })
    await page.goto(url.href)
    const get = selector => page.locator(selector)
    assert.match(await get('body').innerText(), /topmost travesty/, 'missing initial example')
    assert.equal(await get('#frontmatter').count(), 1)
    assert.equal(JSON.parse(await get('#frontmatter').textContent()).kind, 'guide')
    if (mode !== 'static') await page.evaluate(() => window.runtime)
    if (mode === 'live') await page.waitForSelector('#editor[aria-busy=false]')
    if (mode === 'no-wasm') await page.waitForSelector('#fallback')
    const credit = get('footer a[href="https://usgraphics.com/products/berkeley-mono"]')
    assert.equal(await credit.isVisible(), true)
    assert.equal(await credit.innerText(), 'Berkeley Mono')
    assert.match(await get('footer').innerText(), /Berkeley Mono by U\.S\. Graphics Company/)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    if (mode !== 'live') {
      assert.equal(await get('#example').isVisible(), true)
      assert.equal(await get('#editor').isVisible(), false)
      assert.match(await get('body').innerText(), /--endian=big/)
    } else {
      assert.deepEqual(errors, [])
      assert.equal(await get('#tty canvas').count(),1,await get('#state').innerText())
      assert.equal(await page.evaluate(() => !!document.activeElement.closest('#tty')), width > 600)
      assert.equal(await get('#words').inputValue(), 'topmost travesty')
      assert.deepEqual(await get('#pairs strong').allTextContents(), ['topmost', 'travesty'])
      if (process.env.CAPTURE) await page.screenshot({path: process.env.CAPTURE + '/' + width + '.png'})
      await edit(page, () => get('#hex').fill('0x82:82'))
      assert.equal(await get('#words').inputValue(), 'miser Istanbul')
      await edit(page, () => get('#words').fill('TOPMOST istanbul'))
      assert.equal(await get('#hex').inputValue(), 'E5 82')
      await edit(page, () => get('#words').fill('topmost topmost'))
      assert.match(await get('#status').innerText(), /position 1.*expected odd/)
      assert.equal(await get('#hex').inputValue(), '')
      assert.equal(await get('#pairs strong').count(), 0)
      await edit(page, () => get('#hex').fill('F'))
      assert.match(await get('#status').innerText(), /even number/)
      await edit(page, () => get('#hex').fill('gg'))
      assert.match(await get('#status').innerText(), /non-hex/)
      await edit(page, () => get('#hex').fill('AB'.repeat(17)))
      assert.match(await get('#status').innerText(), /16 bytes/)
      await edit(page, () => get('#reset').click())
      assert.equal(await get('#hex').inputValue(), 'E5 E5')
      await edit(page, () => get('.presets button').first().click())
      assert.equal(await get('#words').inputValue(), 'miser Istanbul')
      await edit(page, () => get('.presets button').last().click())
      assert.match(await get('#status').innerText(), /position 0/)
      await edit(page, () => get('#reset').click())
      assert.equal(await get('#words').inputValue(), 'topmost travesty')
      await get('#tty textarea').focus()
      await page.keyboard.type('82 82')
      await edit(page, () => page.keyboard.press('Enter'))
      assert.equal(await get('#words').inputValue(),'miser Istanbul')
      await page.keyboard.type('topmost Istanbul')
      await edit(page, () => page.keyboard.press('Enter'))
      assert.equal(await get('#hex').inputValue(),'E5 82')
      await edit(page, () => get('#reset').click())
      assert.equal(await get('#words').inputValue(),'topmost travesty')
      if (width > 600) {
        const mismatch = await page.evaluate(async rows => {
          const editor = document.querySelector('#editor')
          const updateField = (field, value) => new Promise(resolve => {
            const id = editor.dataset.id
            const observer = new MutationObserver(() => {
              if (id !== editor.dataset.id && editor.getAttribute('aria-busy') === 'false') {
                observer.disconnect()
                resolve()
              }
            })
            observer.observe(editor,{attributes:true})
            field.value = value
            field.dispatchEvent(new Event('input'))
          })
          const hex = document.querySelector('#hex'), words = document.querySelector('#words')
          for (const [byte, even, odd] of rows) {
            const pair = byte + ' ' + byte, phrase = even + ' ' + odd
            await updateField(hex, pair)
            if (words.value !== phrase) return [byte, 'encode', words.value]
            await updateField(words, phrase)
            if (hex.value !== pair) return [byte, 'decode', hex.value]
          }
          return null
        }, rows)
        assert.equal(mismatch, null)
      }
      await get('a[href="#usage"]').first().click()
      assert.equal(new URL(page.url()).hash, '#usage')
      await page.goBack()
      assert.equal(page.url(), url.href)
      await page.goForward()
      assert.equal(new URL(page.url()).hash, '#usage')
      await page.reload()
      await page.waitForSelector('#editor[aria-busy=false]')
      assert.equal(new URL(page.url()).hash, '#usage')
      const top = await get('#usage').evaluate(el => el.getBoundingClientRect().top)
      assert.ok(top >= 0 && top <= 23, 'Reload should align the Usage heading, got '+top)
      assert.deepEqual(errors, [])
    }
    assert.deepEqual(errors, [])
    console.log('ok', width, mode)
    await page.close()
  }
} finally { await browser.close() }
