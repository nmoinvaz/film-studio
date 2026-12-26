---
name: music-video
description: Set a film made with this toolkit to an existing song, and export it. Use when making or revising a music video from a song file, syncing scenery or gestures to a song's instruments, cutting a song to the film's length, lip-syncing a character to vocals, posing drawn characters' arms and hands, or exporting the MP4 with its soundtrack.
---

# Music video

A film is `Film.create(env)` returning `draw(ctx, t)`, a pure function of time, set up by `film.json` and rendered
with `js/pix.js`. This skill sets one to a real song. The worked example is `~/Source/pixel-films/klimt-garden`
(The Gold Gondola, set to Intraspettro's Les Hommes). Read its `film.js` for how the pieces fit together.

All commands run from `~/Source/film-studio`, with paths to the film's own folder.

## 1. Map the song

```sh
ffmpeg -i song.mp3 -ar 44100 -c:a pcm_s16le film/song/song.wav
uv run --with librosa --with soundfile python -c "import librosa; y, sr = librosa.load('film/song/song.wav'); print(librosa.beat.beat_track(y=y, sr=sr)[0])"
uv run --no-project --python 3.11 --with demucs --with 'torch==2.7.1' --with 'torchaudio==2.7.1' --with soundfile --with 'numpy<2' \
  python -m demucs -n htdemucs_6s -d mps -o film/song/stems film/song/song.wav
uv run --with scipy --with numpy py/songmap.py film/song/song.wav --bpm <that tempo> --fit film/song/stems/htdemucs_6s/song/drums.wav --out film/song/songmap.json --report
```

- Check that the beat grid holds. Compare the drum stem's strongest hit near a few downbeats (early, middle, late)
  with `offset + k * bar`. Within 20 ms everywhere means the song is on a steady grid and can be cut by bars.
- Keep Demucs on the pinned torch above. The ACE-Step project's torch can't run it on the GPU, and the CPU was only half
  done after 13 minutes.
- Before planning a scene, list the song's builds and drops with `songmap.py ... --builds film/song/stems/htdemucs/song`,
  and write each one's time beside the scene that covers it. Give every build one picture that tightens as the hits come
  faster (a coaster on its chain, a panel cracking once for each snare), hold still in the hush, and let the biggest
  change of the scene land on the drop. A gag placed there by bar count, however absurd, was "boring" to the user, who
  heard the song "speeding up and about to drop" over a picture that ignored it.
- When the bass drops out, take something away from the picture too, such as its colour, and give it back with the bass.
- `songmap.py --fit` fits the grid to the drum stem's attacks and prints the median miss. A few milliseconds means the
  bar grid can be trusted from start to end. Always use it: without the fit, "Mine Tonight" got its first downbeat a
  whole beat late. `--levels` shows where a kick drops out or a fill starts, bar by bar.
- A live band drifts. Barry White's band ran from 129 to 132 BPM, so no single grid held. Track every beat (librosa
  on the drums plus bass) into a tempo map (`song/tempo.json`), and drive the film from bars through `barAt(t)` and
  `timeAt(b)`. A streaming "Edit" that sits on a dead-steady tempo has usually been time-stretched onto a grid, and
  the user heard it as broken, so use the full original.
- Past the last tracked beat, extrapolate with the last beat's length. A bar-to-time helper that stops there returns
  NaN for the fade-out and renders blank frames.
- For lyrics, transcribe the vocal stem with `mlx_whisper` (`mlx-community/whisper-large-v3-turbo`, word
  timestamps). If it returns only "Thank you.", the vocal has no words, so lip-sync to the sound instead (section 4).
- When the user asks for the part of the song whose words fit the film's idea, find it with `py/lyricmatch.py`.
  `--transcribe` writes the lyrics to a file, `--idea` scores every sung line against the idea in your own words,
  `--gist` names what each line is about, and `--bars` lists the best windows of that length. It prints times, bars and
  scores, never the words, so no lyric reaches the reply. For the Good Log film it picked the verse about a long wait
  that ends on being seen looking, and the story's turns were then placed on those lines.
- Cut a short clip to whole bars and say so. A "30 second clip" became 19 bars, 33.4 s, so the first and last sung
  lines both finish.
- For a song in another language, cut the vocal stem into its sung passages. Transcribe each one with a `language`
  hint for every likely language, and keep the reading whose words make sense. Whisper's translate task invents
  text on chants, so translate from the transcription yourself, and tell the user how sure you are of each line.
- Words shown on screen must say what the lyric says. When the story adds a line the song doesn't have, write it in
  the same language with its own translation beneath it. Never present added words as a translation of the lyric.

## 2. Cut the song to the film's length

```sh
uv run --with librosa --with soundfile py/songjumps.py film/song/song.wav film/song/stems/htdemucs_6s/song --songmap film/song/songmap.json --bars 66
uv run --with scipy --with numpy py/songcut.py film/song/song.wav film/song/stems/htdemucs_6s/song --bpm 108.329 --offset 2.0273 --chunks 0-38 110-138 --out film/song/edit
```

- Never cut on phrase lines between different sections. It sounds clipped even when every cut lands on a
  downbeat. `songjumps.py` scores every jump by how alike the bars either side sound. Prefer one cut scoring
  0.95 or more over several weaker ones. Songs repeat, so the best cut usually jumps from one pass of a passage to
  a later pass of the same one.
- `songcut.py` cuts the song and every stem the same way, aligns each join to the sample, and starts the edit on
  a downbeat, so film time 0 is bar 0.
- Check a join by comparing the audio after it with what the uncut song plays at that point. A correlation of
  0.95 or more, with the same level, is inaudible.
- Check each join on the vocal stem too. A join that matched the mix at 0.98 still cut a sung line in two, and the user
  heard it as a skip. Put the join in a gap in both vocals. `--chunks 28-71.5 111.5-148` moves it by half a bar.
- If the user wants something the best cut drops, like a breakdown, show them the trade-off with its score.
- Put a cut where the picture changes anyway, like a bridge or a new scene.

### Shortening a finished film

- When the user finds scenes too long, list every short seamless cut with `py/songjumps.py ... --skips 2,4,8 --min 0.9`,
  keep the ones that fall on a shot change and drop nothing the story needs, and let the user pick from them with the
  seconds each saves. In an EDM song most good cuts sit in the intro and the last minutes, since the drops vary.
