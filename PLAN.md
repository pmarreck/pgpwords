- [x] Confirm PGP wordlist source behavior and capture source links. Completed 2026-06-01 06:18 EDT.
  - Source behavior: bytes render left-to-right; offset 0 uses the even table, offset 1 uses the odd table, alternating thereafter.
  - Source links: https://philzimmermann.com/docs/PGP_word_list.pdf and https://web.mit.edu/network/pgpfone/manual/
  - Curiosity poke: does decoding validate even/odd list position, not just word membership?
- [x] Add failing CLI tests for help/about, hex-to-words, words-to-hex, stdin, case-insensitivity, and invalid input. Completed 2026-06-01 06:18 EDT.
  - Curiosity poke: what should happen with separators inside hex fingerprints?
- [x] Add exhaustive fixture-driven tests for every byte in even and odd positions in both directions. Completed 2026-06-01 06:18 EDT.
  - Curiosity poke: can a duplicated/transposed/omitted word accidentally remain valid for adjacent bytes?
- [x] Implement `bin/pgpwords` in LuaJIT with GNU-style options and stdin support. Completed 2026-06-01 06:18 EDT.
  - Curiosity poke: can auto mode misclassify input containing only hex-looking words?
- [x] Add `flake.nix`, `./test`, `./build`, and dirtree notes. Completed 2026-06-01 06:18 EDT.
  - Curiosity poke: do scripts stay useful without Nix when LuaJIT is already on PATH?
- [x] Run `./test`, `./build`, inspect tree, and commit project files with `jj` while leaving `AGENTS.md` uncommitted. Completed 2026-06-01 06:20 EDT.
- [x] Add opt-in endian extension markers. Completed 2026-06-01 06:49 EDT.
  - Behavior: stock mode remains the default; `--endian=big` prefixes the `BE` marker while encoding already-big-endian bytes; `--endian=auto` interprets markers only while decoding words to hex.
  - Curiosity poke: does the repeated `00 00 ... BE` escape grammar reject malformed collisions instead of silently losing bytes?
- [x] Document endian extension and publish the project. Completed 2026-06-01 06:50 EDT.
  - Work: explain how/why in `--help`, start `README.md`, add MIT `LICENSE`, and publish GitHub repo `pgpwords` with `yolo` as the main branch.
  - Curiosity poke: does the published branch name match local `yolo` rather than GitHub's default `main`?
- [x] Document width-agnostic endian markers and stream explicit stdin modes. Completed 2026-06-01 07:02 EDT.
  - Behavior: endian markers record interpretation only; `pgpwords` does not reorder bytes or infer value width. Explicit `--encode -` and `--decode -` stream complete units before EOF; stdin auto-detect still buffers to infer mode.
  - Curiosity poke: can `--endian=auto` stream safely without emitting marker bytes before the bounded prefix grammar is resolved?

## Documentation and maintenance

- [x] Remove obsolete development tooling from the shell and ignore list. (impact: 2, exposure: 4, upfront: 1, carrying: 1, id: 01a293c9c60176a7accf8eb3d0f62164, done: 2026-12-20T09:11:00-05:00, commit: 88a8f37)
- [x] Publish the [byte and word explorer](https://pmarreck.github.io/pgpwords/README.html) and link it from the README. Verified all 512 mappings in Chromium plus narrow, reset and fallback behavior. (impact: 5, exposure: 8, upfront: 5, carrying: 3, id: 01a293c9c6047bc58f8706a9145898e3, done: 2026-12-20T09:31:35-05:00, commit: c34bb68)
- [x] Hide the terminal's browser caret and verify the Ghostty block blinks only with active keyboard focus. (impact: 3, exposure: 9, upfront: 2, carrying: 1, id: 01a29482d7307c668051e425b0a7d4e4, done: 2026-12-20T12:55:38-05:00)
