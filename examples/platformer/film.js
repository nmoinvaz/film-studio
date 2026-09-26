// Example film: a hero runs a short level, head-bonks two blocks, reaches the goal and the screen
// cracks as the loop closes. 12 s (6 bars at 120 BPM). Shows Level (tilemap, camera, actor path and
// jumps), Particles (bursts, dust, sparkles, fireworks, confetti) and Transitions (cracks, iris).
const Film = (function () {
  'use strict';
  const PK = PixelKit;
  const T = Timeline.create({ bpm: 120, bars: 6 });
  const P = PK.palette({
    ink: '#140d0b', night: '#1c0f24', plum: '#2e1535', dusk: '#4a1f45', rose: '#6e2a52', coral: '#9c3a5a', ember: '#c94f4f',
    tang: '#ff7e29', peach: '#ffa970', gold: '#ffc217', lemon: '#fff0b0', cream: '#ffdac2', shell: '#fff3eb', fog: '#cfcbc9',
    dirt: '#734526', grass: '#76803c', grassHi: '#a3a352', mortar: '#452f21', brick: '#a5531d', brickHi: '#d45f11',
  });
  const MAP = `
    ............................................................
    ............................................................
    ............................................................
    ............................................................
    ............................................................
    ............................................................
    ............................................................
    ............B?B.........?...................................
    ............................................................
    ............................................................
    ############################################################
    ############################################################`;
  const GROUND = 160, SPEED = 88;
  const BONKS = [T.at(1, 2), T.at(2, 2)];                       // 3.0 s and 5.0 s
  const GOAL = T.at(4, 2), CRACK = T.at(5, 2), IRIS = T.at(5, 3);
  const heroX = Level.path([{ t: 0, x: 40 }, { t: 1, x: 40 }, { t: GOAL, x: 40 + SPEED * (GOAL - 1) }]);
  const JUMPS = BONKS.map(tb => ({ t0: tb - 0.28, peak: tb, t1: tb + 0.3, h: 20 }));
  JUMPS.push({ t0: GOAL - 0.1, t1: GOAL + 0.5, h: 30 });
  const heroY = Level.jumps(JUMPS, GROUND);
  // moments the score follows
  BONKS.forEach(tb => T.cue('bonk', tb));
  T.cue('goal', GOAL);
  T.cue('crack', CRACK);

  function create(env) {
    const W = env.width, H = env.height;
    const scr = PK.screen(W, H, P.ink);
    const map = Level.parse(MAP, 16);
    const sprites = PK.spriteSet(HERO_SPRITES);
    const sky = PK.gradient(W, H, [[0, P.night], [40, P.plum], [80, P.dusk], [110, P.rose], [135, P.coral], [150, P.ember], [160, P.tang]]);
    const hills = Scenery.ridge(640, H, { base: 150, amp: 18, scale: 50, humps: [[200, 90, 40]], body: P.rose, rim: P.coral, haze: P.coral, hazeFrom: 140, seed: 4 });
    const ground = PK.tile(16, 16, (x, y) => (y === 0 ? P.grassHi : y < 3 ? P.grass : (x * 5 + y * 3) % 11 ? P.dirt : P.mortar));
    const brick = Scenery.brickTile(16, { top: P.brickHi, face: P.brick, mortar: P.mortar, light: P.brickHi });
    const blocks = map.find('?').map((b, k) => ({ ...b, hit: BONKS[k] }));
    const cracks = Transitions.cracks(W, H, { x: W / 2, y: H / 2 - 10, seed: 3 });
    const fx = [
      ...blocks.map((b, k) => Particles.burst({ at: b.hit, x: b.x + 8, y: b.y - 2, count: 14, speed: [30, 60], colors: [P.lemon, P.gold, P.tang], seed: 10 + k })),
      ...JUMPS.map((j, k) => Particles.dust({ at: j.t1, x: heroX(j.t1), y: GROUND - 1, colors: [P.fog, P.cream], seed: 20 + k })),
      Particles.confetti({ at: GOAL + 0.3, x: heroX(GOAL), y: 70, colors: [P.gold, P.tang, P.shell, P.rose], seed: 30 }),
    ];
    const shells = [0.5, 1.0, 1.5].map((d, k) => ({ at: GOAL + d, x: heroX(GOAL) + 40 + k * 30, y: 40 + (k % 2) * 16, colors: [[P.lemon, P.gold, P.tang], [P.shell, P.peach, P.coral], [P.gold, P.tang, P.ember]][k] }));
    const fireworks = Particles.fireworks(shells);
    const twinkle = Particles.sparkle({ x: 0, y: 0, w: W, h: 70, rate: 10, colors: [P.cream, P.lemon], loop: T.loop });

    function draw(ctx, t) {
      t = T.wrap(t);
      const fb = scr.fb, x = heroX(t), cam = Math.round(Level.camera(x, W, map.width, 0.35));
      fb.d.set(sky.d);
      twinkle.draw(fb, t);
      PK.blitWrap(fb, hills, cam * 0.3, 0);
      Level.draw(fb, map, { '#': ground, B: brick }, cam, 0, t);
      for (const b of blocks) PK.blit(fb, t >= b.hit ? sprites.used : sprites.block, b.x - cam, b.y + Level.bump(t, [b.hit]));
      // the goal pole
      const poleX = heroX(GOAL) + 10 - cam;
      PK.rect(fb, poleX, 60, 2, GROUND - 60, P.fog);
      PK.disc(fb, poleX + 1, 58, 3, P.gold);
      PK.poly(fb, [[poleX + 2, 64], [poleX + 18, 70], [poleX + 2, 76]], P.tang);
      const y = heroY(t), frame = Level.pose(t, heroX, heroY, { stand: [sprites.stand], run: [sprites.run1, sprites.run2], jump: sprites.jump });
      PK.blit(fb, frame, x - cam - 5, y.y - 12);
      for (const f of fx) f.draw(fb, t, cam, 0);
      fireworks.draw(fb, t, cam, 0);
      if (t >= GOAL + 0.4 && t < CRACK) PK.text(fb, 'GOAL!', W / 2 - 29, 30, P.shell, { scale: 2, shadow: P.ink, max: Math.floor((t - GOAL - 0.4) / 0.125) + 1 });
      // the screen cracks, then an iris closes the loop
      Transitions.drawCracks(fb, cracks, 8 * PK.smooth((t - CRACK) / 0.4), { line: P.shell, shadow: P.ink, frost: P.fog });
      if (t >= IRIS) Transitions.iris(fb, W / 2, H / 2, (1 - PK.smooth((t - IRIS) / (T.loop - IRIS))) * 200, P.ink);
      if (t < 0.5) Transitions.iris(fb, x - cam, GROUND - 6, PK.easeIn(t / 0.5) * 200, P.ink);
      scr.present(ctx, ...Transitions.shake(t, [CRACK], 3));
    }
    return { draw, cues: () => T.exportCues() };
  }
  return { create };
})();
