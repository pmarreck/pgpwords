import assert from 'node:assert/strict'

export async function checkSelection(browser, url) {
  await checkDrag(browser, url, 'pixels')
  await checkDrag(browser, url, 'cells')
}

async function checkDrag(browser, url, unit) {
  const page = await browser.newPage({viewport:{width:1360,height:860}, reducedMotion:'reduce'})
  await page.goto(url.href)
  await page.evaluate(() => window.runtime)
  const [x,y,scroll,cell] = await page.evaluate(() => {
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text => {window.copied=text}}})
    document.querySelector('#hex').focus()
    const canvas = document.querySelector('#tty canvas')
    canvas.scrollIntoView({block:'start'})
    const rect = canvas.getBoundingClientRect()
    const host = document.querySelector('#tty')
    if (rect.width > host.clientWidth) throw Error('Terminal clipped')
    return [rect.left,rect.top+7,scrollY,rect.width/Number(host.dataset.columns)]
  })
  assert.ok(Number.isInteger(cell) && cell > 3)
  assert.ok(scroll > 0)
  // Keep the reported 3→58 px drag and independently demand six cells.
  // Ghostty includes the end cell, whose index varies with the font.
  const endpoint = unit === 'pixels' ? 58 : Math.floor(5.5 * cell)
  const expected = unit === 'pixels' ? 'topmost travesty'.slice(0,Math.floor(58/cell)+1) : 'topmos'
  await page.mouse.move(x+3,y)
  await page.mouse.down()
  const down = await page.evaluate(() => scrollY)
  await page.mouse.move(x+endpoint,y)
  await page.mouse.up()
  const [end,copied] = await page.evaluate(() => [scrollY,window.copied])
  assert.deepEqual({down,end,copied},{down:scroll,end:scroll,copied:expected})
  await page.close()
  console.log('ok scrolled drag', {unit,cell,scroll,down,end,copied})
}
