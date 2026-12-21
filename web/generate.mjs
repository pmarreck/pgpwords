import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const [out, runtime, fonts, commit, revision, elm, adapter] = process.argv.slice(2)
const read = path => fs.readFileSync(path, 'utf8')
const url = 'https://pmarreck.github.io/pgpwords/'
// @big_o {"function":"generate::markup","id":"markdown","n":"Markdown bytes","work":"bytes passed to Pandoc","model":"O(n)"}
const markup = input => execFileSync('pandoc', ['-f','gfm','-t','html5','--no-highlight'], { input, encoding: 'utf8' })
// @big_o {"function":"generate::json","id":"serialize","n":"serialized characters","work":"characters escaped","model":"O(n)"}
const json = value => JSON.stringify(value).replaceAll('<', '\\u003c')
// @big_o {"function":"generate::escape","id":"escape","n":"characters","work":"characters escaped","model":"O(n)"}
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"','&quot;')
const markdown = read('README.md')
const [title, lead, example, rule] = markdown.split('\n\n')
const [, input, phrase] = example.match(/pgpwords --encode '([^']+)'\n# (.+)/)
const [first, second] = input.split(' ')
const [, odd] = phrase.split(' ')
if (first !== second || !odd) throw Error('The opening must show a repeated byte')
const description = escape(lead.replaceAll('`',''))
const license = ['pgpwords', read('LICENSE'), 'Wasmoon', read(runtime+'/lua/LICENSE'),
  read(elm+'/licenses'), 'ghostty-web', read(runtime+'/terminal/LICENSE'), 'Lua and libghostty (MIT)',
  'Copyright (c) 1994-2026 Lua.org, PUC-Rio',
  'Copyright (c) 2024 Mitchell Hashimoto, Ghostty contributors',
  read('LICENSE').slice(read('LICENSE').indexOf('Permission is hereby granted'))].join('\n')
const pieces = {
  TITLE: escape(title.slice(2)), DESCRIPTION: description, URL: url,
  META: json({schema:1, kind:'guide', language:'en', sources:['README.md','bin/pgpwords'], commit, revision}),
  REVISION: revision, LEAD: markup(lead), EXAMPLE: markup(example), RULE: markup(rule),
  GUIDE: markup(markdown.slice(markdown.indexOf('## Usage'))),
  HEX: escape(input), WORDS: escape(phrase), LICENSE: escape(license),
  WASMOON: read(runtime+'/lua/dist/index.js'),
  WASM: fs.readFileSync(runtime+'/lua/dist/glue.wasm').toString('base64'),
  GHOSTTY: read(runtime+'/terminal/dist/ghostty-web.umd.cjs'),
  ELM: read(elm+'/elm.js'),
  RESPONSIVE: read('web/responsive.css'),
  SOURCE: json(read('bin/pgpwords')),
  // Inline the standalone ES module in the same offline script as its consumer.
  APP: [read(adapter).replace(/^export /gm,''),read('web/engine.js'),read('web/terminal.js'),read('web/ports.js')].join('\n')
}
const html = read('web/page.html').replace(/@@([A-Z]+)@@/g, (_, key) => {
  if (!Object.hasOwn(pieces, key)) throw Error('Unknown template field '+key)
  return pieces[key]
})
// Emscripten sets HOME in its memory filesystem to /home/web_user.
if (/<\/script/i.test(pieces.GHOSTTY + pieces.WASMOON + pieces.ELM + pieces.APP) ||
    /\/nix\/store\/|\/home\/(?!web_user")/.test(html))
  throw Error('Unexpected path or script terminator in bundle')
fs.writeFileSync(out+'/README.html', html)
fs.writeFileSync(out+'/index.html', html)
for (const [name, width] of [['icon',180],['preview',1200]]) {
  execFileSync('resvg', ['--resources-dir','web','--skip-system-fonts','--use-fonts-dir',fonts,'-w',String(width),'-',out+'/'+name+'.png'],
    {input: read('web/'+name+'.svg').replace('@@HEX@@',escape(input)).replace('@@WORDS@@',escape(phrase))})
}
