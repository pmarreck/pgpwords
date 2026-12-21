// Ghostty owns this mount. Elm owns the command, history, selection of
// output and the insertion point. The adapter fits and draws each frame.
async function mountTerminal(host, send) {
  await GhosttyWeb.init()
  const term = new GhosttyWeb.Terminal({
    cols:38, rows:4, fontSize:16, fontFamily:ghosttyFont,
    theme:{background:'#193549',foreground:'#ffffff',yellow:'#ffc600',cursor:'#ffc600',cursorAccent:'#193549'}
  })
  let mounted = false
  const adapter = openGhostty(term,host,{
    rows:4, label:'Type hex, PGP words or pgpwords arguments and press Enter',
    onData:data => send({tag:'keys',data:data.slice(0,256)}),
    onPaste:data => send({tag:'paste',data:data.slice(0,256)}),
    onFit:columns => {
      host.dataset.columns = String(columns)
      if (mounted) send({tag:'resize',columns})
    }
  })
  mounted = true
  const keyboard = host.querySelector('textarea')
  keyboard.setAttribute('aria-describedby','prompt')
  function paint({output,prompt,text,cursor,columns}) {
    if (term.cols !== columns) return
    // Echo one line. The transcript also includes long and multiline output.
    const echo = output.split('\n',1)[0].replace(/[^ -~]/g,' ').slice(0,columns-1)
    adapter.paint({output:[echo],prefix:prompt,text,cursor})
  }
  return {
    paint, dispose:adapter.dispose, columns:() => term.cols,
    focus:() => keyboard.focus({preventScroll:true})
  }
}
