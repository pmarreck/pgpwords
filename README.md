# pgpwords

Read a hex fingerprint aloud and catch swapped words. The `pgpwords` CLI converts bytes to PGP words and back, checking each word against its position. Try the same byte twice.

```sh
pgpwords --encode 'E5 E5'
# topmost travesty
pgpwords --decode 'topmost travesty'
# E5E5
```

Counting from zero, **even** positions use the first word list and **odd** positions use the second. Swap those two words and the decoder rejects `travesty` at position 0. A substitution from the correct list can still pass.

[Try the byte and word explorer](https://pmarreck.github.io/pgpwords/README.html) to edit either side and see both words for every byte.

## Usage

With Nix installed, run `nix run github:pmarreck/pgpwords -- --encode E582`. For repeated use, run `nix profile add github:pmarreck/pgpwords` and use the command directly.

```sh
pgpwords --encode E582
# topmost Istanbul

pgpwords --decode 'topmost Istanbul'
# E582

printf '82e5' | pgpwords --encode -
# miser travesty
```

Hex input is case-insensitive and may contain spaces, colons, hyphens, or underscores as separators. PGP words are case-insensitive.

## Streaming

Explicit stdin modes stream. `pgpwords --encode -` emits each word as soon as a complete byte is available, and `pgpwords --decode -` emits each hex byte as soon as a complete word is available. With `--endian=auto`, the decoder holds the initial bytes until it can distinguish a marker, an escape, or ordinary data. Long runs of leading zeros can extend that prefix.

When no `--encode` or `--decode` mode is provided for stdin, `pgpwords` buffers stdin so it can preserve auto-detection between hex and word input.

## Endian Extension

By default, `pgpwords` follows the stock PGP wordlist behavior exactly: no endian marker is emitted or interpreted.

The optional endian extension is for byte streams that represent fingerprints or binary values where byte-order confusion would be costly.

```sh
pgpwords --encode --endian=big E582
# skydive travesty miser

pgpwords --decode --endian=auto 'skydive travesty miser'
# E582
```

`--endian=big` is valid while encoding. It prefixes byte `BE` before the input bytes, with the assumption that the input is already in big-endian order. The marker intentionally shifts every following payload word to the opposite even/odd table.

`--endian=auto` is valid while decoding. It interprets a leading `BE` byte as an extension marker and strips it from the returned hex bytes. To preserve literal prefixes that would collide with a marker, supply the escape bytes shown below when encoding in stock mode.

The endian marker is width-agnostic metadata only. `pgpwords` does not reorder bytes and does not infer whether the payload represents 16-bit, 32-bit, 64-bit, or larger values. Any byte-order conversion has to happen before encoding; the marker records the intended interpretation of the byte stream.

```text
BE ...                    marker; return ...
00 00 BE BE ...           escaped literal; return BE ...
00 00 00 00 BE 00 00 BE ... escaped literal; return 00 00 BE ...
```

Malformed escaped prefixes are rejected instead of silently dropping bytes.

## Development

```sh
./build
./test
nix build .#pages
# Open result/README.html in your browser.
nix flake check
```

The CLI lives in `bin/pgpwords`. Use `nix develop` to run it with LuaJIT from a checkout. The page build combines this README, the same CLI, and the template in `web/`. The browser runs Lua in WebAssembly. The byte explorer uses the stock word lists and displays up to 16 bytes.

The guide uses Elm. At the `pgp>` prompt or in **Command**, enter `--encode --endian=big 82 82` or enter `--encode -` and put sample hex in **Standard input**. The prompt accepts 256 printable ASCII characters. Use arrows, Home, End, Backspace and Delete to edit, Up and Down for history and Enter to run the whole line. The form accepts 280 characters and 256 characters of stdin. Single or double quotes group arguments. Shell commands and file access are unavailable. Use made-up data.

## References

- https://philzimmermann.com/docs/PGP_word_list.pdf
- https://web.mit.edu/network/pgpfone/manual/
