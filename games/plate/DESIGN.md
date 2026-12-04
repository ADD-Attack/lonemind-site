# Quiet the Plate (turn-based battle)

**Idea.** On this screen, sand on a vibrating iron plate becomes the opponent's body. It writhes while the plate is out of tune and settles into a star as the plate goes quiet.

- **World.** A dark green tuning room with a brass-rimmed iron plate in the middle. A "wolf note" is a real musician's term for a howling, unsteady note, not an animal.
- **Characters.** Odile Marsh has a bow, Teodor Finch a tuning fork, and Wren Abascal a block of felt. You see all three from above. The opponent has no face or figure, only the moving sand.
- **Composition.** The round plate fills the centre. The tuners lean in over its left, bottom and right edges.
- **HUD.** Top left, two notes drawn as one wave show the opponent's strength: the more they beat against each other, the stronger it is. A hint below says what it will do next. On the right, each tuner's nerve (health) is a run of ten ivory keys, with six small rounded blocks above them that show cakes of rosin. A filled brass block is one cake. Rosin pays for stronger actions. The menu is three brass tags hanging along the bottom.
- **Rules.** Each tuner acts once per round, then the wolf note answers and gains 5 beats (11 when it swells). Bring it from 110 beats to 0 to win.
- **Battle animation.** Bow waves, fork rings and a spreading felt pad cross the plate. The wolf note answers with a howl, a rattle or a swell, and every hit makes the sand jump.
- **Controls.** Left/Right choose and Enter plays the action. With a mouse, click once to select and again to play. M turns sound on or off.

## Sources
- Art (round 2): Forge's round-2 3D models (room, plate, sand, three tuners) with Director's round-2 animation clips, drawn with three.js; HUD and effect sprites are Director's round-2 cuts of Darkroom's round-2 generated images. Every file is mapped in `SOURCES.md`. Sand patterns on vibrating plates (Chladni figures) are a public physics demonstration.
- Text and names: written for this demo.
- Sound: short oscillator tones made in code. There are no audio files.
- Fonts: Newsreader and IBM Plex Mono from Spider's Loom library (open licence, `../loom/fonts/LICENSE.md`).
