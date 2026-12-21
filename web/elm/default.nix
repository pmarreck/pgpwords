# One offline package set for the application, test runner and review rules.
{ pkgs }:
let
  inherit (pkgs) elmPackages lib;
  inherit (elmPackages) elm;
  deps = (builtins.fromJSON (builtins.readFile ./elm.json)).dependencies;
  licenses = lib.concatStringsSep "\n" (lib.mapAttrsToList (name: version: ''
    printf '\n%s\n' ${lib.escapeShellArg name} >> "$out/licenses"
    cat "$ELM_HOME/${elm.version}/packages/${name}/${version}/LICENSE" >> "$out/licenses"
  '') (deps.direct // deps.indirect));
  shared = import ../ghostty.nix { inherit pkgs; };
  inputs = [ ./elm.json ./src ];
  env = import ./nix/elm-home.nix {
    inherit pkgs elm;
    projects = [
      { elmJson = ./elm.json; sources = import ./elm-srcs.nix; }
      { elmJson = ./review/elm.json; sources = import ./review/elm-srcs.nix; }
    ];
    extraSources = [ (import ./nix/test-runner-srcs.nix) ];
  };
  source = files: lib.fileset.toSource {
    root = ./.;
    fileset = lib.fileset.unions (inputs ++ files);
  };
  prepare = env + ''
    cp ${shared.editor} src/LineEditor.elm
    export HOME="$TMPDIR" GHCRTS=-N2
  '';
in {
  bundle = pkgs.stdenvNoCC.mkDerivation {
    name = "pgpwords-elm";
    src = source [];
    nativeBuildInputs = [ elm pkgs.uglify-js ];
    buildPhase = prepare + ''
      elm make src/Main.elm --optimize --output=elm.js
      uglifyjs elm.js --compress "pure_funcs=[F2,F3,F4,F5,F6,F7,F8,F9,A2,A3,A4,A5,A6,A7,A8,A9],pure_getters,keep_fargs=false,unsafe_comps,unsafe" --output compressed.js
      mkdir -p "$out"
      uglifyjs compressed.js --mangle --output "$out/elm.js"
      ${licenses}
      echo "LineEditor and Ghostty adapter v1" >> "$out/licenses"
      cat ${shared.license} >> "$out/licenses"
    '';
    dontInstall = true;
  };
  checks = pkgs.stdenvNoCC.mkDerivation {
    name = "pgpwords-elm-checks";
    src = source [ ./tests ./review/elm.json ./review/src ];
    nativeBuildInputs = [ elm elmPackages.elm-format elmPackages.elm-test-rs elmPackages.elm-review pkgs.nodejs ];
    buildPhase = prepare + ''
      elm-format --validate src tests review/src
      elm-test-rs --workers 2 --offline --compiler "$(command -v elm)"
      elm-review --offline --compiler "$(command -v elm)"
    '';
    installPhase = "touch $out";
  };
}
