import assert from 'node:assert/strict'
import {edit} from './guide.mjs'

// @big_o {"function":"edit::block","id":"block","n":"canvas pixels","work":"pixel probes","model":"O(n)"}
export async function block(page) {
  return page.evaluate(async () => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    const canvas = document.querySelector('#tty canvas')
    const {width, height} = canvas
    const data = canvas.getContext('2d').getImageData(0,0,width,height).data
    // A block on a glyph has inverted ink inside the yellow cell.
    // Count the background pixels to locate its origin in the rendered grid.
    const cell = width / Number(document.querySelector('#tty').dataset.columns)
    const line = height / 4
    const found = []
    for (let y = 0; y < height; y += line) {
      for (let x = 0; x < width; x += cell) {
        let gold = 0
        for (let dy = 0; dy < line; dy++) {
          for (let dx = 0; dx < cell; dx++) {
            const i = 4*((y+dy)*width+x+dx)
            if (data[i] === 255 && data[i+1] === 198 && data[i+2] === 0) gold++
          }
        }
        if (gold > cell*line/2) found.push({x,y})
      }
    }
    if (found.length !== 1) throw Error('Expected one solid block, got '+JSON.stringify(found))
    return found[0]
  })
}

export async function checkEdits(browser, url) {
  const page = await browser.newPage({viewport:{width:1360,height:860}, reducedMotion:'reduce'})
  await page.goto(url.href)
  await page.evaluate(() => window.runtime)
  await page.waitForSelector('#editor[aria-busy=false]')
  const tty = page.locator('#tty textarea')
  const enter = () => edit(page, () => page.keyboard.press('Enter'))
  const start = await block(page)
  const results = []
  for (const [initial,...keys] of [
    ['82 82'], ['82 2','ArrowLeft','8'], ['82 082','ArrowLeft','ArrowLeft','Backspace'],
    ['82 802','ArrowLeft','ArrowLeft','Delete']
  ]) {
    await tty.focus()
    await page.keyboard.type(initial)
    const positions = [await block(page)]
    for (const key of keys) {
      await page.keyboard.press(key)
      positions.push(await block(page))
    }
    await enter()
    const hex = await page.locator('#hex').inputValue()
    const words = await page.locator('#words').inputValue()
    results.push({initial, positions, hex, words})
  }
  console.log(JSON.stringify(results))
  for (const {positions,hex,words} of results) {
    assert.equal(hex,'82 82')
    assert.equal(words,'miser Istanbul')
    assert.ok(positions.every(p => p.x >= 0))
    if (positions.length > 1) assert.ok(positions[1].x < positions[0].x)
  }
  const cell = (results[0].positions[0].x-start.x)/5
  assert.ok(cell > 0)
  for (const [i,{positions}] of results.entries()) {
    const offsets = [[5],[4,3,4],[6,5,4,3],[6,5,4,4]][i]
    assert.deepEqual(positions, offsets.map(n => ({x:start.x+cell*n,y:start.y})))
  }
  const key = name => page.keyboard.press(name)
  await page.keyboard.type('8 82')
  for (const name of ['End','ArrowRight','Delete','Home','Backspace','ArrowLeft']) await key(name)
  assert.deepEqual(await block(page),start)
  await key('ArrowRight')
  const draft = await block(page)
  assert.equal(draft.x,start.x+cell)
  await key('ArrowUp')
  assert.equal((await block(page)).x,start.x+5*cell)
  await key('ArrowDown')
  assert.deepEqual(await block(page),draft)
  await tty.evaluate(el => {
    const data = new DataTransfer()
    data.setData('text/plain','2\n')
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
  })
  assert.equal((await block(page)).x,start.x+2*cell)
  await enter()
  assert.equal(await page.locator('#words').inputValue(),'miser Istanbul')
  await page.setViewportSize({width:320,height:700})
  await page.waitForFunction(() => document.querySelector('#tty canvas').width < 300)
  const narrow = Number(await page.locator('#tty').getAttribute('data-columns'))
  const padding = narrow-6
  assert.ok(padding > 0)
  await page.keyboard.type(' '.repeat(padding)+'82 2')
  const wrap = await block(page)
  assert.ok(wrap.y > start.y)
  await key('ArrowLeft')
  const left = await block(page)
  assert.ok(left.y < wrap.y || left.x === wrap.x-cell)
  await page.locator('#words').focus()
  await tty.focus()
  assert.deepEqual(await block(page),left)
  await page.setViewportSize({width:1200,height:860})
  await page.waitForFunction(cols => Number(document.querySelector('#tty').dataset.columns) > cols+2,narrow)
  assert.deepEqual(await block(page),{x:start.x+(padding+3)*cell,y:start.y})
  await key('8')
  await enter()
  assert.equal(await page.locator('#hex').inputValue(),'82 82')
  assert.equal(await page.locator('#words').inputValue(),'miser Istanbul')
  await page.close()
  console.log('ok insertion, deletion, history, paste, wrapping, refocus and resize')
}
