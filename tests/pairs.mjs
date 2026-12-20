import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
const source = readFileSync('web/explorer.js', 'utf8')
assert.match(source, /@big_o .*"id":"pair_rows"/)
const pairs = runInNewContext(source + '\npairs')
let previous = 0
for (const n of [1, 2, 4, 8, 16]) {
  let calls = 0
  const rows = pairs(Array(n).fill('82'), (flag, value) => {
    assert.equal(flag, '--encode')
    assert.equal(value, '8282')
    calls++
    return 'miser Istanbul'
  })
  assert.equal(rows.length, n)
  for (const [offset, row] of rows.entries()) {
    assert.deepEqual({...row}, {byte: '82', offset, even: 'miser', odd: 'Istanbul'})
  }
  assert.equal(calls, n)
  if (previous) assert.equal(calls, previous * 2)
  previous = calls
}
