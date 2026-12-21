{
  description = "PGP word list CLI and interactive guide";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "aarch64-darwin" "aarch64-linux" "x86_64-linux" ];
      each = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in {
      devShells = each (pkgs: {
        default = pkgs.mkShell {
          packages = with pkgs; [ bash coreutils gh luajit ripgrep nodejs pandoc ];
        };
      });

      packages = each (pkgs: let
        elm = import ./web/elm { inherit pkgs; };
        pages = import ./web/package.nix { inherit pkgs self; elmBundle = elm.bundle; };
        default = pkgs.runCommand "pgpwords-0.1.0" {
          nativeBuildInputs = [ pkgs.luajit ];
        } ''
          install -Dm755 ${./bin/pgpwords} "$out/bin/pgpwords"
          patchShebangs "$out/bin"
          test "$("$out/bin/pgpwords" --encode E582)" = 'topmost Istanbul'
        '';
        testRunner = pkgs.writeShellApplication {
          name = "pgpwords-test";
          runtimeInputs = with pkgs; [ bash coreutils luajit nodejs ];
          text = ''
            export GHOSTTY_FRAMES=${(import ./web/ghostty.nix { inherit pkgs; }).frames}
            export PLAYWRIGHT=${pkgs.playwright-driver}
            ${if pkgs.stdenv.isLinux then "export CHROMIUM=${pkgs.chromium}/bin/chromium" else ''
              unset CHROMIUM
              export PLAYWRIGHT_BROWSERS_PATH=${pkgs.playwright-driver.selectBrowsers {
                withChromium = false;
                withChromiumHeadlessShell = true;
                withFirefox = false;
                withWebkit = false;
                withFfmpeg = false;
              }}
            ''}
            export FONTCONFIG_FILE=${pkgs.makeFontsConf { fontDirectories = [ pkgs.dejavu_fonts ]; }}
            export PAGE=${pages}/README.html
            test -e ${elm.checks}
            export PGPWORDS=${default}/bin/pgpwords
            exec bash tests/run
          '';
        };
      in { inherit default pages testRunner; });

      checks = each (pkgs: {
        elm = (import ./web/elm { inherit pkgs; }).checks;
        test = pkgs.runCommand "pgpwords-test" {
          src = ./.;
          nativeBuildInputs = [ self.packages.${pkgs.stdenv.hostPlatform.system}.testRunner pkgs.luajit ];
        } ''
          cp -R "$src" project
          cd project
          chmod u+w bin/pgpwords tests/cli/pgpwords big_o
          patchShebangs bin tests/cli big_o
          export HOME="$TMPDIR/home"
          mkdir -p "$HOME"
          pgpwords-test
          touch "$out"
        '';
      });
    };
}
