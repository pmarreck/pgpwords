# Editor, renderer and browser contract from the same tested MIT release.
{ pkgs }:
let
  base = "https://raw.githubusercontent.com/pmarreck/xattr_stream/2a8de03c5ae2be483050ce973470c8e43b057d2c/web/shared/ghostty/v1";
  fetch = file: hash: pkgs.fetchurl { url = "${base}/${file}"; inherit hash; };
in {
  editor = fetch "LineEditor.elm" "sha256-+H6eCpHD1NW6vtiRHkPFMDZdXzPGyyDT5eCYjaQPxmc=";
  adapter = fetch "ghostty.mjs" "sha256-3CG7IXtkSqONn3oQ4/4rXpOmhl3Pca7pR+JGvHASpv8=";
  frames = fetch "frames.mjs" "sha256-pJ+VkPcmFxC+PQKKR9UZ4XeatfO1KPYN2cOXWMvjVTE=";
  license = fetch "LICENSE" "sha256-Iz258IS7MCPDDBtGWsLOo6GMHKr2vEVcyrMWx/IxYnY=";
}
