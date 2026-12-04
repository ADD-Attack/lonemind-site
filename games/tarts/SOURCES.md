# SOURCES.md — Seven Tarts

Every picture on this screen, mapped to where it came from. The chain is: the file delivered here → the round-2 animation asset of order 20261201-producer-style-demos-r2-anim (Director, `workspace-director/tickets/style-demos-r2-anim/anim/`) → the round-2 generated image of order 20261201-producer-style-demos-r2-art (Darkroom, `workspace-darkroom/tickets/20261201-producer-style-demos-r2-art/gen/`, gpt-image-2, prompts in its `log/prompts.jsonl`). A file changed by Spider names the script that changed it (`work/` in the r2-build ticket folder). sha = first 12 hex of SHA-256. Nothing here is round-1 procedural art, a reference frame, or a stock asset.

## Sprites (files in `spr/`)

| File | What you see | Source |
|---|---|---|
| `spr/arena_flat.png` | the dough, also inside a lifted-out piece | Director's round-2 sprite `spr/arena_flat.png` (byte-identical, sha b86a6d682873), cut/traced from Darkroom T02 (`gen/T02-tarts-arena.png`): T02 arena with the painted window light divided out (light is a separate drifting layer). |
| `spr/arena.png` | (not drawn; the painted-light version) | Director's round-2 sprite `spr/arena.png` (byte-identical, sha d64a91b82e58), cut/traced from Darkroom T02 (`gen/T02-tarts-arena.png`): T02 arena as painted. |
| `spr/window_light.png` | window light drifting across the dough | Spider refinement (`work/refine_tarts.py`) of Director's `window_light` frames (from T02): each frame's light extended to the dough's real edge, so the shifted outline the low-pass frames carried no longer shows as a band. Base: Director's `spr/window_light.png` (sha 653199f49334), cut from Darkroom T02 (`gen/T02-tarts-arena.png`): T02 painted window light (low-pass of the dough luminance), shifted in 8 steps; drawn at 2x. |
| `spr/hole.png` | (timing only; the hole is filled with slate_tile) | Director's round-2 sprite `spr/hole.png` (byte-identical, sha 47d6cbff1311), cut/traced from Darkroom T02 (`gen/T02-tarts-arena.png`): T02 slate margin, tiled into a cut-hole patch with a dark inner lip. |
| `spr/wheel.png` | the pastry wheel | Director's round-2 sprite `spr/wheel.png` (byte-identical, sha 772f6a8a5644), cut/traced from Darkroom T03 (`gen/T03-pastry-wheel.png`): T03 view 1, from above pointing right (anchor on the wheel hub). |
| `spr/wheel_boost.png` | the wheel throwing flour | Director's round-2 sprite `spr/wheel_boost.png` (byte-identical, sha f37b36bcab96), cut/traced from Darkroom T03 (`gen/T03-pastry-wheel.png`): T03 view 5, flour-boost pose. |
| `spr/wheel_side.png` | the wheel lying bent flat | Director's round-2 sprite `spr/wheel_side.png` (byte-identical, sha 11ef33cb562e), cut/traced from Darkroom T03 (`gen/T03-pastry-wheel.png`): T03 view 4, side. |
| `spr/crimp_tile.png` | the crimped line, tile by tile | Director's round-2 sprite `spr/crimp_tile.png` (byte-identical, sha 66bd4ea7877c), cut/traced from Darkroom T04 (`gen/T04-crimp-fx.png`): T04 straight crimp line, one 92 px period (tiles). |
| `spr/crimp_curve.png` | (not drawn) | Director's round-2 sprite `spr/crimp_curve.png` (byte-identical, sha 9d4bc184bc9d), cut/traced from Darkroom T04 (`gen/T04-crimp-fx.png`): T04 curved crimp line. |
| `spr/lifted_piece.png` | (timing only; the lifted piece is the dough cut out along your line) | Director's round-2 sprite `spr/lifted_piece.png` (byte-identical, sha 71049546c04a), cut/traced from Darkroom T04 (`gen/T04-crimp-fx.png`): T04 lifted-out piece with spices on it. |
| `spr/flour_puff.png` | flour puffs | Director's round-2 sprite `spr/flour_puff.png` (byte-identical, sha 1a0c7f3aa0fe), cut/traced from Darkroom T04 (`gen/T04-crimp-fx.png`): T04 flour puff. |
| `spr/anise.png` | star anise | Director's round-2 sprite `spr/anise.png` (byte-identical, sha 3c0f2b2986da), cut/traced from Darkroom T05 (`gen/T05-spices.png`): T05 star anise. |
| `spr/nutmeg.png` | a nutmeg | Director's round-2 sprite `spr/nutmeg.png` (byte-identical, sha a4f0af202aee), cut/traced from Darkroom T05 (`gen/T05-spices.png`): T05 nutmeg. |
| `spr/nutmeg_split.png` | a nutmeg splitting | Director's round-2 sprite `spr/nutmeg_split.png` (byte-identical, sha 540a1d463837), cut/traced from Darkroom T05 (`gen/T05-spices.png`): T05 nutmeg splitting into two star anise. |
| `spr/spice_dust.png` | spilled spice dust | Director's round-2 sprite `spr/spice_dust.png` (byte-identical, sha abfc5c0bdd17), cut/traced from Darkroom T05 (`gen/T05-spices.png`): T05 spilled spice dust. |
| `spr/pepper.png` | (not drawn) | Director's round-2 sprite `spr/pepper.png` (byte-identical, sha 0fd784b012c1), cut/traced from Darkroom T05b (`gen/T05b-peppercorn.png`): T05b peppercorn, stopped. |
| `spr/pepper_trail.png` | a peppercorn's dust trail | Director's round-2 sprite `spr/pepper_trail.png` (byte-identical, sha f3d02e08c0d2), cut/traced from Darkroom T05b (`gen/T05b-peppercorn.png`): T05b peppercorn rolling: its dust trail. |
| `spr/pepper_roll.png` | a peppercorn rolling and stopping | Director's round-2 sprite `spr/pepper_roll.png` (byte-identical, sha 6c9062a053e8), cut/traced from Darkroom T05b (`gen/T05b-peppercorn.png`): T05b peppercorn, rotated in 6 steps for the roll. |
| `spr/shelf.png` | the dark walnut shelf (HUD) | Director's round-2 sprite `spr/shelf.png` (byte-identical, sha 69a8a9f9c22f), cut/traced from Darkroom T06 (`gen/T06-hud-shelf-wheel.png`): T06 dark walnut shelf strip. |
| `spr/teeth5.png` | the brass wheel, five teeth | Director's round-2 sprite `spr/teeth5.png` (byte-identical, sha 02e6f23090a2), cut/traced from Darkroom T06 (`gen/T06-hud-shelf-wheel.png`): T06 wheel 1 (whole). |
| `spr/teeth4.png` | four teeth | Director's round-2 sprite `spr/teeth4.png` (byte-identical, sha 1933b97e55c7), cut/traced from Darkroom T06 (`gen/T06-hud-shelf-wheel.png`): T06 wheel 1 with one tooth bent (refined, NOTE-4). |
| `spr/teeth3.png` | three teeth | Director's round-2 sprite `spr/teeth3.png` (byte-identical, sha 985659338f15), cut/traced from Darkroom T06 (`gen/T06-hud-shelf-wheel.png`): T06 wheel 3. |
| `spr/teeth2.png` | two teeth | Director's round-2 sprite `spr/teeth2.png` (byte-identical, sha 640faeff33ca), cut/traced from Darkroom T06 (`gen/T06-hud-shelf-wheel.png`): T06 wheel 4. |
| `spr/teeth1.png` | one tooth | Director's round-2 sprite `spr/teeth1.png` (byte-identical, sha 1904c0c0b9a4), cut/traced from Darkroom T06 (`gen/T06-hud-shelf-wheel.png`): T06 wheel 4 with one more tooth bent (refined). |
| `spr/teeth0.png` | bent flat | Director's round-2 sprite `spr/teeth0.png` (byte-identical, sha 116f171eb418), cut/traced from Darkroom T06 (`gen/T06-hud-shelf-wheel.png`): T06 wheel 4, bent flat. |
| `spr/case_empty.png` | an empty tart case | Director's round-2 sprite `spr/case_empty.png` (byte-identical, sha 302556c350e6), cut/traced from Darkroom T07 (`gen/T07-hud-tray.png`): T07 tray row 1, first case (empty). |
| `spr/tart_full.png` | a filled tart | Director's round-2 sprite `spr/tart_full.png` (byte-identical, sha 3623266ff1bc), cut/traced from Darkroom T07 (`gen/T07-hud-tray.png`): T07 tray row 2, first tart (filled). |
| `spr/tray_empty.png` | the tray of seven cases | Director's round-2 sprite `spr/tray_empty.png` (byte-identical, sha e788b3be2bc8), cut/traced from Darkroom T07 (`gen/T07-hud-tray.png`): T07 tray, all seven cases empty. |
| `spr/tray_all.png` | all seven filled | Director's round-2 sprite `spr/tray_all.png` (byte-identical, sha 88caee494450), cut/traced from Darkroom T07 (`gen/T07-hud-tray.png`): T07 tray, all seven filled with glow. |
| `spr/sifter.png` | the flour sifter, empty to full | Director's round-2 sprite `spr/sifter.png` (byte-identical, sha 1f1c2d456bf2), cut/traced from Darkroom T08 (`gen/T08-hud-sifter.png`): T08 sifter: empty, quarter, half, full (glow). |
| `spr/lifted_icon.png` | the lifted-out icon | Director's round-2 sprite `spr/lifted_icon.png` (byte-identical, sha 243c4d62c60e), cut/traced from Darkroom T04 (`gen/T04-crimp-fx.png`): T04 lifted piece, scaled down as the score icon (Darkroom ART.md note). |
| `spr/table.png` | the slate worktop and the dough (base layer) | Spider refinement (`work/refine_tarts.py`): Director's `arena_flat` (from Darkroom T02) at the game's view scale (0.795), set on a slate field quilted from 40 px patches of the same image's slate border, so the 16:9 screen has slate at both sides. Base: Director's `spr/arena_flat.png` (sha b86a6d682873), from Darkroom T02 (`gen/T02-tarts-arena.png`). |
| `spr/slate_tile.png` | bare slate where a piece came out | Spider refinement (`work/refine_tarts.py`): a 256 px slate texture quilted from the same T02 slate border. Fills the bare slate where a piece was lifted out. Base: Director's `spr/arena_flat.png` (sha b86a6d682873), from Darkroom T02 (`gen/T02-tarts-arena.png`). |

