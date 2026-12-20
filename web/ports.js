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
  if (!document.querySelector('#editor')) return
  let engine, disposed = false
  function receive(packet) {
    try {
      if (packet.tag !== 'run' || !Number.isSafeInteger(packet.id)) throw Error('Unknown Elm request')
      send({tag:'result', id:packet.id, ...engine.execute(packet)})
    } catch {
      send({tag:'failed', reason:'The local CLI could not complete the command. Reload to restart.'})
    }
  }
  const dispose = event => {
    if (event.persisted) return
    disposed = true
    window.removeEventListener('pagehide', dispose)
    app.ports.request.unsubscribe(receive)
    engine?.dispose()
  }
  window.addEventListener('pagehide', dispose)
  try {
    engine = await loadCLI(factory(), source)
    if (document.readyState !== 'complete') {
      await new Promise(resolve => window.addEventListener('load', resolve, {once:true}))
    }
    if (disposed) return engine.dispose()
    app.ports.request.subscribe(receive)
    send({tag:'ready', anchor:location.hash.slice(1)})
  } catch {
    send({tag:'failed',reason:'The local CLI requires WebAssembly. The examples and CLI guide remain available.'})
  }
}
