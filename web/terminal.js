async function mountTerminal(host, prompt, submit) {
  await GhosttyWeb.init()
  const term = new GhosttyWeb.Terminal({
    cols: 38, rows: 4, fontSize: 15, fontFamily: '"Berkeley Mono", "DejaVu Sans Mono", ui-monospace, monospace',
    theme: {background: '#193549', foreground: '#ffffff', yellow: '#ffc600', cursor: '#ffc600'}
  })
  host.hidden = false
  // Ghostty's open() unconditionally calls focus(), including a deferred
  // second focus. Intercept the call before either can open a soft keyboard.
  const focus = term.focus
  term.focus = () => {}
  try { term.open(host) } finally { term.focus = focus }
  // Ghostty draws the block. The keyboard textarea can retain DOM focus
  // while another window is active, so track both kinds of focus.
  const syncCursor = () => {
    term.options.cursorBlink = document.hasFocus() && host.matches(':focus-within')
  }
  host.addEventListener('focusin', syncCursor)
  host.addEventListener('focusout', syncCursor)
  window.addEventListener('focus', syncCursor)
  window.addEventListener('blur', syncCursor)
  syncCursor()
  // Match the rendered grid even when a fallback font has wider cells.
  const fit = () => {
    const cell = term.renderer.getMetrics().width
    const cols = Math.max(1, Math.floor(host.clientWidth / cell))
    term.resize(cols, 4)
    host.dataset.columns = String(term.cols)
  }
  fit()
  new ResizeObserver(fit).observe(host)
  host.querySelector('textarea').setAttribute('aria-label', 'Type hex bytes or PGP words and press Enter')
  let line = ''
  const ask = () => term.write('\x1b[33m' + prompt + '\x1b[0m')
  // @big_o {"function":"terminal::show","id":"console","n":"result characters","work":"characters written","model":"O(n)"}
  function show(message) {
    line = ''
    term.reset()
    term.writeln(message.replace(/[\x00-\x1f\x7f-\x9f]/g, ' '))
    ask()
  }
  // @big_o {"function":"terminal::type","id":"keyboard","n":"characters received","work":"characters consumed","model":"O(n)"}
  term.onData(function type(data) {
    if (data.startsWith('\x1b')) return
    if (data.length > 256) return show('Input too long.')
    for (const c of data) {
      if (c === '\r' || c === '\n') {
        show(submit(line))
        return
      }
      if (c === '\x7f' || c === '\b') {
        if (line) { line = line.slice(0, -1); term.write('\b \b') }
      } else if (/^[ -~]$/.test(c)) {
        if (line.length === 256) return show('Input too long.')
        line += c
        term.write(c)
      }
    }
  })
  if (matchMedia('(min-width: 800px) and (hover: hover)').matches &&
      !location.hash && document.activeElement === document.body) {
    host.querySelector('textarea').focus({preventScroll: true})
  }
  return show
}
