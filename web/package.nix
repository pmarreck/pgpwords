{ pkgs, self, elmBundle ? null }:
let
  wasmoon = pkgs.fetchurl {
    url = "https://registry.npmjs.org/wasmoon/-/wasmoon-1.16.0.tgz";
    hash = "sha256-egfLbTmvEJEfq9UHQIM0d7GLR7bwMUjxUhjt9HTIr1Y=";
  };
  ghostty = pkgs.fetchurl {
    url = "https://registry.npmjs.org/ghostty-web/-/ghostty-web-0.4.0.tgz";
    hash = "sha256-kL9HO2x/Q6teUu6Y2CleBPscawe5KOl5VInfHoy4gC4=";
  };
  runtime = pkgs.runCommand "pgpwords-web-runtime" {} ''
    mkdir -p "$out/lua" "$out/terminal"
    tar -xzf ${wasmoon} --strip-components=1 -C "$out/lua"
    tar -xzf ${ghostty} --strip-components=1 -C "$out/terminal"
  '';
  revision = if self ? rev && self ? revCount
    then "r${toString self.revCount}-${builtins.substring 0 6 self.rev}"
    else "development";
in pkgs.runCommand (if elmBundle == null then "pgpwords-pages" else "pgpwords-elm-guide") {
  nativeBuildInputs = [ pkgs.nodejs pkgs.pandoc pkgs.resvg ];
  src = pkgs.lib.fileset.toSource {
    root = ../.;
    fileset = pkgs.lib.fileset.unions [ ../README.md ../LICENSE ../bin/pgpwords ./. ];
  };
} ''
  cd "$src"
  mkdir "$out"
  node web/generate.mjs "$out" ${runtime} ${pkgs.dejavu_fonts}/share/fonts/truetype \
    "${self.rev or "unavailable"}" "${revision}" ${pkgs.lib.optionalString (elmBundle != null) (toString elmBundle)}
''
