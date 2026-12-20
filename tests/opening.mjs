import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const opening = readFileSync('README.md', 'utf8').split('\n## ')[0]
assert.match(opening, /pgpwords --encode 'E5 E5'/, 'Show one byte in both positions before the first section')
assert.ok(opening.includes('](https://pmarreck.github.io/pgpwords/README.html)'), 'missing live explorer link')
const commands = [...opening.matchAll(/^pgpwords (--encode|--decode) '([^']+)'\n# (.+)$/gm)]
assert.equal(commands.length, 2)
for (const [, option, input, expected] of commands) {
  assert.equal(execFileSync('./bin/pgpwords', [option, input], { encoding: 'utf8' }), expected + '\n')
}
