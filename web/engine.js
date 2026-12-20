// Each call gives the original CLI argv and in-memory stdin/stdout/stderr.
// The private environment has no file, process or shell primitives.
// @big_o {"function":"engine::loadCLI","id":"bundle","n":"source bytes","work":"bytes loaded","model":"O(n)"}
async function loadCLI(factory, source) {
  await factory.mountFile('/demo/pgpwords', source)
  const lua = await factory.createEngine()
  lua.doStringSync(`
    local function read(n)
      if pos > #input then return nil end
      local chunk = input:sub(pos, pos+n-1)
      pos = pos + #chunk
      return chunk
    end
    local function write(_, s)
      out[#out+1] = s
    end
    local env = {
      ipairs=ipairs, string=string, table=table,
      io={read=read, stdin={read=function(_, n) return read(n) end},
          stdout={write=write, flush=function() end},
          stderr={write=function(_, message) diagnostic=message end}},
      os={exit=function(code) error(code, 0) end},
      print=function(value) write(nil, value .. "\\n") end
    }
    local main = assert(loadfile('/demo/pgpwords', 't', env))
    function convert()
      diagnostic, out, pos = "", {}, 1
      env.arg = {}
      local separator = string.char(31)
      for word in arguments:gmatch("([^" .. separator .. "]*)" .. separator) do
        env.arg[#env.arg+1] = word
      end
      local ok, code = pcall(main)
      if not ok and type(code) ~= "number" then error(code) end
      stdout = table.concat(out)
      return ok and 0 or code
    end
  `)
  // @big_o {"function":"engine::run","id":"convert","n":"input characters","work":"argument characters","model":"O(n)"}
  function run(args, stdin = '') {
    if (!Array.isArray(args) || args.length > 256 || !args.every(s => typeof s === 'string' && !/[\0\x1f]/.test(s)) ||
        args.join(' ').length > 280 || typeof stdin !== 'string' || stdin.length > 256 || stdin.includes('\0')) {
      throw Error('Invalid arguments or input exceeds the demo limit.')
    }
    lua.global.set('arguments', args.map(s => s+'\x1f').join(''))
    lua.global.set('input', stdin)
    const code = lua.doStringSync('return convert()')
    return {code, stdout: lua.global.get('stdout').trimEnd(), stderr: lua.global.get('diagnostic').trimEnd()}
  }

  // The stock conversion gives the wire bytes even for a marked phrase.
  // Diagnostics and informational output have no corresponding byte rows.
  function execute({args, stdin}) {
    const reply = run(args, stdin)
    let hex = ''
    if (reply.code === 0) {
      if (/^(?:[0-9A-F]{2})+$/.test(reply.stdout)) hex = reply.stdout
      else if (/^[a-zA-Z ]+$/.test(reply.stdout)) {
        // Seventeen words suffice for Elm to diagnose the 16-byte limit.
        const phrase = reply.stdout.split(' ',17).join(' ')
        hex = run(['--decode','--',phrase]).stdout
      }
    }
    const rows = pairs((hex.match(/../g) ?? []).slice(0,17), (option, value) => run([option,value]).stdout)
    return {...reply, rows}
  }
  return {execute, dispose: () => lua.global.close()}
}

// @big_o {"function":"engine::pairs","id":"pair_rows","n":"bytes","work":"CLI pair lookups","model":"O(n)"}
function pairs(hex, run) {
  return hex.map((byte, offset) => {
    const [even, odd] = run('--encode', byte + byte).split(' ')
    return {byte, offset, even, odd}
  })
}
