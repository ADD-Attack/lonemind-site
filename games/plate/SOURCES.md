# SOURCES.md — Quiet the Plate

Every picture on this screen, mapped to where it came from. The chain is: the file delivered here → the round-2 animation asset of order 20261201-producer-style-demos-r2-anim (Director, `workspace-director/tickets/style-demos-r2-anim/anim/`) → the round-2 generated image of order 20261201-producer-style-demos-r2-art (Darkroom, `workspace-darkroom/tickets/20261201-producer-style-demos-r2-art/gen/`, gpt-image-2, prompts in its `log/prompts.jsonl`), and the round-2 3D models of order 20261201-producer-style-demos-r2-3d (Forge, `workspace-studio-3d/tickets/20261201-producer-style-demos-r2-3d/models/`). A file changed by Spider names the script that changed it (`work/` in the r2-build ticket folder). sha = first 12 hex of SHA-256. Nothing here is round-1 procedural art, a reference frame, or a stock asset.

## Models (3D, drawn by three.js)

| File | What you see | Source |
|---|---|---|
| `models/room.js` | the dark-green tuning room, lamp, stands, props | The GLB bytes base64-encoded into a script so the page opens from file://. Forge's round-2 `models/room.glb` (sha b455c831c3fa), unchanged; no animation needed. Textures traced from Darkroom P04/P01c (`gen/P04-room-empty.png`, `gen/P01c-plate-keyart-consistent.png`) per Forge MODELS.md. |
| `models/plate.anim.js` | the iron plate, brass rim and column; its shake and rattle | The GLB bytes base64-encoded into a script so the page opens from file://. Director's round-2 `anim/plate/plate.anim.glb` (sha f3b0468e3414; byte-identical here: True): Forge's round-2 `models/plate.glb` (sha 85e757461fc5) with Director's glTF clips appended. Forge built it from Darkroom P04, P02, P01c, P03 (MODELS.md). |
| `models/sand.anim.js` | the sand: the opponent (writhing heaps, the settled star) and its jump and swell | The GLB bytes base64-encoded into a script so the page opens from file://. Director's round-2 `anim/plate/sand.anim.glb` (sha a34f8ca1ba6c; byte-identical here: True): Forge's round-2 `models/sand.glb` (sha 7d7be18d6976) with Director's glTF clips appended. Forge built it from Darkroom P02, P03 (MODELS.md). |
| `models/odile.anim.js` | Odile Marsh and her bow, and her motion | The GLB bytes base64-encoded into a script so the page opens from file://. Director's round-2 `anim/plate/odile.anim.glb` (sha 8ff8e4308913; byte-identical here: True): Forge's round-2 `models/odile.glb` (sha 8c45a86735bc) with Director's glTF clips appended. Forge built it from Darkroom P05, P08, P01c (MODELS.md). |
| `models/teodor.anim.js` | Teodor Finch, his fork and mallet, and his motion | The GLB bytes base64-encoded into a script so the page opens from file://. Director's round-2 `anim/plate/teodor.anim.glb` (sha 17ca91e169e7; byte-identical here: True): Forge's round-2 `models/teodor.glb` (sha f5efd506cc12) with Director's glTF clips appended. Forge built it from Darkroom P06, P08, P01c (MODELS.md). |
| `models/wren.anim.js` | Wren Abascal and her felt, and her motion | The GLB bytes base64-encoded into a script so the page opens from file://. Director's round-2 `anim/plate/wren.anim.glb` (sha eb761ea29e96; byte-identical here: True): Forge's round-2 `models/wren.glb` (sha 709bfd22f08b) with Director's glTF clips appended. Forge built it from Darkroom P07, P08, P01c (MODELS.md). |

## Battle effects on the plate (inside `plate.js` as data URIs, so WebGL can use them from file://)

