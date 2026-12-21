import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {openSync, closeSync, readFileSync} from 'node:fs'

// Give both runtimes identical stdin even for commands which never read it.
// A pipe writer can race an early exit. A fresh regular file descriptor has
// no writer and starts every invocation at offset zero.
function nativeCLI(args, fixture) {
  const fd = openSync(fixture,'r')
  try {
    const result = spawnSync(process.env.PGPWORDS || './bin/pgpwords', args, {
      stdio:[fd,'pipe','pipe'], encoding:'utf8'
    })
    assert.equal(result.error, undefined)
    assert.equal(result.signal, null)
    return result
  } finally {
    closeSync(fd)
  }
}

// Wait for the Elm render that answers this specific input.
export async function edit(page, action) {
  const previous = await page.locator('#editor').getAttribute('data-id')
  await action()
  await page.waitForFunction(id => {
    const editor = document.querySelector('#editor')
    return editor && editor.dataset.id !== id && editor.getAttribute('aria-busy') === 'false'
  }, previous)
}

export async function checkGuide(browser, url) {
  for (const width of [320, 390, 1440, 3440]) {
    const page = await browser.newPage({viewport:{width,height:width === 3440 ? 1440 : 900},hasTouch:width < 600})
    const errors = []
    page.on('pageerror',e => errors.push(e.message))
    page.on('console',e => { if (e.type() === 'error') errors.push(e.text()) })
    await page.goto(url.href)
    await page.evaluate(() => window.runtime)
    await page.waitForSelector('#editor[aria-busy=false]')
    const get = sel => page.locator(sel)
    assert.equal(await page.evaluate(() => typeof Elm.Main.init), 'function')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('button:enabled,a,summary')].every(node => getComputedStyle(node).cursor === 'pointer')), true)
    assert.equal(await get('.command button').evaluate(button => {
      const range = document.createRange()
      range.selectNodeContents(button)
      return range.getClientRects().length
    }),1,'Run label should fit one line')
    if (width === 3440) {
      const [left, right, guide] = await page.evaluate(() => ['#inputs','#console','article'].map(selector => document.querySelector(selector).getBoundingClientRect().x))
      assert.ok(right-left > 900 && guide-right > 500)
    }
    if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE+'/'+width+'.png'})
    const summary = get('#licenses summary')
    await summary.scrollIntoViewIfNeeded()
    const bounds = await summary.boundingBox()
    for (const offset of [8,bounds.width/2,bounds.width-5]) {
      const pt = {x:bounds.x+offset,y:bounds.y+bounds.height/2}
      await page.mouse.move(pt.x,pt.y)
      assert.equal(await page.evaluate(({x,y}) => getComputedStyle(document.elementFromPoint(x,y)).cursor, pt),'pointer')
    }
    if (width < 600) await summary.tap()
    else { await summary.focus(); await page.keyboard.press('Enter') }
    assert.equal(await get('#licenses').evaluate(node => node.open),true)
    await page.keyboard.press('Escape')
    await page.context().setOffline(true)
    await edit(page, () => get('#hex').fill('9A 01'))
    await get('#hex').press('Home')
    await get('#hex').press('ArrowRight')
    await edit(page, () => get('#hex').press('Delete'))
    assert.equal(await get('#hex').inputValue(),'9 01')
    assert.match(await get('#status').innerText(),/even number/)
    await edit(page, () => get('#hex').press('b'))
    assert.equal(await get('#hex').inputValue(),'9b 01')
    await get('#invocation').fill("pgpwords -e '82")
    await edit(page, () => get('#invocation').press('Enter'))
    assert.match(await get('#result').innerText(), /Close the quoted argument/)
    await get('#invocation').fill("pgpwords -e '82 82'")
    await edit(page, () => get('#console form button').click())
    assert.equal(await get('#result').innerText(),'miser Istanbul')
    if (width === 1440) {
      const input = get('#invocation')
      for (const [line,...keys] of [
        ['82 82'], ['82 2','ArrowLeft','8'], ['82 082','ArrowLeft','ArrowLeft','Backspace'],
        ['82 802','ArrowLeft','ArrowLeft','Delete']
      ]) {
        await input.fill(line)
        for (const key of keys) await input.press(key)
        assert.equal(await input.inputValue(),'82 82')
        await edit(page, () => input.press('Enter'))
        assert.equal(await get('#words').inputValue(),'miser Istanbul')
        assert.equal(await get('#hex').inputValue(),'82 82')
      }
      const complete = 'tests/fixtures/complete.hex'
      const partial = 'tests/fixtures/partial.hex'
      await get('#console summary').click()
      await get('#stdin').fill(readFileSync(complete,'utf8'))
      for (const [command,args] of [
        ['pgpwords --encode --endian=big 6A:3C',['--encode','--endian=big','6A:3C']],
        ['--bogus',['--bogus']],
        ["--decode 'topmost Istanbul'",['--decode','topmost Istanbul']],
        ['--encode -',['--encode','-']],
        ['--encode @stdin',['--encode','@stdin']],
        ['--help',['--help']],
        ['--about',['--about']],
        ['--decode xyz',['--decode','xyz']],
        ['aa de 29',['aa','de','29']]
      ]) {
        const native = nativeCLI(args,complete)
        await get('#tty textarea').focus()
        await page.keyboard.type(command)
        await edit(page, () => page.keyboard.press('Enter'))
        assert.equal(await get('#result').textContent(), (native.stderr || native.stdout).trimEnd(), command)
        assert.equal(await get('#exit').innerText(), 'Exit '+native.status, command)
      }
      await get('#stdin').fill(readFileSync(partial,'utf8'))
      const streamed = nativeCLI(['--encode','-'],partial)
      assert.equal(streamed.status,1)
      assert.match(streamed.stderr,/even number/)
      assert.ok(streamed.stdout.trim())
      await get('#invocation').fill('pgpwords --encode -')
      await edit(page, () => get('#invocation').press('Enter'))
      assert.equal(await get('#result').textContent(), streamed.stdout.trimEnd()+'\n'+streamed.stderr.trimEnd())
      assert.equal(await get('#exit').innerText(),'Exit '+streamed.status)
      await edit(page, () => get('#reset').click())
      assert.equal(await get('#stdin').inputValue(),'')
      assert.equal(await get('#words').inputValue(),'topmost travesty')
      await edit(page, () => get('#console .row button').click())
      assert.match(await get('#result').textContent(), /^Usage: pgpwords/)
      assert.equal(await get('#exit').innerText(),'Exit 0')
      await page.evaluate(() => { document.body.style.zoom='200%' })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth), true)
    }
    assert.deepEqual(errors,[])
    await page.close()
    console.log('ok Elm guide', width)
  }
}
