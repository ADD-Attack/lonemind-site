# SOURCES.md — Sawdust Errand

Every picture on this screen, mapped to where it came from. The chain is: the file delivered here → the round-2 animation asset of order 20261201-producer-style-demos-r2-anim (Director, `workspace-director/tickets/style-demos-r2-anim/anim/`) → the round-2 generated image of order 20261201-producer-style-demos-r2-art (Darkroom, `workspace-darkroom/tickets/20261201-producer-style-demos-r2-art/gen/`, gpt-image-2, prompts in its `log/prompts.jsonl`). A file changed by Spider names the script that changed it (`work/` in the r2-build ticket folder). sha = first 12 hex of SHA-256. Nothing here is round-1 procedural art, a reference frame, or a stock asset.

## Sprites (files in `spr/`)

| File | What you see | Source |
|---|---|---|
| `spr/mullen_spin3.png` | Mullen with three rings (spinning) | Director's round-2 sprite `spr/mullen_spin3.png` (byte-identical, sha 1c627d804776), cut/traced from Darkroom S05 (`gen/S05-mullen-sheet.png`): S05 view 5 (three rings), spun about its axis (cylindrical remap of the painted inlay). |
| `spr/mullen_spin2.png` | Mullen with two rings | Director's round-2 sprite `spr/mullen_spin2.png` (byte-identical, sha 6d72c0c530a8), cut/traced from Darkroom S05 (`gen/S05-mullen-sheet.png`): S05 view 6 (two rings), spun. |
| `spr/mullen_spin1.png` | Mullen with one ring | Director's round-2 sprite `spr/mullen_spin1.png` (byte-identical, sha 7f2a24248447), cut/traced from Darkroom S05 (`gen/S05-mullen-sheet.png`): S05 view 7 (one ring), spun. |
| `spr/mullen_tilted.png` | Mullen falling over (spun out) | Director's round-2 sprite `spr/mullen_tilted.png` (byte-identical, sha 363159a5720e), cut/traced from Darkroom S05 (`gen/S05-mullen-sheet.png`): S05 view 2 (wobble pose). |
| `spr/flying_ring.png` | a ring knocked off | Director's round-2 sprite `spr/flying_ring.png` (byte-identical, sha 686d039c06a8), cut/traced from Darkroom S06 (`gen/S06-mullen-frames.png`): S06 frame 6, the ring flying off. |
| `spr/land_dust.png` | sawdust kicked up | Director's round-2 sprite `spr/land_dust.png` (byte-identical, sha 8f3e524fc346), cut/traced from Darkroom S06 (`gen/S06-mullen-frames.png`): S06 frame 4, sawdust kicked up at the tip. |
| `spr/swoosh.png` | motion marks on a tuck | Director's round-2 sprite `spr/swoosh.png` (byte-identical, sha c796a43e4de0), cut/traced from Darkroom S06 (`gen/S06-mullen-frames.png`): S06 frame 2, motion marks around the leaning top. |
| `spr/chisel.png` | a chisel to jump | Director's round-2 sprite `spr/chisel.png` (byte-identical, sha 47d2f74d0325), cut/traced from Darkroom S07b (`gen/S07b-obstacles-clean.png`): S07b chisel. |
| `spr/clamp.png` | a clamp to jump | Director's round-2 sprite `spr/clamp.png` (byte-identical, sha cf4d301440b8), cut/traced from Darkroom S07b (`gen/S07b-obstacles-clean.png`): S07b clamp. |
| `spr/plane.png` | a hanging plane to tuck under | Director's round-2 sprite `spr/plane.png` (byte-identical, sha 8073917453c9), cut/traced from Darkroom S07b (`gen/S07b-obstacles-clean.png`): S07b plane. |
| `spr/spare_ring.png` | a spare ring to collect | Director's round-2 sprite `spr/spare_ring.png` (byte-identical, sha bf4abfb05819), cut/traced from Darkroom S07b (`gen/S07b-obstacles-clean.png`): S07b spare. |
| `spr/shaving_a.png` | a shaving to collect | Director's round-2 sprite `spr/shaving_a.png` (byte-identical, sha 22c68a0efd44), cut/traced from Darkroom S07b (`gen/S07b-obstacles-clean.png`): S07b shaving. |
| `spr/shaving_b.png` | a collected shaving flying to the count | Director's round-2 sprite `spr/shaving_b.png` (byte-identical, sha 2f79d68b5d5c), cut/traced from Darkroom S07b (`gen/S07b-obstacles-clean.png`): S07b shaving. |
| `spr/shaving_c.png` | shaving sparks | Director's round-2 sprite `spr/shaving_c.png` (byte-identical, sha f77eba837066), cut/traced from Darkroom S07b (`gen/S07b-obstacles-clean.png`): S07b shaving. |
| `spr/door.png` | the door at 600 hands | Director's round-2 sprite `spr/door.png` (byte-identical, sha 92a9f820ecdc), cut/traced from Darkroom S07b (`gen/S07b-obstacles-clean.png`): S07b door. |
| `spr/bench_tile.png` | the workbench | Spider refinement (`work/refine_bench.py`): the diamond band rows rebuilt from one painted period, repeated 7 times, so the tile repeats without a seam. Rest of the tile unchanged. Base: Director's `spr/bench_tile.png` (sha 74a9b1179d2a), cut from Darkroom S04 (`gen/S04-sawdust-bench.png`): S04 long bench, cut between leg centres (one leg-to-leg repeat). |
| `spr/bench_end_left.png` | the bench end before a gap | Spider refinement (`work/refine_bench.py`): top rows (0 to 69) rebuilt column by column from the refined tile, offset 3 px down to line up with the end piece, so the join over the shared leg has no step; the end trim keeps its painted pixels. Base: Director's `spr/bench_end_left.png` (sha dd1d2da8f4d8), cut from Darkroom S04 (`gen/S04-sawdust-bench.png`): S04 short bench (the end at a gap). |
| `spr/bench_end_right.png` | the bench end after a gap | Spider refinement (`work/refine_bench.py`): as bench_end_left, for the far side of a gap. Base: Director's `spr/bench_end_right.png` (sha 44af1a88ebf0), cut from Darkroom S04 (`gen/S04-sawdust-bench.png`): S04 short bench (the end at a gap). |
| `spr/bg_far.png` | the far wall of tool panels | Spider refinement (`work/refine_depth.py`): softened (1.3 px blur) and dimmed (0.80) for depth behind the bench. Same picture. Base: Director's `spr/bg_far.png` (sha 24ec637be244), cut from Darkroom S02 (`gen/S02-sawdust-bg-far.png`): S02 far wall, one panel cycle (1634 px of the sheet: saws to saws). |
| `spr/bg_mid.png` | the stacked boards and shelves | Spider refinement (`work/refine_depth.py`): softened (0.6 px) and dimmed (0.90) for depth. Same picture. Base: Director's `spr/bg_mid.png` (sha 87e9b4cc0aeb), cut from Darkroom S03 (`gen/S03-sawdust-bg-mid.png`): S03 mid boards, seam cross-faded over 160 px so it repeats. |
| `spr/hud_rail.png` | the wenge rail (HUD) | Director's round-2 sprite `spr/hud_rail.png` (byte-identical, sha c1bcd96654c3), cut/traced from Darkroom S09 (`gen/S09-hud-rail.png`): S09 wenge rail with sockets, shaving icon and counter plate. |
| `spr/socket_ring.png` | a ring in its socket | Director's round-2 sprite `spr/socket_ring.png` (byte-identical, sha c4dcf7fcf381), cut/traced from Darkroom S09 (`gen/S09-hud-rail.png`): S09 rail, first socket (ring in it). |
| `spr/socket_empty.png` | an empty socket | Director's round-2 sprite `spr/socket_empty.png` (byte-identical, sha a333d2f08e26), cut/traced from Darkroom S09 (`gen/S09-hud-rail.png`): S09 rail, third socket (empty). |
| `spr/rule_segment.png` | a part of the folding rule | Director's round-2 sprite `spr/rule_segment.png` (byte-identical, sha 28b298ec0a39), cut/traced from Darkroom S09 (`gen/S09-hud-rail.png`): S09 fully open rule, first of its six parts (pivot at the left). |
| `spr/shaving_icon.png` | the shaving icon as it twirls | Director's round-2 sprite `spr/shaving_icon.png` (byte-identical, sha d39964657f61), cut/traced from Darkroom S09 (`gen/S09-hud-rail.png`): S09 rail, shaving icon. |

