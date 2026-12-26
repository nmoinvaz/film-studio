# film-studio

Tools for making looping pixel-art films with their own music. You write a film as a small script that draws any moment on demand. You write the score in Python on the same bar-and-beat grid. The tools preview it, audition soundtracks against it, check the loop, export video and build a player page you can open locally or publish as a Claude artifact.

## Layout

```
film-studio/
├── js/
│   ├── pixelkit.js      raster core: palettes, dithering, shapes, blits, sprites, fonts, SVG paths, screen
│   ├── scenery.js       procedural backdrops: stars, streak clouds, ridges, skylines, ruins, fire, dunes, retro sun, tiles
│   ├── timeline.js      bars and beats, keyframe tweens and smooth tracks, hops, named cues, a film's shots cut to its song
│   ├── song.js          what a song is doing now: bars on a steady or drifting beat, loudness, hits so far, strongest hits
│   ├── camera2d.js      a drawn film's camera: views, pushes that keep their pace, part-way follows, layers further off
│   ├── transitions.js   iris, mosaic, dithered flash and dissolve, wipes, shake, cracked glass
│   ├── particles.js     stateless emitters: trails, bursts, fireworks, dust, sparkles, confetti, smoke, weather
│   ├── level.js         text tilemaps, boxes moved through them, follow cameras, actor paths and jump arcs, block bumps
│   ├── light.js         lamps and glows for pixel layers: a scene shaded in flat dithered steps of light
│   ├── pixfig.js        pixel people drawn from their joints at true proportions: any pose, a face, an outline
│   ├── play.js          stepped games: a world stepped from what was pressed, and a touch stick and buttons
│   ├── three-pixel.js   three.js bridge: a pixel pane, shards along the cracks, a pixelate/palette pass
│   ├── limbs.js         drawn figures: arms solved in 3D, jointed arm outlines, hand points, aiming at mouths
│   ├── hands.js         drawn figures: slender hands posed relaxed, open, point, fist, hold or pinch
│   ├── face2d.js        drawn figures: heads modelled in the round, so the features keep their anatomy as they turn
│   ├── figure2d.js      lit 2D figures for Paint.flat: people in profile lit as solids, wrists settled and scanned
│   ├── hand2d.js        lit 2D figures: a hand modelled in the round and drawn flat, posed by its joint angles
│   ├── people.js        drawn figures: jointed charcoal figures in profile, posed by joint angles or hand targets
│   ├── body3d.js        drawn figures: People's skeleton built in the round and drawn from any side, clothes and all
│   ├── walk.js          drawn figures: walks and runs on planted feet, routes with starts, stops, turns and stairs
│   ├── stand.js         drawn figures: standing that breathes and shifts its weight, moods, turns on the spot, leans
│   ├── seat.js          drawn figures: seated side-view poses, sitting down and standing up, on seats and the floor
│   ├── ground.js        drawn figures: kneeling, crouching and lying poses on the floor, and blends between them
│   ├── handle.js        drawn figures: picking up, carrying, putting down, pushing and pulling, the prop in the hands
│   ├── grasp.js         drawn figures: the hand's reach, grip, hold and release, fitted to the thing, the wrist in its limits
│   ├── gesture.js       drawn figures: two dozen gestures laid over any pose, the hands landing on the body
│   ├── throw.js         drawn figures: throwing, catching and kicking, one ball timed between two figures
│   ├── pair.js          drawn figures: handshakes, hugs, high fives, lifting a child, walking hand in hand
│   ├── typing.js        drawn figures: hands on a laptop or keyboard, keys struck on the beat, Enter, the trackpad
│   ├── turn.js          drawn figures: turning round in the round, in a swivel chair or stepping on the spot, lit
│   ├── swing.js         drawn figures: swinging an axe, a maul or a sledge overhead, each blow landing on its hit
│   ├── openpose.js      drawn figures as OpenPose sticks on black, to steer an AI video model with their movement
│   ├── flight.js        figures flying into and out of portals and tunnels, and the camera diving after them
│   ├── jump.js          figures jumping as an animator draws it: anticipation, pop, tuck, reach and landing,
│   │                    and a run that leaps gaps when it is told to, for a chase or a game
│   ├── dance.js         fifty dance moves as keyed body elements on the beat, solo or with a partner in hold
│   ├── charcoal.js      drawn films: charcoal on toothy paper, smudged tone, pressure strokes, the eraser
│   ├── ink.js           drawn films: pen and ink, tones hatched and crosshatched, brick and stone, a paper grain
│   ├── pencil.js        drawn stills: graphite on toothy paper, hatched along a model in the round and lit by lamps
│   ├── beads.js         drawn films: strung in glass seed beads, like Maasai beadwork, with a scene light and relief
│   ├── paint.js         films painted in oil: three.js scenes, or flat drawings lit as solids, in layered brushstrokes
│   ├── oil.js           drawn films: painted in oil on a plain canvas, each sheet painted once, quick enough for a game
│   ├── photoreal.js     photographed films: three.js scenes path traced, a lens, materials, miniature figures
│   ├── oidn.js          denoises a path-traced frame with Open Image Denoise, handed to shoot.js pages
│   ├── warp.js          bends a whole three.js scene, with its shadows, into one point, or curls its ground up
│   ├── clothes.js       keeps a rigged figure's boots under its trousers, its seams from standing up in spikes, its shoes from creasing, its brows on its skin, its shirt's hem off its lap, gives it hips and a seat, and bends its cloth softly
│   ├── drape.js         skirts, coats and long hair on a rigged figure that swing, wrap and fall under their own weight
│   ├── solid.js         how thick a rigged figure is, so arms, chests and two people don't sink into each other
│   ├── together.js      two rigged figures who touch: handshakes, high fives, a hand on an arm, led turns, with palms that meet
│   ├── partner.js       a lift, a dip and a hug for two rigged figures of any height, posed from their own measurements
│   ├── clouds.js        real clouds round a clearing in a three.js scene, marched as a volume, and forked lightning
│   ├── cinema.js        finishes real-time three.js films: HDR, light shafts through haze, bloom, motion blur, a lens
│   ├── grip.js          a phone, pliers, scissors, a card, a mug, a ball or a bat held properly in a rigged three.js figure's hand, or the hand closed round anything
│   ├── body.js          how a person's joints work together: neck, fingers, elbows, knees and wrists kept within their range
│   ├── plant.js         a rigged three.js figure's feet laid flat on the ground under them, heels and toes lifting
│   ├── reach.js         a rigged three.js figure's arm moved from the shoulder blade, its elbow bending its own way
│   ├── flow.js          feet that stand, fingers that trail and poses that run through one another, so a figure doesn't move like a puppet
│   ├── weight.js        a rigged figure that leans to bear what it lifts, pushes or pulls, its weight kept over its feet
│   ├── carry.js         boxes lifted, crates pushed or dragged on a rope, bottles handed over and shoes tied, with hands that hold them
│   ├── held.js          mugs, scissors, balls, a bat and a club as three.js meshes that know how a hand takes them, for grip.js
│   ├── mouth.js         chewing, drinking and blowing a gum bubble on a rigged three.js face
│   ├── face.js          a rigged three.js face that talks sound by sound, listens, laughs, cries, and watches things move
│   ├── mocap.js         real people's recorded movement on a rigged three.js figure, whole or laid over a pose
│   ├── onbeat.js        recorded dances locked to a song's beat, and moves made by hand, broadened and blended
│   ├── anime.js         drawn films: Japanese cel animation of nine kinds, faces, drawn effects, held timing, film
│   ├── anime3d.js       three.js models inked and painted as anime cels, over a drawn sea, to go with anime.js
│   ├── animefx.js       pop anime effects: sound lettering, splinters, bursts, dots, speed lines, fireworks, puffs
│   ├── manga.js         a moving comic page: ruled panels, screentone, sound lettering, and the page breaking apart
│   ├── town3d.js        a Japanese town in anime3d.js: offices, flats, signs, water tanks, and streets that go by or dance
│   ├── starry.js        drawn films: in the manner of The Starry Night, dashes along currents, rings round lights, whorls
│   ├── brush.js         one set of drawing calls over ink, charcoal and flat colour, for props worked out as points
│   ├── rain.js          drawn films: rain that lands, keeps off covered ground, splashes, rings puddles, hangs or runs back
│   ├── umbrella.js      drawn films: an umbrella in the round, going up, held over a head, from any side, blown inside out
│   ├── phone.js         drawn films: a phone, its home, lock, chat and call screens, and a finger opening the app it taps
│   ├── klimt.js         drawn films: gold leaf, spirals, patterned robes and flower meadows, in the manner of Klimt
│   ├── gl.js            full-screen WebGL shaders inside a 2D-canvas film, for shoot.js films
│   ├── title.js         a film's opening credit: the song's title and artist written on in thin type, the maker's credits
│   ├── restyle.js       one flat scene rendered in many styles: post shaders, figure paints, backdrops, dressing
│   ├── restyle/         the styles by family: print, design, comics, painting, modern, masters, drawing, ancient,
│   │                    craft, textile, screens, digital, scans, mineral, anime
│   ├── pix.js           CLI: new, dev, sheet, frames, video, cues, check, svg, audition
│   ├── movecheck.js     CLI: runs every movement module's own checks and fails on a missed contact
│   ├── shoot.js         three.js films in headless Chrome: sheet, still, crops, check, pops, moves, video, probe
│   └── gamecap.js       films a browser game being played: list, sheet, shoot, cut, with its own mouse and sounds
├── py/
│   ├── synth.py         seamless-loop music: instruments, buses, effects, mastering, encoding, report
│   ├── styles.py        chord symbols and progressions, generated melodies, seven genre starting points
│   ├── acestep_score.py realistic takes with ACE-Step 1.5, picked by listening back and fitted to the loop
│   ├── sampled.py       real instruments for synth songs: parts rendered through a SoundFont with FluidSynth
│   ├── voicelike.py     a recorded line said again in the synth's own voice: its tune, timing and words, none of its sound
│   ├── dialogue.py      spoken lines laid over music and effects so every word is heard, and subtitles timed to them
│   ├── audioreport.py   loudness (LUFS), true peak, balance per section, silences, loop clicks
│   ├── songmap.py       an existing song's tempo, first downbeat, bar levels and sections, fitted to its drums
│   ├── songjumps.py     where a song can be cut without it being heard, the best edits to a length, short trims
│   ├── songcut.py       a song and its stems cut to whole bars, with sample-aligned joins
│   ├── band.py          per-instrument envelopes, onsets and bar levels from Demucs stems
│   ├── mocap.py         motion capture (BVH) cut into small clips for mocap.js: loops, strides, jumps
│   ├── cast.py          rigged people of any age and build for three.js films, made with Blender and MakeHuman from a JSON file
│   ├── onbeat.py        the moments a recorded dance lands, for onbeat.js, and stick-figure sheets to pick one from
│   ├── mouth.py         lip shapes (open, round, wide) at 30 fps from a vocal stem
│   ├── lipsync.py       when each sound of a spoken line is said, from the recording and its words, for face.js
│   ├── lyricmatch.py    where a song's words fit a film's idea, by time and bar, never printing a lyric
│   ├── filmcheck.py     a finished video against its film: frames, black and still stretches, sound against the song
│   ├── pacing.py        where a finished film goes slow: motion and new pictures for every bar of its song
│   ├── slides.py        where a finished film is hard on the eyes: long sideways slides without a rest
│   ├── framediff.py     two renders of the same frames compared, to prove a change left a film as it was
│   ├── photo2pixel.py   photo or crop to pixel art, with palette fitting, dithering and outlines
│   ├── portrait.py      face-aware pixel portraits: skin ramps, feature lines, rim light
│   ├── palette.py       palettes from a website, CSS or image; hue-shifted ramps; contrast checks
│   ├── spritekit.py     text sprites: check, sheet, export, import, animate, onion, recolor, flip, outline, shade
│   └── frames2gif.py    PNG frames to a looping GIF
├── player/
│   ├── template.html    player page: audio-clocked playback, jump strip, fit or fill, full screen, iOS sound
│   ├── game.html        game page: the film is told what is pressed, and draws from the page's clock
│   ├── build.py         inlines a film, its sprites and its music into one page
│   ├── scores.js        a Cloudflare Worker that keeps a game's best scores, each checked by playing it again
│   └── audition.py      one page to compare soundtracks against the silent film
├── examples/
│   ├── skyline/         a 16-second dusk loop with a cue-synced score
│   ├── platformer/      a 12-second level: tilemap, jumps, bonks, particles, cracks, chiptune score
│   ├── openpose/        a 5-second pose video for an AI video model: a man walks in, turns and waves
│   └── movement/        a study film for each movement module, every move in profile, three-quarter and front
└── .github/workflows/ci.yml   renders, scores, builds and checks the examples on every push
```

## Setup

You need Node 18 or later, and Python 3.10 or later.

```sh
npm install                                   # @napi-rs/canvas for rendering, puppeteer-core for checks
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
export PYTHON=$PWD/.venv/bin/python           # pix new, dev and audition use this Python
```

**Optional tools:**
- **Google Chrome** is needed for `pix check`. Set `CHROME` if it is not in `/Applications`.
- **ffmpeg** is needed for `pix video`. `synth.encode` also uses it when macOS `afconvert` isn't there.

## Quick start

Keep your films outside this repo. `pix new` links them to these tools with relative paths.

```sh
node js/pix.js new ../pixel-films/moonrise --title "Moonrise" --style lofi --bpm 90 --bars 8
node js/pix.js cues ../pixel-films/moonrise/film.json --out ../pixel-films/moonrise/cues.json
$PYTHON ../pixel-films/moonrise/score.py
node js/pix.js dev ../pixel-films/moonrise/film.json --score ../pixel-films/moonrise/score.py   # http://localhost:8080
```

`pix dev` rebuilds the page and reloads the browser whenever the film, its sprites, its config or its score changes. When the score changes, it also refreshes the cues and re-renders the music.

To see a finished example:

```sh
node js/pix.js sheet examples/platformer/film.json --every 1.5 --out sheet.png
node js/pix.js check examples/platformer/dist/block-run.html --phone     # after building it
```

## How a film works

A film is a script that defines a global with a `create(env)` function. `env` has `makeCanvas(w, h)`, `Path2D`, `width` and `height`. It returns an object with two functions:

- **`draw(ctx, t)`** paints the frame at `t` seconds into a 2D context of the film's native size.
- **`cues()`** is optional. It returns `[{ name, t }]` for the score to follow.

`draw` must be a pure function of `t`. Nothing accumulates between frames: particles come from spawn slots with an age, and paths come from keyframes. This is what lets the page seek anywhere, the CLI render any moment, and the loop join without a seam.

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

### Games
A game is a film that is also told what is pressed. Give the config a `"game"` entry and `player/build.py` builds `player/game.html` round it instead of the player: a page with no deck, only the picture.

```json
"game": { "keys": { "Space": "jump", "ArrowUp": "jump" }, "background": "#e6e1d5" }
```

- **A page of its own:** `"page": "page.html"` in the config builds that file in place of `player/game.html`, for a game that needs more than a picture and keys, such as a sidebar and a mouse. The page keeps the build's marks, `/*@SOUNDS@*/` for the sounds as base64 and `<!--@SCRIPTS@-->` for the scripts, and starts the game itself from `window.__FILM__`. The worked example is Dead Ground (`~/Source/pixel-games/dead-ground`), a three.js strategy game.

- **`input(e)`** is the one function a game adds to `create`'s result. The page calls it with `{ type: 'press' | 'release', key, t }`. `key` is the name the config gives a key code, or `'pointer'` for a click or a touch anywhere on the page, which also has `x` and `y` in the film's own pixels and an `id`, so two thumbs can be told apart. A finger beside the picture has an `x` or a `y` outside it. `t` is the page's clock in seconds, the same clock `draw(ctx, t)` is called with, and it stands still while the tab is hidden.
- **A resting mouse:** a game with `hover(p)` is told where a mouse rests over the picture, in the game's own units, and `null` when it leaves, for what it shows. It is not a press, and is not remembered, so it plays no part in a game told again or checked.
- **Fingers that move:** with `"moves": true` in the `game` entry, a finger that is down is followed, as `{ type: 'move', key: 'pointer', id, x, y, t }`, for a stick under a thumb. `input` may give back the events to remember in place of the one it was told, such as the keys `Play.pad` makes of a finger. Those are what the game is told again when it is made at another size, where the fingers' places would mean something else.
- **`env.store`** has `get(key)` and `set(key, value)`, kept between visits where the browser allows it, for a best score. It is missing under `pix`, so check for it. **`env.touch`** is true on a touch screen, so the game can say tap where it would name a key.
- **`env.ask({ label, value, max })`** shows a field over the page and gives a promise of the line typed, or of null if it was passed over, for a name to go with a score. The keys are the field's while it is up. It is missing under `pix`, so check for it.
- **Sound:** list a game's effects in the config as `"sounds": { "step": "sfx/step.wav" }` and they go into the page. Give the game a **`sounds(from, to)`** that returns `{ t, name, gain, rate, pan }` for each sound that began between two times, and the page plays them, from the first press on. `"ambience": [{ "sound": "rain", "gain": 0.3 }]` in the `game` entry loops under them, and M mutes. A sound given as `{ t, say: 'words', rate, pitch }` is spoken by the browser's own voice, where it has one. Write the effects with `py/synth.py`, as a film's score is written.
- **An upright screen:** give `art` a `"portrait": { "width": 720, "height": 1280 }` and the page makes the game at that size while the window is taller than it is wide, as on a phone held upright. The game reads `env.width` and `env.height` and lays itself out for either. When the phone is turned, the game is made again at the new size and told everything pressed so far, so a run carries on where it was.
- Keep `draw` a pure function of `t` and of the presses so far, and every tool still works. `pix sheet` draws any moment of a run whose presses the film reads from a text file, `pix dev` reloads on save, and `pix check` reports the time per frame. The page's `press(key, t)` and `seek(t)` let a script play it.
- A frame has about 16 ms. Pressing a whole frame of charcoal takes most of that, so draw what stands still once, press it with `Charcoal.bake`, and press only what moves each frame (`finish` with `over`). A game painted in oil paints each sheet once with `Oil.painter`, a few milliseconds a frame before the sheet comes into sight.
- **On a phone:** the picture keeps clear of the notch and the bars. A standalone page put on the Home Screen opens with no browser bars, which is the only full screen an iPhone gives a page. `"icon": "icon.png"` in the config is its icon there and in a browser's tab.
- F toggles full screen and M mutes, unless the game takes those keys. With `"fullscreen": true` in the `game` entry the page has a button for it too, for a phone has no F key. An iPhone's browser gives a page no full screen, so there the button says how to get one, from the Home Screen. With `"mute": true` a speaker among the corner buttons mutes too, and the page keeps that choice in the browser for the next visit.
- **Pause:** with `"pause": true` in the `game` entry the page has a pause button, and P does the same unless the game takes that key. The page's clock stops, so the game stands still without knowing of it, the sounds stop where they are, and a veil lies over the picture, blurring it, until a press on it, the button or P. Whatever was held is let go first. A game left for another tab or another app is paused as well, and waits to be let go on.
- **Home Screen:** with `"home": true` in the `game` entry an iPhone or iPad is asked, once, whether to add the game to its Home Screen. A page cannot do that itself there, so a yes is answered with how: Share, then Add to Home Screen. It is asked only in a browser with a Share button and not when the game was started from its icon. A no is asked again after a week.
- **Settings and radio:** with `"settings": true` in the `game` entry a gear among the corner buttons opens a card of the sounds: the effects' volume, the music's, and a radio station. What a player chooses is kept in the browser, and only that, so the game's own defaults may change later. `"radio"` lists the stations as `{ id, name, urls, home, now }`, the choice kept by `id`, or by `name` without one, where `now`, `{ url, path, find, show }`, says where a station publishes the song it is playing, for the card to show, played as streams through the page's own sound, so the volume works on a phone too, `"radioCredit": { text, href, link }` credits them, `"fxVolume"` and `"musicVolume"` set the volumes a player starts with, 1 and 0.6 if they are left out, `"voices"` names the sounds that are characters speaking, which then have a Characters volume of their own that `"voiceVolume"` starts, and `"radioDefault"` the station a player starts with, by its id, which plays from the first press. The game is paused while the card is open. A phone that plays a stream straight out, past the page's own sound, as an iPhone may, cannot have its music's volume set by the page: the page hears that nothing of the stream comes its way, and the card says the phone's own buttons set it, the slider at 0 turning it off. A page that may not reach other sites, as a Claude artifact, cannot play a stream, and says so with a link to hear the station in another tab.
- **Kept across a reload:** with `"resume": "rules.js"` in the `game` entry a game in progress is kept in the browser as what was pressed and when, and a page loaded again takes it up where it was, paused. The game says when it is playing with `playing(t)`. A run is taken up only within half a day and under the same rules, which the build marks by the file `resume` names.
- **Next station:** with stations, a fast-forward button beside the gear tunes in the station after the one playing, or the first when none is, keeps it as the player's choice, and says its name for three seconds under the corner buttons.
- **How the page runs:** with `"settings"`, a Speed stats box at the foot of the settings card puts a readout in the corner, once a second, and is kept ticked or not with the player's other settings: frames, the time the game takes to draw one, long stalls, memory, sounds begun, the steps the game's world took and how often it went back to a kept state, the canvas's size and the browser. It is for finding what makes a page slow on a player's computer.
- **Color blind:** with `"colorblind": true` in the `game` entry, and `"settings"`, a Color blind mode box on the settings card asks the game for colours that can be told apart without full colour vision. The page passes `colorblind` to the game's `create`, and when the box changes makes the game again, as it does when the window turns, so a game going on carries on. The choice is kept with the player's other settings.
- **The game's own boxes:** with `"modes"` in the `game` entry, as `[{ "id", "label" }]`, and `"settings"`, the settings card has a box for each, such as one that dresses the whole game in another look. The page passes the game's `create` a `modes` of which are ticked, by id, makes the game again when one changes, and keeps them with the player's other settings.
- **A welcome:** with `"welcome": true` in the `game` entry, and `"settings"`, a player who has not played here before is asked, before the first game, a name and a station, with Off chosen to begin with. The name is kept where the game's scores look for it, and the station as the player's choice, which plays at once. A player has played before who has a name, settings or a game kept, or any of the stores that `"welcome": { "played": [...] }` names, such as the game's own board. A page drawn at a fixed time has none.
- **Corner buttons:** the page's buttons stand together, in a row along the top, in the middle of the band above the picture when there is one, or down the side, in the middle of the band beside it, when that is wide enough and there is none above, as on a phone turned on its side. The settings card stands clear of them, and a touch screen shows them clearly.
- **Best scores:** with `"scores": { "rules": "rules.js", "worker": "name", "origins": ["https://site"], "url": "https://name.sub.workers.dev" }` in the `game` entry, the game's scores go to a world's board kept by `player/scores.js`. A cup among the corner buttons has the game draw the world's best with its `showBest(rows, mine)`, over a game that stands still without the veil while they are up, and a press anywhere puts them away. They say how many are playing now: each page open says so to the server every 45 seconds while it is shown, under a mark kept for its tab, and the server counts those heard from in the last 100 seconds, so many to an address. The game says what a game came to with `result(t)`, `{ game, score, level }` once it is over and null before, and a game over is posted at once under the player's name, letters and digits only, when there is one. The game is told how it went with `posted(t, how)`: `'checking'`, `{ rank, of }` once kept, or `false`. A game that asks a name of its own asks first. The game is told by `scores` in its `env` that its games go to the world's board. The server, which the build writes beside the page with the rules, `play.js` and a `wrangler.jsonc` for `npx wrangler deploy`, checks each posted game by playing what was pressed again under the same rules, a piece at a time inside a free Worker's 10 ms of CPU, and keeps the score only if the rules come to it. The rules module gives `create()`, `HZ` and `result(state)`. A page built for an artifact has no scores, since an artifact may not reach other sites.
- **Newer versions:** with `"updates": true` in the `game` entry the build marks the page with its own hash and writes `version.json` beside it. A page left open asks for that file a little after it opens, every five minutes and when it is shown again, and when the version is newer says so with a Reload button. With `"resume"` it says whether a game going on is kept. A page built for an artifact has no such mark.

