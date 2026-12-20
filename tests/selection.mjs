import assert from 'node:assert/strict'

export async function checkSelection(browser, url) {
  const page = await browser.newPage({viewport:{width:1360,height:860}, reducedMotion:'reduce'})
  await page.goto(url.href)
  await page.evaluate(() => window.runtime)
  const [x,y,scroll] = await page.evaluate(() => {
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text => {window.copied=text}}})
    document.querySelector('#hex').focus()
    const canvas = document.querySelector('#tty canvas')
    canvas.scrollIntoView({block:'start'})
    const rect = canvas.getBoundingClientRect()
    return [rect.left+3,rect.top+7,scrollY]
  })
  assert.ok(scroll > 0)
  await page.mouse.move(x,y)
  await page.mouse.down()
  const down = await page.evaluate(() => scrollY)
  await page.mouse.move(x+55,y)
  await page.mouse.up()
  const [end,copied] = await page.evaluate(() => [scrollY,window.copied])
  assert.deepEqual({down,end,copied},{down:scroll,end:scroll,copied:'topmos'})
  await page.close()
  console.log('ok scrolled drag', {scroll,down,end,copied})
}