## Not pictures

- A lifted piece is the painted dough (`arena_flat`) cut out along the line you crimped, lifted with the timing of Director's `loop_lift`. Its shadow is a dark translucent copy of the same outline.
- The view follows the wheel at 1.3x and jolts on a hit or a cut of three or more. Words are text with a soft halo.
- Light: a translucent warm-to-cool radial gradient laid over the table (window side brighter, far corner dimmer), and a dark vignette at the frame edges. These are gradients, not drawings.
- In a browser with no GPU, the canvas is drawn by the CPU directly (`willReadFrequently`), which is faster there. The pictures are the same.
- Spices leave faint marks of Director's `spice_dust` sprite as they travel (the sprite listed above, drawn small).

## Words, sound and code (not pictures)

| What | Source |
|---|---|
| All words and numbers on screen | Set at run time in the Loom fonts: Newsreader and IBM Plex Mono (SIL OFL 1.1, `../loom/fonts/LICENSE.md`), inlined in `../loom/fonts-inline.css`. Text written for this demo. |
| Sound | Short oscillator tones and filtered noise made in code (`../../src/shared/common.js`, `makeAudio`). No audio files. |
| Animation runtime | Director's `animkit.js` (order r2-anim), bundled unchanged into `tarts.js`. |
| Game code | Spider, round 2 (`src/tarts/main.js` in the r2-build ticket folder), bundled with esbuild into `tarts.js`. Rules carried from round 1 (DESIGN.md). |

## Launcher picture

| File | What you see | Source |
|---|---|---|
| `thumb.jpg` | the picture for this game on `../index.html` | A frame of this demo running (round-2 retry build): frame `f0043.png` of the Bar 4 capture `work/cap/tarts-final/` (800x450, `work/capture.js`), scaled to 960x540. It shows only the assets listed above. |
