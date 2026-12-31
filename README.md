# KI Ultimate NX installer

Makes the complete Nintendo Switch package of [KI Ultimate](https://github.com/BranchUnknown/ki-ultimate) (the KI Ultimate NX
homebrew port, by Thorhax) from the player's own KI Ultimate install, in the browser. Nothing is uploaded: the page reads the
chosen folder and writes one zip on the same computer.

Support the port: [ko-fi.com/thorhax](https://ko-fi.com/thorhax)

Support the port: [patreon.com/thorhax](https://patreon.com/thorhax)

## On Windows: KI Ultimate NX Setup
**KI Ultimate NX Setup** (`KI.Ultimate.NX.Setup.exe`, under [Releases](../../releases/latest)) does it all in one program,
straight from the MAME files (kinst.zip, kinst.chd, kinst2.zip, kinst2.chd), with no KI Ultimate install needed: it runs
KI Ultimate's own setup, then makes the Switch files and writes them to the SD card. Its source is in the port's
repository (`installer/windows/`); it carries chdman from MAME 0.221 (GPL-2.0-or-later), whose source is attached to the
same release.

## What the page does
- packs the game's files and the arcade data that KI Ultimate's own setup built from the player's MAME files
  (`game.pak`, `arcade.pak`), copies the arcade disk images, repacks the KI2 skies for the port;
- compiles the KI1 and KI2 arcade programs for the Switch's processor with Clang and LLD running in the page
  (WebAssembly; `release/llvm.wasm`, built by `tools/build-clang-wasm.sh`);
- adds the port (`release/ki-port.nro`, its scripts and art), with an icon drawn from the game's own title logo, and the
  shader cache for the 3D scenes;
- keeps the port up to date: the port's Options › Updates reads `release/manifest.json` (signed by the port's author) from
  this repository while it is public, and downloads only the files that changed.

Nothing in this repository comes from Killer Instinct or Killer Instinct 2. The zip the page makes holds files built from
the player's own ROMs: it is for their own use.

## Use
Chrome or Edge on a computer (the page needs the File System Access API), served over http(s): GitHub Pages, or locally
with `python -m http.server 8080` in this folder and `http://localhost:8080/`.

## Credits
The port and this page: Thorhax. KI Ultimate: BranchUnknown (MIT). The compiler: LLVM's Clang and LLD (Apache 2.0 with
LLVM exceptions) on YoWASP's LLVM fork. See NOTICES.txt and `release/licenses/`. Killer Instinct is a trademark of
Microsoft; this is a fan project, not affiliated with Microsoft, Rare or Nintendo.
