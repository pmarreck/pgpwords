import { checkSelection } from './selection.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const { chromium } = await import(process.env.PLAYWRIGHT + '/index.mjs')
const url = new URL(process.argv[2], pathToFileURL(process.cwd() + '/'))
const rows = readFileSync('tests/fixtures/pgp_wordlist.tsv', 'utf8').trim().split('\n').slice(1).map(line => line.split('\t'))
assert.equal(rows.length, 256)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })

// The prompt glyphs use the same yellow as the block. Look for a solid
// rectangle inside one cell, so the glyphs alone cannot count as a cursor.
function paintedBlock() {
  const canvas = document.querySelector('#tty canvas')
  const { width, height } = canvas
  const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
  const columns = new Uint16Array(width)
  for (let y = 0; y < height; y++) {
    let run = 0
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x)
      const gold = pixels[i] === 255 && pixels[i+1] === 198 && pixels[i+2] === 0
      columns[x] = gold ? columns[x] + 1 : 0
      run = columns[x] >= 12 ? run + 1 : 0
      if (run >= 6) return true
    }
  }
  return false
}

async function checkCursor() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } })
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  await page.goto(url.href)
  await page.evaluate(() => window.runtime)
  const styles = await page.evaluate(() => {
    const caret = el => getComputedStyle(el).caretColor
    const tty = document.querySelector('#tty')
    return {
      host: caret(tty), keyboard: caret(tty.querySelector('textarea')),
      editable: [...tty.querySelectorAll('[contenteditable]')].map(caret),
      hex: caret(document.querySelector('#hex')), words: caret(document.querySelector('#words')),
      outline: getComputedStyle(tty).boxShadow
    }
  })
  // Advance Ghostty 0.4's 530 ms interval and let its canvas render.
  const frame = async (ms = 530) => {
    await page.clock.runFor(ms)
    return page.evaluate(paintedBlock)
  }
  const focused = [await frame(32), await frame(), await frame(), await frame()]
  await page.locator('#hex').focus()
  const blurred = [await frame(32), await frame(), await frame()]
  await page.locator('#tty textarea').focus()
  const refocused = [await frame(32), await frame()]
  // Model a window losing activation without moving its DOM focus.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => false })
    window.dispatchEvent(new Event('blur'))
  })
  const inactive = [await frame(32), await frame(), await frame()]
  await page.evaluate(() => {
    delete document.hasFocus
    window.dispatchEvent(new Event('focus'))
  })
  const active = [await frame(32), await frame()]
  const clear = 'rgba(0, 0, 0, 0)'
  assert.deepEqual({host: styles.host, keyboard: styles.keyboard, focused, blurred, refocused, inactive, active}, {
    host: clear, keyboard: clear, focused: [true, false, true, false],
    blurred: [true, true, true], refocused: [true, false],
    inactive: [true, true, true], active: [true, false]
  })
  assert.ok(styles.editable.every(color => color === clear))
  assert.notEqual(styles.hex, clear)
  assert.notEqual(styles.words, clear)
  assert.notEqual(styles.outline, 'none')
  await page.keyboard.type('82 82')
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('#words').inputValue(), 'miser Istanbul')
  await page.goto(url.href + '#usage')
  await page.reload()
  await page.evaluate(() => window.runtime)
  assert.equal(await page.evaluate(() => document.querySelector('#tty').matches(':focus-within')), false)
  assert.deepEqual([await frame(32), await frame(), await frame()], [true, true, true])
  await page.close()
  console.log('ok terminal caret, painted blink, blur, refocus, typing and fragment')
}

try {
  await checkSelection(browser, url)
  await checkCursor()
  for (const [width, mode] of [[1280, 'live'], [360, 'live'], [320, 'static'], [390, 'no-wasm']]) {
    const page = await browser.newPage({ viewport: {width, height: 850}, javaScriptEnabled: mode !== 'static', hasTouch: width < 600 })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    if (mode === 'no-wasm') await page.addInitScript(() => { window.WebAssembly = undefined })
    await page.goto(url.href)
    const get = selector => page.locator(selector)
    assert.match(await get('body').innerText(), /topmost travesty/, 'missing initial example')
    assert.equal(await get('#frontmatter').count(), 1)
    assert.equal(JSON.parse(await get('#frontmatter').textContent()).kind, 'guide')
    if (mode !== 'static') await page.evaluate(() => window.runtime)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    if (mode !== 'live') {
      assert.equal(await get('#example').isVisible(), true)
      assert.equal(await get('#editor').isVisible(), false)
      assert.match(await get('body').innerText(), /--endian=big/)
    } else {
      assert.deepEqual(errors, [])
      assert.equal(await get('#tty canvas').count() > 0, true, await get('#state').innerText())
      assert.equal(await page.evaluate(() => !!document.activeElement.closest('#tty')), width > 600)
      assert.equal(await get('#words').inputValue(), 'topmost travesty')
      assert.deepEqual(await get('#pairs strong').allTextContents(), ['topmost', 'travesty'])
      if (process.env.CAPTURE) await page.screenshot({path: process.env.CAPTURE + '/' + width + '.png'})
      await get('#hex').fill('0x82:82')
      assert.equal(await get('#words').inputValue(), 'miser Istanbul')
      await get('#words').fill('TOPMOST istanbul')
      assert.equal(await get('#hex').inputValue(), 'E5 82')
      await get('#words').fill('topmost topmost')
      assert.match(await get('#status').innerText(), /position 1.*expected odd/)
      assert.equal(await get('#hex').inputValue(), '')
      assert.equal(await get('#pairs strong').count(), 0)
      await get('#hex').fill('F')
      assert.match(await get('#status').innerText(), /even number/)
      await get('#hex').fill('gg')
      assert.match(await get('#status').innerText(), /non-hex/)
      await get('#hex').fill('AB'.repeat(17))
      assert.match(await get('#status').innerText(), /16 bytes/)
      await get('#reset').click()
      assert.equal(await get('#hex').inputValue(), 'E5 E5')
      await get('#tty textarea').focus()
      await page.keyboard.type('82 82')
      await page.keyboard.press('Enter')
      assert.equal(await get('#words').inputValue(), 'miser Istanbul')
      await page.keyboard.type('topmost Istanbul')
      await page.keyboard.press('Enter')
      assert.equal(await get('#hex').inputValue(), 'E5 82')
      await get('#reset').click()
      assert.equal(await get('#words').inputValue(), 'topmost travesty')
      if (width > 600) {
        const mismatch = await page.evaluate(rows => {
          const edit = (field, value) => {
            field.value = value
            field.dispatchEvent(new Event('input'))
          }
          const hex = document.querySelector('#hex'), words = document.querySelector('#words')
          for (const [byte, even, odd] of rows) {
            const pair = byte + ' ' + byte, phrase = even + ' ' + odd
            edit(hex, pair)
            if (words.value !== phrase) return [byte, 'encode', words.value]
            edit(words, phrase)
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
      assert.deepEqual(errors, [])
    }
    console.log('ok', width, mode)
    await page.close()
  }
} finally { await browser.close() }
