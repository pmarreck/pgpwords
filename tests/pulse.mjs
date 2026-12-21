import assert from 'node:assert/strict'
import {block} from './edit.mjs'
import {edit} from './guide.mjs'

const {checkPulse} = await import(process.env.GHOSTTY_FRAMES)

async function openTerminal(browser, url, deviceScaleFactor) {
  const page = await browser.newPage({viewport:{width:1280,height:850},deviceScaleFactor})
  // Freeze only the animation timeline. Elm still schedules actual renders.
  await page.addInitScript(() => {
    window.tick = 0
    document.addEventListener('DOMContentLoaded', () => {
      // Capture only the test page's instance before boot opens it.
      const proto = GhosttyWeb.Terminal.prototype
      const open = proto.open
      proto.open = function(host) {
        window.testTerminal = this
        return open.call(this,host)
      }
    })
    const raf = window.requestAnimationFrame
    window.requestAnimationFrame = cb => raf.call(window, () => cb(window.tick))
    performance.now = () => window.tick
  })
  await page.goto(url.href)
  await page.evaluate(() => window.runtime)
  await page.waitForSelector('#editor[aria-busy=false]')
  assert.equal(await page.evaluate(() => devicePixelRatio),deviceScaleFactor)
  return page
}

async function checkGlyph(page) {
  const colors = await page.evaluate('('+checkPulse.toString()+')(window.testTerminal,document.querySelector("#tty"), time => {window.tick=time})')
  assert.equal(colors.length,5)
}

export async function checkCursor(browser, url) {
  const page = await openTerminal(browser,url,1)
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
  const clear = 'rgba(0, 0, 0, 0)'
  assert.equal(styles.host, clear)
  assert.equal(styles.keyboard, clear)
  assert.ok(styles.editable.every(color => color === clear))
  assert.notEqual(styles.hex, clear)
  assert.notEqual(styles.words, clear)
  assert.notEqual(styles.outline, 'none')
  const pos = await block(page)
  assert.ok(pos.x > 0)
  const full = [255,198,0]
  const bare = [25,53,73]
  const half = [140,125.5,36.5]
  async function frame(tick, expected) {
    const pixel = await page.evaluate(async ({tick,pos}) => {
      window.tick = tick
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      const ctx = document.querySelector('#tty canvas').getContext('2d')
      return [...ctx.getImageData(pos.x+2,pos.y+2,1,1).data].slice(0,3)
    }, {tick,pos})
    assert.ok(pixel.every((c,i) => Math.abs(c-expected[i]) <= 1), tick + ' ms ' + pixel + ' expected ' + expected)
    return pixel
  }
  const pulse = []
  for (const [ms,rgb] of [[0,full],[250,half],[500,bare],[750,half],[1000,full],[1500,bare]]) {
    pulse.push(await frame(ms,rgb))
  }
  await page.locator('#hex').focus()
  await frame(1500, full)
  await frame(2000, full)
  await page.locator('#tty textarea').focus()
  await frame(2000, full)
  await frame(2500, bare)
  await page.keyboard.type('8')
  assert.ok((await block(page)).x > pos.x)
  await page.keyboard.press('Backspace')
  await frame(2500, full)
  await frame(3000, bare)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hasFocus', {configurable:true,value:() => false})
    window.dispatchEvent(new Event('blur'))
  })
  await frame(3000, full)
  await frame(3500, full)
  await page.evaluate(() => {
    delete document.hasFocus
    window.dispatchEvent(new Event('focus'))
  })
  await frame(3500, full)
  await frame(4000, bare)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {configurable:true,value:true})
    Object.defineProperty(document, 'visibilityState', {configurable:true,value:'hidden'})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await frame(4000, full)
  await frame(4500, full)
  await page.evaluate(() => {
    delete document.hidden
    delete document.visibilityState
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await frame(4500, full)
  await frame(5000, bare)
  await page.emulateMedia({ reducedMotion:'reduce' })
  await frame(5000, full)
  await frame(5500, full)
  await page.keyboard.type('82 82')
  await edit(page, () => page.keyboard.press('Enter'))
  assert.equal(await page.locator('#words').inputValue(), 'miser Istanbul')
  await page.emulateMedia({ reducedMotion:'no-preference' })
  await page.goto(url.href + '#usage')
  await page.reload()
  await page.evaluate(() => window.runtime)
  await page.waitForSelector('#editor[aria-busy=false]')
  assert.equal(await page.evaluate(() => document.querySelector('#tty').matches(':focus-within')), false)
  await frame(0, full)
  await frame(500, full)
  await frame(1000, full)
  // The shared contract also checks the underlying glyph, native timer,
  // application-hidden cursor and composition with the existing render pass.
  await checkGlyph(page)
  await page.close()
  for (const scale of [1.25,2]) {
    const scaled = await openTerminal(browser,url,scale)
    await scaled.locator('#hex').focus()
    await checkGlyph(scaled)
    await scaled.close()
  }
  console.log('ok cursor glyph at 1x, 1.25x and 2x')
  console.log('ok terminal caret, pulse, blur, visibility, refocus, motion, typing and fragment', JSON.stringify(pulse))
}