## Drawing

### pixelkit.js
Everything draws into layers of packed pixels: `{ w, h, d: Uint32Array }`, where `0` is transparent.

| Area | Functions |
|---|---|
| Colour | `palette({ name: '#hex' })`, `pack`, `unpack` |
| Dithering | `bayer`, `ditherIndex`, `gradient(w, h, stops, { glow })` for dithered skies |
| Shapes | `rect`, `poly`, `disc`, `line`, `ring`, `tile`. Any colour argument can be a function of `(x, y)` |
| Copying | `blit`, `blitWrap` (repeating strips for parallax), `blitScaled` (nearest neighbour, optional flip), `flip`, `scale2x` (twice the size, diagonals kept smooth), `outline` |
| Sprites | `spriteSet(text)` reads the sprite format below |
| Vectors | `fromPaths(env, svgPaths(svgText), { scale, color, outline })` rasterises logos crisply |
| Fonts | `text(layer, 'HELLO', x, y, colour, { font: '5x7' or '3x5', scale, shadow, max })` for typewriter reveals |
| Screen | `screen(w, h)` holds a frame buffer; `present(ctx, dx, dy)` copies it out with an optional shake |
| Maths | `seg`, `smooth`, easings, `hash`, `vnoise`, `vnoise2` (noise in two directions), and a seeded `rng` for building layers |

### scenery.js
- **Static strips, built once from a seed:** `clouds`, `ridge` (mountains, mesas and humps with rim light and haze), `skyline` (towers with lit windows and antenna lights), `dunes`, `brickTile`. For nearer, larger towers `skyline` takes `minW`, `maxW`, `grid` (px between windows), `pane` (a window's size) and `dark` (a colour for the unlit ones).
- **`ruin(layer, { seed, bites, width, depth, rim })`** breaks the top of any strip's silhouette, a skyline's or a ridge's: each bite takes a stepped, ragged slope off it, and the strip still wraps.
- **Drawn live each frame:** `drawStars`, `drawBlinkers`, `retroSun`, and `flame(layer, x, y, w, h, t, cols, seed)`, a fire of climbing noise that never repeats, with `cols` from its cool edge to its hot heart.

### timeline.js
- **`Timeline.create({ bpm, bars })`** gives a clock: `at(bar, beat, step)`, `wrap`, `pulse` (a flash on every beat), `tick` (for walk cycles in time with the music), `snap`, plus `cue(name, t)` and `exportCues()`.
- **`tween(keys)`** eases between values.
- **`track(keys)`** is a smooth Hermite path, with `hold: true` keys that stop dead.
- **`hop(t, t0, t1, a, b, h)`** gives jump arcs.
- **`Timeline.reel({ map, shots, end, impact, flash, jolt, fadeIn, fadeOut })`** cuts a film's shots to its song, with every place a bar of it. Each shot is `[bar, draw]`, or an object with `at` and whatever else the film keeps with it, and lasts until the next. **`at(t)`** gives the shot, its `draw`, `u` across it, the bar, how dark the fade is, and `film`, the impact frames, flashes and jolts due then, as Anime's `finish` takes them. Give it `song`, a `Song`, in place of `map` when the beat drifts. Return its `cuts` and `hits` beside the film's `draw`, so `shoot.js pops` knows them.

### song.js: what the song is doing now
Reads the files `songmap.py` and `band.py` write, so a film doesn't write its own clock and hit counter.
```js
const S = Song.create({ map: JSON.parse(SONGMAP), band: JSON.parse(BAND_JSON) });
const b = S.barAt(t), wind = S.level('bass', t, 0.3), boil = S.count('hats', t), flare = S.hit('kick', t);
```
- **The clock:** `at(bar, beat, step)` is seconds and `barAt(t)` the way back. `tempo: { beats }`, every beat of a band that drifts, takes the place of `map`.
- **An instrument now:** `level(part, t, smooth)` is its loudness, 0 to 1. `count` is how many times it has struck, a number that steps on each hit and suits a drawing's boil. `since`, `until` and `recent` place its hits, and `hit` is 1 on a hit and dies away.
- **`strongest(part, a, z, { gap, floor })`** picks its loudest hits between two bars, spaced apart, to give each its own thing on screen.
- Asking for a part the song doesn't have stops with a list of those it does.

### camera2d.js: the camera of a drawn film
**`Camera2D.create({ width, height })`** works out views, each where the camera looks (`c`) and how much of the world's height it takes in (`h`). `apply(g)` draws in world units from then on, `at(p)` finds a world point in the frame, and `frames(box)` says how tall a thing is in it and whether all of it shows.
- **`moves([[bar, view], ...])`** takes the camera through views. A push in keeps an even pace, and whatever stands still in both views stands still all the way.
- **`follow(path, { from, amount, anchor, room })`** keeps near a moving head without locking to it. An `amount` of about 0.6 stops the frame swinging with someone at work.
- **`layer(view, depth)`** is the same view for scenery further off.

### transitions.js
- **`iris`** closes to a circle.
- **`pixelate`** turns the frame into a mosaic.
- **`flash`** and **`dissolve`** use ordered dithering.
- **`wipe`** sweeps a solid colour across the frame.
- **`shake(t, hits)`** returns an offset for `screen.present`.
- **`cracks(w, h, { x, y })`** makes a radial glass pattern. `drawCracks(layer, cracks, level, colours)` grows it ring by ring, and `three-pixel.js` can break the pane along exactly these lines.

### particles.js
Particles have no state. Each one lives in a numbered spawn slot, and its position is a closed-form function of its age. That keeps particles exact at any frame and across the loop point: pass `loop` so particles born near the end still show at the start.

- **Presets:** `trail({ path })` for exhaust or sparkles behind a moving point, `burst`, `fireworks(shells)`, `dust` (a landing puff), `sparkle`, `confetti`, `shards` (falling glass), `smoke`, and `weather` (rain or snow).
- **Anything else:** `emitter` takes your own `origin` and `velocity`.

### level.js
- **`parse(text, 16)`** turns rows of characters into a tilemap. `draw(layer, map, { '#': tile, '?': (t) => tile }, camX)` draws it, and `find('?')` locates tiles.
- **`camera(x, screenW, worldW)`** keeps the hero in frame.
- **For a stepped game, boxes instead of timelines:** `mover(kind, size)` moves a box `{ x, y, w, h }` (x its middle, y its foot) through the tiles, where `kind(tx, ty)` says 0 for nothing, 1 for solid and 2 for a ledge, which holds up only what comes down onto its top. `move(box, dx, dy, thru)` stops it at what is solid and says what it met, `under(box)` what it stands on, and `touches(box, test, inset)` whether it overlaps a tile the test picks out. `follow(cam, x, y, o)` moves a camera one step toward keeping a point inside a window of the screen, so it glides and never jumps. The worked example is Last Rocket (`~/Source/pixel-games/last-rocket`).
- **Actors are timelines, not physics:** `path([{ t, x }])` gives horizontal runs. `jumps([{ t0, t1, h, peak }])` gives arcs, where `peak` makes a head-bonk that rises until then. `pose()` picks stand, run or jump frames.
- **Helpers:** `bump` bounces a block, `stackSlot` places items carried in a swaying stack, and `fly` moves an item in an arc to a moving target.

### light.js: lamps and glows for pixel layers
A scene is drawn in its own colours on a layer of its own, lamps are set down over it, and the layer is shaded: every pixel takes the light that falls on it, in a few flat steps with a dithered seam between them, so a pool of light keeps the grain of the pixels. What is clear on the layer is not touched, so the lit scene can be set down over a sky that makes its own light.
- **`Light.create(w, h, { steps, soft, cap, cell })`** makes a light buffer for a layer of that size. `cell` works the light out once for each square of that many pixels, which is quicker on a large layer; the steps are still dithered pixel by pixel. **`clear(ambient)`** sets the light everywhere, **`lamp(x, y, radius, color, power)`** adds a lamp, **`band(y, reach, color, power)`** a glow along a whole band of rows, and **`shade(layer)`** shades the layer in place. Colours are packed PixelKit colours or `[r, g, b]` from 0 to 1. Set the ambient light on one of the steps (a multiple of `1 / steps`) and what no lamp reaches stays undithered.
- **`Light.glow(layer, x, y, radius, color, power)`** adds a halo over what is drawn, in flat dithered rings, for the flame, the bolt or the lit window itself. **`Light.wash(layer, color, amount)`** moves every drawn pixel toward a colour, for a flash or a haze, and dithers it when `amount` is a function of `(x, y)`.
- It costs about a millisecond a frame at 384 by 216 with thirty lamps, and about as much at 768 by 432 with `cell: 2`.

### pixfig.js: pixel people from their joints
For a pixel game or film whose people should have true proportions and move in any pose, rather than a few frames drawn by hand. A figure is capsules laid on the bones of a pose, in a look's colours, with a face put in pixel by pixel (hair, an ear, a nose, glasses, stubble or an open mouth) and an ink outline round it all. It faces right; angles are in radians from straight down, + forward. The worked example is Last Rocket (`~/Source/pixel-games/last-rocket`), whose hero and zombies are figures.
- **`PixFig.create({ height, colors, sleeves, head, build })`** makes a figure. `colors` has skin, hair, shirt, pants and shoe, each with a shade, a collar and the ink. `head` has glasses (and lens), stubble, eye, mouth and `open`. `build` overrides the fractions of the height in `PixFig.BUILD`.
- **`sprite(pose, name)`** gives `{ layer, x, y }`: the outlined sprite, and where the feet are in it. A pose given a name is drawn once and kept. A pose is `{ lean, tilt, bob, legs: [[thigh, knee], [thigh, knee]], arms: [[shoulder, elbow], [shoulder, elbow]] }`, far limb first, with `under` and `over` to draw a held thing behind or in front of the near arm, given the joints.
- **`PixFig.stand()`, `PixFig.walk(p)` and `PixFig.run(p)`** give poses, `p` the phase of a whole stride.

### play.js: games whose world is stepped
A game that is steered, with a figure that runs and climbs where it is told, has a state that moves on step by step. Here it is stepped at a fixed rate from a log of what was pressed, so it is still a pure function of the presses and the time: `pix sheet` draws any moment of a recorded game, a turned phone can be told everything again, and the same presses always play the same game. The worked examples are Short Fuse (`~/Source/pixel-games/short-fuse`), one screen at a time, and Last Rocket (`~/Source/pixel-games/last-rocket`), a side-scroller with tile physics from `level.js` and light from `light.js`.
- **`Play.world({ hz, init, step, keep })`** makes the world. `init()` gives the first state, which must be plain data, since it is copied to keep. `step(state, held, hit, n)` moves it on by one step of `1 / hz` seconds, in place: `held` is the keys down during the step and `hit` those that went down in it.
- **`input(e)`** takes the page's `{ type: 'press' | 'release', key, t }`, and **`at(t)`** gives the state after every step up to `t`. A state is kept every `keep` steps (a second's worth), so going back in time, or a press told after its step was taken, costs at most that many steps again.
- **`stats`** counts the steps the world has taken and the times it went back to a kept state, for a page to watch.
- **`save()`** gives where the world has come to, as plain data. A world made with it as `from` and told the same events again takes it up there, so a long game can be played through in pieces, as the scores server does.
- **`Play.pad({ stick: { x, y, w, h, dead, reach }, buttons: [{ key, x, y, w, h }] })`** turns fingers into keys. A finger that comes down in the stick's place is the stick from where it came down: pushed more than `dead` px it holds `left` or `right`, `up` or `down`, or two on a diagonal, and the stick's middle follows a finger pushed past `reach`. A finger in a button's place holds its key. **`input(e)`** takes the page's pointer events and gives the key events they make, for the world and for the page to remember. `sticks` and `pressed` say where the thumbs are, for drawing them.

### gamecap.js: filming a game being played
For a trailer or gameplay footage of any browser game. It opens the game's own built page in headless Chrome, takes over its clock and films it one exact frame at a time, so a game too heavy to record live plays at a perfect 60 frames a second. The mouse and keys are Chrome's own input, so hovers, drags and menus answer as they do to a hand. The worked example is `~/Source/pixel-films/mapmakers-war`.
- **`film.js`** names the folder to serve, the window and the shots. A shot has a `store`, put into localStorage before the page loads (a saved game, to start in the middle of a battle), and a `play(p)`, which performs it. The header of `js/gamecap.js` lists every field.
- **`p.wait`**, **`p.until`** and **`p.skip`** let the game run, up to a time in the shot, or without filming. **`p.to`**, **`p.click`** and **`p.drag`** move the mouse by hand's path to a spot, a CSS selector or a function asked on every frame, so it can follow a unit. **`p.key`** presses a key and **`p.ease`** moves the camera while the rest plays on.
- **Sound:** the page is silent. Its `hook` sends each sound the game asks for to `__cap.sound({ file, gain, pan, rate })`, and `cut` mixes them under the cut with the music and evens the loudness.
- **`gamecap.js film.js sheet battle --every 1`** tiles stills of a shot, **`shoot all --jobs 2 --hosts macmini-m5-pro:3`** films the shots here and on other Macs, and **`cut`** joins them.
- Pause the game as it comes up, in `init`, and set it going from `start`, which runs once the clock is held. Otherwise it runs on by a different amount each time and the takes differ. Even so, two takes can part by a step of the game after a click, so look at the take that goes in the cut.
- The page's errors are printed with the shot's name, and so is any "undefined" or "NaN" the game writes on a canvas.
- Find the fights before filming them. Where a game's rules run without its picture, play the computer against itself, score each second by the shots and losses close together, and save the game a few seconds before the best.

### three-pixel.js (three.js r128 or later)
- **`pixelTexture`** and **`pane`** show a pixel canvas on a plane that exactly fills the camera.
- **`shatter(THREE, texture, cracks.cells, { pw, ph, impact })`** gives shards with `place(secondsSinceBreak)`: a fast burst that settles into slow motion.
- **`pixelPass(THREE, renderer, { palette })`** renders through a final pass with `{ cell, quant, dither }`. Ramp `cell` up and the 3D render melts back into pixel art; ramp it down and a pixel frame resolves into HD.

### limbs.js and hands.js: drawn figures
These are for canvas-drawn films with painted figures rather than pixel sprites. Load them in `film.json` by relative path, like `../../film-studio/js/limbs.js`.
- **`reach(shoulder, [upper, fore], side, target)`** solves an arm in 3D, seen from the front. A hand close to the shoulder comes toward the camera, so the elbow hangs by the waist instead of jutting out sideways.
- **`limbPath(shoulder, pose)`** outlines the arm as an upper arm and forearm joined by a rounded elbow. **`handAt`** gives the grip point and the hand's angle, so props are drawn in the hand.
- **`bring`** aims what the hand holds, such as a grape at the fingertips, at a point like a mouth from **`mouthOf`**. **`arcLerp`** moves a hand between poses round the outside of its shoulder, never across the face.
- **`Hands.create(env, { skin }).hand(g, x, y, scale, angle, flip, pose)`** draws a slender hand as `relaxed`, `open`, `point`, `fist`, `hold` or `pinch`. Flip the hands on one side of the body so they aren't both the same hand.

### face2d.js: faces that turn
For flat figures lit as solids (see `Paint.flat`). The head is a small model in the round: level slices with the brow ridge, nose, cheekbones, lips and chin raised on its front, and the features laid on that surface as curves. Turned and projected, the far eye narrows, the nose crosses the far cheek and the mouth foreshortens of its own accord.
- **`Face2D.create(env)`** returns **`head(layers, look, face, { yaw, s, id, z, prop, neck, light })`** and **`hair(layers, look, 'short' | 'bun', { yaw, s, id, z, prop })`**. `yaw` is in degrees: 90 shows the right side facing +x, 45 is three-quarter, 0 faces the viewer. `layers` holds `{ alb, dat, loose, prims, headTo }` already placed in the head's frame (ear at the origin, x toward the face, centimetres). `head` returns where the eye, far eye, mouth, nose and chin are.
- `face` takes `blink`, `wide`, `browUp`, `browDown`, `sad`, `smile`, `frown` and `open` from 0 to 1, and `lookDown` and `lookSide` from -1 to 1. **`PROPS`** holds a person's proportions (eye, lips, nose, ear, jaw, chin, brow, lashes and more), 1 for an average man.
- **`beard(layers, look, face, o)`** draws a full beard from `look.beard`, which is `true` or `{ color, length, moustache }`. `length` is in centimetres below the chin (4), `color` defaults to `look.hair`, and `moustache` is how full it is (1), or `false` for a bare lip. It stands off the cheeks, jaw and chin so their outline grows, leaves the mouth showing, and drops with the jaw as `face.open` opens it. It hangs over the collar, so draw it after the shirt. **`hat(layers, look, hat, o)`** draws a knit cap after the hair, with `hat` as `'beanie'` or `{ kind: 'beanie', color, cuff, cuffColor, pom }`. `cuff` is the fold's height in centimetres (3.6), or `false` for none, and `pom` is `true` or a colour. Its rim sits just above the brows and over the tops of the ears, with the sideburns and the nape's hair showing below. Both take `hair`'s `o`, turn in the round with the head, and add their own solids for `Paint.flat`.

### figure2d.js and hand2d.js: lit 2D figures

For films painted by `Paint.flat`. Figures stand in profile facing +x, in centimetres with y down, and paint their colours into an albedo layer, their ids into a data layer and their capsules and spheres into the solids Paint.flat lights. The worked example is the Focus film (`~/Source/pixel-films/focus/launch2d.js`), which loads `hand2d.js` before `figure2d.js`.

- **`Figure2D.create(env, textures)`** returns **`placed(layers, look, pose, o, at)`**, which draws a figure at `at` (`x`, `y`, `flip`, and `sx` to squeeze it across) and returns where its eye, mouth, head, hands and arms landed. A pose takes `hip`, `lean`, `neck`, `head`, `legs`, `arms` and `face` (blink, smile, wide, `tired` for reddening eyes, and more). `o.hair` picks a style, such as `'fringe'`, `'pony'` or `'long'`.
- **`reach(point, at, angle, grip)`** puts a hand's grip on a point in the world, and **`settle(look, pose, at)`** turns every such hand back within 0.6 rad of its forearm, so no wrist folds like a hinge. Arms posed by `grasp.js` and `typing.js` carry their elbow and are left alone. **`wristBends(look, pose, at)`** gives each wrist's bend in degrees, for a film's `probe` to scan every frame for crooked hands.
- **`Hand2D.create(env)`** returns **`draw(layers, pose, { wrist, angle, roll, left, skin, z, id })`**, the hand's named poses (`flat`, `rest`, `open`, `fist`, `grip`, `pinch`, `point`, `pencil`) and **`mix(a, b, u)`** to blend two.
- **`flat(g, pose, { wrist, angle, roll, left, skin, scale })`** draws the same hand on a plain canvas with an outline, creases and nails, for a film that isn't lit and for close-ups. **`wristFor(pose, o, 'tip', point)`** finds the wrist that puts the fingertip on a point.

### people.js and body3d.js: the figures the movement modules pose
The movement modules below give poses in these figures' terms, and these draw them in charcoal. Load `charcoal.js`, `people.js` and `body3d.js` in that order, before the modules. `examples/movement` shows every module drawn this way. A man who walks in, stops and waves is this much:
```js
const ch = Charcoal.create(env), P = People.create(ch), B3 = Body3D.create(ch, P), HE = { body: 'man', hat: 'bowler' };
const route = Walk.route({ body: 'man', start: 0, plan: [{ gait: 'walk', dist: 400 }, { stop: true }] });
const wave = Gesture.plan('wave', { start: 5, reps: 3, look: HE });
function draw(ctx, t) {
  const g = ch.begin(t);
  g.setTransform(ch.S, 0, 0, ch.S, 0, 0);
  const pose = wave.at(t, route.at(t)), at = Walk.place(pose, 200, 460, 1.5, 0, B3.elev);
  B3.draw(g, HE, pose, at.x, at.y, 1.5, at.yaw);
  ch.finish(ctx);
}
```
- **`People.create(ch)`** makes jointed figures in profile, facing right with the feet at (0, 0), about 175 units tall. A pose has `lean`, `tilt`, `face`, `bob`, `legs` as `[thigh angle, knee bend]` pairs from straight down (+ forward), and `arms`, far then near, each `[shoulder angle, elbow bend]` or a hand target `{ to: [x, y], bend }`. **`solve(body, pose)`** gives the joints, and **`stand`**, **`walk(p)`**, **`run(p)`** and **`sit`** are simple poses. `BODY` holds the bone lengths of `man`, `woman`, `old`, `big` and `child`, and `LOOKS` a cast of example looks.
- **`Body3D.create(ch, P)`** lifts People's skeleton into 3D and draws it the way an artist roughs a figure in, with a ball for the head, an egg for the ribcage and a box for the pelvis, and the clothes drawn firm over the guides. **`draw(g, look, pose, x, y, s, yaw, o)`** draws a figure at any facing, `yaw` 0 for right, PI for left and PI/2 toward us, seen from a little above (`elev`).
- A look is `{ body, suit, trousers, dress, skin, hair ('short', 'bob' or 'long'), hairT, hat ('bowler' or 'cap'), glasses, shorts, rolled, cane, age }`.
- Body3D also reads `legOut`, `armOut` and `armRoll` (limbs turned out of the profile plane), `feet` (+ toes down), and hands reached for in the round as `{ to, z, pole }`, so an elbow swings out to the side instead of folding in the picture plane.
- `o` takes `seed`, `fade`, `z`, `guides`, `firm`, `spin` (a skirt flaring as she turns), `noHands` and `pass`. `pass: 'body'` draws all but the near arm and `'front'` only the near arm, so two people can hold each other, and `'far'` and `'trunk'` split an embrace. Setting **`style`** to `'schiele'` paints each part in colour as it is drawn.

