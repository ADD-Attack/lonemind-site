# Sawdust Errand (side-scrolling runner)

**Idea.** On this screen, the rings of a wooden top become its lives: each hit knocks one off and makes it wobble more.

- **World.** A joiner's workshop made entirely of wood inlay. Every surface is a sheet of generated grain in maple, birch, oak, walnut, wenge, rosewood, pear or dyed teal.
- **Character.** Mullen is a turned wooden top with no face. It has three inlaid rings and carries a brass thimble home on its stem.
- **Composition.** A workbench runs across the screen at eye level. Behind it are stacked boards and wall panels with tools set into them, each layer scrolling at its own speed.
- **HUD.** On a dark rail below the bench, three sockets hold the remaining rings and a six-part folding rule opens as the run progresses, one part per 100 hands. A shavings count is on the right.
- **Rules.** Before the first input the top keeps moving along a bench with no obstacles, so its position changes but the hand count stays at 0. The first input starts the count, and the first obstacle is set 900 px ahead. Jump the chisels, clamps and gaps in the bench, and tuck under the hanging planes. A spare ring gives one back. Shavings are the score. The door is 600 hands from the first input, and speed rises along the way.
- **Controls.** Space or Up jumps (hold to go higher) and Down tucks. A click also jumps. M turns sound on or off.

## Sources
- Art (round 2): Director's round-2 sprites and timelines, cut from Darkroom's round-2 generated images, plus Spider refinements of those sprites (bench tiles, depth layers). Every file is mapped in `SOURCES.md`.
- Text and names: written for this demo.
- Sound: short oscillator tones made in code. There are no audio files.
- Fonts: Newsreader and IBM Plex Mono from Spider's Loom library (open licence, `../loom/fonts/LICENSE.md`).
