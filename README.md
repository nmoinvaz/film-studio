# pixel-art

Tools for making looping pixel-art films with their own music. You write a film as a small script that draws any moment on demand. You write the score in Python on the same bar-and-beat grid. The tools preview it, check the loop and build a player page you can open locally or publish as a Claude artifact.

## Layout

```
pixel-art/
├── js/
│   ├── pixelkit.js      raster core: palettes, dithering, shapes, blits, sprites, pixel fonts, screen
│   ├── scenery.js       procedural backdrops: stars, streak clouds, ridges, skylines, dunes, retro sun, tiles
│   ├── timeline.js      bars and beats, keyframe tweens and smooth tracks, hops, named cues
│   ├── transitions.js   iris, mosaic, dithered flash and dissolve, wipes, screen shake
│   └── pix.js           CLI: contact sheets, frame export, cue lists, headless page checks
├── py/
│   ├── synth.py         seamless-loop music: instruments, buses, reverb and delay, mastering, encoding
│   ├── photo2pixel.py   photo or crop to pixel art, with palette fitting, dithering and outlines
│   ├── spritekit.py     check, preview, export and import text sprites
│   └── frames2gif.py    PNG frames to a looping GIF
├── player/
│   ├── template.html    player page: audio-clocked playback, jump strip, fit or fill, full screen, iOS sound
│   └── build.py         inlines a film, its sprites and its music into one page
└── examples/skyline/    a 16-second example that uses every piece
```

## Setup

You need Node 18 or later, and Python 3.10 or later.

```sh
npm install                                   # @napi-rs/canvas for rendering, puppeteer-core for checks
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

`pix check` drives Google Chrome. Set `CHROME` if it is not in `/Applications`.

`synth.encode` uses macOS `afconvert`. Anywhere else, use the WAV it writes and encode it yourself.

## Quick start

```sh
node js/pix.js cues examples/skyline/film.json --out examples/skyline/cues.json   # the film's moments
.venv/bin/python examples/skyline/score.py                                        # music that follows them
node js/pix.js sheet examples/skyline/film.json --every 2 --out sheet.png         # look at it
.venv/bin/python player/build.py examples/skyline/film.json                       # dist/skyline.html
node js/pix.js check examples/skyline/dist/skyline.html --phone                   # errors, seam, speed, audio
```

## How a film works

A film is a script that defines a global with a `create(env)` function. `env` has `makeCanvas(w, h)`, `Path2D`, `width` and `height`. It returns an object with two functions:

- **`draw(ctx, t)`** paints the frame at `t` seconds into a 2D context of the film's native size.
- **`cues()`** is optional. It returns `[{ name, t }]` for the score to follow.

`draw` must be a pure function of `t`. Nothing accumulates between frames: particles come from spawn slots with an age, and paths come from keyframes. This is what lets the page seek anywhere, the CLI render any moment, and the loop join without a seam.

The usual shape is below. `examples/skyline/film.js` is a complete one.

```js
const Film = (function () {
  const PK = PixelKit, T = Timeline.create({ bpm: 120, bars: 8 });
  const P = PK.palette({ ink: '#140d0b', sky: '#2e1535', sun: '#ffc217' });
  T.cue('title', T.at(2));                       // bar 3: the score plays a chime here
  function create(env) {
    const scr = PK.screen(env.width, env.height, P.ink);
    function draw(ctx, t) {
      t = T.wrap(t);
      PK.fill(scr.fb, P.sky);
      PK.disc(scr.fb, 160, 90 + 4 * T.pulse(t), 20, P.sun);   // bounces on every beat
      scr.present(ctx);
    }
    return { draw, cues: () => T.exportCues() };
  }
  return { create };
})();
```

List the scripts in a JSON config, in load order, with the film script last. Libraries come first. See `player/build.py --help` for every field.

## The tools

### pixelkit.js
Everything draws into layers of packed pixels: `{ w, h, d: Uint32Array }`, where `0` is transparent.

| Area | Functions |
|---|---|
| Colour | `palette({ name: '#hex' })`, `pack`, `unpack` |
| Dithering | `bayer(x, y)`, `ditherIndex`, `gradient(w, h, stops, { glow })` for dithered skies |
| Shapes | `rect`, `poly`, `disc`, `line`, `ring`, `tile`. Any colour argument can be a function of `(x, y)` |
| Copying | `blit`, `blitWrap` (repeating strips for parallax), `blitScaled` (nearest neighbour, optional flip), `outline` |
| Sprites | `spriteSet(text)` reads the sprite format below |
| Fonts | `text(layer, 'HELLO', x, y, colour, { font: '5x7' or '3x5', scale, shadow, max })` for typewriter reveals |
| Screen | `screen(w, h)` holds a frame buffer; `present(ctx, dx, dy)` copies it out with an optional shake |
| Maths | `seg`, `smooth`, easings, `hash`, `vnoise`, and a seeded `rng` for building layers |

### scenery.js
- **Static strips, built once from a seed:** `clouds`, `ridge` (mountains, mesas and humps with rim light and haze), `skyline` (towers with lit windows and antenna lights), `dunes`, `brickTile`.
- **Drawn live each frame:** `drawStars`, `drawBlinkers`, `retroSun`.

### timeline.js
- **`Timeline.create({ bpm, bars })`** gives a clock: `at(bar, beat, step)`, `wrap`, `pulse` (a flash on every beat), `tick` (for walk cycles in time with the music), `snap`, plus `cue(name, t)` and `exportCues()`.
- **`tween(keys)`** eases between values.
- **`track(keys)`** is a smooth Hermite path, with `hold: true` keys that stop dead.
- **`hop(t, t0, t1, a, b, h)`** gives jump arcs.

### transitions.js
- **`iris`** closes to a circle.
- **`pixelate`** turns the frame into a mosaic.
- **`flash`** and **`dissolve`** use ordered dithering.
- **`wipe`** sweeps a solid colour across the frame.
- **`shake(t, hits)`** returns an offset for `screen.present`.

### synth.py
A `Song` is a fixed number of bars at a tempo. You place sounds on named buses at times from `song.at(bar, beat, step)`. Anything past the end wraps to the start, which keeps the loop seamless, reverb tails included.

- **Instruments:** kick, snare, clap, rim, hats, shaker, toms, cymbal; FM, sine and synth bass; FM electric piano; plucked strings and `strum`; synth pluck, pad, brass, lead, trumpet, whistle; bell, kalimba, glockenspiel, woodblock; NES pulse, triangle and noise.
- **Sound effects:** whoosh, thump and breaking glass.
- **Effects on whole buses:** filter sweeps, reverb (including a gated 80s room), ping-pong delay, chorus, tape wobble, sidechain `duck`, `crush`.
- **Finishing:** `master()` sets the average loudness and a peak ceiling. `write()` saves a WAV. `encode()` makes FLAC (sample-exact loops) or AAC in `.mp4`.
- **Cues:** `load_cues('cues.json')` reads what `pix cues` wrote, so effects land on the film's moments.

### photo2pixel.py
```sh
py/photo2pixel.py photo.jpg sprite.png --width 48 --crop 400,120,600,600 --colors 12 \
    --background "#ffffff" --outline "#140d0b" --preview 8