| Sprite | What you see | Source |
|---|---|---|
| `bow_wave` | bow waves, fork rings, felt pad, howl, rattle, swell or flying sand | Director's `anim/plate/fx/bow_wave.png` (sha 280ade76e054), cut from Darkroom P09 (`gen/P09-fx-tuners.png`): P09 part 1 (bow wave). |
| `fork_rings` | bow waves, fork rings, felt pad, howl, rattle, swell or flying sand | Director's `anim/plate/fx/fork_rings.png` (sha d0abe30ef1f0), cut from Darkroom P09 (`gen/P09-fx-tuners.png`): P09 part 2 (fork rings). |
| `felt_pad` | bow waves, fork rings, felt pad, howl, rattle, swell or flying sand | Director's `anim/plate/fx/felt_pad.png` (sha 16363110b757), cut from Darkroom P09 (`gen/P09-fx-tuners.png`): P09 part 3 (felt pad). |
| `howl` | bow waves, fork rings, felt pad, howl, rattle, swell or flying sand | Director's `anim/plate/fx/howl.png` (sha 337663edeff8), cut from Darkroom P10 (`gen/P10-fx-wolfnote.png`): P10 left third (howl). |
| `rattle` | bow waves, fork rings, felt pad, howl, rattle, swell or flying sand | Director's `anim/plate/fx/rattle.png` (sha d27fdac94879), cut from Darkroom P10 (`gen/P10-fx-wolfnote.png`): P10 middle third (rattle). |
| `swell` | bow waves, fork rings, felt pad, howl, rattle, swell or flying sand | Director's `anim/plate/fx/swell.png` (sha 6f1c33702e86), cut from Darkroom P10 (`gen/P10-fx-wolfnote.png`): P10 right third (swell). |
| `grains` | bow waves, fork rings, felt pad, howl, rattle, swell or flying sand | Director's `anim/plate/fx/grains.png` (sha 0b69980229df), cut from Darkroom P10 (`gen/P10-fx-wolfnote.png`): P10 middle third, sand clumps. |

The 15 effect timelines the game plays (bow_wave, bow_harmonic, fork_rings, fork_rings_two, felt_pad, felt_damp, brace_glow, listen_glow, steady_glow, howl_odile, howl_teodor, howl_wren, rattle, swell, sand_jump) are Director's motion data in `plate-fx.json` (order r2-anim). They only move, scale and fade the seven sprites above and add no pictures of their own. The same holds for the 13 HUD timelines in `plate-hud.json` and the HUD sprites below.

## HUD sprites (files in `hud/`)

| File | What you see | Source |
|---|---|---|
| `hud/wave_panel.png` | the brass-framed wave panel and the hint plaque (top left) | Director's round-2 sprite `hud/wave_panel.png` (byte-identical, sha 48ba0b7f639f), cut/traced from Darkroom P11 (`gen/P11-hud-wave.png`): P11 with the wave line removed (in-filled from the panel). |
| `hud/wave_line.png` | the beating two-note wave inside it | Director's round-2 sprite `hud/wave_line.png` (byte-identical, sha ea2e02e81495), cut/traced from Darkroom P11 (`gen/P11-hud-wave.png`): P11 wave line only, exactly five beat packets (tiles). |
| `hud/tag_normal.png` | a menu tag | Director's round-2 sprite `hud/tag_normal.png` (byte-identical, sha 9f7f96964b35), cut/traced from Darkroom P13 (`gen/P13-hud-tags.png`): P13 tag normal. |
| `hud/tag_selected.png` | the selected menu tag (glow) | Director's round-2 sprite `hud/tag_selected.png` (byte-identical, sha 285d9ef657d3), cut/traced from Darkroom P13 (`gen/P13-hud-tags.png`): P13 tag selected (glow). |
| `hud/tag_unavailable.png` | a tag you cannot afford; the lost verdict plaque | Director's round-2 sprite `hud/tag_unavailable.png` (byte-identical, sha 30d0240ad1eb), cut/traced from Darkroom P13 (`gen/P13-hud-tags.png`): P13 tag tarnished. |
| `hud/rosin_full.png` | a rosin cake | Director's round-2 sprite `hud/rosin_full.png` (byte-identical, sha 0dc345861786), cut/traced from Darkroom P12 (`gen/P12-hud-nerve-rosin.png`): P12 rosin cake, filled. |
| `hud/rosin_empty.png` | an empty rosin socket | Director's round-2 sprite `hud/rosin_empty.png` (byte-identical, sha 76d9004488b8), cut/traced from Darkroom P12 (`gen/P12-hud-nerve-rosin.png`): P12 rosin cake, empty. |
| `hud/key_lit.png` | a nerve key, lit; the turn glow | Director's round-2 sprite `hud/key_lit.png` (byte-identical, sha 0bf78de489e7), cut/traced from Darkroom P12 (`gen/P12-hud-nerve-rosin.png`): P12 nerve key, lit. |
| `hud/key_dark.png` | a nerve key, lost | Director's round-2 sprite `hud/key_dark.png` (byte-identical, sha bceeb89b4fff), cut/traced from Darkroom P12 (`gen/P12-hud-nerve-rosin.png`): P12 nerve key, dark. |
| `hud/icon_long_bow.png` | action icon on its tag and as it pops | Director's round-2 sprite `hud/icon_long_bow.png` (byte-identical, sha 66752dbb9a44), cut/traced from Darkroom P14 (`gen/P14-hud-action-icons.png`): P14 icon row 1 col 1. |
| `hud/icon_harmonic_stroke.png` | action icon on its tag and as it pops | Director's round-2 sprite `hud/icon_harmonic_stroke.png` (byte-identical, sha 4888abcfdcd7), cut/traced from Darkroom P14 (`gen/P14-hud-action-icons.png`): P14 icon row 1 col 2. |
| `hud/icon_listen.png` | action icon on its tag and as it pops | Director's round-2 sprite `hud/icon_listen.png` (byte-identical, sha c7c80dcc6abd), cut/traced from Darkroom P14 (`gen/P14-hud-action-icons.png`): P14 icon row 1 col 3. |
| `hud/icon_strike_fork.png` | action icon on its tag and as it pops | Director's round-2 sprite `hud/icon_strike_fork.png` (byte-identical, sha 36208211755a), cut/traced from Darkroom P14 (`gen/P14-hud-action-icons.png`): P14 icon row 2 col 1. |
| `hud/icon_two_forks.png` | action icon on its tag and as it pops | Director's round-2 sprite `hud/icon_two_forks.png` (byte-identical, sha 3c33019d584f), cut/traced from Darkroom P14 (`gen/P14-hud-action-icons.png`): P14 icon row 2 col 2. |
| `hud/icon_brace_rim.png` | action icon on its tag and as it pops | Director's round-2 sprite `hud/icon_brace_rim.png` (byte-identical, sha d6d4a01db808), cut/traced from Darkroom P14 (`gen/P14-hud-action-icons.png`): P14 icon row 2 col 3. |
| `hud/icon_lay_felt.png` | action icon on its tag and as it pops | Director's round-2 sprite `hud/icon_lay_felt.png` (byte-identical, sha 6dadcf5b89c3), cut/traced from Darkroom P14 (`gen/P14-hud-action-icons.png`): P14 icon row 3 col 1. |
| `hud/icon_full_damp.png` | action icon on its tag and as it pops | Director's round-2 sprite `hud/icon_full_damp.png` (byte-identical, sha 2f9ec9905567), cut/traced from Darkroom P14 (`gen/P14-hud-action-icons.png`): P14 icon row 3 col 2. |
| `hud/icon_steady_hands.png` | action icon on its tag and as it pops | Director's round-2 sprite `hud/icon_steady_hands.png` (byte-identical, sha 954c375b6a97), cut/traced from Darkroom P14 (`gen/P14-hud-action-icons.png`): P14 icon row 3 col 3. |