- Cut the audio with `songcut.py` and leave the scenes alone: keep every time in the film in the full song's bars,
  and map the edit's clock onto it (a `CUTS` list of bar spans and a `songT(te)` that skips them, as in the Focus
  film's launch2d.js). A `--define FULL=1` that empties the cuts keeps bar times like `147b` right for checks.

## 3. Sync the picture to the instruments

```sh
uv run --with scipy --with numpy py/band.py film/song/edit/stems film/song/band.json --bpm 108.329 --bars 66
ffmpeg -i film/song/edit/song.wav -c:a aac -b:a 256k film/song/song.mp4
```

- Give the film `band.json` as a text global (`"texts": { "BAND_JSON": "song/band.json" }`). Take `bpm` and `bars`
  from it, and set `"loop"` in `film.json` to exactly `bars * 240 / bpm`. Point `"audio"` at the AAC `.mp4`.
- Each part has `env` (0 to 99 at 30 fps), `onsets` (seconds) and `bars` (level per bar), for kick, hats, drums,
  bass, guitar, piano, other and vocals. Give each instrument its own kind of thing to move. Keep the strongest
  onsets, at least a set number of beats apart, so the picture isn't busy.
- Read both files through `js/song.js` rather than writing a clock and a hit counter again: `level`, `count`, `since`,
  `hit` and `strongest`. Cut the shots with `Timeline.reel`, and frame a drawn film with `js/camera2d.js`.
- To have scenery pass a mark exactly on a hit, place it at `mark + camX(t_hit) * parallax`.
- Keep something happening on the beat. Avoid long stretches of travel with nothing happening.
- Don't zoom or pulse the whole frame on the kick, and don't bend the big lines of the picture to the music. The
  user finds both hard on the eyes. Sync through small, natural things that each follow their own instrument:
  - the drawing's boil on the hi-hat onsets
  - wind in grass, crops and trees on the bass envelope
  - gusts of rain on the hats
  - a guiding light that flares with the vocal
  - lamps that breathe with the bass

  Let everything go still in the breakdowns.
- Land footsteps on the beat. Choose the walk's phase so a foot plants on each beat, and walk at one or two steps a
  beat. Any other rate drifts off the music. Background crowds can keep their own pace.
- Time an event from when its subject is actually in frame and the camera is holding, measured from the film.
  Don't estimate it from bar numbers. Give the film a `probe(t)` that returns the subject's screen box, speed and
  hip height, sample it with `node js/shoot.js film/film.json probe --step 0.05`, and place events only where the
  subject is fully in frame, at least a fifth of the frame tall, standing or running, with no cut for the whole
  event. A tracking camera moves fast while the subject holds still on screen, so find cuts by the box jumping.
- For a film whose story isn't in the song, start the song on a beat and round every chapter to whole beats, so each cut
  lands on one. Mix voices over it with `py/dialogue.py mix`, which says how far each line stands above the song.
- Snap event times to the nearest eighth note, and the staggered parts of one event to sixteenths.
- When `band.json`'s kick or clap onsets come out sparse, add `--fold 9-19 --mix film/song/edit/song.wav` to the
  `band.py` command. It prints which 32nds of the bar carry each part's hits over those bars. A club mix's claps sat
  on the off-beats after 1 and 3, and the action moved onto them where they came in.
- Open every film with its credit, drawn by `Title.draw` from `js/title.js` on the finished frame: the song's title and
  artist written on in thin type, and the maker's handle and the model's name in the opposite corner, all gone by
  about 9 s. Keep them in a small `song.json` text global (`title`, `artist`, `handle`, `model`). napi-rs canvas only
  loads the first weight of each macOS font collection, so off the browser it uses `"Hiragino Sans"`, which has real
  thin weights.

## Telling a story without words

- Stage each beat with one universal image that finishes on screen, so it reads at a glance:
  - a clock and a shouting boss for late
  - a box pushed into his arms for fired
  - a padlock snapping shut for evicted
  - a shutter slammed on a restaurant window for hungry
  - empty pockets turned out for broke

  A beat that hangs on a misunderstanding, like a man arrested in place of the thief who robbed him, reads as
  confusion.
- Finish actions. A character who runs for a bus is seen inside it. A lost bag stays lost for the rest of the film.
  Things attached to a character stay attached across a cut. Seaweed wrapped round him as he went under still
  trails from him when he bursts out of the water, and only then lets him go.