## Not pictures

- Between the bench's legs and inside a gap you see the room beyond: Director's `bg_mid` shelf sprite (listed above) drawn again lower down, blurred and dimmed, under a dark gradient. Below it, the background colour `#3b2416` (the rail's wenge tone) fills any space left. It is not a drawing.
- Light: a translucent radial gradient over the background (a warm lamp pool over the top's lane, darker toward the edges). The background layers are blurred and dimmed once at load with canvas filters. A warm radial halo sits behind the top and a gold one behind each pickup, and the top's contact shadow is a dark radial gradient. These are filters and gradients, not drawings.
- The hand count sits on a dark rounded plate. Plates are filled shapes, not drawings.
- The screen shakes briefly on a hit. Words are text with a soft shadow.

## Words, sound and code (not pictures)

| What | Source |
|---|---|
| All words and numbers on screen | Set at run time in the Loom fonts: Newsreader and IBM Plex Mono (SIL OFL 1.1, `../loom/fonts/LICENSE.md`), inlined in `../loom/fonts-inline.css`. Text written for this demo. |
| Sound | Short oscillator tones and filtered noise made in code (`../../src/shared/common.js`, `makeAudio`). No audio files. |
| Animation runtime | Director's `animkit.js` (order r2-anim), bundled unchanged into `sawdust.js`. |
| Game code | Spider, round 2 (`src/sawdust/main.js` in the r2-build ticket folder), bundled with esbuild into `sawdust.js`. Rules carried from round 1 (DESIGN.md). |

## Launcher picture

| File | What you see | Source |
|---|---|---|
| `thumb.jpg` | the picture for this game on `../index.html` | A frame of this demo running (round-2 retry build): frame `f0100.png` of the Bar 4 capture `work/cap/sawdust-final/` (800x450, `work/capture.js`), scaled to 960x540. It shows only the assets listed above. |