### walk.js: walking and running
Move every figure that walks or runs through this. People's own walk and run swing the limbs on sine waves, so the feet skate and nothing carries weight. Here each step has an animator's four keys (contact, down, passing and up), each planted foot rolls from heel to flat to toe and stays where it landed, and the figure's travel comes out of its legs. Geometry and poses only, in People's and Body3D's terms, and the film draws the figure.
- **`Walk.route({ body, start, from, yaw, plan, ground })`** plans every foothold up front. `plan` is a list of segments. `{ gait, steps | dist | to | for, turn }` walks with a gait for so many steps, units or seconds, curving the path `turn` degrees (+ to the figure's right). `{ stop: true }` closes the feet and settles, and `{ stand: s }` stands still for `s` seconds. Any gait field on a segment overrides the preset, like `{ step: 60 }`.
- `ground` lists stairs `{ at, rise, run, count }` (a negative `rise` goes down) and slopes `{ at, grade, length }`. The approach steps stretch or shorten so a foot lands on every tread.
- **`at(t)`** gives the pose (`lean`, `tilt`, `face`, `bob`, `legs`, `arms`, `feet`, `legOut`, `armOut`, `hands`), the `yaw`, the `travel` on the floor and a `side` lean, with the `key`, the `speed` and which part of each foot is down. **`keys(t)`** gives the times of the four keys of the step in progress, and **`steps`** lists the footholds, for onion skins and ticks.
- The gaits are `walk`, `stroll`, `brisk`, `march`, `tiptoe`, `sneak`, `trudge`, `limp`, `jog`, `run`, `sprint`, `back` and `side`, each with a tunable `step`, `cadence`, `bounce`, `lean`, arm swing, and how the foot lands and leaves. A route keeps the facing of its first gait, so start a new route to walk backwards or sidestep.
- **`Walk.cycle(gait, t)`** keeps one gait up forever for walkers in the background. **`Walk.place(p, x, y, s, base, elev)`** gives the screen point, yaw and roll to draw at, like `Dance.place`.
- **`Walk.check(route)`** reports in units how far a planted foot slides, sinks or hovers and how deep a swinging foot scuffs the floor or a stair, and in degrees how far a planted foot pivots in a turn. Body3D points every foot the way the body faces, so the body turns only while a foot is on its heel or ball, or in the air. Turns need room, since a tight one pivots each planted foot a long way.

### stand.js: standing, idling and turning
Pose every figure that stands for more than a moment through this. A figure frozen in one standing pose reads as a mannequin. Here the chest rises with each breath, the weight drifts from leg to leg into contrapposto, the head moves a little and now and then a fidget comes, all from a seed so no two figures idle in unison. Geometry and poses only, in People's and Body3D's terms, and the film draws the figure.
- **`Stand.plan({ body, mood, seed, at, yaw, loop }, keys)`** plans a standing figure, and **`at(t)`** gives its pose. Each key is `{ t, ... }` with one change: `mood` (blend into another mood over `over` seconds), `turn` (radians, turning on the spot by pivoting on one foot and stepping the other round, the head and shoulders leading), `look` (a point to look at, the head and shoulders first and the body following if it's far round, or `null` to look ahead again), `lean` or `face`. With `loop`, the idle repeats exactly every `loop` seconds.
- **Moods** in `Stand.MOODS`: `relaxed`, `attentive`, `proud`, `tired`, `nervous` (shifting often, hands busy), `impatient` (a tapping foot), `cold` (hunched, arms in) and `old` (stooped, a wider stance).
- **Leaning:** `lean: { on, at }` rests the figure on a `'wall'` behind (a shoulder, or the whole back with `touch: 'back'`), a `'post'` beside (a shoulder on it), a `'rail'` beside (a hand on it) or a `'counter'` in front (the forearms on it), at the contact point `at`. `cross` crosses the ankles and `foot` puts a foot flat on the wall behind.
- Any of these blends into any other without a pop. The body's numbers blend, and a foot that has to move is lifted and stepped, never slid. **`Stand.idle`**, **`Stand.turn`**, **`Stand.look`** and **`Stand.lean`** are one-off shortcuts, and **`Stand.blend`** blends two poses.
- **`Stand.draw(B3, g, look, p, x, y, s, base)`** draws through Body3D, or use **`Stand.place`** with `B3.draw`. The pose carries `travel`, `yaw` and `side` (a roll about the feet, for leaning on a post beside), and for films that can draw them `turn` (the head's yaw), `weight`, `breath`, `hands` and `noHands` (hands in pockets).
- **`Stand.check(src, o)`** runs a pose, a list of poses or a function of time through the joints Body3D builds and reports in units how far planted feet slide, sink or hover and how far a lean misses its contact.

### seat.js: sitting, sitting down and standing up
Pose every seated figure through this rather than guessing a hip height. A guessed height floats the hips above the seat or sinks them into it, and leaves the feet under the floor. A cut or a straight slide from standing to sitting looks just as wrong, so sit figures down and stand them up through it too.
- **`Seat.sit(body, { top, edge, floor }, o)`** rests the hips on the seat and solves both legs as two-bone chains, knees forward. The feet land on the floor, or hang if the seat is too high. Put the figure's origin at the seat's front edge on the floor. `o.reach` moves the feet forward or tucks them under, and `o.feet` plants them elsewhere, like on bike pegs.
- **`Seat.floor(body, y, { knees })`** sits a figure on the floor, a mattress or a truck bed, from legs out (`0`) to knees hugged (`1`).
- Both return joints, `[thigh angle, knee bend]` pairs for the legs (from straight down, + forward), the hip placement (`seat`, `dx`) and a `lap` point for resting hands. **`Seat.check`** reports in units how far a pose sinks, floats, misses the floor or leaves the knee behind the seat's edge.
- **`Seat.sitDown(body, seat, u, o)`** sits a figure down from standing in front of the seat with its back to it. It glances back, the chest leans over the knees as the hips go back and down, the near hand finds the seat, and at `u = 1` it is exactly in `Seat.sit`'s pose. **`Seat.standUp(body, seat, u, o)`** scoots to the edge, draws the feet under, leans until the nose is over the toes, lifts off and straightens. `u` runs from 0 to 1, and the pose's `secs` says how long the move wants. `o` takes `Seat.sit`'s options, `age`, `tired` or `effort` (slower, leaning further, the hands pushing), and `hands`: `'seat'`, `'arms'` (on armrests at `seat.arms`), `'thighs'` or `'none'`. Standing up also takes `scoot`, `tuck` and `rock`, a rock forward and back before the real go.
- **`Seat.floorDown(body, y, u, o)`** sits down on the floor through a squat, the hands reaching back to the floor, into `Seat.floor`'s pose. **`Seat.floorUp(body, y, u, o)`** draws the feet in, leans back on the hands, pushes the hips up and rocks forward into a squat (an old body pushes up off its knees instead), and rises. The feet never move.
- A move's pose is seated (`seated`, `seat`, `dx`), so the hips are placed directly and the feet stay where they are planted. It has `legs`, `feet`, `arms` as hand targets, its `phase`, and `turn` for the glance back. **`Seat.checkMove(body, seat, at, o)`** runs a move from end to end and reports in units how far the hips sink or float, a planted foot or hand slides, a foot leaves the floor, a hand falls short, the end misses `Seat.sit`'s pose, a joint pops, and the body's weight tips past its feet.
- Draw benches and chairs end-on for figures in profile. A long bench seen from the front means the people on it face the camera.

### ground.js: kneeling, crouching and lying side-view figures
Pose every figure that kneels, crouches or lies through this, and blend between those poses with it. Eyeballed poses sink knees and feet into the floor or leave them hovering, and blending two poses measured from different places makes the figure jump. It uses `seat.js`'s units and leg angles.
- **`Ground.stand(body)`**, **`Ground.crouch(body, { depth, heels })`**, **`Ground.kneel(body, { x, over, sit, toes, one })`** and **`Ground.lie(body, { x, prop, lip })`** each return a pose whose lowest point rests on the floor. `kneel` goes from upright (`over: 0`) to bent right over with the hands planted (`1`), and sits back on the heels with `sit`. `toes` is `'flat'` or `'tucked'`, and `one` kneels on one knee with the front foot flat. `lie` lies face down, propped on the elbows with `prop`, the forearms hanging over a ledge at `lip`.
- **`Ground.blend(body, A, B, u)`** gives a pose between two others. It moves the hip and turns the lean, legs and feet in the one frame, then sets the pose down on the floor, so kneeling down and lying down never pop. A foot that turns over waits until the knees are nearly down. Ease `u` yourself.
- A pose has the hip, `lean`, `legs` (`[thigh angle, knee bend]` pairs), `feet` (0 flat, + toes up, -pi the top of the foot down), `hands` (targets, planted or resting on the thighs) and its joints. **`Ground.check`** reports in units how far a pose sinks into the floor or hovers above it.
- `body` takes the figure's bone lengths (`thigh`, `shin`, `torso`, `up`, `fore`) and optionally its thicknesses (`knee`, `ankle`, `belly`, `elbow`, `hand`).

### handle.js: picking up, carrying and putting down
Move every figure that picks something up, carries it, puts it down, pushes or pulls through this. A prop that jumps into a hand reads as a cut. Here the figure bends for it (a hinge with soft knees for something light, a squat with a straight back for something heavy), reaches, grasps, braces, lifts with the legs and stands up changed by the weight. The prop has a place and an angle at every moment, with the hands solved onto its grip points. Geometry and poses only, in People's and Body3D's terms, and the film draws the figure and the prop.
- **`Handle.pick(o)`** and **`Handle.put(o)`** plan picking a prop up off the floor, a table or a shelf (`from`, `onto`, `top`, `edge`, `at`) and putting it back down. The style comes from the weight and the surface (`hinge`, `squat`, `reach` for a table, `up` onto the toes for a shelf), as the least bend that brings every grip within reach and keeps the knees out of the prop. A pick runs `start`, `down` (hands on it), `lift` (off the surface, after a pause for a heavy thing), `up` and `end` (settled into its carry). A put runs `start`, `lower`, `set`, `free` and `end`. The feet stay planted. **`at(t)`** gives the frame and **`keys()`** the telling moments for an onion skin. Prop presets and surface heights scale with the figure.
- **`Handle.carry(base, kind, o)`** lays a carry over any pose, from `People.stand`, `People.walk(p)` or another module. The kinds are `front` (a box in both arms, leaning back, a heavy one at the hips), `side` (a bucket or bag in one hand, the body leaning away and the free arm out), `hand` (something small like a cup), `shoulder` (a sack on the far shoulder), `head` (a basket or water pot steadied by the far hand, or by none) and `cradle` (a baby across the arms). It changes only the arms and the lean, so the base's feet stay where its module put them.
- **`Handle.push(t, o)`** and **`Handle.pull(t, o)`** push a cart or a heavy door and pull a rope or a handcart as a stride cycle with planted feet, leaning into it with the back leg driving. `travel` is how far the figure has gone. Past 45 degrees a door's hands come off and the figure walks through.
- A frame is `{ phase, pose, prop, hands, planted, travel, layer }`. `prop` has its `kind`, `at`, `angle`, `roll` and sizes, and `hands` has each hand's `shape`, `grip` and `palm`. Draw the prop with **`Handle.world`** at `layer`, which is `back`, `between` Body3D's `body` and `front` passes, or `front`. A side carry leans by rolling the whole figure by `pose.side`, as `Dance.place` does, so roll the prop with it. **`Handle.check`** reports how far each hand misses its grip, how far the feet slide, sink or hover, and how far a knee, the chest or the head cuts into the prop.

### grasp.js: reaching for, gripping, holding and setting down things
Pose every hand that takes hold of something through this. A hand posed by eye bends at the wrist like a hinge, folds the forearm across the chest and pinches with its fingers pointing back at the elbow. `handle.js` moves the whole body and treats the hand as a point. This works at the hand's scale for any figure, given its shoulder. The hand is a skeleton in the round, the grip is chosen by the thing's size and shape, the fingers close to its width, and the approach, the hand's turn and the elbow's swing are chosen together as the least strained arm. Geometry and poses only, and the film draws the hand and the thing.
- **`Grasp.solve({ shoulder, side, arm, object, grip, hand, body })`** puts one hand on one thing. The figure's frame has x forward, y down and z toward the viewer (its right side). It returns the 3D elbow and wrist, the hand's frame, the fitted hand shape, the wrist's flexion and deviation and the forearm's turn in degrees, and `arm`, which is `{ el, wr, hand, roll, grip, gripKind }` for a figure drawn in profile. It also returns `object`, where to draw the thing so it sits in the hand, and `reach`, which flags a thing out of reach and how far to step or lean for it. **`Grasp.explain`** lists the best few ways to hold a thing and what each costs.
- **Grips:** a pinch for anything under about 3 cm, a tripod for a pencil, a power grip round a can or handle, a spread over the top of a ball or box up to about 9 cm, a lateral pinch for a card, a hook for a heavy string, a flat palm and two hands for anything wider. A thing is `{ shape, at, size, turn, axis, rests, surface, hold }`, and `Grasp.THINGS` has presets. A string bends where it leaves the fingers, so a thing hung on one (`shape: 'string'`, `hang`) hangs plumb below them.
- **Limits:** the wrist stays inside 70° of flexion, 60° of extension, 20° radial and 35° ulnar, and is easiest within half of that. The forearm turns at most 80° into pronation and 85° into supination. The elbow hangs out to its own side and down and never crosses the body's middle. Small things on a surface are taken from above, upright ones from the side.
- **`Grasp.pick(o)`**, **`Grasp.put(o)`** and **`Grasp.plan(o)`** key a reach, contact, lift and carry, or a lower, set, release and withdraw, with `at(t)`. The hand opens widest about three quarters of the way to the thing, as real reaches do, and moves between keys by its joint angles. The grip is chosen for comfort where it ends more than where it starts. A thing held in the fingertips turns between the pads, `path: 'pivot'` stands a fallen thing up about its edge, and `hands: 2` carries a wide thing in both hands.
- **`Grasp.hold(o)`** holds a carried thing steady at `'waist'`, `'chest'`, `'side'`, `'look'` or a point, in one hand or two. **`Grasp.rest(o)`** lays a free hand on the body (`'hang'`, `'hip'`, `'belly'`, `'chest'`). **`Grasp.task(o)`** gives two hands one job: the working hand leads, and the holding hand stays back, lower, apart from it and clear of the face.
- Pass a film's own hand model in `hand`: its `joints` measure the fits on the hand that is drawn, and `mirror: false` suits a model that draws both hands alike. **`Grasp.check(src, o)`** reports in degrees how far a wrist or forearm passes its limit (`over`), and in units how far an elbow crosses the body's middle (`cross`), a drawn grip misses the thing (`miss`), a hand falls short (`reach`), a hand sits in the face (`face`) and two working hands crowd each other (`apart`).

### gesture.js: gestures
Lay every gesture one person makes over the pose underneath through this. Each is an anticipation, the gesture and a settle. It moves only the arms it uses, the head and a little lean, so it plays over standing, walking or sitting and blends in and out without a pop. Hands that touch the body land on the surface Body3D draws. Geometry and poses only, and the film draws the figure.
- **`Gesture.plan(id, { start, speed, reps, hold, hand, look, at, style, deep, face })`** plans one of `wave`, `goodbye`, `bigwave`, `beckon`, `point`, `shrug`, `nod`, `shake`, `clap`, `applause`, `salute`, `thumbsup`, `heart`, `crossed`, `hips`, `think`, `scratch`, `facepalm`, `cheer` (`style: 'arms'` or `'fists'`), `cry`, `wipe`, `watch`, `stretch` and `bow`. Waves, claps, nods, shakes, scratches and sobs repeat `reps` times, held gestures hold for `hold` seconds, `hand` picks the right or left hand, and `point` points at `at`. Pass the figure's `look` so touches land on its hair and hat.
- **`at(t, base)`** gives `base` with the gesture laid over it, plus `hands` (each hand's shape for `js/hands.js`), `phase`, `turn`, `contacts` and, for `watch`, the watch face on the wrist. Arms come out as `{ to, z, pole, el }`, so Body3D draws exactly the elbow solved here and People draws the same arm in profile. **`Gesture.pose(id, t, base, o)`** does it in one call.
- The chin, brow, eyes, temple and crown are found on the hull of Body3D's head, hair and hat, the heart and hips on the coat or bodice, and an elbow or wrist on the other arm, all from this frame's joints. A palm lies flat on the surface with the elbow forward and down, and under a bowler's brim the hand slides down until it fits.
- **`Gesture.draw(B3, g, look, pose, x, y, s, yaw, o)`** draws through Body3D. Body3D has no head yaw, so for `shake` it draws the figure twice and clips the turned pass to the head, and the face swings on still shoulders.
- **`Gesture.check(pose, look)`** reports in units how far each touching hand misses its spot (`miss`) and sits off the surface (`depth`), how deep a placed hand or forearm sinks into the head, brim, neck, chest or other arm (`sunk`, with arms the gesture didn't move kept apart as `rest`), and in degrees how far each elbow bends or twists past its natural limits (`over`). **`Gesture.joints`** gives the 3D joints as Body3D draws them.

### throw.js: throwing, catching and kicking
Throw, catch and kick every ball through this. A ball moved by eye drifts off the hand, leaves from the wrong place and lands beside the catcher. Here the ball is a closed-form function of time. It sits in the hand while it's held, leaves from the exact hand point on the release frame, flies a parabola and lands in the catcher's hands on the catch frame. Geometry and poses only, in People's and Body3D's terms, and the film draws the figures and the ball.
- **`Throw.plan({ kind, start, release, end, at, yaw, target, height, body, hand })`** throws. `'overhand'` cocks the ball behind the head, strides on the opposite foot, opens the hips and then the shoulders, whips through and follows across the body. `'underhand'`, `'chest'` and `'overhead'` (two hands) are the others. Times are in any one unit, like `Jump.plan`.
- **`Throw.catch({ kind, ready, catch, end, flight })`** reaches out along the ball's path, `'high'`, `'chest'` or `'low'` in a scoop, takes it at `catch` and gives with it, the arms drawing in and the knees bending. **`Throw.toss`** tosses a ball up and catches it. **`Throw.kick({ start, plant, contact, end, ball, target })`** steps in, plants beside the ball and swings the leg back and through, the knee snapping straight and the arms out for balance.
- **`Throw.pass({ from, to, kind, catchAt, start, release, catch, end })`** times two bodies to one ball. `at(t)` gives `a` and `b`, each with its pose, place, yaw, near arm and hand shapes (`hold`, `open`, `fist`, `relaxed`), and the `ball` with a `layer` that says where to draw it among Body3D's passes. **`Throw.flight(from, to, t0, t1, height)`** is the parabola, with `arc(u)` for a faint line along it.
- **`Throw.bounce(from, to, t0, t1, { r, floor, fall, keep, up })`** is a dribble or a bounce pass, from one hand to the floor and up into the next, with gravity all the way. It works in any units, so a rigged figure can use it too: `fall: 9.81, up: 1` in metres.
- **`Throw.check(plan)`** measures the poses as Body3D draws them. It reports how far the ball strays from the hands while held and at the release and catch, how far a kick misses, and how far planted feet slide, sink or hover. **`Throw.screen(P, elev)`** puts a world point on the screen.
- Body3D turns the hips and shoulders as one, so the shoulders' lead over the hips comes back as `twist` for films that can draw it. Planted feet pivot on their balls as the body turns over them, without sliding.

### pair.js: two people together
Plan every greeting and embrace between two figures through this. Two-person contact is where poses break most, because the hands have to meet exactly, so every contact here is solved from both bodies. A short and a tall figure still meet hand to hand, a hug's hands land on the other's back at the right height, and an adult crouches to a child when it has to.
- **`Pair.plan(kind, { a, b, start, meet, release, end, ... })`** plans an interaction between A and B (People's body names, or bone tables), in any one unit of time. `start` to `meet` steps in and reaches, `meet` to `release` is the contact, and `release` to `end` lets go. The kinds are `handshake` (`pumps`), `highfive`, `fistbump`, `hug` (`sway`, and `over` for whose arms go over the shoulders), `lift` (a hug that lifts B off the ground), `kiss` (on the cheek), `shoulder` (a hand on B's shoulder, `pats`), `bow` (`depth`, `lag`), `carry` (an adult lifting a child to the hip or overhead, `hold`) and `walk` (hand in hand, the joined hands swinging between them).
- **`at(t)`** gives both figures, `a` and `b`, each with its pose, where it stands and faces (`x`, `z`, `yaw`), its hand shapes and planted feet, and the shared `contact` point and `phase`. **`keys()`** gives the telling moments for onion skins.
- **Drawing order matters as much as the poses.** **`Pair.draw(B3, g, { a, b }, S, x, y, s, base)`** draws both through Body3D in order, with the `pass` each needs, and **`Pair.place`** gives that order without drawing. A hug draws both far arms first so they hide behind the bodies, as the slow-dance embrace does, since four interlocking arms read as a tangle at 1080p. A hand that rests on the other is drawn after the other's body.
- The pair has its own frame, with the origin on the floor midway between them and X running from A toward B. **`Pair.screen`** puts a pair-frame point on the screen, and **`Pair.toPair`** and **`Pair.toOwn`** move points between a figure's frame and the pair's.
- **`Pair.check(plan)`** reports in units the worst miss over the whole plan: the two hands at contact, a hug's hands from the other's back, a kiss from the cheek, and planted feet that slide, sink or hover.
- Body3D can't turn the head, so heads pass side by side in a hug and a kiss by standing the two a little apart in depth. The kiss's head turn comes back as `pose.turn` for films that can draw it.

### typing.js: hands on a keyboard and a trackpad
Pose every hand that types through this. Hands posed by eye float over the keys with their fingers splayed, or lie with their backs flat to the camera. Here each hand is a skeleton in the round, palm down with its thumb side a little raised, the wrist level with the key tops or just above and the forearm sloping gently down from an elbow near the body. Every finger is solved onto its key, so the fingertip lands on the key top and goes down 2 to 4 mm with it. Geometry and poses only, and the film draws the figure and the hands.
- **`Typing.keyboard({ kind, home, pitch, travel, slope, deck, pad })`** lays out a `'laptop'` or `'desk'` keyboard's keys, trackpad and palm rest, `home` being the top of the home row between G and H. Rows run away from the typist along +x and the typist faces +x.
- **`Typing.plan({ keyboard, shoulders, arm, hand, view, origin }, moves)`** plans a performance from the figure's shoulders, given as picture points with their depth or as a function of time. Each move is `{ t, ... }` with one change, and between moves the hands rest on the home row.
  - `type: 'npm test'` types a string, a key on each time of `at` (the music's onsets) or at `rate` keys a second with a typist's unevenness. `{enter}`, `{bksp}`, the arrows and chords like `{cmd+s}` go in braces, and capitals hold shift with the other hand. `burst: n` types plausible keys instead.
  - `enter: 'pinky'` reaches the little finger over and presses Enter at `t`, and `enter: 'flourish'` lifts the whole hand, cocks it, holds and drops it onto the key on `t`. `cmd: 'left'` or `'right'` holds Command with that thumb through it.
  - `hover: h` lifts the hands off the keys to think until `end`, `palms: true` brings the heels of the hands down onto the palm rest, and `pad: steps` takes the right hand to the trackpad to glide (`{ t, to: [u, v] }`), tap and click with the index finger or the thumb.
- **`at(t)`** gives each hand's wrist, elbow, `angle`, `roll` and finger `shape` in the joint angles Hand2D and Grasp take, where each fingertip meets what it touches and whether it should, every bone in the round, and `arms` ready for a figure drawn in profile. `view.far` sets the far hand a little further along in the picture.
- **`Typing.lean(o)`** finds the forward lean that slopes the forearms gently down to the keys. Standing at a low bench takes a deep one.
- **`Typing.check(plan)`** reports in centimetres how far a fingertip is off the key or trackpad it should touch (`fingertip`) or outside it (`offkey`), how far a finger sinks into keys it shouldn't press (`stray`), how far a palm sinks into the palm rest (`deck`) and how far an arm falls short.
- The hand model is passed in as `hand: { size, joints }`, the adult man's skeleton Hand2D and Grasp draw by default, and the fingers are solved for its bones.

### turn.js: turning round in the round
Draw every turn of a flat, lit figure through this, never as a mirror flip or a profile squeezed across. The figure is built in its own frame (x forward, y down, z out of its right side, in centimetres) and turned by yaw, 90 facing +x, 0 facing the viewer and -90 facing -x. The head and hair are Face2D's. The T-shirt is cut in level sections twisted from the hips up to the shoulders. The arms, legs, hands, a held mug and an office chair are capsules in the body's frame, projected onto the picture and drawn far ones first. Where an arm passes behind the shirt, a small depth test cuts it. For films painted with `Paint.flat`.
- **`Turn.at(o, t)`** gives the yaws `{ head, shoulders, hips }` through a turn from `from` to `to` between `start` and `end`, eased (`ease`: `'smooth'`, `'smoother'`, `'sine'`, `'linear'` or a function). It turns the way that brings the face round to the viewer, through 0, unless `via: 'back'`. `spins` adds whole turns. The head leads the shoulders and the shoulders lead the hips by `lag` seconds, at most `lead` degrees (22). With `stand: true` it steps round on the spot, the pivot foot swivelling and the other stepping every 108 degrees or `steps`, and adds `feet` and `hip`. `cut` sets `side` to +1 or -1 while every part is within that many degrees of a profile. **`Turn.plan(o)`** is the same as an object.
- **`Turn.create(env, { tex })`** returns **`figure(layers, o)`**, which draws into Paint.flat's `{ alb, dat, loose, prims }` with `at` the floor point under the turning axis and `yaw` a number or `Turn.at`'s result. `seat: { top, edge, floor }` sits the figure through `Seat.sit` (or pass `sit`, Seat's result). `arms` is `'hang'`, `'lap'`, `'hold'` or `{ wrist, pole }` per side. `hold: 'mug'` puts a mug in both hands (or `{ draw }` for your own prop). `chair: true` adds an office chair that turns with the seat, its base too unless `chair.base` holds it. `look`, `face`, `prop`, `lean`, `nod`, `idBase` or `ids`, `planes` and `scale` set the rest. It returns where the eye, mouth and prop are.
- **Clothes** come from `look`: `sleeves` (`'long'` to a cuff or `'rolled'` below the elbow, one cloth with the chest so the shoulder slopes into the body), `plaid` (`true` or `{ color, size }`, a buffalo check that stays on the cloth as he turns), `suspenders` (a colour) and `boots` (`true`, a colour or `{ color, sole, shaft }`). `body` overrides the build, such as a deeper `torso` and thicker limbs in `r`. `girdle` (0 to 1) lets each shoulder ride with its arm, forward as the hand reaches ahead and up toward the ear as it goes overhead, so a raised or reaching arm stays attached to the body. `hat` and `look.beard` pass to Face2D. Give each figure in a frame its own `idBase`, at least 21 apart, since a figure's parts take that many object numbers.
- **A tool in both hands:** an arm given as `{ grip: { at, axis, r }, pole }` closes its hand round a bar through `at` along `axis`, in the same frame as `wrist`. The wrist sits behind the bar on the elbow's side, the fingers go down its far side and the thumb's end is toward `axis`, and the hand lies aslant on the bar where that keeps the wrist straight. `tool: { kind, butt, top, bit, colors }` draws an `'axe'`, a `'maul'` or a `'sledge'` from **`Turn.TOOLS`** between those ends, `bit` being the way the edge faces. The handle and the head sort by depth among the limbs, each hand goes over the handle where it grips, and the head is drawn from its corners, so it shows its cheek, its edge or its eye as it turns. `look.gloves` (a colour) puts work gloves with a short cuff on the hands. `figure` returns the tool's `butt`, `top` and `bit` in the picture.
- **`Turn.project(yaw, origin, s)`** maps a point of the body's frame onto the picture, with `.depth`, for anything else that turns with the figure. **`Turn.pose`** gives every joint in the world without drawing.
- At +-90 the figure has Figure2D's proportions (**`Turn.PROFILE`**), so a film can cut between its own profile figure and this one. Draw the profile figure while `Turn.at` gives a `side` (with `cut: 20`, say) and this one in between. A standing turn ends `2 * body.pivot` along, and `hip` says where.
- **`Turn.check(o)`** runs `o.turn` over the figure `o` and reports in degrees how far it goes the wrong way round (`wrong`), how far a lead passes 25 (`over`) and how far the ends miss (`ends`). In centimetres it reports a planted foot's `slide`, `sink` and `hover`, a hand or foot short of its target (`reach`), a hand off the mug (`held`), the hips off the chair (`float`, `sink`), and how far the figure at +-90 is from the profile it cuts to (`cut`).

### swing.js: swinging an axe, a maul or a sledgehammer
Swing every two-handed tool through this. An axe posed by eye lands beside the wood, late or early, and leaves the hands behind. Here each blow is timed back from its hit: the lift with the bottom hand at the handle's end and the top hand sliding up toward the head, a short hold at the top with the head of the tool up behind his own, and a strike that accelerates and lands on the hit exactly, the top hand sliding down to meet the other, the knees bending and the torso folding from the hips. The feet stay planted. Geometry and poses only, in Turn's terms, and the film draws the figure with `Turn.figure`, and the wood.
- **`Swing.plan({ tool, hits, target, through, hand, start, end, amp, side, stance, toe, body })`** plans the performance in seconds. `tool` is `'axe'`, `'maul'` or `'sledge'`, or `{ kind, length, grip, slide, colors }` over `Turn.TOOLS`' sizes. `hits` are the times the bit lands, 0.7 s or more apart, or `{ t, kind, target }` each. A `'split'` carries on down `through` to the block (30), a `'stick'` stops buried and is wrenched free, and a `'glance'` skids off the side of the wood. `hand` is the top hand, and `amp` the size of the swing.
- **`target`** is where the bit lands, `[forward, up as a negative y, right]` in centimetres from the floor point under the hips. Leave it out, or its forward part `null`, and the plan puts it where a level handle and long arms reach, about a metre ahead for an axe, and says where in `target`. Stand the wood there. A mark much nearer than that leaves no room for the handle, and `check` reports it.
- Blows close together shorten the lift and the hold, and take a little off the swing. In a gap of about 2.4 s or more he brings the tool to rest across his thighs and breathes until the next lift. `start` is when he first takes it up, and `end` when he is at rest again.
- **`at(t)`** gives `phase` (`'rest'`, `'lift'`, `'top'`, `'strike'`, `'impact'` or `'recover'`), `u`, the hit's `index`, `since` and `until` in seconds, `impact` (1 on a hit, gone in 0.4 s, for dust and shakes), the `bit`, `tool` and `hands` in the floor frame, and `figure`. **`keys(i)`** gives the times of a blow's telling moments, for a filmstrip.
- **`Swing.figure(s, { yaw, head })`** turns a moment into `Turn.figure`'s options: the yaws with the planted feet and the hips, `lean`, `nod`, the two `grip` arms and the `tool`. `head` turns the head that much further, so a film can have him glance away. The plan itself never turns the head, and `nod` keeps the face on the wood through the strike.
- **`Swing.check(plan)`** measures the plan through `Turn.pose`, 30 times a second. In centimetres it reports the bit off its mark at each hit (`miss`), a hand off the handle (`held`), a limb short of its target (`reach`), the planted feet's `slide`, `sink` and `hover`, the tool passing into his head or torso (`body`) and a hand, an elbow or a knee jumping between frames (`pop`), and in degrees a wrist bent more than 45 from its forearm (`over`). `bend`, `level`, `top` and `speed` describe the swing.

### movecheck.js: checking the movement modules
**`node js/movecheck.js`** runs every movement module's own check over its presets: every gait and route, leap, mood, sitting move, pick-up, throw, gesture, grasp, pair, typing performance, turn, swing and recorded dance. A planted foot that slides, sinks or hovers, or a hand, ball or touch that misses, by more than half a unit fails, and it exits 1, so CI catches a pose that breaks. Name modules to run only those, and pass `--table` for every case's worst numbers.

### examples/movement: seeing the moves
Each movement module has a study film here that draws its moves on a man, a woman or a child in profile, at three-quarters and from the front, with red ticks where planted feet and hands should stay. The time picks the board, as each study's header explains, so one sheet command shows any move. Keep `--zoom` at 0.5 or below, since the default of 2 makes 3840-pixel frames.
```sh
node js/pix.js sheet examples/movement/walk.json --times 0.5,600.5 --zoom 0.5 --out walk.png     # walk keys, a route
node js/pix.js sheet examples/movement/throw.json --times 0.6,1.1,1.9 --zoom 0.5 --out pass.png  # wind-up, release, catch
node js/pix.js sheet examples/movement/grasp.json --times 2.5,106.5 --zoom 0.5 --out grasp.png    # a domino stood up, a two-hand task
node js/pix.js sheet examples/movement/typing.json --times 4.3,201.2 --zoom 0.5 --out typing.png   # a flourish, the keys from above
node js/shoot.js examples/movement/turn.json sheet --times 100,101 --cols 1 --zoom 0.5 --out turn.png  # the swivel, the turn round
node js/pix.js sheet examples/movement/swing.json --times 100,200.75 --zoom 0.5 --out swing.png    # a blow's keys, the hit from three sides
node js/pix.js sheet examples/movement/leap.json --times 100,200,400 --zoom 0.5 --out leap.png      # a leap's keys, its arc, a ledge climbed
node js/pix.js sheet examples/movement/onbeat.json --times 1,3.1 --zoom 0.5 --out onbeat.png       # a recorded dance against three tempos
node js/pix.js sheet examples/movement/rain.json --times 4,100,200 --zoom 0.5 --out rain.png       # an umbrella in the rain, going up, in three mediums
node js/pix.js sheet examples/movement/phone.json --times 3,100,200 --zoom 0.5 --out phone.png     # a tap, its six moments, the screens
node js/pix.js sheet examples/movement/flow.json --times 1.6,100 --zoom 0.5 --out flow.png         # an arm on strings and one that flows, a body off the floor, a dribble
node js/pix.js sheet examples/movement/body.json --times 2,100,200 --zoom 0.5 --out body.png       # a glance, a fist and a turning hand, alone and through body.js
```

### openpose.js: figures as a pose guide for an AI model
Video and picture models that take a pose, such as ControlNet's OpenPose and Wan's Fun Control, read coloured sticks on black: 18 body points, each limb and joint in a set colour. This draws the figures the movement modules pose that way, so a move planned here can be handed to a model that paints the person.
- **`OpenPose.create(B3).points(g, look, pose, x, y, s, yaw)`** takes what `Body3D.draw` takes and gives the 18 points in the picture. A point out of sight is `null`: the eyes and nose of someone facing away, the far ear in profile.
- **`OpenPose.draw(g, people, { width, height, size })`** paints black, then each person's points, the last in front. `size` is half a limb's thickness, 4 by default, which is what the models learned at about 512 pixels.
- A film that draws only this is a pose video once it is rendered. Match the model's own size, rate and length, such as 832x480, 16 fps and 81 frames for Wan. It is already a pose, so give it to the model with no preprocessor:
```sh
node js/pix.js video examples/openpose/film.json --fps 16 --scale 1 --out pose.mp4
```
- There are no finger points. In one test with Wan 2.2 Fun Control the body followed the guide and slow gestures came out well, but fast hands smeared.

### flight.js: flying into and out of portals
Move every figure that flies into or out of a portal or tunnel through this. A figure that shrinks into a portal's centre vanishes there and reappears at the tunnel's edge in the next shot. Here every way in brings the figure to one held flying pose at one held spot, so every ride starts where the last shot left it. Geometry only: it gives positions, scales, radii and zooms, and the film draws them.
- **Leaving:** **`Flight.swell(thing, centre, u, { W, H })`** opens a portal on a thing (`{ x, y, r }`, like a mirror or an eye) and swells and slides it to the tunnel's centre until it fills the frame. **`Flight.takeoff(from, spot, u)`** flies the figure from where it is (`{ x, y, k }`) to the held spot in an arc. It takes most of its change of size early, so a figure starting big in a close-up is soon all in frame. Blend into the flying pose by the returned `pose`.
- **Riding:** **`Flight.away(spot, centre, u)`** flies on from the held spot into the tunnel's heart, smaller and smaller. **`Flight.dive(u, deep)`** is the camera's zoom into that heart, growing by the same factor every moment so it never rushes at the end.
- **Arriving:** **`Flight.emerge(u, deep)`** pulls the camera back out of the heart of the next portal. **`Flight.shrink(thing, u, { W, H })`** closes the portal from filling the frame down onto a thing in the new place. **`Flight.land(portal, to, u, { hop, small })`** pops the figure out toward us, growing as it comes, and lands it.
- **The flying pose**, for a figure turned head first: **`Flight.REACH`** has the arms straight out at shoulder height with the head lifted above them, looking ahead, so the face shows over the arms. Raised overhead, the arms cross the head in profile and hide the face. **`Flight.RIDE`** has the arms swept back along the body with the head still angled up to see ahead. **`Flight.stroke(t, a, z)`** gives how far through the sweep back and forward again a ride is, and **`Flight.flying(back)`** gives the arms and head tilt for it.
- **Poses:** **`Flight.armAngles(shoulder, elbow, wrist)`** turns a solved arm into `[shoulder angle, elbow bend]`, so a pose with hand targets blends into a flying pose without popping. **`Flight.blend(A, B, u)`** blends two poses, numbers and nested arrays element by element. **`Flight.phase(t, a, z, kind)`** is how far `t` is through `a..z`, eased unless `'linear'`.

### jump.js: jumping
Move every figure that jumps through this. A jump that just moves a standing figure along an arc reads as floating; an animator sinks the figure into its knees first, pops it off with the legs straight, tucks it in the air, reaches the feet down and takes the landing in the knees. Geometry and poses only, in People's terms, and the film draws the figure.
- **`Jump.runner({ body, gait, ground, trap, grab, start, from, height, gravity })`** is a figure that runs on and leaps when it is told to, for a run over gaps or a game. The run is Walk's, so load `walk.js` first. `ground(x)` gives the floor's height at `x`, or `null` over a gap. **`press(t)`** asks for a leap and gives the time it starts, or `null`. A leap pushes off the floor, so it starts at once while a foot is down or has only just left, and otherwise as the next foot lands. **`at(t)`** is a pure function of the presses so far. It gives a pose in Walk's terms with `phase` (`'run'`, `'leap'`, `'land'`, `'climb'` or `'fall'`), `up` (the hips' height) and `roll` (a falling figure's turn about its hips, for the film to draw).
  - The hips leave on their arc the moment the leap starts. A foot that is down stays planted, rolling onto its toes until the leg can reach no further. The lead knee drives up, the legs split at the top, and the lead foot lands in the run's own contact with the knee giving.
  - On each floor the strides stretch or shorten a little, by their flight alone, so a foot comes down just before the edge, as a long jumper's does. A leap off the last step then goes from the same place every time.
  - A foot that comes down over a gap drops, and lands only on a floor it reaches from above. A leap that meets a wall, or a drop that finds no floor, is a fall, and **`fell()`** gives when it began. **`leaps`** lists each leap's times and where the feet left and met the floor, for dust. **`events(from, to)`** lists what happened between two times, each foot down, leap, landing, catch, trip and fall, for sounds.
  - **Ledges:** **`release(t)`** lets the press go. A leap that meets a wall with its press still held, or with another press made in the air, and the ledge within reach of the hands, catches the ledge instead of falling. A drop off an edge catches one on a press made as he falls. He hangs at arm's length, pulls himself up, gets a knee over and runs on, with his hands given as `{ to }` points for the figure to reach. A ledge met chest high is a quick scramble. `grab: true` catches every ledge, for a film.
  - **Traps:** `trap(x)` says where a foot may not come down, like a bed of spikes. The strides stop short of it as they do of an edge, and a foot that comes down on it trips him, so he goes down along the floor.
  - **Low beams:** `ceiling(x)` gives the height of the underside of what hangs over the floor at `x`, or `null`. He runs under it, and a leap whose head meets it is knocked down onto his back, with `cause: 'bonk'`.
  - **Short floors:** `stretch` is how short and how long a stride's flight may be made to bring a foot down at an edge, `[0.5, 1.8]` of its own. On a floor of one stride, about 2.65 lets that stride reach the edge wherever he landed.
  - **`Jump.check(R)`** reports in units how far planted feet slide, sink or hover and how far a leg is out of reach.
- **`Jump.plan({ from, to, start, pop, land, end, height, scale, yaw })`** plans a jump: the crouch runs `start` to `pop`, the flight `pop` to `land` and the landing and recovery `land` to `end`, in any one unit of time. `height` is how far the arc rises above the line from `from` to `to`, `scale` grows or shrinks the figure along the way (as when it jumps toward us out of a picture), and `yaw` gives the facing as it crouches, as it pops and as it lands.
- **`at(t)`** gives the figure's place, size, facing and pose at `t`, its `phase` ('crouch', 'air' or 'land') and a `flare` for a skirt. **`arc(u)`** is the flight path, for a red pencil line along it. **`keys()`** gives the deepest crouch, the top of the flight and the landing, for faint onion-skin drawings left along the arc.

### dance.js: dancing
Dance every move through this. A move is a cycle of counts with key poses on counts or eighths. Each key names only the body elements that change, in degrees and figure units, and holds the rest from the key before. Poses come out in People's terms, and the film draws them with Body3D. [docs/dance-moves.md](docs/dance-moves.md) breaks all fifty moves down count by count and limb by limb.
- **`Dance.pose(id, beats, o)`** gives the pose at a time in beats from the move's count 1. `o` takes `amp` (the size of the move), `age` (slows and stoops), `mirror`, `skirt` (keeps kicks lower), `body` and, in a partner move, `role` and `gap`.
- **`Dance.couple(id, beats, o)`** gives the lead and follow of a partner move, with their holds. In a closed hold she steps back as he steps forward, and in an open hold she mirrors him. Draw both bodies before either's near arm (Body3D's `pass`) so the hands rest on the other.
- **`Dance.draw(B3, g, look, pose, x, y, s, base)`** places and draws a dancer. `base` is the facing before the move turns it: 0 right, PI left, PI/2 toward us. It carries the travel, the yaw and a side bend, which rolls the whole figure about its feet. **`Dance.place`** gives the same numbers without drawing.
- **Writing a move:** `Dance.move({ id, name, style, view, beats, keys: { 1: {...}, 1.5: {...} } })` checks and registers it, so a misnamed element or a count past the cycle fails at once. A key can name these elements:
  - torso and head: `lean`, `side`, `twist`, `nod`, `turn`
  - hips and feet: `sway` and `weight`
  - travel: `yaw`, `dx`, `dz` and `hop`
  - legs and arms: `legL` and `legR` as `[thigh, knee, out, point]`, and `armL` and `armR` as `[swing, bend, raise, roll]`, a `rel` hand, or a `to` point
  
  `ease` says how a key is reached: `'hit'` lands late and fast on the count, and `'smooth'`, `'linear'` or `'spline'` (for circles) flow. `Dance.ARMS` and `Dance.LEGS` hold shapes to start from, such as hands on the hips, the YMCA letters and a kick.
- Arms raised out to the side, legs swung out, rolled forearms and pointed feet need a Body3D that turns limbs out of the profile plane (`pose.armOut`, `armRoll`, `legOut`, `feet`). Arms with no raise or roll stay People's own and draw anywhere.

### charcoal.js: drawing in charcoal
For films drawn like a charcoal sketch, in the manner of William Kentridge. Every mark goes into a density layer as black with alpha. At the end of a frame, the layer is pressed into a paper texture pixel by pixel, which takes about 10 ms at 1080p. The tooth breaks up the light and middle tones, and the darks stay rich. Drawing is in 960 x 540 logical units, scaled to the canvas.
- **`Charcoal.create(env)`** makes the paper. Call **`begin(t)`** at the start of each frame to clear the drawing and get its context, and **`finish(ctx)`** at the end to press it into the paper. `finish` takes `fade` to lighten the whole drawing, `dust` for the loose powder halo, and `paper`, a canvas the size of the frame to press the charcoal into instead of the plain sheet, such as a ledger or sketchbook page drawn each frame.
- **Marks:**
  - **`tone`** and **`grad`** fill shapes with flat or graded tone. Tone covers what's behind unless you pass `cover: false`.
  - **`stroke`** draws a line whose width swells and thins with pressure, and **`sweep`** drags the side of the stick.
  - **`hatch`** shades a shape with loose side strokes, and **`smudge`** rubs in a soft blob.
  - **`shape`** and **`box`** fill a shape and draw a sketched outline round it. Pass `sharp: true` for straight edges, or the corners become curves.
- **The eraser:** **`erase`** lifts charcoal off inside a shape, **`rub`** drags a putty rubber through the drawing, and **`glow`** lifts a soft round light. Highlights, lamps, rain and suns are all erased paper.
- **Ghosts:** **`ghost(g, amount, draw)`** draws something faintly and smudged. Use it for the trace of the last shot at a cut, or for trails behind a running figure. **`residue`** lays in the faint smears of a sheet that has been drawn on and rubbed out many times.
- **Colour:** **`colour()`** gives a layer laid under the charcoal. Keep colour for one idea, like a sunset or the warmth of home.
- **`layer(w, h, draw, { cover })`** draws something once onto its own sheet, and **`sprite`** places it each frame. Blur is only for these cached sheets. A canvas `filter` blur costs tens of milliseconds a shape in napi-rs, so live soft edges are feathered strokes instead.
- **Boil:** set **`boil`** to redraw every line with fresh jitter. Changing it on the song's hi-hats makes the drawing shimmer in time with the rhythm.
- **Finished sheets:** **`bake(L, from, to)`** presses a `layer` into the paper's tooth once and gives it as a finished picture, see-through where the paper is bare, for a film that sets its sheets down on a frame it composes itself. `from` and `to` press a share of its height at a time. **`finish(ctx, { over: true, region, solid })`** then presses only the charcoal drawn this frame over what is on `ctx` already, in the `region` that moved, with paper laid under anything darker than `solid` so a toned figure hides what is behind it.

### ink.js: drawing in pen and ink
For films drawn in pen and ink, as the Lightning film is (`~/Source/pixel-films/lightning-ink`). Tone comes from hatching, in seven steps from bare paper (0) through single hatching and crosshatching to solid ink (7). A shape is filled with paper before its tone, so it hides what is behind it and a scene is painted back to front. Outlines wobble like a hand-held pen. Drawing is in 960 x 540 logical units, scaled to the canvas. It is all plain canvas drawing with nothing read back, so a frame is quick enough for a game.
- **`Ink.create(env, { ink, paper })`** makes the pen. **`begin(g)`** lays the paper, and **`finish(g)`** multiplies its grain over the frame.
- **Shapes:** **`shape(g, pts, tone, o)`** fills and outlines a closed curve through points, **`box`** a rectangle, and **`line`** an open stroke. `o` takes `line` (its width, 0 for none), `sharp` (straight edges), `jitter`, `seed` and `k`, the drawing's scale, so hatching keeps the same density on screen however large the shape is drawn. **`fill(g, path, tone, k, paper)`** fills a path alone, **`strokes`** draws many short strokes at once and **`stipple`** dots.
- **`texture(g, path, 'brick' | 'stone', k)`** lays courses over a filled shape. **`light(g, x, y, r, rays)`** is a ragged disc of bare paper with rays, for a lamp.
- **Boil:** set **`boil`** each frame to redraw the lines with fresh jitter and step the hatching through three hand-drawn variants. Set **`still`** while drawing what should hold still, such as a backdrop.
- **`layer(w, h, draw)`** draws something once on its own sheet, and **`sprite`** places it. **`text`** sets type, in Baskerville unless told otherwise.

### pencil.js: drawing in graphite
For a still or a backdrop drawn in pencil from a model in the round, as the rose is (`~/Source/pixel-films/rose`). A subject is built as surfaces, seen from a view and lit by a rig of lamps, which gives the tone each part of the sheet should reach and the way the form runs there. Strokes follow the form and are pressed into the paper's tooth, so a light touch is grey and grainy and hard pressure fills the valleys. Sizes are in 960-wide logical units, scaled to the canvas. Nothing is live: a sheet of 2400 x 3000 takes about 30 seconds, so draw it once and keep it.
- **The model:** **`Pencil.surface(nu, nv, at, o)`** makes a grid of points from `at(u, v)`. `o` takes `albedo`, `tint(u, v)` (a multiple of it, for veins and creases), `tau` (light let through a thin sheet) and `flow` (`[du, dv]`, the way the strokes run). **`Pencil.view(dir, up, s, cx, cy)`** looks from `dir` at `s` units to a model unit. **`Pencil.rig({ key, soft, keys, keyWeight, dome, domeWeight, bounce })`** gives a soft key lamp and a dome of sky, as a list of `{ dir, w }` you can add to.
- **Seeing it:** **`Pencil.create(env, { paper, graphite, dark, grain, seed })`** makes the sheet. **`model(list, view, lamps)`** sees and lights the surfaces, and **`shade({ hi, gamma, crease, ceil })`** turns light into the tone to reach, in `G.tone`, which a film may change before drawing, as the rose's stem fades. **`plate(ctx, field)`** shows a field in plain grey, for judging form and tone before any pencil goes on.
- **Drawing it, in this order:** **`ground(amount, soft)`** lays soft tone with the side of the lead, **`hatch(passes)`** lays strokes along the form, **`settle(amount)`** rubs in what the sheet still lacks, **`edges({ w, weight, lead })`** draws round every edge with a line that swells and thins, **`smudge(radius, amount, mask)`** rubs with a stump, and **`press(ctx)`** gives the sheet. **`line(pts, w, lead, colour)`** draws a line of your own through `[x, y, pressure]` points.
- **Coloured pencil:** give `edges` or `line` a `colour`, `[r, g, b]`, and the marks go on a layer of their own over the graphite, where the stump cannot reach them. A colour shows what graphite hid, where close petals give several edges almost on top of each other, so give `edges` a `space` too: the longest lines go first and a line gives way within that many units of one already drawn. Draw a coloured line wider and harder than a graphite one, or it reads as grey at the size of the sheet.
- **A pass of `hatch`** is `{ gap, len, w, twist, across, from, see, lead, press, hand }`: strokes `gap` apart and up to `len` each way from a seed, `w` wide, turned by `twist` from the form's way, or from across it with `across`, wherever the tone is over `from` and the sheet seen from `see` units is still too pale. A stroke that meets an edge stops there at full pressure.
- **What makes it read as pencil:** let the ground give under half of the tone, or the strokes have nothing left to do and the sheet looks like a grainy photograph. Keep each pass's `twist` within about 40 degrees of the others, since strokes crossing square read as a wire mesh. Judge the marks from crops at full size, for a sheet seen small hides them.

### brush.js: one prop in any medium
**`Brush.ink(ink, g)`**, **`Brush.charcoal(ch, g)`** and **`Brush.flat(g)`** give the same calls (`shape`, `line`, `lines` and `text`), so a prop worked out as points is drawn in the film's own medium and never as a flat layer over it. A `light` mark is bare paper in ink and rubbed out of charcoal. `rain.js`, `umbrella.js` and `phone.js` draw through it, and a film with its own medium can hand them those four calls.

### rain.js and umbrella.js: weather that knows what it lands on
```js
const R = Rain.create({ width: 960, height: 540, ground: [430, 520] }), U = Umbrella.create();
const held = U.pose({ hand, ...U.over({ head, hand, lean: 0.12 }), open: Umbrella.open(t - T0) });
const wet = R.fall(t, { slant: 0.2, covers: [held.cover] });
Umbrella.draw(brush, held, { colors: ['#c43e3c'] }); Rain.draw(brush, wet);
```
- **Rain** falls all the way to the ground at its own distance, or onto a cover, and splashes there. The dry patch leans with the wind. `level` as a function of time starts the rain from the top of the picture and lets the last drops land. `z` splits it into drops behind the figures and in front of them, and `puddles` make rings.
- **`Rain.clock([[t, speed], ...])`** slows it, hangs it in the air as beads or runs it backward.
- **The umbrella** is built in the round, in centimetres. Its ribs keep their length as it goes up and it snaps tight. `elev` sees it from above or below, `tilt` leans it and `blown` turns it inside out. `over` tilts it to cover a head from the hand that holds it.
- `examples/movement/rain.json` shows both in three mediums.

### phone.js: phones, screens and taps
```js
const P = Phone.create(env, { apps: ['chat', 'maps', 'music', 'camera'] }), tap = P.tap({ at: S.at(12), app: 'music' });
const s = tap(t), at = Phone.place({ at: [960, 540], h: 900, turn: 0.2 });
P.draw(Brush.flat(g), at, P.open(P.home(s), s, playerScreen));
P.hand(Hand2D.create(env), g, at, s, { sleeve: '#2b3550' });
```
- **`tap({ at, app })`** is the whole press from one time: the icon lights, the finger comes down on it at `at`, the icon gives, the app grows out of it, and the hand leaves so the screen can be read.
- **Screens:** `home`, `lock` with messages dropping in, `chat` with typing dots, and `call`. Each is a list of plain shapes, so ink and charcoal draw it as their own, and `paint` puts one on a texture for a 3D phone. `Phone.GLYPHS` has sixteen plain app pictures.
- **`place`** turns, tips and rolls the phone, and `point([x, y], lift)` finds any spot of its glass in the picture.
- **`check`** says how far each finger lands from its icon, whether it touches early, and which words show for under two seconds.
- `examples/movement/phone.json` shows a tap up close and every screen.

### klimt.js: gold leaf and ornament
For films and games in the manner of Gustav Klimt's golden pictures, as the Gold Gondola film is (`~/Source/pixel-films/klimt-garden`). Flat shapes edged in fine ink sit on gold leaf, and what is cloth, ground or sky is ornament.
- **`Klimt.create(env, { width, height })`** makes the kit, with its colours in **`C`**. **`layer(w, h, draw)`** draws something once on its own sheet and **`sprite`** places it.
- **Grounds:** **`goldGround(w, h, 'leaf' | 'dust')`** is burnished leaf laid in sheets, or the dark speckled ground of The Kiss. **`meadow(w, h)`** is a field of green dabs strewn with small flowers.
- **Ornament:** **`spiral`**, **`rectangles(g, path, box)`** (black, white and silver squares on gold, or gold on black with `ground`), **`rosettes`**, **`flower`** and **`sunflower`**. **`fabric(w, h, draw)`** repeats a tile inside a path.
- **Shapes:** **`blob(pts)`** is a smooth closed curve through points and **`P(pts)`** a polygon, both as paths. **`face`**, **`hand`** and **`sleeve`** place a painted face and dress a figure.

### beads.js: films strung in beads
For films that look strung in glass seed beads, like Maasai beadwork. Draw each frame flat in bead colours, and **`frame()`** strings it as beads: each bead takes the colour under its centre, snapped to the palette. Needs `gl.js`, so these films render with `shoot.js`. About 120 ms a 1080p frame.
- **`Beads.create(env, { width, height, bead, detail, patterns })`** sets the bead size (6 px at 1920 wide reads as detailed beadwork and keeps faces clear) and the detail (`1` edges every shape in rows of beads and patterns set pieces). `patterns` gives the fill for set pieces by role.
- **`frame(g, t, scene, options)`** calls `scene(f, mask)` to draw the flat frame into `f` and anything that should stand up off the panel into `mask`, then strings the frame. Its options:
  - `zones` strings up to four circles in collar rings, like a beaded collar, round a sun or a portal.
  - `luxe: 1` makes the beads glass, hand-strung, with glowing cores, crisp highlights, metal gold and silver, and thread between.
  - `relief` raises what's on the mask, with feathered shadows.
  - `plight` and `pcol` add a light in the scene. `amb` dims the ordinary light, and `vig` darkens the corners.
  - `sweep` and `sweepPos` send a sheen across on the beat.
  - `zoom` and `zc` push into the beads. Push in this way, never by scaling up a strung frame, which smears the beads.
- **The palette:** **`Beads.C`** holds the twenty bead colours, and **`nearest`** snaps any colour to one. **`Beads.GLSL`** gives shaders the colours and two ring orders, `beadRing` (a sunset) and `collar`.
- **Fills:** **`edges(g, path, colours)`** outlines a shape in rows of beads, and **`rows(...)`** lays a pattern on the bead grid.
- **`paint`** fills a figure's parts in beads, with skin strung in browns, stone in white and silver, and a crescent of shadow on each form. **`maskPaint`** draws a figure solid onto the relief mask.

### paint.js: films painted in oil
For three.js films that look painted in oil, with a warm key on a dark ground, strokes that follow the forms, flecks of broken colour and dry-brush edges that flick into the dark. Renders with `shoot.js`. The worked example is the Focus study in `~/Source/pixel-films/focus`.
- **`Paint.create(THREE, renderer, W, H)`** sets up the passes. **`addStrokes(scene)`** scatters stroke anchors over every mesh once, after the scene is built. A mesh's `userData.stroke` sets its stroke width in metres, `userData.calm` how much its strokes vary in colour, and `userData.noStrokes` skips it. Mark glows and beams `userData.noPos` to keep them out of the depth pass.
- **`render(scene, camera, look)`** paints the frame to the renderer's canvas. `look` takes one of **`Paint.LOOKS`** (`oil`, `brushed`, `loose`, or `raw` for the plain render), plus `focus`, a point kept in detail while the rest loosens, `exposure`, and an `overlay` scene drawn over the painting, like specks of dust.
- Strokes ride on their surfaces, so they move with things rather than swimming over them. Neighbouring strokes share a mix of paint, so colour varies in patches rather than confetti.
- **`Paint.flat(THREE, renderer, W, H)`** paints a 2D canvas drawing instead, rendered with `shoot.js`. **`render(canvas, mask, look)`** takes the drawing and a mask whose black areas stay crisp. The worked example is the Focus film (`film2d.js`).
- With `look.lit`, the canvas is the colour of each thing (albedo) and the mask a data canvas: red the object's number (255 for unlit things such as a bulb or the sky), green its shine and blue a skin flag. `lit.prims` lists each object's solids as capsules and spheres (`{ a, b, r0, r1, z, id, k }`, `k` blending them into one form), from which the surface is built and lit by a `lamp` with marched shadows, up to three more `lamps` without, a `moon`, `ambient` and `fill`. `warmEdge`, `coolShadow`, `shadowFade` and `loseEdges` shape the light the way a painter does: a red edge where skin turns from the light, olive and teal cloth shadows, shadows fading with distance, edges lost into the dark. `debug` 1 to 5 shows the heights, normals, shadow, objects and depth.
- `look.layered` lays strokes in three sizes, coarse to fine: broad soft strokes over big loose masses, medium ones on the forms and small ones only at detail and the `focus`. `look.loose` takes a canvas whose red says how loosely each area is painted, 0 for crisp features with no strokes at all. Strokes never paint over anything nearer than where they start, and on a body they follow its rounded form.
- A solid can be a **facet**, a flat plane, by giving `plane`, three points `[x, y, z]` it passes through, over the footprint of its capsule. Facets of an object listed one after another with the same `group` meet as one solid, as a sculptor's planar head does: where they overlap the lowest wins and their creases soften over `k`. Each group joins the object's round solids as they join each other.
- A solid's **`planes`** (0 to 1) paints its whole object in planes, as a painter blocks in skin. Its light steps into `lit.steps` values (3) with edges as soft as `lit.stepSoft` (0.14), its lit planes rise into a light family by `lit.skinLift` (0.4), and the red glow narrows to a seam where the light meets the shadow. Skin there breaks its colour by value, ochre in the light, red at the turn and a warm half-shadow with patches of olive and teal, and is keyed by `lit.skinRamp` (1): values spread wide, colour strongest in the middle values, each colour keeping its hue. Its strokes are broad dabs that vary in colour even at the focus, laid one way across each plane. Frames with no such solid light exactly as before.
- **`Paint.group(layers, { at, move, turn, scale }, draw)`** draws a group of things into Paint.flat's layers turned and scaled about `at` and carried by `move`, and takes the solids they add to `layers.prims` along. Something that tumbles, floats or stands far off is then still lit as the solid it is.

### photoreal.js: films that look photographed
For three.js scenes that should look like photographs: product shots, still lifes, a model railway shot with a tilt-shift lens. A path tracer (`three-gpu-pathtracer`, bundled with three.js as `THREE.PT`) renders each frame to a set number of samples, and a lens pass takes out fireflies, adds glare, tone maps with AgX, vignettes and grains it. Build the scene at its true size in metres and shoot it through a `PhysicalCamera`, so the depth of field is the lens's own: a tabletop model shot close reads as a miniature. Renders with `shoot.js`, whose `draw` may return a promise. The worked example is the People's House study in `~/Source/pixel-films/peoples-house`, whose `vendor/three-pt.entry.js` is the bundle.
- **`Photoreal.create(THREE, { width, height })`** makes the renderer. **`render(scene, camera, { samples, bounces, textureSize, lens })`** traces the frame and develops it, and **`present(ctx)`** copies it into the film's canvas. `lens` takes `exposure`, `bloom`, `vignette`, `grain`, `aberration`, `saturation`, `contrast`, `warmth` and `lift`. A 1080p still life of five bounces takes a quarter to half a second a sample on an M5, so a clean still of 300 to 450 samples takes two or three minutes.
- **`camera(THREE, { focal, fStop, at, look, focus })`** is a full-frame camera with its focal length in mm. It focuses where it looks unless given `focus` in metres.
- **`environment(THREE, fn)`** makes an HDR sky from a function of direction, sampled by importance, so a sun or soft box in it lights without noise. **`studio(THREE, { boxes })`** is a dark studio lit by soft boxes, each `{ dir, size, power, color, aspect }`.
- **`materials(THREE)`** gives `marble`, `metal` (brass, gold, silver, iron, steel, copper, bronze, pewter), `wood` (oak, walnut, mahogany, pine), `velvet`, `paper` with an `ink(g, w, h)` callback that writes on it, `paint`, `glass`, `wax` and `flame`, each with textures painted from noise.
- **`figure(THREE, opts)`** is a painted miniature person at true proportions, coloured per vertex, in a pose (`stand`, `walk`, `wait`, `case`, `phone`, `sign`), with `detail` for one seen close. **`person(seed)`** picks an everyday person's colours, and **`crowd(THREE, list, material)`** merges thousands into one mesh.
- **Moving shots** take a few dozen samples a frame. `render(..., { denoise: true })` hands the frame, after the firefly pass, to Open Image Denoise (`brew install open-image-denoise`), which `shoot.js` gives the page as `window.oidnDenoise` through `js/oidn.js`. At 1080p it takes one to four seconds on the CPU, and 64 samples denoised came out cleaner than 448 without, with fine handwriting kept. Pass `rebuild: true` when objects moved, `materials: true` when a material or texture changed, and `lights: true` for lights. A rebuild costs well under a second for a tabletop scene but about 5 s for the Capitol model with its crowd. **`again(lens)`** develops the last frame anew, with fresh grain, for a frame where nothing moved.
- **Hidden meshes cost nothing**, since the tracer collects only visible ones. A material faded by `opacity` (with `transparent: true`) is sampled stochastically, and every ray that passes through it costs another trace, so hide what is fully faded.
- **`render(..., { raster: true })`** draws with three.js's own renderer, without the tracer or the lens, so a film's moves and timing can be checked in a few minutes before hours of tracing.
- **`paper(...).userData.repaint(ink)`** writes a sheet again with other ink, for writing that comes or goes.
- Render a film shot by shot, each in its own `shoot.js video --from --to` runs, then join the shots with ffmpeg. A scene switched inside one Chrome session can lose the GPU. The People's House film's `render.sh` does this.
- The tracer's WebGL path draws clearcoat black and drops RGB vertex colours, so the materials avoid clearcoat and the figures carry RGBA. A mesh with an array of materials, such as a CSG result, is split into one mesh per material before tracing.

### warp.js: a scene bent into a point
For three.js films where a room, a street or a crowd is drawn into something: a phone, a drain, a black hole. Every mesh added bends by the same field in world space, and so do its shadows, so a figure and his furniture stretch and twist in together. Renders with `shoot.js`. The worked example is `~/Source/pixel-films/sucked-in`.
- **`Warp.create(THREE)`** makes a field. **`add(root)`** gives every mesh under `root` materials that follow it, keeping any `onBeforeCompile` they had, and **`set({ at, normal, reach, twist, power, bend, hold })`** moves it. `reach` is how far out things have come half way in, and 0 is a scene at rest.
- **`point(p)`** is where a point goes, by the same sum as the shader, for a lamp or a camera that has to travel with what holds it. **`amount(root, a)`** scales the field for one thing, so a figure can hold on while his room goes.
- **`fold: { at, start, k }`** curls the ground up round a point like the inside of a ball, and **`ring: { r, high, wide }`** sends a swell out along it. The curl flattens what stands near its middle, so give a figure there `userData.warpFold = 0`.
- Cut walls, floors and furniture into about a vertex every 3 cm near the point, or they bend in flat facets.

### clouds.js: clouds you can stand among
For three.js films set in the sky. Clouds built from balls read as rocks or grapes however they are shaded. These are marched as a volume, so they billow, fray at the edges, shade themselves and glow from inside. Needs WebGL 2, and renders with `shoot.js`. The worked example is the storm in `~/Source/pixel-films/sucked-in`.
- **`Clouds.create(THREE, { clear, floor, top, centre, head, far, steps, seed })`** makes a ring of cloud round open air. Add its **`mesh`** to the scene. `head: [x, y, z, radius]` is one more cloud in the clearing for a figure to stand on. Lay a small solid cap where his feet go, so his shadow has something to fall on.
- **`set({ sun, light, low, high, haze })`** gives the light's way and colour, the ambient below and above, and the colour of the distance. Light from one side shows the billows, and light from behind gives bright rims on dark fronts. **`flash(i, [x, y, z], power)`** is up to three bolts glowing inside.
- **`expo`** is which of a frame's exposures this is, `(k + 0.5) / n`. The march starts at another depth in each, so a frame of eight or more comes out smooth and one alone is grainy. Clouds are drawn behind everything solid, so keep solid things inside the clearing.
- **`Clouds.bolt(THREE, { from, to, seed, width, forks })`** is a stroke of lightning, jagged, forked and thinning. Start it above the frame and end it down in the cloud.

### cinema.js: real-time 3D finished like film
For three.js films drawn in real time that should still look shot: strong colored lamps, haze and motion blur, at a few frames a second instead of a path tracer's minutes. Renders with `shoot.js`. The worked example is `~/Source/pixel-films/sucked-in`, whose `film.js` lights and exposes every shot through it.
- **`Cinema.create(THREE, renderer, W, H)`** makes the pipeline, and **`render(scene, camera, { beams, haze, bloom, exposure, ao, vignette, sat, aberration, t })`** draws a frame to the renderer's canvas. `beams` is up to three `SpotLight`s that cast shadows. Their light is marched through drifting haze against their own shadow maps, so anything in front of a lamp cuts a shaft, and the first can throw a picture from its `map`.
- **Motion blur** is many short exposures: `gather` the scene at each moment, `expose(1 / n, i === 0)` it onto the film, then `finish(o)` once. About 14 a frame does for a moving figure and 28 for a fast dive. Lower `steps` as the count goes up, and give each its own `seed`.
- **`gather(scene, camera, o, target)`** into a **`plate()`** gives a picture to put on a screen inside the next scene, with its highlights intact.

### grip.js: a phone in a rigged hand
For three.js films with a rigged figure who holds a phone. A hand posed by eye and a phone placed beside it reads as a paddle with a phone stuck on. `grasp.js` is for drawn figures seen from the side, and this is for a skinned model in the round. It needs a rig with `bones`, `meshes`, `reset()`, `fingers()` and `reach()`. The worked example is `~/Source/pixel-films/sucked-in`.
- **`Grip.create(THREE, rig, { side, size, lean })`** fits the hand to the phone once: its back on the skin of the palm, the fingers behind it and round the far edge, the thumb over the near one.
- **`hold({ at, normal, up, pole, roll, give })`** brings the hand there and returns where the phone now is. It swings the elbow and turns the phone a little, up to `roll` and `give`, to bend the wrist least. Give more of both when nobody is reading the screen. `strain` is the wrist's bend, and past about 50 degrees it looks broken.
- **`most: { flex, back, aside }`** in `hold()` keeps the wrist inside those bends, in radians, by moving the elbow and the phone instead.
- **`check(held)`** measures the fit: tips off the phone, fingers sunk into it, the wrist and how far short the arm fell. Return it from the film's `probe(t)` to scan every shot. In Sucked In that scan found holds bent up to 167 degrees.
- **`Grip.wrap(THREE, rig, side, dist, { flesh, most, spread })`** closes a hand already in place round anything else, such as the back of a couch or a ledge. `dist(p)` is how far a point is outside the thing, and each finger bends until it touches.
- **`Grip.pliers(THREE, rig, { side, length, bow, thick, turn })`** holds a tool with two handles, such as pliers, shears or a ticket punch. **`at(open)`** squeezes it from 1 to 0 with the fingers hooked over the outer handle, and returns a matrix for each lever. Build the levers along `Grip.lever(o)`. Point the hand with its fingers toward the camera, so the tool shows flat with the fingers across it. The worked example is `scene/props.js` in `~/Source/pixel-films/control`.
- **`Grip.card(THREE, rig, { side, thick })`** holds a ticket, a card or a comic's cover flat on the fingers with the thumb over its edge. **`at()`** returns the card's matrix, with its origin under the thumb. The card leans a little in the hand, so turn the hand by the difference from the way the card should face, as `pinch` in that film does.

- **`Grip.thing(THREE, rig, { side, dist, lay })`** fits a hand to anything at all by its shape. Each finger bends until it touches and none goes in, or into the palm. **`wear()`** puts the grip on, **`at()`** says where the thing is, **`bring(matrix, { pole, free })`** takes the arm to it, and **`check()`** says how far any finger is sunk in it or off it.
- **`Grip.pair(THREE, top, low, gap)`** is a bat, a club or a rake in two hands, and **`Grip.scissors(THREE, rig, { tool })`** puts two fingers and a thumb through the loops and works the blades.
- **`Grip.fit(THREE, rig, side, dist)`** measures a hand as it is against a thing, for a film's `probe(t)`.
- When a hand holds something, call `body.settle({ keep: ['fingers_r'] })`, so it leaves the grip alone.

### held.js: things to hold
The things people hold and play with, sized from life, each with its mesh, its shape and how a hand takes it. A mug held by its side, or fingers through a ball, comes of fitting the hand by eye.
```js
const mug = Held.mug(THREE), hold = Grip.thing(THREE, rig, { side: 'r', ...mug.grip }); scene.add(mug.mesh);
hold.wear(); hold.bring(where, { pole }); mug.mesh.matrix.copy(hold.at()); mug.pour(hold.at());
```
- **`Held.mug`** is held by its handle, and `pour` keeps the coffee level as it leans. **`Held.scissors`** goes to `Grip.scissors`.
- **`Held.ball(THREE, kind)`** is a basketball, soccer ball, baseball, golf ball or football. **`Held.bat`** and **`Held.club`** lie along y, with `head` where they hit.
- Put a golf ball where the club comes down, not the other way about. A recorded golfer had no ball: lay it a club's length from the hands on their forward side, and turn the club in the hands to meet it.

### mouth.js: chewing, drinking and blowing bubbles
For a rigged three.js face with the 52 ARKit face units. A jaw that only opens and shuts flaps, and a ball grown in front of a mouth goes through the nose.
```js
const mouth = Mouth.create(THREE, rig), gum = Mouth.gum(THREE); scene.add(gum.mesh);
const b = mouth.bubble(t, { start: 3 }); rig.face(b.face); mouth.tuck(); gum.set(mouth.seat(b));
```
- **`chew(t)`** drops the jaw, swings it to one side and brings it up and in, never twice the same, with the lips kept shut over it.
- **`bubble(t, { start, grow, most })`** chews, blows a bubble in two breaths, pops it and takes the gum back in. **`seat`** hangs it from the lips, tipped just enough to clear the nose and the chin.
- **`sip(k)`** and **`swallow(k)`** go with a mug. **`lips()`** says where to bring its rim.
- **`tuck()`** draws the teeth back while the lips are together, where they would show at the corners of a mouth that doesn't quite shut.
- **`inner(units, { tip, out })`** takes the place of `tuck` for a mouth that talks, chews or opens wide. The upper teeth stay fixed to the skull, the lower ones go down with the jaw and hardly forward or back, the tongue rises or comes out, and the inside darkens as the lips close. Teeth drawn back at every closed lip slide to and fro as a figure talks.
- **`seal(units)`** is the `mouthClose` that brings the lips together along their whole line. Pressed lips meet in the middle and still gape at the corners. **`open(units)`** is the widest gap left, in millimetres.

### lipsync.py: every sound of a line
`mouth.py` hears how loud and how bright a voice is, which does for a singer in a wide shot. It can't tell an m from an n, so the lips never meet. This is told the words and finds each sound in the recording.
```sh
uv run --with cmudict --with numpy --with scipy py/lipsync.py line.wav "My mom bought five blue fish." --out line.json
```
- It writes the time of every sound and word, and how much the voice leans on each word. Against a speech engine's own marks for five lines, words began within 48 ms, and half of them within 33 ms or less.
- `--say "Moinvaz=M OY1 N V AE2 Z"` spells out a name the dictionary doesn't have, and `--show line.png` draws the voice with each sound marked on it.

### face.js: talking, laughing, crying, watching
One expression held is a mask, and a mouth that only opens and shuts is a puppet's.
```js
const face = Face.create(THREE, rig);
pose(rig, t); face.wear(face.talk(t, { sounds: LINE, from: 2 })); face.watch(t, ball);
```
- **`talk(t, { sounds })`** takes a line from `py/lipsync.py`. The lips meet on m, b and p, the lower one goes under the teeth for f and v, they round before an oo, and each sound leans on the next. Load `mouth.js` too, for the teeth and tongue. `track` takes a voice from `py/mouth.py` instead.
- **`listen`** nods just after the words that count. **`laugh`** and **`cry`** come in bursts of breath that shake the shoulders and die away. **`tears(scene, { side })`** run down the skin.
- **`watch(t, target)`** moves the eyes first and the head after them.
- **`mix(a, b, k)`** and **`blend(...)`** put them together, and `wear` puts the result on once the body is posed.

### flow.js: movement that isn't on strings
Load it with every recording. A body reads as a puppet when its feet slide and hover, when its fingers are cast in one shape, and when every part starts and stops at once.
```js
const flow = Flow.create(THREE, rig, { touch }), run = flow.read(mocap, 'salsa');       // once. touch, for a figure on its hands, head or back, is the points of the body that rest on the floor
body.steady(t, pose); run.stand(t); rig.fingers('l', run.trail('l', shape, t));
```
- **`Flow.shod(THREE, rig)`** comes before anything else is made for a figure. A body scanned barefoot stands with the soles of its shoes up to 2.6 cm in the floor, and this raises it onto them.
- **`read(mocap, name)`** goes through a recording once for where each heel and ball of the foot is down. **`stand(t)`** brings the hips to where the feet carry them and holds each foot where it came down, flat, with no knee bent backward. In the 20 recordings tried whose feet stand on the ground, the median slide went from 24 cm a second to 5 and the hover from 37 mm to under 3.
- **Lying down and getting up:** a hand that bears weight lies flat on the floor with its elbow bent, the hips and trunk rest on it, and a foot on its side lies on its edge.
- **`trail(side, shape, t)`** lags the fingers behind the hand, the little one most.
- **`Flow.path(keys)`** is a curve through a pose's keys that doesn't stop at each one, and **`Flow.late(fn, by)`** delays the elbow, the wrist and the fingers a little more each.
- **`Flow.level(fn, { from, to })`** turns the height a body needs to clear the floor into a smooth curve. Worked out afresh each frame, it jolts the whole body when another part comes down.
- **Landings** from a jump or a flip are where recordings lose the feet. `stand(t)` works out from the fall of the whole body when it comes down, and stands it on flat feet pointing the way they do once the recording has them again.
- **`clear(t, { pose })`**, called after `stand`, takes an arm the recording has inside a leg round the outside of it. `pose(t)` is the figure as the film poses it.
- **`Flow.create(THREE, rig, { solid })`**, with a `Solid`, has `clear` go by that figure's own thickness, and takes an arm out of the other arm and the chest too. `clear(t, { hands: false })` moves only the elbows, for hands that hold something, and `legs: true` takes the leg in the air round the one that stands, for a spin or a step that crosses. Call `body.settle()` last, since moving a limb can leave the joint above it past its range.
- **Squatting:** a recorded body folds up smaller than most figures can. With a `Solid`, `stand` straightens the back and swings the knees until the thighs are out of the belly and off the arm that bears weight. The feet and that hand stay where they are.
- **Toes** bend only as a hinge, flat where the ball of the foot is down and straight in the air, and a foot in the air hangs. **`toes(side)`** says how far they are bent up, for a check.
- **`check()`** on a reading gives the slide, the hover and how far the toes point up off the floor, before and after.
- **`Flow.ground(shapes)`** is ground that isn't flat: steps and boxes as `{ x, z, y }`, a ramp with two heights for `y`, or a function of `x` and `z`. Give it to `read` as `{ ground }`. A foot that is down stands on what is under it, tilted to a ramp, one in the air clears an edge, and the hips rise and sink with the feet. Add `carry: true` for a recording made on a flat floor, whose body has to be lifted over a curb it never met.
- **`read(mocap, name, { lying: true })`** is for getting down to the floor and up again. It lays the body on whatever part is lowest and keeps it from sinking or floating. **`Flow.touch(THREE, rig, solid)`** takes the points it rests on from the figure's own skin. Points set by hand left it 7 cm up.

### weight.js: loads that weigh something
People recorded miming with empty hands stand as if a crate were made of air. This works out where the weight falls, the load, the push and the speeding up reckoned in, and leans the body until it falls between the feet.
```js
const weight = Weight.create(THREE, rig, { kg: 80 });
const brace = weight.plan(pose, { from: 0, to: 6, load: t => [{ kg: 25, at: box(t) }] });    // once
pose(t); brace(t);                                                                            // then the hands back on the box
```
- A push or a pull is `{ force, at }` in newtons. **`off(t)`** says how far outside the feet the weight falls, before and after.
- **`Weight.heave({ at })`** is a clock that slows as a load is taken up, because nothing heavy leaves the floor at once.

### carry.js: things carried, pushed, pulled and passed
Hands recorded with nothing in them drift apart and pass through where a crate would be. This works out the path the thing must have taken from what the hands did, leaves it still until it is taken, and lays the hands on it. The hands come from `Together.hands`.
```js
const box = Carry.box(THREE, me, pose, { from: 0, to: 6, take: 2.1, drop: 5.6, size: [0.4, 0.3, 0.3] });      // once
pose(t); brace(t); const p = box.at(t); crate.position.copy(p.at); crate.rotation.y = p.yaw; box.hold(t);
```
- **`box`** is lifted by its sides, **`push`** goes along the floor and never back, and **`pull`** drags a thing on a rope whose line `rope(t)` gives.
- **`pass(THREE, me, you, pose, { when })`** hands a bottle or a cup over, one hand low and one high, both on it for a moment.
- **`tie(THREE, me, pose, { foot })`** ties a shoe for someone down on one knee. The front knee swings out to make room, the back bends until both hands reach, and `laces(t)` gives the lines to draw.

### solid.js: how thick a body is
A skeleton is only lines, so two arms cross and a hand sinks into a back with every joint in its range. This measures the skin and the clothes from the meshes, whoever it is.
```js
const solid = Solid.create(THREE, rig);             // once, at rest
pose(rig, t); solid.now(); solid.near(point);       // the nearest skin: { p, n, d, bone }, d below 0 inside
solid.inside(); solid.inside(partner);              // where its parts are inside each other or in someone else, deepest first
```
- **`part()`** swings the elbows out until two forearms on one club or bat are out of each other and out of the chest. The hands stay where they are. `legs: true` takes them out of the legs too.
- **`tangled()`** finds a thigh in the belly, an arm in a leg and one leg in the other, deepest first. Every joint can be in its range while a knee comes out through the chest, so check a squat, a fall or a tuck with it.
- **`shove(side)`** moves a hand and its forearm straight out of the chest, the belly and the other arm.
- **`girth`** is how thick each part is, for a figure of any build.
- **`skin(at)`** is the nearest skin as one smooth surface, so a palm laid on a back doesn't jump from point to point as the back moves. **`about(at, r)`** picks out the points near a place once, for many questions about it.

### together.js: two people who touch
Two recordings played side by side have hands that miss by a hand's length or pass through an arm. This finds where they touch from the recording itself and brings both people to it.
```js
const two = Together.create(THREE, { rig: him, solid: hisSolid, body: hisBody }, { rig: her, solid: herSolid, body: herBody });
const touch = two.plan(pose, [{ a: 'r', b: 'r', how: 'shake', from: 0.7, to: 1.9 }], { from: 0, to: 2.5 });   // once
pose(t); touch(t);
```
- `how` is `shake`, `clap`, `hold` or `lead`. **`{ who: 'b', hand: 'l', on: /spine/ }`** lays a hand on the other's back or shoulder instead, where it stays as they move, with the fingers bent round what is under them. `live` follows a spot on an arm that is itself being moved, and `by` takes the hand round the other's side on its way to their back. A hand that rests on an arm comes off after that arm has let go.
- **`space(pose, o)`** says how far apart the two have to stand to be out of each other, **`look(who, k)`** turns one's head to the other's eyes, and **`check()`** says how deep any part of one is in the other.
- **`Together.hands`** is one person's hands, for `carry.js`: where each palm is, `put` to lay it somewhere, `close` to bend the fingers round it and `calm` to go through a whole hold once, so that nothing twitches in it.

### partner.js: a lift, a dip and a hug
For what is seldom recorded: one person bearing another. Each move is posed from the two figures' own arms and legs.
```js
const lift = Partner.lift(THREE, him, her, { turns: 1 }), touch = Together.create(THREE, him, her).plan(lift.pose, lift.touches, { from: 0, to: lift.seconds });
lift.pose(t); touch(t);
```
- **`lift`** sinks, raises her by the waist, steps round and sets her down into her knees. **`dip`** lowers her back over an arm. **`hug`** has them step in with open arms, hold each other and step back, the taller one bowing to a shorter one. Look at each new pair from four sides, and move the shorter one's hands with `sides`.
- **`bears(t)`** is how much of the other's weight the first one holds, for `weight.js`.

### clothes.js: clothes that stay on
Garments made apart are tied to the bones each in its own way, so they come through each other as a figure bends. Run these once, with the figure standing at rest.
```js
Clothes.cover(THREE, trousers, boots);      // the boot shafts under the trouser legs are no longer drawn
Clothes.mend(THREE, trousers, { off: 0.25 });   // a seam tied to the wrong bone no longer stands up in a spike
Clothes.follow(THREE, skin, brows);         // the brows keep to the skin through a blink
Clothes.soften(THREE, shoes, foot, ball, tip, { over: 0.09 });   // a shoe bends over the ball of the foot, with no crease
Clothes.cover(THREE, suit, body, { reach: 0.1, poke: 0.02, margin: 0.05, sink: 0.01 });   // the skin under a shirt is no longer drawn, and lies lower at its edge
Clothes.fit(THREE, rig, suit);              // a loose shirt ends at the trousers, and hangs across the lap and not between the legs
Clothes.hips(THREE, rig, suit);             // the seat and hips let out to a person's own size
const worn = Clothes.soft(THREE, suit, { fine: 0.02, round: /^thigh/ }); scene.add(worn.mesh);
pose(t); worn.wear();                       // cloth over a bent hip or a raised shoulder is rounded, not folded like a lid
```
- `cover` with `sink` moves the skin left under a collar or a cuff that many metres in, so a bent neck doesn't come up through it.
  `spare: /^(thigh|calf)/` never removes the legs, for a skirt that flies up.
- `thighs(THREE, rig, body)` carries the skin on above the knee when a figure's file leaves it out under a skirt.
- `paint(THREE, suit, '#cfcfcf', { on: /upperarm|spine/ })` fills spots a garment's picture leaves unpainted. They show as holes,
  under a raised arm most of all.
- `fit` takes one mesh of a shirt and trousers and reads the heights from the rig. It returns false for clothes with no loose hem.
- `hips` reshapes the seat only when it falls short of `back`, and lets the hips out only when they fall short of `side`, both
  parts of the figure's height. `drop` is how far below the joint the seat is fullest. Keep it low: a seat that is fullest level
  with the joint reads as a shelf under the belt. Call it first, before `Solid.create` measures the figure. Leave out long coats
  and skirts.
- `soft` draws the garment as a mesh of its own, so call `wear()` after every pose, and `off()` to go back.
  `round` turns the cloth about a joint and keeps its distance from the bone, so a seat stays full in a squat. Size a chair from
  the mesh `wear()` returns.

### drape.js: skirts, coats and hair that swing
A skinned skirt goes wherever the thighs go: a knee comes through it, and it hangs still in a spin. This lets a garment's own points go below where it fits and keeps them off the body moving under them.
```js
const skirt = Drape.create(THREE, rig, solid, { mesh: rig.meshes.suit, free: p => (0.95 - p.y) / 0.08 });
scene.add(skirt.mesh); skirt.bake(pose, { from: 0, to: 8 });       // once, so any moment can be drawn on its own
pose(t); skirt.wear(t);
```
- `shape` recuts it, wider at the hem to fly out or longer to make a coat of a jacket, and `cut` opens its front. `sew` closes a vent. `heavy`, `air`, `stiff` and `keep` make it wool, silk or hair.
- **`check()`** gives how deep it is in the body, how far it jumps and how far it stretches.

### body.js: a body that fits together
Every other movement module looks after one action. This one looks after the joints under all of them, on any rigged three.js figure with the game-engine rig's bone names. Load it for every film with rigged people.
```js
const body = Body.create(THREE, rig);
rig.fingers = body.fingers; rig.look = body.look;   // every fist and every glance goes through it
pose(rig, t); body.settle();                        // last, before anything is put in its hands
```
- **`look(target, k)`** turns the head to a point. The neck takes its part, it stops at 70 degrees, and something behind the shoulders is let go, so no head ends up on backward.
- **`fingers(side, shape)`** folds each finger's three joints about one line across the finger, and stops each where its pad meets the palm. For a fist, `{ index: 1, thumb: 0.4, to: 'index_02', oppose: 1 }` lays the thumb across the first two fingers. Bending each joint toward the palm from wherever the finger points folds the last ones backward past a right angle.
- **`settle()`** brings back each joint that is past its range and leaves the rest exactly as they are. An elbow or a knee that bends sideways has its limb turned to face the bend, and a forearm takes part of what its hand turns, so no wrist wrings. A back twisted or bent too far unwinds from the hips up, with all it carries. Otherwise hands and feet stay where they were put, though a thigh behind its hip brings its whole leg round. A finger sunk in the palm is lifted out. It takes under a fifth of a millisecond.
- **`steady(t, pose)`** is for recordings, whose feet and hands jump from one frame to the next. Give it the time and a function that poses the figure at any time, and it settles the pose and eases only the joints that jumped or were past their range across the 0.07 seconds either side. It takes the place of `settle()` and poses the figure nine times.
- **`check()`** lists the joints past their range, and a neck that turns, bends and tilts further at once than one can. The ranges, `Body.RANGE`, were set against 12,009 frames of recorded people, mostly dancers, who keep every joint inside its own in at least 97 frames of 100. Fingers aren't in those recordings and come from anatomy. Hips and shoulders go as far as a breakdancer's and a gymnast's do.
- **`marks()`** gives a point and a radius for each joint past its range, to ring what is wrong in the picture.
- Use it with `reach.js` for the shoulder, `plant.js` for the feet and `grip.js` for held things. Leave a joint that must stay as posed out with `settle({ keep: ['wrist_r'] })`.
- **`node js/shoot.js film.json bodies --jobs 2 --out bodies.png`** reads every rigged figure a film draws, with nothing added to the film, lists each broken joint by time and draws the worst moments as sticks beside their frames. With `--fps 30` it also lists the landings whose soles aren't flat or whose toes are folded up. Limbs stretched like rubber on purpose are listed too.
- **Leaps:** at 20 frames a second and up it also lists each joint that jumps in a single frame far more than in the frames round it, as a solver that changes its mind makes it. A contact sheet never shows one. Scan at `--fps 60` before a full render. **`Body.leaps(track, fps)`** does the same for one figure's moments.

### plant.js: a rigged figure's feet on the ground
For three.js films with a rigged figure who stands, walks, runs, lands or sits. Reaching an ankle to a height leaves the foot turned with the shin, so a bent knee tips him onto his heels and a wide stance rolls his feet onto their edges. `ground.js` is for drawn figures, and this is for a skinned model in the round. It needs a rig with `bones`, `meshes`, `reset()`, `place()` and `step()`. The worked example is `~/Source/pixel-films/sucked-in`.
- **`Plant.create(THREE, rig, { shoe })`** measures the soles from the shoes, once.
- **`set(side, { at, normal, toe, pole, pitch, contact, free, point })`** lays a sole flat at `at`, on ground whose up is `normal`, the toes along `toe`. `pitch` lifts the heel about the ball of the foot and leaves the toes flat, or lifts the toes when it is below 0. Ease `contact` to 0 as the foot leaves the ground. It returns how far short the leg fell, so the hips can come down by that much.
- **`check(side, ground)`** measures sink, hover and tilt against the ground's height. Return it from the film's `probe(t)`, and cast rays down on the scene for the real height. A pose can stand flat on a ground that isn't where the picture has it: that found a rider half a meter over his wave and a street 5 cm too low.

### reach.js: an arm that moves from the shoulder
For three.js films with a rigged figure. Solving only the elbow leaves the shoulder where it rests, so a raised arm looks pinned on and an arm held back looks bent the wrong way. The worked example is `~/Source/pixel-films/sucked-in`.
- **`Reach.create(THREE, rig, { lift, fore, back, turn })`** returns **`reach(side, wrist, pole)`**. Set `rig.reach` to it and everything that reaches, `grip.js` too, does it this way. A solver that calls it several times for one pose must start each time from the collarbone as it was posed, or the lift adds up and folds the shoulder into the jaw. `Body.check` lists that as `collar`.
- **`wring(side, k)`** shares the hand's turning over with the forearm, and **`bent(side)`** measures the elbow and the wrist, with `flex` toward the palm and `aside` toward the thumb in degrees.
- **`hand(side, fingers, palm, limits)`** points the hand and then lets the wrist give only as far as a wrist does. Set `rig.hand` to it. **`ease(side, limits)`** does the second half alone, for a hand already posed.

### cast.py: people of any age and build
Builds the figures the other modules pose, with Blender and its MPFB add-on: a child, a heavy man, an old woman, in MakeHuman's own CC0 clothes. Each takes under ten seconds.
```sh
blender -b --python py/cast.py -- film/cast/people.json kid gran     # or everyone in the file
```
- `people.json` gives each person's `years`, `gender`, `weight`, `muscle`, `height`, face and build targets, skin, hair and clothes. Every figure has the same 53 bones and 52 face units, so one recording and one face fit them all.
- Someone under 18 is never built without clothes.

### mocap.js: moving as real people do
For three.js films with a rigged figure who runs, jumps, lands or waits. Poses blended from numbers read as a stick figure, however carefully each is made. `py/mocap.py` turns BVH recordings, such as the free Carnegie Mellon library, into small clips. The worked example is `~/Source/pixel-films/sucked-in`.
- **`Mocap.create(THREE, rig, clips)`** gives **`frame(name, t, { mirror, pong })`**, **`at(name, u)`** by share of the clip and **`mix(a, b, k)`** between two.
- **`under(f, at, yaw)`** is where to put the root, and **`apply(f, { k, only })`** lays the frame on the rig, or part of it over a pose already made: someone really waiting, under an arm that holds a phone.
- **Two people recorded together** keep the distance between them when the second one's plan in `py/mocap.py` has `"beside": "him"` and both figures get the same `span` in `Mocap.create(THREE, rig, clips, { span })`. Scaled each by their own height they drift apart, and hands that met miss by 20 or 30 cm.
- Put the feet back on the film's own ground with `plant.js`, using the frame's `down`. Return the toes to rest by the same amount first, or they dip into the ground. Keep a hand that holds something at least 35 cm in front of its shoulder: a recorded landing swings it behind him, and the wrist flips.
- Time a jump by the clip's own moments (down, off, highest, touching, deepest, up), so that the feet leave and land on the beat.
- **`bound(jump, spots, o)`** repeats a recorded jump from place to place as one continuous movement, each landing sinking into the next takeoff. Give each spot its place, the way he faces and when he lands and leaves. Jumps played one at a time start and stop, which reads as jerky.
- **`join(name, [{ clip, from, to }, ...])`** makes one recording of several, such as a walk, a run, a jump and a landing. Each part goes on from where and which way the last one ends, and the two meet at the moment they are most alike. Every join comes back with its cost. Under about 6 it can't be seen. `flow.js` reads the result as one recording.
- When a clip is laid along a path of the film's own, set the frame's `hip.x` and `hip.z` to 0 the whole time. Faded out, the clip's own travel throws him forward and back in a few frames.
- **`shoot.js film.json moves`** lists every wrist bent too far and every sudden change of speed in the film.

### onbeat.js: dances on the beat
For a rigged three.js figure who dances to a song. A real dancer keeps their own count, so a recording laid over a song drifts off it within a bar. `py/onbeat.py` finds the moments the dancer's movement lands, and this plays the recording so that each one falls on a beat.
```sh
.venv/bin/python py/onbeat.py clips.json --dry --sheet dances.png    # stick figures of each clip, with its landings, to pick from
.venv/bin/python py/onbeat.py clips.json                             # writes the landings into the clips
```
- **`OnBeat.create(clips, { bpm })`** gives **`at(name, beat, { from, beats, every, hit, back })`**, the recording's second for a beat of the song. `from` is the second the passage starts at, `beats` how long it runs before it goes round, and `hit` how hard each landing is struck.
- **`dancer(THREE, rig, mocap)`** dances it on a rig. **`frame(name, beat, o)`** gives a pose and **`wear(frame, { at, yaw })`** puts it on. It takes the dancer's wandering out, so the dance stays on one spot, and holds each planted foot exactly where it came down.
- `big` pushes every move past the recording's, for a cartoon: 0.3 is broad and 1 wild. **`mix(a, b, k)`** passes from one dance to another, and `join` melts the end of a passage into its start. `back` plays a short passage there and back.
- **`check(name, o)`** says how far any landing misses its beat. The dancer's own **`check`** measures sliding feet and the largest jump of a hand or foot, in the passage and at its join. Run it through the film's `probe(t)` for every passage used. A jump of more than about 30 cm in a 24th of a beat is a snap, not a move.
- **`move(m, beat, { snap, over, big, mirror, stay })`** dances a move made by hand, for the signature move a film needs and nobody has recorded. A move is a few keys on the count. Each says where the hands are from their own shoulders, where the feet are from the middle of the floor, and how the hips, chest and head turn. The body arrives on the beat, runs a little past and settles, and a foot that has to move lifts by itself. `both` does it again from the other side, and a hand set to `'grab'` holds the other wrist. It mixes with a recorded dance.
- **`OnBeat.whirl(u, { turns, wind, past })`** is how far round a spin has gone as `u` goes from 0 to 1: a small wind-up the other way, once round, and a little past before it settles. Add it to `wear`'s `yaw` over a made move that keeps the standing foot under the body, and give each dancer a spin of their own.
- **`OnBeat.flip(u, { turns, high })`** is a somersault while he's off the floor, `u` from 0 to 1: `turn` goes to `wear` as a `tilt` about the axis across the body, and `up` lifts his `at`. Give the made move a crouch before it, a tuck in the air and a landing taken in the knees, and turn him side-on, because a flip seen from the front hides his face and reads as a jump. `examples/movement/tricks.json` shows it beside a spin.
- **`phrase(moves, beat, o)`** strings made moves together, a list of them one after another and round again, each melting into the next over the last half beat. Give each dancer of a crowd a list of their own, and the same list to all of them for the last chorus.
- **`wear(frame, { floor: true, pin: 0 })`** is for a dancer whose hands, head or back take the floor. It stands them on whatever is lowest, frame by frame, and holds their hips over one spot. **`OnBeat.pinned([[0, 0.3], [1, 1.3]], beat)`** lands chosen seconds of a recording on chosen beats, for one with no count of its own, such as a freeze or a head spin.
- **`OnBeat.fits(m)`** says whether a made move asks a hand or a foot past the length of its limb. Look at the keys and the beats between them on a figure as well, from the front and the side.
- The worked example is `~/Source/pixel-films/control`.

### anime.js: films drawn as Japanese animation
For films that look like anime, made in the same stages: cels inked and painted flat with hard shadows, effects drawn by hand, drawings held for two or three frames of 24, and a camera stage that shoots it all with light from behind. Everything but the camera stage draws on a plain 2D canvas. `finish` needs `gl.js` and `shoot.js`. The worked example is `~/Source/pixel-films/anime-carrier`.
- **`Anime.LOOKS`** has nine kinds: `tv` (1970s television), `ova` (1980s video animation), `film` (1990s film), `digital` (the first digital years), `feature` (the modern feature), `flat` (no shadows and no line), `neon` (bright flat cels at night with no wear on the film), `genga` (a key animator's pencil sheet) and `memory` (a held frame painted over in chalk). Each sets the line, how many tones a form gets, how shadow is tinted and how it is filmed. A copy with changes works as a look of its own.
- **Drawing.** **`Anime.create(env)`** makes the kit. **`shape(points)`** makes a path where `[x, y]` is smooth and `[x, y, 1]` is a corner. **`cel(g, path, paint, { shade, dark, light, rim, w })`** paints it, its shadow shapes cut to it, and inks it. **`stroke`** is a line that swells and tapers.
- **Faces.** **`head(g, who, { x, y, s, yaw, pitch, roll, look, blink, mouth, smile, laugh, brow, grit, sweat, glint, rim, wind, t, style })`** draws a head that turns in the round. `laugh` shuts the eyes in arcs and opens the mouth in front of any beard, and `back: false` leaves out the hair behind the shoulders, for a head set on a body already drawn. `who` gives the skin, eyes, jaw, hair (`slick`, `crop`, `mane`, `long`, or `none` under a helmet), beard, stubble, lines and glasses. It returns the head's own points, for a helmet or a hood.
- **Fire and smoke.** **`bank`** is a wall of fire or cloud on a horizon, **`fireball`** an explosion from flash to smoke, **`billow`** any heap of lobes, **`debris`** flying blocks or slivers, **`foam`** white water, and **`splash(g, x, y, h, { u, wide })`** a column of water thrown up by a hit, rising and sinking as `u` goes from 0 to 1. **`circus({ n, from, to, spread, wind, time }, t)`** flies a swarm of missiles that fan out, corkscrew and close, in 3D, and **`trail`** draws their smoke.
- **Light and speed.** **`beam`**, **`flare`** and **`bolt`** draw into the picture and into a glow canvas at once. **`focus`**, **`streaks`** and **`smear`** are the lines of speed.
- **Timing.** **`koma(t, n)`** holds each drawing for `n` frames, **`frameNo`** numbers the drawings for seeds, and **`modulate`** snaps between key poses at an uneven rate. **`blink`**, **`lips`**, **`shake`** and **`triple`**, a pan made three times over, are ready made.
- **`finish(g, frame, glow, look, t, o)`** is the camera stage. `glow` holds only what gives light, on clear. `o` overrides the look's film settings and adds `impact` with two `inks` for an impact frame, `invert`, `flash`, `jolt`, `sun` and `para`, a graded shade.

### anime3d.js: 3D models as cels
For ships, aircraft and machines that must turn in space and still look drawn. Each surface is one flat colour with a hard shadow, a black and a rim from a second light. Lines are drawn from the shapes, heavy outside and fine inside, with panel lines on the plates. Needs three.js and renders with `shoot.js`.
- **`Anime3D.create(THREE, env, { ss, shadow })`** makes the renderer. **`model()`** collects parts with **`add(shape, paint, { at, turn, plates, mirror })`**, and **`mesh({ flip })`** gives the mesh. **`loft`**, **`plate`**, **`box`**, **`bar`** and **`ring`** make the shapes.
- **`person({ body, broad, tall, hair, helmet, vest, coat, bare, paints })`** makes a posable person for full figures and crowds, in metres with the feet at y 0. **`pose(p)`** takes the poses of `walk.js` and the other movement modules, and an arm can reach for a point with `{ to: [x, y, z], pole, hand }`. For a close view, make it with `bare: true` and draw its head with `Anime.head` where **`face(camera)`** says. `helmet: 'hip'` carries one under the right arm. `dress` puts a film's own clothes and head on it, a function for each bone, and `nodes` holds the bones to hang things on.
- **`fingers()`** makes a hand with four jointed fingers and a thumb, for close views or for `person`'s `fingers` option. Its `pose` takes a name of **`GRIPS`**, a pose of your own, or two and how far between them.
- **Drawings on models.** **`atlas(canvas)`** takes a sheet of drawings, such as faces, signs and windows. **`skin(at, cell, nu, nv)`** lays one over a curved surface and **`panel(w, h, cell)`** makes a flat one. What is clear on the sheet is cut out, and they darken in shadow with the rest. **`ball`** is a smooth ball to put a face on. **`Anime3D.decals(env, { width, height })`** packs the sheet: **`put(name, w, h, draw)`** finds each drawing a place and **`cell(name)`** gives it back.
- **`render(scene, camera, { palette, key, rim, ink, width, tones, sea, fog, haze, trace, center, radius })`** returns a canvas that is clear where there is nothing. A palette names each paint's `base`, `shade`, `dark`, `rim` and `glow`, so one model is recoloured for night, dawn or another era. `glow` is `true` or a strength from 0 to 1. `sea` draws the water at y 0 in inked wavelets, with fires reflected in it. `haze` colours what is low down, as a street's light does, and `trace` tints the inner lines with the paint under them.
- **`lights()`** gives the last render's lights alone, for `finish`'s glow canvas. Both share one canvas, so draw the picture out first.
- **`project(point)`** and **`scaleAt(depth)`** say where to draw foam, smoke and fire over the models, and how big. **`heaven(az, el)`** says where a direction of the sky lands, for a moon or stars that stay put as the camera turns, and **`horizon()`** where the horizon lies, its tilt and the px to a degree.
- **`wet(g, glow, scene, camera, look, { t, alpha, wobble, color })`** paints a wet road at y 0 with the scene upside down in it, torn into strips that sway. Draw the sky first and the scene over it.

### animefx.js: pop anime effects
For fast, bright, graphic anime. The effects are flat shapes on a plain 2D canvas, drawn into the picture and, for what gives light, into `finish`'s glow canvas at once. Each takes `u`, how far it has come from 0 to 1, and draws nothing at either end, so a film can call it at any time. The worked example is `~/Source/pixel-films/mine-tonight`, which also shows `anime3d.js` with dressed people, jointed hands and faces from an atlas.
- **`AnimeFX.create(env, A, { ink, font })`** makes the kit from an `Anime.create` kit.
- **`sfx(g, text, x, y, size, { u, t, glow, rot, skew, fill, edge, drop, shake, down })`** writes a sound large. Its letters land one after another and shake with every drawing, and `u` from 1 to 2 takes them away.
- **Hits.** **`shards`** throws splinters, **`burst`** is a comic burst, **`glint`** a four pointed gleam, **`wave`** a ring that runs out, on the ground with `squash`, and **`puff`** a puff of dust. **`mochi`** is a blot of rice cake that lands on the lens and runs down.
- **Speed and show.** **`rush`** draws speed lines in colour toward a point, **`trail`** a band of light through points, **`firework`** a firework that opens, hangs and dies, and **`dots`** printed dots that grow across a box or a path.

### manga.js: a comic page that moves
For films laid out as a printed manga page whose panels move, and where the page itself can shake, break or fill with colour. Draw the whole page on one 2D canvas, then print it. Needs `gl.js` and renders with `shoot.js`. The worked example is `~/Source/pixel-films/control`.
- **`Manga.create(env, { width, height, paper, ink })`** makes the kit. **`print(page, { dot, angle })`** turns the page into ink, screentone and colour.
- **The paint.** Black is ink. **`code(t)`** is a tone that covers `t` of the paper with dots. Any real colour passes straight through, so one figure in colour can stand on a black-and-white page. An `anime3d.js` palette takes codes as its `base` and `shade`, which prints a 3D scene in tone. Lean a yellow toward orange, since the print reads a colour with equal red and green as a tone.
- **Panels.** **`panel(g, points, draw, { line, draw, wobble })`** rules a frame of any shape and clips a drawing to it. **`move(points, { dx, dy, rot, size })`** shifts one, for panels that slide in or tumble.
- **Marks.** **`focus`** draws lines racing in to a point, **`rush`** straight speed lines, **`burst`** a spiked explosion in rings of colour, **`drops`** thrown paint, and **`sfx`** sound lettering that lands big and settles.
- **Breaking the page.** **`crack(x, y)`** plans the pieces, **`cracks(g, C, u)`** draws the cracks spreading, and **`shatter(g, picture, C, seconds)`** throws the pieces off whatever is drawn under them.
- **Warping a street into a world.** **`curl({ long, k, x, y, zoom, turn })`** rolls a flat street up at both ends until it closes into a little planet, as `k` goes from 0 to 1. **`stand(g, s, up)`** moves the pen to a place along it, so a dancer or a building drawn there stays straight and undistorted, **`band`** traces the ground, and **`at`** gives the place itself.
- **Pictures made of panels.** **`tones(picture, columns, rows)`** gives a colour for each panel of a grid, averaged over what the picture shows there. A face needs its own colours and about 64 rows to read. At 16 rows, or in two flat colours, it is noise.
- Hold figures to a few drawings a beat and move panels and lettering at the full frame rate. Give people drawn into small panels a wider line, about 6, and the wide shot about 2.5.

### town3d.js: a town in ink
Solid buildings for a film drawn with `anime3d.js`, in place of flat boxes with windows on. Each is built once in metres, inked from one corner and kept as a picture, so a street of them costs next to nothing a frame.
```js
const town = Town3D.create(THREE, A3, env, { words: ['踊', '駅前'], accent: '#ff2f6a', tone: M.code });
town.row(g, { base: 800, at: scroll, high: 300, wide: 130, seed: 4, depth: 1 });
const { roof } = town.put(g, 'block', 960, 900, { high: 280, roof: true });
```
- **`row`** is a street along the page. `at` scrolls it, `depth` (0 to 2) makes it paler and finer the further off it is, `dance(g, i, w, h)` moves the pen before each building and `place(g, x)` puts the street on a curve.
- **`put`** sets down one of its `kinds`: `office`, `flats`, `pencil`, `glass`, `house`, `board`, `drum`, `block` and `mast`. With `roof: true` the point given is the middle of its roof, for standing somebody on.
- `tone(t)` paints a tone from white to black, `Manga.code` in a manga film and plain greys otherwise. It draws at the scale the pen is at, so a zoom doesn't thicken its lines.

### oil.js: painting in oil on a plain canvas
For films and games that look painted in oil, as `paint.js` paints them, with no WebGL: they render with `pix` and run in any page. A flat drawing is painted over in brushstrokes laid coarse to fine. Broad strokes sweep one way over the big masses, medium ones cover the forms and small ones go only at the edges. Each takes its colour from the drawing under it, a little off its neighbours', with bristle streaks and a tail that runs dry. Drawing is in 960 x 540 logical units, scaled to the canvas, and strokes are the films' size on any screen.
- **`Oil.create(env, { width, height, light })`** makes the painter. **`begin(g)`** lays the dark ground, and **`finish(g)`** lays the canvas weave, the deep blacks and the vignette over the frame.
- **What stands still is painted once.** **`sheet(w, h, z)`** gives a flat drawing `{ canvas, g }` in units scaled by `z`. Draw it in plain lit colours, with gradients where the light changes. **`paint(sheet, o)`** gives the painted canvas, and **`put(g, canvas, x, y)`** sets it down on whole pixels. Where the sheet is clear nothing is painted, so strokes break its outline as a brush would.
- **`painter(sheet, o)`** paints a little at a time, for a game: **`step(ms)`** works for about that long and says whether it is done. Its `canvas` holds the flat drawing from the start and the paint as far as it has got, so a game can show a sheet while it is painted.
- **`o`** takes `Oil.LOOK`'s numbers. `loose` runs from tight (0.3) to broad and broken (0.9), and above 0.6 only the broad strokes cover the flat areas. `sweep` and `wander` set the way broad strokes run and how far that bends across the sheet. `jitterV`, `jitterH` and `fleck` vary the colour. `respect` is how far a stroke may run over a different colour, so a low one keeps shapes clear. `scale` sizes the strokes and their grid, so 0.5 lays four times as many at half the size, and as a function it is asked when the painting starts. `seed` re-lays them, and `clip` keeps the paint inside the drawing's own outline.
- **What moves is laid in dabs each frame.** A dab rides on its form and is lit as the form turns, so strokes turn with a limb rather than swimming over it. **`limb(points, widths, o)`** gives rows of dabs along a chain of joints, and **`patch(points, o)`** dabs over a closed shape that keeps its form, such as a torso or a head, made once. **`lay(g, dabs, colour, o)`** paints them, with `skin`, `dim`, `jitter` and `turn`, how far the form's frame is turned on the page. The dabs are laid afresh whenever **`boil`** changes, twelve times a second in the films.
- **`light`** is the light on what moves: its `dir`, its `key` colour and the place's dim light from `up` and `down`. **`lit(colour, nx, ny, o)`** gives a surface's colour under it.
- **`stroke(g, x, y, angle, length, width, colour, o)`** is one brushstroke, for a lit window or a spark. **`fill`**, **`line`** and **`text`** draw the few things that are not painted.
- Thin things such as struts and glazing bars are lost under the strokes. Draw them over the painted sheet, as the Rooftops game does (`~/Source/pixel-games/rooftops`).

### starry.js: painting like The Starry Night
For films and games painted as Van Gogh painted The Starry Night, on a plain 2D canvas with no WebGL. Everything is laid in thick dashes of a few colours side by side, and each run of them follows a current drawn first, so the strokes read as his and not as noise. Rings go round a light, a whorl turns in on itself, a wave rolls across a sky and a wall is brushed up and down. Forms are rimmed in a dark blue ink.
- **`dash(g, x, y, ang, len, width, colour, ridge)`** is one dash with a paler ridge along it. `ang` is an angle, or a current `(x, y) => angle` that it follows as it goes.
- **`lay(g, x, y, w, h, o)`** lays rows of dashes over a box on a jittered grid, with `step`, `len`, `width`, `ang`, and `colour(x, y, r)` or `cols`. A dash whose colour comes back empty is left out, so one current and one colour rule can paint a whole sky.
- **What stands still is painted once.** **`texture(make, size, o)`** gives a texture that tiles, for `createPattern`, so a wall or the ground is filled each frame for nothing. **`rings(g, x, y, r, o)`** paints rings round a point, coloured by how far out they are, and **`halo(make, r, cols, o)`** puts them on a canvas of their own, for a star or a lamp that is set down turning.
- **`sprite(make, layer, o)`** paints a PixelKit layer over in dashes of its own colours, running along the edges between them. Its dark outline is set back over them in the ink. Every sprite of a pixel game can be painted this way once and kept.
- **`line(g, points, width)`** draws in the ink, and **`Starry.C`** names the painting's colours.

The worked example is the Starry Night version of Last Rocket (`~/Source/pixel-games/last-rocket/starry`), which draws 1280 x 720 at 60 frames a second in Chrome.

### gl.js: shaders in a 2D-canvas film
**`Gl.create(env, w, h)`** makes a WebGL2 canvas for full-screen fragment shaders: skies, water, tunnels and post passes that a 2D canvas can't draw. **`program(source)`** compiles a shader that starts with **`Gl.LIB`** (the uniforms `res` and `t`, the output `o`, noise, fbm, a cosine palette, hue rotation and sRGB conversions). **`draw(program, uniforms)`** renders it and returns the canvas to `drawImage` into the film. A uniform given a canvas binds it as a texture. Films that use it render with `shoot.js`.

### title.js: the opening credit
**`Title.draw(ctx, t, { title, artist, handle, model }, { width, height })`** draws a film's opening credit on its finished frame, after any paint or post pass. The song's title and artist are written on from the left in small, thin, clean type, the maker's handle and the model's name sit in smaller print in the opposite corner, and all of it has gone by `end` (9 s). It scales with the canvas it draws on, and picks a face with a real thin weight under both `pix` and `shoot.js`. Keep the credit in a small `song.json` text global. `o` also takes `start`, `write`, `fade`, `color`, `accent`, `credit`, `size`, `margin`, `bottom`, `side` and `shadow`.

### restyle.js: one scene in many styles
For films that cut one subject through many media, like a ukiyo-e print, a risograph, stained glass or a VHS tape. The film draws each frame flat in plain colours, and a style renders it in its medium. Needs `gl.js`, so these films render with `shoot.js`. Load `restyle.js`, then the families in `js/restyle/` the film uses.
- **`Restyle.create(env)`** makes the renderer. **`frame(g, t, name, scene, set)`** calls `scene(f, m)` to draw the flat frame into `f` and the masks into `m`, then draws it in the style `name`. `m.subject` is the figure and anything that should stay crisp, `m.heat` is what's warm and `m.light` is what gives light. Only their alpha counts.
- **`set`** describes the scene for every part of a style: `horizon`, `floor`, `sun` (`[x, y, r]`), `focus`, `title`, `caption`, `date` and `seed`. `set[name]` overrides options for one style only.
- A style has up to four parts, and a film uses as many as it likes:
  - **post**, a shader over the flat frame for the medium's surface. It starts with `Gl.LIB` and **`Restyle.LIB`**, which has the frame and masks by pixel (`S`, `subject`, `warm`, `glowing`), `edges`, `grad`, `blur`, `inside` (depth into a flat patch), `paper`, `halftone`, `lineScreen`, `cells` (Voronoi), `nearest` (the style's palette), `bayer`, `grain` and `vignette`.
  - **paint**, from **`paint(name)`**, fills and outlines figure parts for modules that hand each part to a paint, as Folk does. **`mask`** is the paint for the masks.
  - **backdrop**, from **`backdrop(name, f, t, set, m)`**, draws the style's own world flat under the subject, like a great wave, a brick floor or a cave wall.
  - **box**, **under** and **dress** place the finished frame and draw round and over it, like a newspaper's columns, a window's chrome or an embroidery hoop. `frame: false` in a style's options leaves them off and fills the screen with the picture, for any style: no gilt frame, lettered band, letterbox, paper border or poster type.
- **`places(name, set)`** gives where things are in a style's own backdrop, in px, for a film to set its figures there. The `pastoral` scene gives `path`, the way up from the shore to the fortress gate, `water`, a mask of its river, `depth(x, y)`, how many centimetres its risen river stands over the ground at a place, `upstream(x, y)`, the way up its open water from a place toward its far water under the horizon, `flow(x, y)`, how far down the river's flow a place lies, `past()`, the flow by which a wave has left the river in the frame, and `pace(y)`, the px a unit of flow covers at a height in the frame. Its options `drift` and `wind` move its clouds across the sky and the river, and stir its leaves, and `rise` lifts its river by that many centimetres, over its sandbars, its beach and its low banks, cutting what stands in the water at the waterline and mirroring what is left. `storm` and `rain`, each from 0 to 1, bring an overcast over the sky and the river, and break the river's mirror and lose the far shore in a haze. `waves` are flood waves coming down the river, each `[reach, cm, seed, lift]`: a roll of water whose front has come that far down the river's flow, with a crest that many centimetres high, which leaves the river `lift` centimetres higher behind it (`cm` unless given). A front follows the river: it runs quickest down the middle of a channel, drags along the banks, bends round the sandbars and crosses low ground late. A small wave is a swell and a big one breaks in foam. A film moves each wave's reach from 0 to `past()` and then adds its lift to `rise`. Its option `scene: 'desert'` paints the style's desert in place of its river: a far blue range, mesas and buttes of red sandstone, saguaros, sagebrush and rock, and a wagon trail that passes under `focus`, where the figure rides, and runs on to a gap between two buttes. `seed`, `mirror`, `drift` and `wind` work as for the river. With `rim: true` it paints the desert's cliff instead: a mesa seen from beside it, its whole bedded face in the frame from the ledge at its brink down to the fallen rock at its foot, and beyond it a canyon with a river far below, its far wall and buttes. Figures on the mesa's top are all one size. `view: [zoom, x, y]` looks closer at either scene about a place in it, in px at 1080p, and paints it at that size, so a close shot is as sharp as a wide one. `front: true` leaves all that is nearer than the rider off the backdrop, for `front(f, m)` to lay over what the film has drawn, so a rider passes behind the brush and rock in the foreground. `outcrop: [x, width, height]`, in px at 1080p, does the same and stands a butte there too, beside the trail. There its places are `path`, the trail from the horizon to the foot of the frame or along the mesa's top to its brink, `ledge`, where a post would stand on the cliff's ledge, `horizon`, `scale(y)`, the px to a centimetre for a thing standing at a height in the frame, `front(f, m)`, and `outcrop`, the px of the butte's `left`, `right`, `top` and `foot`. The `bismuth` scene, a hill village grown as hopper crystals, gives `square`, a clear spot beside its well, `doors`, the ground at each house's door, and `unit`, its lattice's spacing. Its options `shimmer` and `smoke` set how far its colours drift and how thick its chimney smoke is, and `sweep` adds a band of light that crosses the metal, which is off unless given. Its motion repeats every 30 seconds. Its option `hour`, from 0 to 24, sets the time of day, which a film can change from frame to frame. The sun, a glowing crystal, crosses the sky from left to right between 6 and 18 and the moon through the night, the faces turned to it are lit and throw shadows as dark as `shadows`, the sky takes the hour's colours, and the windows and lamps light at dusk. A film can build a bismuth scene of its own in place of the village, with `scene: { key, unit, at, heights, weight, build(kit), live(kit, t) }`, where `unit` is the lattice's spacing and `at` its origin, both in px at 1080p. `build` makes what stays still, once, and `live` what moves, every frame, drawn over the rest, so nothing still may stand in front of it. The kit gives `box` for a crystal with its faces sunk in steps, and `lamp`, `house`, `oak`, `pine`, `table`, `stool` and `person`, a figure of crystals that stands or sits on a seat of a given height. Each hand goes to a pose, `down`, `table`, `plate`, `mouth` or `up`, or part of the way between two with `{ from, to, u }`, and the arm follows it along the lattice. A hand can hold a `spoon` or a `cup`, and `mouth` and `blink` open the mouth and shut the eyes. `light` puts a lamp's light on what is near it, `smoke` starts smoke or steam, and `lit` sets how far lamps and windows are lit whatever the hour.
- **`Restyle.cuts(names, { start, end, first, last, snap, offset })`** times a montage that speeds up. The first style holds `first` seconds and each after it a little less, down to `last`, with every cut snapped to `snap` so the cuts land on the beat. **`Restyle.at(cuts, t)`** gives the style showing at `t`.
- The `anime` family gives any flat scene the looks of `anime.js`, which must be loaded first: `animetv`, `ova`, `animefilm`, `animedigital`, `feature`, `shadowless`, `genga` and `memory`. Their `film` option overrides the look's camera stage.
- **`Restyle.add(def)`** registers a style, and **`Restyle.names(family)`** lists them. The study in `~/Source/pixel-films/restyle-study` renders one seated figure in every style: `shoot.js study.json sheet --define STYLE=ukiyoe|riso`.

## Music

### synth.py
A `Song` is a fixed number of bars at a tempo. You place sounds on named buses at `song.at(bar, beat, step)`. Anything past the end wraps to the start, which keeps the loop seamless, reverb tails included.

- **Instruments:** kick, snare, clap, rim, hats, shaker, toms, cymbal; FM, sine and synth bass; FM electric piano; plucked strings and `strum`; synth pluck, pad, brass, lead, trumpet, whistle; bell, kalimba, glockenspiel, woodblock; NES pulse, triangle and noise.
- **A voice:** `voice(pitch, formants, dur)` says vowels that glide, such as "wow", from a pitch and the mouth's resonances through the sound.
- **A line said again:** `py/voicelike.py measure` follows a recorded voice through a line (its pitch, and how loud it is in each of 30 bands, every 5 ms, with any steady hum behind it taken off) and keeps that as a track. `say` has the synth speak the track, as a vocoder does: the tune, timing and words of the recording in the synth's own voice, with none of the recording's sound in it. A track has no sound in it, so it can be reworked before it is said: `voicelike.stretch(track, spans)` draws out or hurries stretches of it, and `voicelike.join(tracks, gap)` makes one line of several.
- **Sound effects:** whoosh, thump and breaking glass; `boom` (an explosion, by size), `flyby` (a jet going past, from one side to the other) and `alarm`; `plop` and `splash` for water; and beds that loop without a seam, `stream` (a river), `breeze` (wind in leaves), `birdsong` and `fire`. `balance` leans a stereo sound left or right.
- **Effects on whole buses:** filter sweeps, reverb (including a gated 80s room), ping-pong delay, chorus, tape wobble, sidechain `duck`, `crush`.
- **Finishing:** `master()` sets the average loudness and a peak ceiling, and `write()` saves a WAV. `encode()` makes FLAC (sample-exact loops) or AAC in `.mp4`, using afconvert or ffmpeg. `report()` prints the audio report.
- **Cues:** `load_cues('cues.json')` reads what `pix cues` wrote, so effects land on the film's moments.

### styles.py: genre starting points
```sh
py/styles.py --list
py/styles.py funk --chords "E7 E7 A7 E7 B7 A7 E7 B7" --bars 8 --melody auto --out funk.wav --report
```

| Style | What it plays |
|---|---|
| chiptune | Gentle NES-style voices |
| lofi | Electric piano, boom-bap and vinyl crackle |
| funk | Slap bass, clavinet and brass |
| surf | Tremolo-picked twang and spring reverb |
| ukulele | Strums, claps and whistle |
| synthpop | Four-on-the-floor, arpeggios and a lead |
| eighties | Sophisti-pop: electric piano, gated snare and strings |

In Python, `STYLES[name](song, chart, melody)` places a style's parts and returns stems to master. `chord('F#m7b5')` and `progression('Am:2 F C G', bars)` voice chords; `auto_melody(chart, seed)` writes a simple original tune from the chord tones.

### Choosing a soundtrack
```sh
py/styles.py funk --bars 8 --out funk.wav && py/styles.py lofi --bars 8 --out lofi.wav && py/styles.py surf --bars 8 --out surf.wav
node js/pix.js audition examples/skyline/film.json --tracks funk.wav lofi.wav surf.wav --encode aac
```

The audition page plays the film silently, with one card per track. Playing a card syncs the film to that track, so each option is heard against the same frames. Pass a `tracks.json` for names, descriptions and colours.

### acestep_score.py: realistic takes with ACE-Step 1.5
The synth is exact but sounds synthetic. [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) is an open music model (MIT) that runs locally on Apple Silicon through MLX. This script renders a few takes per style, has the model describe each one, keeps the take that best fits the brief, and fits it to the film's loop.

```sh
git clone https://github.com/ace-step/ACE-Step-1.5 ~/Source/ACE-Step-1.5
cd ~/Source/ACE-Step-1.5 && uv sync && uv run python -m acestep.model_downloader
uv run --project ~/Source/ACE-Step-1.5 python py/acestep_score.py film/options.json
node js/pix.js audition film/film.json --tracks film/options/tracks.json --encode aac
```

`options.json` sets the tempo, bars, key and a caption per style (see the script's header). What worked best is mode `text` with `think` on, a `negative` prompt against the sounds the model drifts to (flute, lo-fi, drum machines), and three takes per style. Captions that lead with the genre and name the instruments follow the brief best. Mode `cover` restyles a guide recording instead and keeps its timing exactly. Use `--describe take.wav` to hear what the model hears in any file.

### sampled.py: real instruments through a SoundFont
Parts written as notes are rendered with FluidSynth and placed on a `synth.Song` bus, with tails wrapped so the loop stays seamless. General MIDI programs and GS drum kits are available by name (`'nylon guitar'`, `'brush'`). It is useful for guides for `acestep_score.py` cover mode, or wherever exact timing matters more than realism.

```sh
brew install fluid-synth
curl -L -o soundfonts/GeneralUser-GS.sf2 https://raw.githubusercontent.com/mrbumpy409/GeneralUser-GS/main/GeneralUser-GS.sf2
```

### Setting a film to an existing song
A film can follow a real song instead of a score written for it. Map the song, cut it to the film's length where nobody will hear the join, split it into stems, and let each instrument move its own part of the picture.

```sh
uv run --no-project --python 3.11 --with demucs --with 'torch==2.7.1' --with 'torchaudio==2.7.1' --with soundfile --with 'numpy<2' \
  python -m demucs -n htdemucs_6s -d mps -o stems song.wav
uv run --with scipy --with numpy py/songmap.py song.wav --bpm 108 --fit stems/htdemucs_6s/song/drums.wav --out songmap.json --report
uv run --with librosa --with soundfile py/songjumps.py song.wav stems/htdemucs_6s/song --songmap songmap.json --bars 66
uv run --with scipy --with numpy py/songcut.py song.wav stems/htdemucs_6s/song --bpm 108.329 --offset 2.0273 --chunks 0-38 110-138 --out edit
uv run --with scipy --with numpy py/band.py edit/stems band.json --bpm 108.329 --bars 66
uv run --with librosa --with soundfile py/mouth.py edit/stems/vocals.wav mouth.json
uv run --with sentence-transformers py/lyricmatch.py lyrics.json --songmap songmap.json --bars 17 --idea "waiting=I have waited a long time for you"
```

`songmap.py --fit` lays the beat grid through the drum stem, good to a few milliseconds, and says how far the beats miss it. Without it the first downbeat can come out a beat late. `--levels` prints each bar's lows, mids and highs, and the lows and highs by sixteenth, for seeing where a kick drops out or a fill starts. `--builds stems/htdemucs_6s/song` lists where the song tightens and lets go: the bass leaving and coming back, the drums hitting twice as often, a hush, and the drop after it, each with its time.

`js/song.js` reads `songmap.json` and `band.json` in the film.

`songjumps.py` scores every possible cut by how alike the bars on either side sound. Songs repeat themselves, so the best cut usually jumps from one pass of a passage to a later pass of the same one, and scores above 0.95 are inaudible. Cutting on phrase lines between different sections is what sounds clipped. To trim a finished film a few bars at a time, `--skips 2,4,8 --min 0.9` lists every short cut that scores that well. `band.json` and `mouth.json` go to the film as text globals. `band.py --fold` prints which 32nds of the bar each part's hits fall on, and with `--mix song.wav` the whole mix's lows and highs too, for placing action on a kick or a clap the onset lists missed. `lyricmatch.py` finds the passage whose words fit the film's idea. It scores each sung line of a Whisper transcription (`--transcribe` writes one from the vocal stem) against the idea put in your own words, lists the best windows of `--bars` bars, and with `--gist` names what each line is about. It prints times, bars and scores, never a lyric. The Claude Code skill in `.claude/skills/music-video` walks through the whole process.

### audioreport.py
```sh
py/audioreport.py score.wav --bpm 120 --bars 20
py/audioreport.py score.flac --sections intro=0:4,drop=20:30 --json
```

It reports integrated loudness (BS.1770 with gating), true peak, clipping, DC offset and stereo width. It also gives each section's level and tonal balance (sub, low, mid, high, air), lists silences, and runs a click check across the loop point, with warnings for anything out of range. Use it when nobody can listen yet.

### dialogue.py: spoken lines and subtitles
```sh
py/dialogue.py check lines.json --bed score.wav                    # which lines would be hard to hear as they are
py/dialogue.py mix lines.json --bed score.wav --bed fx.wav --out mix.wav
py/dialogue.py srt lines.json --out film.srt
```

For a film where people talk. `lines.json` lists each recording with when it starts and what is said:

```json
[{ "file": "voices/anna-1.wav", "at": 2.4, "text": "It was here a minute ago." },
 { "file": "voices/ben-1.wav", "at": 5.1, "text": "Then look again.", "who": "Ben", "as": "radio" }]
```

- **`mix`** brings every line to one loudness, measured only where words are heard and only while someone speaks. It lifts the clear part of a dull recording, brings up words that trail off, and turns the beds down under each line and back up after it. `--under` sets how far below the voice they go (15.5 dB) and `--lufs` how loud the speech ends up (-16). `"as": "radio"` or `"speaker"` has a voice come over one, and `gain` and `pan` place it.
- **`check`** measures the lines over the beds untouched. Both print how far each line stands above everything else, name the ones that are **hard to hear** and exit non-zero if there are any, for when nobody can listen yet.
- **`srt`** times each subtitle to where the voice starts and stops in its recording, not to the file's length. It leaves it up long enough to read, breaks long ones where the sense allows, and names any that go by too fast. `"name"` puts the speaker's name first, for someone out of sight.

### Sound effects in the public domain
Recordings beat the synth for anything that strikes something, such as a footstep, a landing or a blow. These packs are public domain (Creative Commons Zero), so they can go into a film or a published game with no credit owed. Each licence below was read from the pack's own page on 2026-10-03, or on 2026-11-04 for the firearm, medieval, cannon and RTS packs.

| Pack | What is in it |
|---|---|
| [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds) | 130: footsteps on carpet, concrete, grass, snow and wood, and impacts on metal, plate, glass, wood and tin, soft impacts and punches |
| [Kenney RPG Audio](https://kenney.nl/assets/rpg-audio) | 50: footsteps, weapons and other foley |
| [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds) and [UI Audio](https://kenney.nl/assets/ui-audio) | 100 and 50: clicks, buttons and switches |
| [Kenney Digital Audio](https://kenney.nl/assets/digital-audio) and [Sci-fi Sounds](https://kenney.nl/assets/sci-fi-sounds) | 60 and 70: lasers, engines and space |
| [Kenney Casino Audio](https://kenney.nl/assets/casino-audio) | 50: cards, dice and chips |
| [Kenney Music Jingles](https://kenney.nl/assets/music-jingles) | 85 short jingles |
| [Kenney Voiceover Pack](https://kenney.nl/assets/voiceover-pack) and [Fighter](https://kenney.nl/assets/voiceover-pack-fighter) | 90 and 45 spoken lines |
| [512 Sound Effects (8-bit style)](https://opengameart.org/content/512-sound-effects-8-bit-style) | retro game sounds of every kind |
| [100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx) and [#2](https://opengameart.org/content/100-cc0-sfx-2) | 200 assorted recordings |
| [75 CC0 breaking / falling / hit sfx](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) | things breaking, falling and being hit |
| [37 hits/punches](https://opengameart.org/content/37-hitspunches) | blows |
| [Swishes Sound Pack](https://opengameart.org/content/swishes-sound-pack) | 13 short swishes of air, for a leap, a swing or a throw |
| [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) | water and splashes |
| [25 CC0 bang / firework SFX](https://opengameart.org/content/25-cc0-bang-firework-sfx) | bangs and fireworks |
| [The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library) | 20 real firearms at near and mid distance, single shots and bursts: AK-47, AR-15, PPSh, Springfield 1917, shotguns and more (194 MB) |
| [Medieval sound effects, weapon impacts](https://opengameart.org/node/146863) and [weapon textures](https://opengameart.org/content/medieval-sound-effects-weapon-textures) | blades, hafts and maces striking each other, and bows, longbows and crossbows drawn and shot, swords drawn and swung |
| [Cannon fire](https://opengameart.org/content/cannon-fire) and [Cannon hit wall](https://opengameart.org/content/cannon-hit-wall) | one heavy cannon shot, and a ball striking a wall |
| [Sci-Fi RTS War Unit Sounds](https://opengameart.org/content/sci-fi-rts-war-unit-sounds) | artillery, a destroyer, a helicopter and factories for a strategy game (CC0 since 2024-08-28) |
| [80 CC0 creature SFX](https://opengameart.org/content/80-cc0-creature-sfx) | creatures |
| [50 CC0 retro / synth SFX](https://opengameart.org/content/50-cc0-retro-synth-sfx) | synth blips and sweeps |
| [50 RPG sound effects](https://opengameart.org/content/50-rpg-sound-effects) | assorted sounds for a role-playing game |
| [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) | footsteps on five surfaces |
| [Rain (loopable)](https://opengameart.org/content/rain-loopable) | four rain loops of 25 to 45 s |
| [AMB Rain Loop 2](https://opengameart.org/content/amb-rain-loop-2), [rain and thunders](https://opengameart.org/content/rain-and-thunders), [Storm & Siren](https://opengameart.org/content/storm-siren) | rain and storm ambiences |
| [CC0 Sounds Library](https://opengameart.org/content/cc0-sounds-library) | a collection that gathers more CC0 packs |

- **Check each file where a site mixes licences.** OpenGameArt and Freesound hold public-domain sounds beside ones that need credit, and the licence is per file. Two that look alike but need credit (CC-BY 3.0) are OpenGameArt's "Footsteps on different surfaces" and "Rain and Thunder Loop".
- **Keep the pack's licence file beside the sounds you take**, so where they came from stays on record.
- **For a game page, convert to mono WAV**, which every browser's Web Audio decodes: `ffmpeg -i step.ogg -ac 1 -ar 44100 step.wav`.

## Pictures

### photo2pixel.py
```sh
py/photo2pixel.py photo.jpg sprite.png --width 48 --crop 400,120,600,600 --colors 12 \
    --background "#ffffff" --outline "#140d0b" --preview 8
```

### portrait.py
```sh
py/portrait.py face.jpg face.png --crop 150,40,380,440 --width 44 --tones 5 --preview 8
py/portrait.py face.jpg face.png --crop ... --width 44 --regions regions.png --rim "#ffd9a0" --background "#ffffff"
```

Skin is detected and gets its own ramp, so a face never picks up background colours. Dark edges from the full-size photo become feature lines in a deep shade of the skin: eyes, brows, mouth and jaw. For full control, paint a regions PNG with one flat colour per area (skin, hair, shirt), and each area gets its own ramp.

### palette.py
```sh
py/palette.py from-site https://example.com --top 16 --format js     # a brand's colours, by use
py/palette.py from-image photo.jpg --colors 12 --swatch swatch.png
py/palette.py ramp "#ff6600" --steps 7 --format sprites              # hue-shifted shading ramp
py/palette.py contrast "#fff3eb" "#ff6600"                           # WCAG ratio
```

### pix svg
```sh
node js/pix.js svg logo.svg --height 18 --outline "#140d0b" --out logo.png
node js/pix.js svg logo.svg --height 12 --color "#ff6600" --out logo.sprites --name wordmark
```

It draws `<path>` elements only, and ignores transforms.

### spritekit.py
```sh
py/spritekit.py check hero.sprites                      # row widths, unknown keys, sizes
py/spritekit.py sheet hero.sprites sheet.png --zoom 8   # labelled preview
py/spritekit.py anim hero.sprites run.gif --frames run1,run2 --fps 8
py/spritekit.py onion hero.sprites onion.png --frames stand,run1,run2
py/spritekit.py recolor hero.sprites --map "O=#3366ff,o=#2244aa" --out blue.sprites
py/spritekit.py flip hero.sprites --sprites run1,run2 --suffix _left --out hero.sprites
py/spritekit.py outline hero.sprites --color "#140d0b" --out hero.sprites
py/spritekit.py shade hero.sprites --light up-left --skip K --out shaded.sprites
py/spritekit.py import walk.png --name walk --palette hero.sprites --zoom 4
py/spritekit.py export hero.sprites out/ --zoom 4
```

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

## Output

| Command | Makes |
|---|---|
| `pix sheet` | A labelled contact sheet of chosen moments |
| `pix frames` + `py/frames2gif.py` | A PNG sequence and a looping GIF |
| `pix video film.json --scale 4 --loops 2` | An MP4 at whole-pixel scale with the soundtrack, through ffmpeg |
| `player/build.py film.json` | The player page; `--artifact` for a Claude artifact |
| `pix check page.html --phone` | A pass/fail report, desktop screenshots, and phone shots with `--phone` |
| `js/shoot.js film.json video --fps 60` | The same for three.js and WebGL films, which `pix` can't draw, rendered in 30 s chunks two at a time, and on other Macs at once with `--hosts macmini-m5-pro:4,macbook-air-m3:2`, ending with the time it took and how many frames each drew: also `sheet`, `still`, `crops` (one region of each frame at full size), `check` (every frame drawn small, listing any that throw), `pops` (every frame that jumps beside its neighbours, away from the cuts), `moves` (wrists bent too far and sudden changes of a figure's speed, read from the film's `probe(t)`) and `probe`. `crops --at 45.5b:0.5:0.4:600` gives each time a region of its own, and `--jobs 3` shares a sheet, crops, a check or a scan between that many Chromes, and `--hosts` between other Macs as well. Sheets and crops label each frame, unless given `--label off`. Sheets, stills, crops and checks use the lighter `chrome-headless-shell` when puppeteer has one installed, and `CHROME` set to a browser's path uses that for everything. Times can be in bars, as `45.5b`. `--reuse film-v3.mp4 --only 147b-151b` renders only the chunks that touch the changed times and copies the rest from the earlier render |
| `py/filmcheck.py film.json film-v1.mp4` | A pass/fail report on a finished video: missing frames, sound against the song in ms, and any black, still or silent stretches. `--hits 16,48` says how far from those bars the picture changes |
| `py/pacing.py film.json film-v2.mp4 --against film-v1.mp4` | The bars where little moves and few new pictures land, by time, beside an earlier draft. `--all` lists every bar |
| `py/slides.py film-v2.mp4` | The stretches where the picture slides one way for a second and a half or more, by time, with the speed and the flicker |
| `py/framediff.py before.png after.png --cells 4x4` | Which frames of two sheets differ, by how many pixels and how much |

`pix check` reports whether the film started, blank frames, the loop seam, the time per frame, the audio length against the loop, and page errors. It exits non-zero on problems.

## Keeping sound and picture in sync

1. Mark moments in the film with `T.cue('bonk', T.at(5, 2))` on the same timeline that drives the animation.
2. `node js/pix.js cues film.json --out cues.json`. `pix dev --score` does this for you.
3. In the score, place effects at `c['t']` for each cue from `load_cues('cues.json')`.

## Publishing as a Claude artifact

`player/build.py film.json --artifact` writes the page body without the `<html>` wrapper, which is what artifacts expect. Everything is inlined, and artifact pages load nothing from other hosts, so it works as it is.

- **Audio inside the page:** `"embed": true` puts it in base64.
- **Audio as a separate file:** `"embed": false` publishes it next to the page. Artifacts serve `.mp3`, `.wav`, `.ogg`, `.mp4` and `.webm` (not `.flac` or `.m4a`), so use `encode(wav, 'aac')`.
- **Audition pages:** `pix audition --artifact --encode aac` produces a page plus `.mp4` files to publish alongside it.

## CI

`.github/workflows/ci.yml` runs on every push, on Ubuntu:

1. Syntax checks, sprite checks, `movecheck` over every movement module, a frame of each movement study, and a pose guide.
2. It renders a style, runs the audio report, mixes and subtitles two spoken lines, and scores, builds and page-checks both examples.
3. It exports a video and scaffolds a fresh film.

The previews it renders are uploaded as a build artifact.

## Tips

- **Pick a native size and stay with it.** 480x270 and 320x180 scale by whole pixels to 1080p. The player and `pix video` use whole-pixel scaling.
- **Make the film and the music the same length.** Loop length is bars × 4 × 60 / BPM, so 20 bars at 120 BPM is 40 s.
- **Build static layers once in `create`** (skies, strips, sprites) and only draw what moves in `draw`.
- **Keep your own copy of what a hot loop takes from `Math`.** `pix` runs a film in a vm, where each lookup of the global `Math` costs about 120 ns, which took 30 million calls of `Math.sin` from 1.5 s to 5 s. Write `const { sin, floor } = Math;` at the top of the script.
- **Keep deliberate discontinuities out of sight.** A seed that re-rolls or a scroll that doesn't wrap should happen behind a cut, an iris or a flash, or be chosen so that it wraps exactly at the loop.
