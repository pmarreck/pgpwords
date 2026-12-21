// Pass the initial Markdown document to Elm as data, without injecting HTML.
function contents(element) {
  return Array.from(element.childNodes, node => node.nodeType === Node.TEXT_NODE ? node.data : {
    tag: node.localName,
    attributes: Object.fromEntries(Array.from(node.attributes, a => [a.name, a.value])),
    children: contents(node)
  })
}

async function boot(factory, source, flags) {
  const node = document.querySelector('#app')
  const app = Elm.Main.init({node, flags:{
    ...flags, hero:contents(node.querySelector('.hero')), rule:contents(node.querySelector('#fallback')),
    guide:contents(node.querySelector('article')), licenses:node.querySelector('#licenses pre').textContent
  }})
  const send = app.ports.event.send
  if (!document.querySelector('#tty')) return
  let engine, terminal, ready
  const first = new Promise(resolve => { ready = resolve })
  function receive(packet) {
    try {
      if (packet.tag === 'paint' && typeof packet.output === 'string' &&
          typeof packet.text === 'string' && /^[ -~]{0,256}$/.test(packet.text) &&
          typeof packet.prompt === 'string' && /^[ -~]{1,16}$/.test(packet.prompt) &&
          [packet.row,packet.column,packet.columns,packet.cursor].every(n => Number.isInteger(n) && n >= 0) &&
          packet.column < packet.columns && packet.cursor <= packet.text.length &&
          packet.row * packet.columns + packet.column === packet.prompt.length + packet.cursor) {
        terminal?.paint(packet)
        ready()
      } else if (packet.tag === 'run' && Number.isSafeInteger(packet.id)) {
        send({tag:'result', id:packet.id, ...engine.execute(packet)})
      } else throw Error('Unknown Elm request')
    } catch (error) {
      send({tag:'failed',reason:error.message})
      ready()
    }
  }
  app.ports.request.subscribe(receive)
  let disposed = false
  const dispose = e => {
    if (e.persisted) return
    disposed = true
    window.removeEventListener('pagehide', dispose)
    app.ports.request.unsubscribe(receive)
    terminal?.dispose()
    engine?.dispose()
  }
  window.addEventListener('pagehide', dispose)
  try {
    engine = await loadCLI(factory(), source)
    if (document.readyState !== 'complete') {
      await new Promise(resolve => window.addEventListener('load', resolve, {once:true}))
    }
    if (disposed) return engine.dispose()
  } catch {
    send({tag:'failed',reason:'The local CLI requires WebAssembly. The examples and CLI guide remain available.'})
    return
  }
  try {
    terminal = await mountTerminal(document.querySelector('#tty'), send)
    if (disposed) return terminal.dispose()
    send({tag:'ready',columns:terminal.columns(),anchor:location.hash.slice(1)})
  } catch {
    send({tag:'terminalError',reason:'Use the editable fields above.'})
  }
  await first
  await new Promise(requestAnimationFrame)
  if (!disposed && !location.hash && document.activeElement === document.body &&
      matchMedia('(min-width: 800px) and (hover:hover)').matches) terminal?.focus()
}
