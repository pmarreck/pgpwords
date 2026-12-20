// @big_o {"function":"explorer::pairs","id":"pair_rows","n":"bytes","work":"CLI pair lookups","model":"O(n)"}
function pairs(hex, run) {
  return hex.map((byte, offset) => {
    const [even, odd] = run('--encode', byte + byte).split(' ')
    return {byte, offset, even, odd}
  })
}

// @big_o {"function":"explorer::draw","id":"draw","n":"bytes","work":"table rows","model":"O(n)"}
function draw(table, rows) {
  table.replaceChildren()
  for (const {byte, offset, even, odd} of rows) {
    const tr = table.insertRow()
    const parity = offset % 2
    tr.className = parity ? 'odd' : 'even'
    tr.insertCell().textContent = offset + (parity ? ' odd' : ' even')
    tr.insertCell().textContent = byte
    for (const [i, word] of [even, odd].entries()) {
      const cell = tr.insertCell()
      if (i === parity) cell.append(document.createElement('strong'))
      ;(cell.firstChild || cell).textContent = word
    }
  }
}

async function start(factory, source) {
  const q = sel => document.querySelector(sel)
  const hex = q('#hex'), words = q('#words'), table = q('#pairs')
  const run = await loadCLI(factory, source)
  let show = () => {}
  // @big_o {"function":"explorer::edit","id":"edit","n":"characters","work":"input and output characters","model":"O(n)"}
  function edit(field) {
    const encoding = field === hex
    const target = encoding ? words : hex
    target.value = ''
    target.removeAttribute('aria-invalid')
    field.removeAttribute('aria-invalid')
    q('#status').textContent = ''
    table.replaceChildren()
    try {
      const value = field.value.trim()
      if (!value) throw Error('Enter hex bytes or PGP words.')
      if (value.length > 256 || (!encoding && value.split(/\s+/).length > 16))
        throw Error('Try up to 16 bytes or words (256 characters).')
      const phrase = encoding ? run('--encode', value) : value
      if (!phrase) throw Error('Enter at least one byte.')
      if (phrase.split(/\s+/).length > 16) throw Error('Try up to 16 bytes.')
      const bytes = run('--decode', phrase).match(/../g)
      const compact = bytes.join('')
      target.value = encoding ? phrase : bytes.join(' ')
      draw(table, pairs(bytes, run))
      q('#status').textContent = bytes.length + (bytes.length === 1 ? ' byte' : ' bytes') + ' · Stock PGP word list'
      return encoding ? phrase : compact
    } catch (err) {
      field.setAttribute('aria-invalid', 'true')
      q('#status').textContent = err.message
      return err.message
    }
  }
  // @big_o {"function":"explorer::enter","id":"enter","n":"characters","work":"characters parsed","model":"O(n)"}
  function enter(value) {
    const field = /^[0-9a-fx\s:_-]+$/i.test(value) ? hex : words
    field.value = value
    return edit(field)
  }
  const reset = () => show(enter(hex.defaultValue))
  hex.oninput = () => show(edit(hex))
  words.oninput = () => show(edit(words))
  q('#reset').onclick = reset
  for (const button of document.querySelectorAll('[data-example]')) {
    button.onclick = () => show(enter(button.dataset.example))
  }
  reset()
  q('#editor').hidden = false
  q('#state').textContent = 'Local Lua · WASM'
  try {
    show = await mountTerminal(q('#tty'), 'pgp> ', enter)
    q('#prompt').hidden = false
    show(words.value)
  } catch (error) {
    q('#tty').hidden = true
    q('#state').textContent = 'Local Lua · terminal unavailable'
    console.warn(error)
  }
}