- Move between places through something in each scene, never by cutting away. Leave each scene through one thing
  in it (a mirror ball, a trumpet's bell, a statue's eye) and arrive through a different thing in the next (a
  speaker, a stage's backdrop, the sun), so every transition reads as travel.
- Close the plot holes the user will ask about before they ask. For example, how a man too broke for rent pays the
  fare home (his father sends it to his phone), or what a line of text means.
- Show a hard life as time passing, not one bad day. Use a time-lapse of days and nights, calendar pages, or a
  character wearing down, with hair and a beard growing out, patched clothes and a slump.
- Carry the emotion in close-ups at the turning points, with a face big in the frame. Save tears for where they're
  earned, like an embrace. Tears at a first sighting, or while looking at a star, are too much.
- Hold text fully on screen for two to three seconds, and longer for several lines. Finish writing it early in
  its shot, not as the shot ends.
- Use present-day details. People carry photos on their phones, not prints. Draw on the song's and the story's
  culture for motifs, like a kanga with a saying printed on it or money sent home by phone.
- Ask before showing meat or anything killed to eat. The user's families are vegan.
- Mix crowds. When people alternate by index, the slice that's on screen can come out all one group, so alternate
  them by their order along the street instead. Fading a background figure must lighten its clothes, not its skin.
- Theme the middle of a film rather than walking through life milestones. A wedding, a house, a baby and a child
  leaving read as predictable. The user preferred chapters of the ways two people show love, each in its own place
  and ending in its own dance: a serenade, a dance lesson, a kite, a photo booth, cooking, shared headphones, a heart
  in the sand, a planted tree, written words, a gift, an umbrella in the rain, time, a touch.
- When an instruction could mean "replace" or "come after", ask with options that show exactly what stays and what
  goes. "Transition from marriage, children, to love languages" meant cut them, and reading it as "after them" kept
  scenes the user wanted gone.
- Give the last minute events too. A long slow dance and a walk-off read as "nothing going on". A rewind closed the
  film well, the two of them growing young while every place they knew redrew behind them in reverse and the year
  counted back. So did a callback to the opening, the two of them jumping back into the canvas he drew her on.
- Show where each scene is by sketching its place faint behind the action, like the motion trails, and redraw the
  place behind continuous dancing rather than turning the page for every scene. Keep page turns for the big changes.
  Draw the props that name a place firm: a faint beach didn't read until waves, a striped umbrella and a sandcastle
  were added.
- The user loves dance scenes with many people. Fill crowds with different steps at once, each dancer one of the
  era's dances.
- Try a new story idea as one frame before building it. For the Good Log film's ending a grown tree, floating wood, a
  bird and a girl were each built as ten seconds of film and each was turned down. The user kept the first and
  simplest, a light and flowers, and asked for "a frame" themselves when the next idea came. Offer three to five ideas
  in a line each, render the one they pick as a still, and build it once that reads.
- Keep each alternative behind a `--define`, such as `ENDING=bird`, so going back to an earlier one is a flag and not a
  rewrite.
- Lengthen a film only for something the user has already picked. The Good Log went from 33 s to 40 s to "see more
  magic" and back to 33 s once the simple ending won.

## 4. Characters that act

These apply to canvas-drawn figures (`js/limbs.js`, `js/hands.js`). Pixel sprites use `spritekit.py` instead.

- **Arms:** solve arms with `reach` from `limbs.js`, which works in 3D. A solver that only works in the picture
  plane folds the elbow out sideways whenever a hand is near the body, which reads as crooked. Draw arms with
  `limbPath`, an upper arm and forearm joined by a rounded elbow, not one curve.
- **Holds and embraces:** for 3D figures (`body3d.js` in the Barry White film), give a hand in a hold a depth
  (`z`) and an elbow direction (`pole`), so the arm reaches in the round and the elbow swings out to the side. Even
  solved well, four interlocking arms read as a tangle at 1080p. Draw slow dances as an embrace instead, her hands on
  his shoulders and his on her back, with the far arms drawn first so they hide behind the bodies.
- **Carrying:** a carried figure lying flat across the arms looked stiff. Curl her into the carry, sitting up
  against him with her knees bent over his arm and her head tipped in. A carry reads best with the carrier facing us.
- **Draw order:** draw the body without arms, then the head and hair, then the arms. A hand raised to the mouth
  or hat then passes in front. Tilt heads about the base of the neck, not the eyes.
- **Props:** work out each hand's point after every arm is posed (`handAt`), and draw props there. Drawn at the
  target instead, props float when an arm is mid-blend or can't reach.
- **Tapping an app:** time it with `Phone.tap` from `js/phone.js` and draw it filling the frame. Draw the hand with
  `Phone.hand` in a close-up. `js/hands.js` is made for small figures, and blown up its thumb sat in the wrong place.
- **Rain and umbrellas:** use `js/rain.js` and `js/umbrella.js`, and give the rain the umbrella's `cover`, so she stays
  dry under it. White marks need widening to show on hatching, which `js/brush.js` does.
- **Phones and small held things:** a phone lies in the palm, over the curled fingers, with the fingertips over its
  far edge and the thumb along its near edge, tipped back toward the eyes. Drawn on top of a fist it reads like a
  lollipop, and drawn flat to the camera it reads as showing it to us. Things that stand behind a forearm in a tight
  close-up lose their feet and look as if they float ("the coffee is off the table"), so leave them out of that shot.
- **Animals in profile:** draw their heads in profile all through, ears included, one just ahead of the other and
  each with its own lit solid. Front-view ears set side by side on a profile head read as horns, and an ear without a
  solid gets painted over and looks cut off.
- **Food and drink:** aim what's held at the mouth with `bring` and `mouthOf`. Aiming the wrist lands food on
  the cheek. Open the receiver's mouth as it arrives.
- **Hands:** pick a hand pose for each action (`open` to dance or wave, `point`, `pinch` a grape or flower,
  `hold` a cup or book, `fist` on an oar, `relaxed` otherwise). Flip the hands on one side of the body.
- **Wrists:** scan the whole film for crooked wrists before every full render, rather than waiting for the user to
  find them. Have the film's `probe(t)` return each wrist's bend (`F.wristBends` in `js/figure2d.js`) and flag
  anything past about 50 degrees. Turn every hand placed by a point and an angle chosen by eye back within reach of
  its forearm (`F.settle`), and pose every contact through `js/grasp.js` and `js/typing.js`. In the Focus film the
  user asked "why so many crooked hands"; the scan found 326 frames, both of the user's timestamps among them, and
  after settling, the worst bend in the film was 49 degrees.
- **Moves:** blend between poses with eased windows, and move a hand between poses round the outside of its
  shoulder (`arcLerp`), never across the face. Chain dance moves so the arms don't drop between them.
- **Eyes:** ease the gaze to a new spot every few bars, and make glances eased windows. A gaze that switches
  every bar reads as rapid flicking. Look down, with the lids lowered, at a book or at busy hands.
  When the story is a glance, give the figure bigger eyes (Face2D's `prop.eye` at about 1.3) and show the glance in a
  close-up, the eyes going to the corner while the head stays on the work. In a wide shot a side glance doesn't read.
- **Lip-sync:** run `uv run --with librosa --with soundfile py/mouth.py film/song/edit/stems/vocals.wav film/song/mouth.json`
  and pass the result as a text global. Shape the mouth from `open`, `round` and `wide` at frame `(t + 1/30) * fps`.
- **Sitting:** pose every seated figure with `Seat.sit` or `Seat.floor` from `js/seat.js`. Take the seat's top,
  front edge and floor from the same object that draws the seat, and never guess a hip height. Guessed hips float
  above benches or sink into them and push the feet through the floor, and the user notices it in every film.
  For figures in profile, draw benches and chairs end-on. A long bench seen from the front means the people on
  it face the camera, so show a row of people on one from behind or from the front. Crop-check every seated pose.
- **Turning round:** draw every turn in the round, through three-quarter and front views, with the head leading the
  body a little, and turn toward the camera so the face comes round to us. A mirrored profile pops, a profile squeezed
  across reads as "a 2d object layer being rotated", and a turn through the back view read to the user as the wrong
  way. Spins in the Barry White film needed 3D mannequins (`body3d.js`); the chair swivel in the Focus film worked with
  a Face2D head and the body's sections and limbs projected from one yaw (`turning()` in its launch2d.js). Plan any
  turn when choosing the figure system, and show the user a short clip of it before the full render.
  The same holds for animals and anything that flies. A bird whose side view was narrowed and flipped as it wheeled
  was "that rotational/swivel problem" again. Build it in its own frame (forward, down, to its right) and project it
  by its heading, far wing first.
- **Kneeling, crouching, lying:** pose these with `Ground.kneel`, `Ground.crouch`, `Ground.lie` and `Ground.stand` from
  `js/ground.js`, and move between them with `Ground.blend`, which keeps every knee, foot and hand on the floor. A
  blend between two poses measured from different places made a figure pop as he lay down, and eyeballed kneels sank
  the feet into the floor. Crop-check the start, middle and end of every move to or from the floor.
- **Swinging an axe or a hammer:** swing every two-handed tool through `js/swing.js`, and stand the wood where
  `Swing.plan().target` says, about a metre ahead of him. A mark close to his feet leaves no room for the handle. His
  face is clear of his arms only at the top of a swing and just after a blow, so put a glance there, and stretch the
  hold at the top with the film's own clock (a film time to plan time map between the blows) to give it time to read.
- **Lit 2D figures:** dress and build a `Turn` figure through its `look` (`sleeves`, `plaid`, `suspenders`, `boots`,
  `gloves`, `beard`), `hat` and `body`, and pass `girdle: 1` whenever an arm reaches or lifts, so the shoulders ride
  with it. Look at a new figure at a row of yaws first, flat and lit, as `wardrobe.js` in the Good Log film does. Crop
  the shoulders and the neck at full size at the deepest bend and at the top of a reach. Over three
  rounds the user saw shoulders that "don't blend into his body", "a bump on his back" and "a hole in his neck", all in
  the bent-over frames of a chop.
- **Size:** size a creature or a prop from its real measurements, and check it beside the figure at film size. A
  songbird drawn 30 cm long was "huge" and at 15 cm still too big; 10 cm was right.
- **A new figure:** its costume and its movement can be built by two subagents at once while the set and the story
  are built here. Give each its own files, name the calls the other code will make, and set a render budget.
  When its work comes back, run the whole of `node js/movecheck.js`, not only the new module's cases. A limit added
  for the swing's `pop` was applied to every module and failed Grasp and Typing in CI after the push; a limit meant
  for one module goes in `LIMIT_IN`.
- **Flying into portals:** move every figure that flies into or out of a portal with `js/flight.js`. Give the
  tunnel one held flying pose at one held spot, and have every way in (`Flight.takeoff`) end there. Ride on into the
  heart (`Flight.away`) and dive the camera after him (`Flight.dive`), then start the next shot pulling back out of
  its portal (`Flight.emerge`). A figure shrunk into a portal's centre vanished there and reappeared at the tunnel's
  edge in the next shot, and a dive that eased in rushed through its last moments. Fly him like Superman
  (`Flight.REACH`): arms straight out at shoulder height and the head lifted above them. Arms overhead hid his face
  through several rounds of review, and the user wanted his head angled up even with his arms swept back.
- **Jumping:** move every jump through `js/jump.js`. Plan it with `Jump.plan` and take the place, size, facing and pose
  from `at(t)`: down into the knees with the arms back, a pop with the legs straight and the arms up, a tuck, the feet
  reaching down and the landing taken in the knees. A figure moved along an arc while standing reads as floating, and
  the user asked for the knees to bend before the pop. Sketch the motion with `keys()` as faint onion skins along the
  arc.
- **Dancing:** dance every move through `js/dance.js`. Pick one of its fifty moves with `Dance.pose(id, beats)`, or
  write a new one as keys of body elements in degrees with `Dance.move`, and draw it with `Dance.draw` so travel,
  facing and side bends land where they should. Partners come from `Dance.couple` with their holds, drawn body first
  and near arm after (`pass`). Pick the move's own view: kicks and walks read in profile, arms out to the side read
  from the front, and a forward knee bend is lost from the front. `docs/dance-moves.md` has every move count by count.
  Show the best moves big, danced by the leads, one signature move to each chapter, at an amplitude of about 1.2.
  Cool moves left to the crowd went unnoticed, and the user said every dance looked alike. Dance a profile move side
  by side, both facing the same way: a running man danced face to face didn't read as one. When the dances come from
  different decades, date the story so each move lands in its own era. Keep joined hands up through the whole of a
  spin, because hands dropping halfway read as her touching her face and the user counted one spin, not two. Dance
  on the spot inside a frame, like a canvas, by zeroing the move's travel.
- **Staging:** stage every action against a background that contrasts with it. Coffee poured in front of a brown
  door and shelf couldn't be seen through two rounds of notes, until the pour moved in front of cream tiles. Draw
  things on water back to front by depth. Clip figures just under the rim of whatever they sit
  in. Give standing things ground that contrasts with the sky behind, or they float.

## Drawn films

- `js/charcoal.js` draws like charcoal on toothy paper, with smudged tone, pressure strokes and an eraser for the
  highlights. The worked example is `~/Source/pixel-films/roots`. Hand-drawn films look right at 12 drawings a
  second. Quantize time with `Math.floor(t * 12) / 12` and render with `--fps 12`. A 4-minute film takes about
  10 minutes at 1080p.
- A canvas `filter` blur costs tens of milliseconds a shape in napi-rs. Blur only sheets drawn once, and feather
  soft edges drawn each frame.
- `Path2D.addPath` in napi-rs canvas joins the added path to the one before it with a line, which draws stray strokes
  under `pix`. Give a helper a path to append to instead.
- `t % n` is negative before time 0. Wrap it with `((t % n) + n) % n`, because a negative radius crashes
  `createRadialGradient` and stops the whole render.
- A figure solved only in the picture plane can't put a hand to its ear. Place the elbow by hand, in front of the
  chest and foreshortened.
- Add colour to a pencil or charcoal film as light accents on the charcoal colour layer, scene by scene, rather than
  restyling the whole film. The user dropped a full Schiele restyle after one draft. Make every light source glow a
  soft light yellow: lamps, hanging globes, the sun, the moon, a few city windows (light blue there) switching with
  the music. Have each glow flicker on as its scene draws in, then breathe with the bass. Use pastel washes for
  flowers, bunting and window panes, and the red pencil's own red for reds. Not everything takes colour: the user
  took it off a guitar, a photo booth's curtain and jars on a shelf.
- Keep colours light. The charcoal finish thins colour in the paper's tooth, so a deep wash looks grainy.
- The colour layer sits over everything, so a wash behind a figure tints it. Draw background washes before the
  figures and have each figure clear the colour layer under its solid shapes.
- Turn a page by curling it from a corner: the lifted part shows its back with the drawing faint through it, a
  highlight runs along the curl, and its shadow falls on the page beneath. A flap squashing up toward the binding
  read as distracting.
- Draw wind as a few long lines curling into swirls at their ends. Many short streaks read as clutter.
- `js/beads.js` strings each frame in glass seed beads, like Maasai beadwork. The worked example is
  `~/Source/pixel-films/roots-wormhole`. It needs `js/gl.js`, so render with `shoot.js`. Draw text and study labels
  after `frame()`, or the beads scramble them. Push in with `zoom` and `zc`, never by scaling the strung frame.
- `js/paint.js` paints a three.js render in oil, with brushstrokes anchored to surfaces over a Kuwahara underpainting.
  The worked example is `~/Source/pixel-films/focus`. A screen filter alone read as a glitchy smear, not paint, so
  keep the strokes. Give each object a stroke width (`userData.stroke`) and calm big backgrounds (`userData.calm`),
  or a wall of large angular strokes reads as shattered glass. Light the subject warm from the front. Painted
  objects lit from behind went muddy blue. Aim `focus` at the action, so it keeps its detail while the rest loosens.
  The user picked `oil` over `brushed` and `loose` for Focus.
- Paint whatever is added to an oil film as paint. A bird made of a few flat shapes read as a cut-out ("make the bird
  more oil painting-esque"). Lay it in as a stroke for every feather, in broken colour with a lighter stroke along
  each, shade the body, run a few dry flicks past the tips, and set its looseness to about 0.5 so the painter strokes
  it too.
- Move, turn or scale a drawn group in a lit 2D film with `Paint.group`, which takes the group's solids along, so a
  log that tumbles or a stump set far off is still lit as a solid.

## Three.js and WebGL films

`pix` draws with a 2D canvas and can't render WebGL. Films built on three.js or WebGL shaders render in headless
Chrome:

```sh
node js/shoot.js film/film.json sheet --times 12,30.5,61 --cols 3 --zoom 0.33 --out /tmp/sheet.png
node js/shoot.js film/film.json crops --times 45.5b,46b,46.5b --crop 760:380:420:320 --out /tmp/crops.png
node js/shoot.js film/film.json check
node js/shoot.js film/film.json video --size 960x540 --fps 30 --preset veryfast --out /tmp/preview.mp4
node js/shoot.js film/film.json video --fps 60 --preset slow --crf 20 --out film/dist/film.mp4
```

- Give times in bars with a `b` on the end (`45.5b`). `shoot.js` reads them from the song map among the film's
  texts, and sheets and crops label every frame with its time and bar. Converting bars to seconds by hand is slow
  and error-prone.
- Run `check` before every full render. It draws every frame without reading any back, about 15 seconds for a
  4-minute film, and lists each frame that throws with its time and bar. Two renders crashed partway through on a
  single bad frame (a negative radius, an empty portal), each costing most of a render.

- `video` renders in chunks by default. It cuts the film into 30 s pieces (`--chunk`) and renders two at once
  (`--jobs`), each in its own fresh Chrome, then joins them and adds the soundtrack in one pass. One long Chrome
  session slowed to about 3 frames a second and crashed partway through a 4-minute film. Chunks run at about 7
  frames a second each at 1080p30, and a chunk that fails is rendered again. `--single` renders in one session.
- Render on every Mac at once, with `--jobs 2 --hosts macmini-m5-pro:4,macbook-air-m3:2`: each host renders that many
  chunks at once and sends them back to join. Give the same to `sheet`, `crops`, `check`, `pops`, `moves` and `bodies`. A check of
  every drawing of a 2:46 film took 44 s that way, and one Mac took 140 s. The first render copies the toolkit and the film to the host, about 100 s;
  later ones copy only what changed. A host's frames match this Mac's as closely as two renders here match each other.
- Re-render a fix with `--reuse film-v8.mp4 --only 147b-151b`: only the chunks that touch those times are rendered
  and the rest are copied from the earlier video, about 3 minutes instead of 20. A change that shows in many shots
  (a colour, a prop on the set) or moves the film's timing still needs a full render.
- Render a film shorter than a minute or two with `--chunk 5`, from its first draft. `--reuse` copies whole chunks,
  and at the default 30 s a fix nearly anywhere touches most of a short film, so every draft renders in full. The
  user expected only the changed part to render and asked why it was slow.
- To change a finished film's length, keep the longer edit's `band.json`, trim the audio with ffmpeg and give the
  film its length in bars (`bars` in its `song.json`). Every earlier frame is then the same, and `--reuse` copies
  those chunks even though the film ends sooner.
- Never draw a tool, a ticket or a book over a rigged figure's picture near the hand. The user saw nippers and a comic laid
  over a fist as "not held in the hand properly". Build it as a solid, hold it with `Grip.pliers` or `Grip.card`, and let the
  depth of the scene put the fingers over it. Then go through the whole film for everything else that is held.
- Give every rigged figure a `Body` from `js/body.js`: its `fingers` and `look` in place of the rig's own, and `settle()` last
  in each pose. Then run `node js/shoot.js film/film.json bodies --jobs 2 --out bodies.png` before every full render. It needs
  nothing from the film. Its first run on Control, a finished film, found a dancer's head on backward, and
  fingers bent wrong in a third of the frames. Contact sheets had shown neither.
- Pose a figure from a recording with `body.steady(t, pose)` in place of `settle()`. Recordings of fast moves hold feet turned
  right round on the shin and jump between frames. Fourteen Carnegie Mellon clips of dance, breakdance and flips held 78 such
  jumps in 58 seconds, and steady left 15, none past 21 degrees.
- Hold a phone in a rigged figure's hand with `js/grip.js`, and run `node js/shoot.js film/film.json moves --jobs 3`
  before every full render. It lists wrists bent too far and places where the figure's speed jumps in one frame.
- Check both wrists, not only the one holding something. Sucked In scanned the phone hand alone, and the user found
  the free hand bent at 0:53. The scan of both flagged 2,434 of 10,776, and `Reach`'s `hand` left 81.
- Look for a flag or a clip's own travel switched on or faded over a few frames when a movement is jerky. That threw a
  figure 40 cm at each hop and a meter at each hurdle. Several jumps in a row are one movement: use `bound`.
- Stand a rigged figure with `js/plant.js`, never by placing ankles alone, and scan every planted foot against the real
  surface under it with rays cast down on the scene. The user saw feet tilted with the shins at a glance.
- Test a new recording's speed by gravity before using it. The hips of someone in the air fall at 9.8 m/s². Fitted over a
  backflip they fell at 45, and the clip turned out to be played at twice its speed. Every CMU BVH file says 120 frames a
  second, and some were captured at 60. `py/mocap.py` knows the ones found so far and takes a `rate`.
- When movement reads as a puppet on strings, look at the speed, the feet, the fingers and the poses' keys, in that order:
  a recording at the wrong speed, feet that slide or hover, a hand cast in one shape, and joints that all stop at each key.
  `js/flow.js` looks after the last three. Render body studies at 60 frames a second, or fast moves step.
- A check sees only the joints it measures. A flip's landing was labelled "nothing wrong" with its toes folded straight up,
  since nothing measured the toes, and the user saw it at once. Go through every landing frame by frame, cropped to the
  feet, and look at every chapter on contact sheets of 10 to 15 frames a second before saying a movement is right. That
  pass also found a boot showing through a trouser leg, spikes of cloth, a brow sunk in the skin during a blink, and a walk
  leaning backward, none of which any number had flagged.
- Check that a slowed or cropped recording's last pose can be held. A flip at 0.42 speed ended on the hop he caught himself
  with, which read as a lean no one could stand in. Compare the center of the body with the feet, then move `from` or the
  rate. Use another part of a take whose foot is read backward for seconds, since nothing can tell where that foot stood.
- A recording whose T-pose wasn't upright makes the figure lean. Take the lean out with `Mocap`'s `calm(name)`.
- Ring a fault in a picture with one thin line a little wider than the fault. Thick rings with a halo hid what was wrong.
- Check once that a rig's fingers bend toward the palm. A flipped sign bent every hand in a film backwards, and in small
  or loose hands it passed for a pose until the user saw a close-up.
- Check that no camera path runs through a building: a jump scan shows it as one frame of change in a moving shot.
- When a story turns on opening an app, show the finger press its icon in close-up, on the beat, right before the world
  changes. A tap three seconds early went unseen. Give each app's world some of its icon's color.
- Start each tap over his shoulder, so he is seen looking at the phone, then push in until it fills most of the frame's
  height. Dim the other icons, light and enlarge the one he wants before the finger arrives, land the fingertip on its
  lower edge and hold a beat before the dive. Keep icons he taps out from under the thumb of the hand holding the phone.
  With the taps shown in the wide shot, the user said it "gets lost in everything".
- Build a world after a known app from that app's own screen, its colors, type and layout. A room of big clocks didn't
  read as the phone's clock app; a black screen with its alarm list, white dial and orange timer ring did.
- Keep a flying figure's face to the lens and loose things out of the way between them. A tile over his head read as his
  head disappearing. Hang a shirt's hem across the lap when the thighs are raised, or it reads as a diaper.
- Bend a room, a street or a man into a phone, a drain or a portal with `js/warp.js`, and finish real-time 3D with
  `js/cinema.js` (light shafts, haze, bloom, motion blur). The worked example is `~/Source/pixel-films/sucked-in`. The
  user called its first study "awesome" and asked only for more of it.
- Give a rigged 3D figure a face that plays over time, a few named expressions keyed to the bars of each shot. One
  fixed scream through a whole study read as "the guy's mouth is stuck open lol".
- Hang a loose shirt's hem from the hips, not the thighs. Weighted to the thighs it rides up as he sits or runs, and
  the user saw it at once.
- Keep a lamp that casts shadows clear of anything that moves past it, or set its `shadow.camera.near` beyond them. Boxes
  sliding by a lamp cut its light off for a few frames at a time, which read as a flicker over the whole shot.
- Change a color in a world drawn through `js/warp.js` on the mesh's own `material`. It clones every material it is
  given, so the variable that made one no longer reaches the picture.
- Scan a film with rigged figures at 60 frames a second before the full render, `shoot.js bodies --fps 60`. It lists every
  joint that jumps in a single frame. A film whose contact sheets all looked right had a shin leaping 66 cm, hands
  spinning half a turn and fingers snapping open and shut in a third of its chapters.
- When a joint jumps, trace it stage by stage (the recording, the limits, the easing, the floor, the hold) and fix the
  stage that does it. Smoothing the result hides the cause and moves the hands off what they touch.
- Give a hand a target its arm can reach the way it faces. The fingers go on along the forearm, and the palm lies on a
  side of the body the elbow can get round to. A palm asked to face where no forearm rolls flips from frame to frame.
- Bring hands to a hug from outside, with the elbows wide, and lay them on the sides of the back. Aimed at the middle of
  the back from in front, the arms go through both bodies.
- Let a recording's empty hands decide the path of what they carry, then lay the hands on the thing. A thing hung on the
  hands shakes and tilts with them.
- Stand every figure on its shoes with `Flow.shod` before anything else is made for it. Everything after that measures from
  the floor, so a sole 2.6 cm down shows up as sunk feet, bent toes and hands off their mark.
- Fix the teeth to the skull. The user saw them slide back and forth as she talked, though every closed mouth looked right.
- Don't call a warning a false alarm without looking at that moment close up from three sides. A hip flagged while a man got
  up was waved through, and the user then saw his thigh inside his belly. Every joint was in its range, so check a squat,
  a fall, a tuck and a spin with `Solid.tangled()` as well.
- Look at a figure's build before its movement: standing with its legs straight, from the front, the side, three quarters
  and behind, then with one hip at a right angle. The user saw that a man had "no hips" after every joint had passed its
  check. `Clothes.hips` and `soft`'s `round` fix the usual faults, a flat seat and an open V at the crotch.
- When a body part is reshaped, check where it is fullest as well as how full it is, in one of the film's own shots from the
  side. The first seat was added level with the hip joint and the user saw it as "too high up and too round"; a seat is
  fullest well below the belt. Compare three sizes in that shot before choosing one.
- Look at clothes close up in the poses that fold a body most: a squat, a seat and a raised arm. The user saw a shirt's hem
  hang between the legs "like a diaper" that no joint check could find. Use `Clothes.fit` and `Clothes.soft`.
- Run a check in the order the film draws, both halves of a before and after too. A scan that posed only the After half was
  clean while the film had her hand on his thigh, because a plan read skin that the Before half had last moved. Compare one
  fresh page that starts at a moment with another that has drawn something else first.
- Judge two people who touch by eye from four sides, about 2.4 m away, as well as by how deep they overlap. A hug with no
  overlap had an arm over the wrong shoulder, and a high five with every joint in range had a collarbone folded into
  the jaw. When the eye finds what a measure missed, add that measure.
- After changing a shared solver, look again at every pose that leaned on it. Fixing the collarbone moved a hug that had
  already been checked.
- Keep one film that holds every test. A second film with only the new tests read to the user as the old ones removed.
- Time a talking mouth from the line's words with `py/lipsync.py`, not from loudness, and check that the lips meet on
  every m, b and p. For a singer in a wide shot `py/mouth.py` still does.
- Look for pops before the full render with `node js/shoot.js film/film.json pops --jobs 3`. It lists every frame that
  differs from the last by more than twice its neighbors' usual change. Return `cuts` and `hits` from the film
  (`Timeline.reel` gives them), or every cut is listed too. Such a scan found a bubble flying through the lens that no
  contact sheet had shown. Look at the frame either side of each one it lists. Scan a film of held drawings at its own
  drawing rate, such as `--fps 13`, or every new drawing is listed.
- When a film is laid out in fixed pixels, put `"fixed": true` beside its art's size in `film.json`. Without it `--size`,
  `pops` and small drafts show only the frame's top left corner, and a scan passes on a quarter of the picture.
- Dance a rigged figure from a recording with `js/onbeat.js`, never from blended poses, and run its `check` on every
  passage first. In the Control film a check found wrists jumping 50 cm in one step whenever a dancer turned round, which
  half-beat contact sheets had not shown.
- Never let a panel's edge, a gutter or an inset cross a face. Measure each figure's own chin and belt at every drawing and
  cut there. Gutters set from one dancer cut the others across the mouth, and the user saw it at once. The same goes for
  what is drawn over people: check each inset against the heads under it.
- Show a figure that comes up from behind an edge as far as the belt, with both arms joined on. A head and a loose hand
  above a roof line read as "the conductor's head is cut off".
- Give every shot something new on every beat, the quiet ones too. A portrait held for four beats was "a single image" and
  the user disliked it both times. The same shush told in three panels, the man nearer in each, kept the joke and the hush.
- Have big things meet, not miss: a train that burst through a mountain was what the user wanted from a train that jumped
  over one. Build both as solids and draw them with the cast's own renderer. The same crash in flat cartoon shapes looked
  "weak and childish, not matching the style", and so did a flat pigeon beside modelled people.
- Let one event hold the scenes after it. The user's best note on the Control film was that its dark chapter should be the
  inside of the mountain, so the train goes in on one hit and comes out four bars of black later on another.
- Land a change from ink to colour on the measured moment a stem comes back, not on a bar line. Strip the picture down over
  the beats before it. A change half a bar off "doesn't seem to go with the music".
- Give each scene a hook in its first two beats, and a reason to go to the next. The user asked for every scene to
  "grab" and "flow smoothly" after a draft where good scenes were joined by bare cuts. Each join can be something that
  happens: a push through a door's window into the carriage, a jackpot that turns out to be one window of a train, a
  pigeon with a stop sign that halts it for the ticket inspection.
- Fix a slow scene with more places to look from before adding things to the frame. A man fighting his own hand was
  the film's slowest dance until every beat got its own shot. A page of panels came alive when the camera read it a
  panel at a time and pulled back to the whole page last.
- Pose a figure before aiming a close view at it. A view worked out from the last pose made the first frame of the shot
  small and off center.
- Give a prop a voice. The hand became a puppet whose mouth followed `py/mouth.py` run on the vocal stem, so the sung
  lines came from it. Two drawn eyes on the knuckles were enough to make it somebody.
- Keep a train or any long scrolling thing under about a quarter of the frame's width a beat at 130 BPM, and have it cross
  one row while the others hold still. At twice that the user called it "too fast for my eyes" in two scenes.
- Give every dancer a spin of their own, and have it come round every other bar with the film's own move between.
- Settle what the look is made of, and hold every scene to it. The Control film opened as a printed manga page and then
  gave each new scene bright grounds of its own, and the user said that after 36 seconds "it loses the style" and "goes
  off the rails". The rule that brought it back was that the world is only ink, screentone and paper inside a ruled
  border, with one red ink, and only the dancers are in full colour. Write such a rule down before the second scene.
- Draw a crowd of small animals rather than a few large ones. Pigeons at a quarter of the frame's height were "too
  large" in three scenes. Eleven at a tenth of it on the same wire read better.
- Make a line's width follow the size a thing has on the page, zooms included. A figure drawn once and scaled up in a
  push had outlines that "don't fit the style".
- Give a crash four beats or more, and the sight of what is coming four before that: the whole of it from far off, with
  a sign, then the camera behind the people who haven't seen it. Told in one beat each, "it is hard to tell they are
  going into a mountain". Pull back during the crash so that its last beat shows the whole thing it was done to.
- Put the climax on the song's biggest drop and nothing bigger before it. A coaster that plunged 32 beats early was
  "pre-climaxic". The earlier drop got a joke instead: the top turned out to be a bump, everybody relaxed, and then the
  real hill came in sight. The build hauled them up it and the big drop let them go.
- Go easy on spins in a dance film's last third. Solo spins, a turning world and a wheel of dancers one after another were
  "too much of the spinning movement". Everyone doing the same move, face on, to a still camera ends it better.
- Let the last move of a dance explain the music, such as a stationmaster hauling on the emergency brake as the bass cuts.
- Thread one silent bystander through a comic film, such as a pigeon that boards with everyone else, and give it a small
  thing to do in each place. It costs one drawing and gives every scene a second joke.
- Give a dance film one move of its own, and make it with `move` in `js/onbeat.js`. Play three to the song side by side for
  the user to pick from. Then build the story on it: show where it comes from early on, let each new character catch it,
  and end on it. In the Control film the move is a ticket gate, seen in the first shots as commuters tap through one.
- Call `updateMatrixWorld` on the camera before turning a point on the screen into a place in the scene. An arm aimed with
  the last frame's camera missed its mark, and by a different amount in each chunk of a render.
- Add `--jobs 3` to `sheet`, `crops`, `check`, `pops`, `moves` and `bodies`, but not while a render is running.
- Keep film grain off, because it doubles the bitrate.
- `--define KEY=value` sets `self.KEY` in the page, so one render can try a variant without editing the film. A
  value can hold commas, so a list or JSON works.
- `crops.sh` uses `pix`, so for these films use `shoot.js crops`. It renders each time at full size and tiles the
  same region of each.

## 5. Check before every full render

```sh
CROP=900:560:510:300 .claude/skills/music-video/crops.sh film/film.json /tmp/poses.png 3 11.3 19.5 24.3 34.9 55.5
```

- Crop every task, reaction and dance move, plus a few frames either side of each switch between them. Look at
  elbows, hand shapes, props in hands and food at mouths. Fix what's wrong, then render.
- Before changing how a character looks or moves (new moves, hands, outfits), make a study, like a side-by-side
  sheet or a short video on the song's beat. Show it to the user, and let them pick.
- Before refactoring working code, render a sheet, refactor, render it again, and `cmp` the two PNGs. For a `shoot.js`
  film use `py/framediff.py`, since the GPU itself changes a few pixels by a level from run to run.
- When adding an option to a drawing module, keep its `save`, `clip` and `restore` inside the option's own branch.
  One extra `save` and `restore` round the old path changed pixels under napi-rs, and the `cmp` against the module's
  study caught it.
- On a figure at work, hold a close-up near one place and follow the head only part of the way, about 0.6, or hold it
  still. Locked to his head, the frame swung with every blow of the axe.
- When the user names a timestamp, grab that frame and zoom in before guessing at the cause.
- Crop every effect too, not only the characters. A row of small feather marks behind a truck read as a stray
  antenna, and papers thrown across a shot covered the face they were meant to frame.
- Crop the middle of every transition, like a swipe between photos or the dissolve at a cut, as well as its ends.
- When the user asks for "more", "less" or says "too much", render two or three labelled levels side by side, as
  stills and as a short looping clip, and let them pick. Don't guess a single value.
- For a look the user is unsure of, render labelled options: a sheet of each at three moments, or a 2×2 clip when
  it moves. Switch each option with a tiny script that sets `self.X` before `film.js` in a copy of `film.json`. The
  user picked quickly from sheets for a night sky, a clock face and a rewind effect. Tile the options under their labels with
  `node .claude/skills/music-video/options.js out.png "A  Label=a.png" "B  Label=b.png" --cols 1`, since this `ffmpeg`
  has no `drawtext` filter.
- Show options at the size the film shows them, and over the film's own background. A gap between two arms that
  read clearly in a big study looked like one arm at film size, and the user rejected two values chosen from studies
  before picking one from a sheet at film size.
- Draw a study's labels after any post pass (beads, a palette, a grain). A pass that re-draws the picture
  scrambles labels drawn before it, and labels drawn over a figure hide what is being judged, so put them clear of
  it.
- Push in by laying the shot out again closer, not by scaling up the finished picture. Scaling a 1080p frame up
  smeared its beads into streaks, and the user couldn't read the aging face it was pushing in on.
- Light characters in night shots with a key light in front of them, or they read as silhouettes.
- Hold the camera wide until an action and its red pencil mark have finished. A close-up that began mid-spin cropped
  that spin's ring off the frame. Give every close-up an obvious subject: a cut to their feet left the user unsure
  what it was for. In a big crowd scene, push in on the leads for a while, then pull back to the room for a reveal.
- Hold each story beat, like a sign or a reveal, for at least a second and a half.
- Make a magic light by dimming and cooling what is round it, then adding the glow with `screen`. Added with
  `lighter` it washed the whole frame to white. Draw a glow behind the figures, and hold its lamps down in a
  close-up, or they bleach the face.
- Keep flashes and sparkles subtle. Bright white blocks and strobing lines read as noise.
- Things that fall off a moving character keep its speed until they land.
- When the user says it feels less smooth, count repeated frames and single-frame jolts against the previous
  render before changing anything. If they match, the cause is timing, not the render.
- When the user says something feels faster, compare the frame count and each scene's start time with the
  previous draft before changing anything. They matched, and nothing in the timing had changed.

## 6. Render and deliver

```sh
node js/pix.js video film/film.json --out film/dist/film.mp4 --fps 30 --scale 1
python3 player/build.py film/film.json && node js/pix.js check film/dist/film.html --times 10,60
.claude/skills/music-video/play.sh film/dist/film-v3.mp4
```

- `--scale` multiplies the film's own size, so 1920-wide art at `--scale 1` is 1080p and at `2` is 4K. A 2.5-minute
  film takes about 5 minutes at 1080p and 9 minutes at 4K. Run it in the background.
- `pix check` must report no errors, and audio the same length as the loop.
- `play.sh` plays the render from the start in its own QuickTime window. It pauses other videos rather than
  restarting them, so the user doesn't lose their place.
- Every render is a numbered draft. `pix video` and `shoot.js video` write the next free `film-vN.mp4` beside
  the `--out` name and never overwrite one. Play and hand over the path the render prints, and tell the user
  which version it is and what changed since the last one.
- When a render is stopped to restart it with a change, delete its partial `-vN.mp4` so the next one reuses the
  number.
  Do the same with a finished draft the user never saw, so the numbers match what they watched.
- Run `.venv/bin/python py/filmcheck.py film/film.json film-v3.mp4` on every finished file. It fails on missing frames
  or sound that is off the song, and lists black, still and silent stretches to judge.
- Find the slow stretches with `.venv/bin/python py/pacing.py film/film.json film-v3.mp4 --against film-v2.mp4`, on a
  small draft before the full render. It lists the bars where little moves and few new pictures land. Listen to the
  song there before filling them, since a hush before a drop is meant to be still.
- Find the stretches that hurt the eyes with `.venv/bin/python py/slides.py film-v3.mp4`. A train that slid by for 12 s at
  a fifth of the frame a second drew the same complaint in three rounds, and slowing it down didn't settle it. Hard
  black and white edges that jump a step every frame flicker at any speed, with nothing still to look at. Hold the
  camera and let new things open on the bar, or move it in short, blurred steps between holds.
- Give everything that comes out of a mouth (gum, bubbles, smoke, a whistle's puff) its place from the head's own mouth
  point in every frame. Placed by eye on the page, it drifts off the face as soon as the figure moves.
- Look at the finished file itself with `.claude/skills/music-video/frames.sh film-v3.mp4 /tmp/v3.png 29.97 30 33.2`,
  which pulls those frames out of the video and tiles them: the join between reused chunks, the last frames before a
  fade. `CROP=w:h:x:y` looks at one region.
- Before changing a film after a draft, copy all its source files to `versions/vN/`, named for the draft they made.
  When the user asks to undo something ("change the land back"), diff against the draft they liked and restore
  exactly that, rather than rewriting it from memory.
- Don't publish a page or artifact with a commercial song in it without asking first, even a private one.
- For YouTube, the user uploads the file themselves. A commercial track usually gets a Content ID claim, which
  sends the ad money to the rights holder. Some labels block or mute the video instead.
