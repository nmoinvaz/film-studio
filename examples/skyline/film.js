// Example film: a dusk skyline with a flock crossing it, 16 s (8 bars at 120 BPM). It shows the
// shape every film takes: Film.create(env) returns { draw(ctx, t), cues() }, and draw is a pure
// function of t, so any moment can be rendered on demand and the loop is seamless.
const Film = (function () {
  'use strict';
  const PK = PixelKit;
  const T = Timeline.create({ bpm: 120, bars: 8 });
  const P = PK.palette({
    ink: '#140d0b', night: '#1c0f24', plum: '#2e1535', dusk: '#4a1f45', rose: '#6e2a52', coral: '#9c3a5a',
    ember: '#c94f4f', tang: '#ff7e29', peach: '#ffa970', gold: '#ffc217', lemon: '#fff0b0', cream: '#ffdac2',
    city: '#2b1530', cityEdge: '#3d1f40', win: '#ff944d', ground: '#734526', groundTop: '#c47a45', mortar: '#452f21', brick: '#a5531d',
  });
  // moments the score follows (pix cues writes them to cues.json)
  const IRIS_OUT = T.at(7, 2.8);
  T.cue('iris-open', 0);
  T.cue('title', T.at(2));
  T.cue('iris-close', IRIS_OUT);

  function create(env) {
    const W = env.width, H = env.height, SUN = { x: 220, y: 100, r: 22 };
    const scr = PK.screen(W, H, P.ink);
    const sky = PK.gradient(W, H, [[0, P.night], [40, P.plum], [70, P.dusk], [95, P.rose], [115, P.coral], [130, P.ember], [142, P.tang], [152, P.peach]],
      { glow: { x: SUN.x, y: SUN.y, r: 110, amount: 2.2, xscale: 0.8 } });
    const stars = Scenery.stars(W, 60, 40, 3);
    const clouds = Scenery.clouds(640, 120, { seed: 4, count: 7, bands: [
      { until: 50, body: P.dusk, lit: P.coral, soft: P.rose, top: P.plum },
      { until: 120, body: P.rose, lit: P.peach, soft: P.coral, top: P.dusk }] });
    const hills = Scenery.ridge(640, H, { base: 150, amp: 14, scale: 40, humps: [[120, 60, 40], [420, 80, 30]], body: P.rose, rim: P.ember, haze: P.coral, hazeFrom: 138, seed: 2 });
    const city = Scenery.skyline(640, H, { base: 160, minH: 10, maxH: 34, body: P.city, edge: P.cityEdge, rim: P.coral, windows: [P.gold, P.win], windowRate: 0.3, seed: 8 });
    const tile = Scenery.brickTile(16, { top: P.groundTop, face: P.ground, mortar: P.mortar, light: P.brick });
    const birds = PK.spriteSet(BIRD_SPRITES);

    function draw(ctx, t) {
      t = T.wrap(t);
      const fb = scr.fb, cam = t * 20;
      fb.d.set(sky.d);
      Scenery.drawStars(fb, stars, t, [P.rose, P.cream, P.lemon]);
      Scenery.retroSun(fb, SUN.x, SUN.y, SUN.r, t, [P.lemon, P.gold, P.gold, P.tang, P.ember]);
      PK.blitWrap(fb, clouds, cam * 0.1, 0);
      PK.blitWrap(fb, hills, cam * 0.2, 0);
      PK.blitWrap(fb, city.layer, cam * 0.5, 0);
      Scenery.drawBlinkers(fb, city.lights, cam * 0.5, 640, t, P.tang, P.gold);
      for (let x = -(cam % 16); x < W; x += 16) { PK.blit(fb, tile, x, 160); PK.blit(fb, tile, x, 176); }
      // five birds cross once per loop, flapping on every eighth note
      for (let k = 0; k < 5; k++) {
        const u = (t / T.loop + k * 0.13) % 1, x = -20 + u * (W + 40), y = 58 + k * 9 + Math.sin(t * 3 + k) * 4;
        PK.blit(fb, (T.tick(t, 0.5) + k) % 2 ? birds.up : birds.down, x, y);
      }
      // the title types on from bar 2, one letter per 16th note
      const n = Math.floor((t - T.at(2)) / (T.beat / 4)) + 1;
      if (n > 0 && t < T.at(6)) PK.text(fb, 'SKYLINE', 20, 24, P.cream, { scale: 2, shadow: P.ink, max: n });
      // iris in and out, so the loop point is a clean cut to black
      if (t < 0.6) Transitions.iris(fb, W / 2, 120, PK.easeIn(t / 0.6) * 200, P.ink);
      else if (t > IRIS_OUT) Transitions.iris(fb, W / 2, 120, (1 - PK.smooth((t - IRIS_OUT) / (T.loop - IRIS_OUT))) * 200, P.ink);
      scr.present(ctx);
    }
    return { draw, cues: () => T.exportCues() };
  }
  return { create };
})();
