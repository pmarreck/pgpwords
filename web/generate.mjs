import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const [out, runtime, fonts, commit, revision, elm] = process.argv.slice(2)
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
const [even, odd] = phrase.split(' ')
if (first !== second || !odd) throw Error('The opening must show a repeated byte')
const description = escape(lead.replaceAll('`',''))
const license = ['pgpwords', read('LICENSE'), 'Wasmoon', read(runtime+'/lua/LICENSE'),
  ...(elm ? [read(elm+'/licenses'), 'Lua (MIT)'] : ['ghostty-web', read(runtime+'/terminal/LICENSE'), 'Lua and libghostty (MIT)']),
  'Copyright (c) 1994-2026 Lua.org, PUC-Rio',
  ...(elm ? [] : ['Copyright (c) 2024 Mitchell Hashimoto, Ghostty contributors']),
  read('LICENSE').slice(read('LICENSE').indexOf('Permission is hereby granted'))].join('\n')
const pieces = {
  TITLE: escape(title.slice(2)), DESCRIPTION: description, URL: url,
  META: json({schema:1, kind:'guide', language:'en', sources:['README.md','bin/pgpwords'], commit, revision}),
  REVISION: revision, LEAD: markup(lead), EXAMPLE: markup(example), RULE: markup(rule),
  GUIDE: markup(markdown.slice(markdown.indexOf('## Usage'))),
  HEX: escape(input), WORDS: escape(phrase), LICENSE: escape(license),
  ROWS: ['0 even','1 odd'].map(offset =>
    '<tr><td>'+offset+'</td><td>'+escape(first)+'</td><td>'+escape(even)+'</td><td>'+escape(odd)+'</td></tr>').join(''),
  WASMOON: read(runtime+'/lua/dist/index.js'),
  WASM: fs.readFileSync(runtime+'/lua/dist/glue.wasm').toString('base64'),
  GHOSTTY: elm ? '' : read(runtime+'/terminal/dist/ghostty-web.umd.cjs'),
  ELM: elm ? read(elm+'/elm.js') : '',
  RESPONSIVE: elm ? read('web/responsive.css') : '',
  SOURCE: json(read('bin/pgpwords')),
  APP: (elm ? ['engine','ports'] : ['cli','terminal','explorer']).map(name => read('web/'+name+'.js')).join('\n')
}
const html = read(elm ? 'web/elm/page.html' : 'web/page.html').replace(/@@([A-Z]+)@@/g, (_, key) => {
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