## Not pictures: render settings

- Lights, shadows, fog colour and tone mapping are three.js render settings in `plate.js`, lighting the models above. The camera breathes slowly and shakes on hits. The background colour behind the room (near-black brown, `#0b0705`) is never in view in normal play. The camera sits low over the front edge of the room (round 2 change) so the three tuners are seen from the side.
- Rising numbers ("-12 beats") are text with a dark outline. The wolf-note count, the tuners' panel and the turn prompt sit on dark translucent rounded plates. Plates are filled shapes, not drawings.
- In a browser with no GPU (WebGL drawn on the CPU, e.g. SwiftShader), the same models and textures render without multisampling, at pixel ratio 0.5 and without the shadow pass, so the battle stays playable. `?lite=0` forces the full render, `?lite=1` the light one.

## Words, sound and code (not pictures)

| What | Source |
|---|---|
| All words and numbers on screen | Set at run time in the Loom fonts: Newsreader and IBM Plex Mono (SIL OFL 1.1, `../loom/fonts/LICENSE.md`), inlined in `../loom/fonts-inline.css`. Text written for this demo. |
| Sound | Short oscillator tones and filtered noise made in code (`../../src/shared/common.js`, `makeAudio`). No audio files. |
| Animation runtime | Director's `animkit.js` (order r2-anim), bundled unchanged into `plate.js`. |
| Game code | Spider, round 2 (`src/plate/main.js` in the r2-build ticket folder), bundled with esbuild into `plate.js`. Rules carried from round 1 (DESIGN.md). |

## Launcher picture

| File | What you see | Source |
|---|---|---|
| `thumb.jpg` | the picture for this game on `../index.html` | A frame of this demo running (round-2 retry build): frame `f0100.png` of the Bar 4 capture `work/cap/plate-final/` (800x450, `work/capture.js`), scaled to 960x540. It shows only the assets listed above. |
