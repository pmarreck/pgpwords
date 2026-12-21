# Editor, renderer and browser contract from the same tested MIT release.
{ pkgs }:
let
  base = "https://raw.githubusercontent.com/pmarreck/xattr_stream/9bc6368c499c60d5c1f307ad6afacb800ba555a2/web/shared/ghostty/v1";
  fetch = file: hash: pkgs.fetchurl { url = "${base}/${file}"; inherit hash; };
in {
  editor = fetch "LineEditor.elm" "sha256-+H6eCpHD1NW6vtiRHkPFMDZdXzPGyyDT5eCYjaQPxmc=";
  adapter = fetch "ghostty.mjs" "sha256-4sC0jIh7OLUTU6kNE2cW43DKs7nJf4/pnHjfZ3X5mZI=";
  frames = fetch "frames.mjs" "sha256-aIaC/F1UfAqbbsEfs9tyN+wVppqRdd6cUPbwopE0Ick=";
  license = fetch "LICENSE" "sha256-Iz258IS7MCPDDBtGWsLOo6GMHKr2vEVcyrMWx/IxYnY=";
}