```
It area-averages the photo down and lifts contrast and saturation. Then it maps colours onto `--palette` hexes, or onto a palette fitted to the photo. `--dither` adds ordered dithering. `--background` makes a flat backdrop transparent, and `--outline` draws a 1px line around what's left.

### spritekit.py
```sh
py/spritekit.py check hero.sprites                      # row widths, unknown keys, sizes
py/spritekit.py sheet hero.sprites sheet.png --zoom 8   # labelled preview
py/spritekit.py export hero.sprites out/ --zoom 4       # PNG per sprite
py/spritekit.py import walk.png --name walk --palette hero.sprites --zoom 4   # PNG back to text
```

### frames2gif.py and pix frames
```sh
node js/pix.js frames film.json --fps 12 --scale 2 --out frames
py/frames2gif.py frames film.gif --fps 12
```
For MP4, point ffmpeg at the same frames.

### pix check
It opens a built page in headless Chrome and reports:
- whether the film started and whether frames are blank;
- the difference across the loop seam;
- the time per frame;
- the decoded audio length against the loop length;
- any page errors.

It also saves desktop screenshots, and phone portrait and landscape shots with `--phone`. It exits non-zero on errors.

## Sprite format

```
# comments and blank lines are ignored
palette
  K #140d0b
  O #ff6600
sprite idle
  ..KK..
  .KOOK.
sprite run
  ..KK..
  KOOOOK
```

Each key is one character, and `.` is always transparent. Draw sprites by hand in a text editor, or import them from PNGs made in Aseprite or Piskel.

## Keeping sound and picture in sync

1. Mark moments in the film with `T.cue('bonk', T.at(5, 2))` on the same timeline that drives the animation.
2. `node js/pix.js cues film.json --out cues.json`
3. In the score, place effects at `c['t']` for each cue from `load_cues('cues.json')`.

If you move a moment in the film, re-run the two scripts and the sound moves with it.

## Publishing as a Claude artifact

`player/build.py film.json --artifact` writes the page body without the `<html>` wrapper, which is what artifacts expect. Everything is inlined, and artifact pages load nothing from other hosts, so it works as it is.

- **Audio inside the page:** `"embed": true` puts it in base64. This works everywhere, including `file://`.
- **Audio as a separate file:** `"embed": false` publishes it next to the page. Artifacts serve `.mp3`, `.wav`, `.ogg`, `.mp4` and `.webm`, so encode to AAC with `encode(wav, 'aac')` to get an `.mp4`.

## Tips

- **Pick a native size and stay with it.** 480x270 and 320x180 scale by whole pixels to 1080p. The player uses whole-pixel scaling whenever it fits.
- **Make the film and the music the same length.** Loop length is bars × 4 × 60 / BPM, so 20 bars at 120 BPM is 40 s.
- **Build static layers once in `create`** (skies, strips, sprites) and only draw what moves in `draw`. A 480x270 frame with a dozen parallax layers takes about 2 ms.
- **Keep deliberate discontinuities out of sight.** A seed that re-rolls or a scroll that doesn't wrap should happen behind a cut, an iris or a flash, or be chosen so that it wraps exactly at the loop.
