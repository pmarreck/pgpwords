// The only file in the demo is the bundled CLI. Its environment has no shell,
// stdin, or path arguments. Input is passed as a Lua value, never as source.
// @big_o {"function":"cli::loadCLI","id":"bundle","n":"source bytes","work":"bytes loaded","model":"O(n)"}
async function loadCLI(factory, source) {
  await factory.mountFile('/demo/pgpwords', source)
  const lua = await factory.createEngine()
  lua.doStringSync(`
    local env = {
      ipairs=ipairs, string=string, table=table,
      io={stderr={write=function(_, message) error(message, 0) end}},
      print=function(value) result=value end
    }
    local main = assert(loadfile('/demo/pgpwords', 't', env))
    function convert()
      result = nil
      env.arg = {option, '--', value}
      local ok, err = pcall(main)
      if not ok then return err end
      return result
    end
  `)
  // @big_o {"function":"cli::run","id":"convert","n":"input characters","work":"characters parsed","model":"O(n)"}
  return function run(option, value) {
    lua.global.set('option', option)
    lua.global.set('value', value)
    const out = lua.doStringSync('return convert()')
    if (out.startsWith('pgpwords: ')) throw Error(out.slice(10).trim())
    return out
  }
}
