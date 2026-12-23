// Restyle anime: any flat scene as Japanese cel animation, at different times and stages of the work. The figure is a
// cel, inked and painted in hard tones, and what is behind it a painted ground, shot together through the camera stage
// of js/anime.js. Load js/anime.js before this file.
//   animetv      1970s television: a heavy rough line, bright paints, worn film
//   ova          1980s video animation: fine line, two shadows and black, airbrushed light, a burning horizon at sea
//   animefilm    1990s film: earthy paints, black shade, a soft lens
//   animedigital the first digital years: an even line, bright flat paint, no film
//   feature      the modern feature: coloured line, violet shade, a luminous sky with light spilling in
//   shadowless   no shade and no line, only shapes of colour
//   genga        a key animator's pencil sheet, with shadow edges in red
//   memory       a held frame painted over in chalk
// Each draws its own world, the sea under a wall of cloud or fire, in the colours of its time.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'), require('../anime.js'));
  else factory(root.Restyle, root.Anime);
})(typeof self !== 'undefined' ? self : this, function (Restyle, Anime) {
  'use strict';
  const INK = '#050404', rgb = c => Restyle.hex(c).map(v => v / 255);
  // the cel: the figure's flat colours are given a shadow shape on the side away from the light, a black one beyond it,
  // and a line round every change of colour. What is behind it keeps its paint, a little softened
  const CEL = `
uniform float wide, tones; uniform vec3 inkC, tint, deep;
bool isInk(vec3 c) { return luma(c) < .07; }
// how far p is from the edge of its colour, toward dir, up to r px
float reach(vec2 p, vec2 dir, float r, float sc) {
  vec3 c = S(p);
  for (int i = 1; i <= 10; i++) { vec2 q = p + dir * r * float(i) / 10.; vec3 s = S(q); if (abs(subject(q) - sc) > .5 || (!isInk(s) && length(s - c) > .3)) return r * float(i) / 10.; }
  return r;
}
void main() {
  vec2 p = px(); vec3 c = S(p); float sub = subject(p), line = 0.;
  vec3 col = c;
  if (sub > .5 && !isInk(c)) {
    // the light is up and to the right, so shade gathers at the lower left of each shape
    float d = reach(p, normalize(vec2(-.72, .69)), 26. * k, sub);
    if (tones > 1.5) col = d < 15. * k ? c * tint : c;
    if (tones > 2.5 && d < 5.5 * k) col = mix(c * tint, deep, .72);
  }
  if (sub < .5) col = mix(c, blur(p, 2.4 * k), .6);
  if (isInk(c)) line = 1.;
  if (wide > 0.) {
    float w = wide * .5 * k;
    for (int i = 0; i < 8; i++) { float a = float(i) * .7854; vec2 q = p + vec2(cos(a), sin(a)) * w; if (abs(subject(q) - sub) > .5) line = 1.; else if (sub > .5 && length(S(q) - c) > .32 && !isInk(S(q))) line = max(line, .85); }
  }
  o = vec4(mix(col, inkC, wide > 0. ? line : 0.), 1.);
}`;
  // each look's world: its sky from the top to the horizon, the wall on the horizon dark to light, the sea and its marks
  const WORLD = {
    tv: { sky: ['#1c5fb4', '#6fb4dc', '#f4e2a8'], wall: ['#e0a878', '#f6d8a8', '#fff6dc'], sea: '#1a4f8c', mark: '#7cc0e0' },
    ova: { sky: ['#5a6c86', '#7a889c', '#b08a7c'], wall: ['#d8642a', '#f79a3a', '#ffcf6a', '#fff0b0'], sea: '#03050c', mark: '#2b3734', fire: true },
    film: { sky: ['#39444a', '#66716e', '#b0a890'], wall: ['#5c5c5c', '#8a8880', '#bcb6a4'], sea: '#141a1c', mark: '#4c5a58' },
    digital: { sky: ['#2a6cf0', '#68b8ff', '#d8f2ff'], wall: ['#a8c4f4', '#dcecff', '#ffffff'], sea: '#1458c8', mark: '#8ed8ff' },
    feature: { sky: ['#1c2c78', '#7a68c0', '#ffc08a'], wall: ['#7a64a8', '#e890a0', '#ffd0a0', '#fff4dc'], sea: '#1c2858', mark: '#ff9c80' },
    flat: { sky: ['#ff7a5c', '#ff9c6c', '#ffc890'], wall: ['#ffe4b8'], sea: '#2c2a6c', mark: '#5a58b0' },
    genga: { sky: ['#ffffff', '#ffffff', '#ffffff'], wall: ['#c8ccd8', '#f4f4f8', '#ffffff'], sea: '#e4e8f0', mark: '#a8b0c4' },
    memory: { sky: ['#3a2450', '#a4506c', '#ffb468'], wall: ['#8c3c50', '#e8845c', '#ffd08c'], sea: '#241834', mark: '#e08a60' },
  };
  const kits = new WeakMap(), kit = ctx => { if (!kits.has(ctx.env)) kits.set(ctx.env, Anime.create({ ...ctx.env, width: ctx.W, height: ctx.H })); return kits.get(ctx.env); };
  function add(name, key) {
    const look = Anime.LOOKS[key], w = WORLD[key];
    Restyle.add({
      name, title: look.title, family: 'anime', post: CEL,
      paint: { ink: INK, line: look.width * 1.1 },
      uniforms: () => ({ wide: look.width * 1.15, tones: look.tones, inkC: rgb(look.ink), tint: rgb(look.tint), deep: rgb(look.deep) }),
      backdrop(f, t, o, ctx, m) {
        const A = kit(ctx), { W, H, S } = ctx, hor = o.horizon ?? H * 0.62, seed = o.seed ?? 3, held = Anime.koma(t, 3);
        A.sky(f, [[0, w.sky[0]], [0.62, w.sky[1]], [1, w.sky[2]]], { y1: hor + 2, brush: look.pencil ? 0 : 0.2, seed });
        for (const [x0, x1, h, sd] of [[-0.05, 0.34, 170, 4], [0.66, 1.06, 260, 7]]) {
          A.bank(f, x0 * W, x1 * W, hor + 2, h * S, { tones: w.wall, seed: sd + seed, t: held * (w.fire ? 1 : 0.15), light: [0.5, -0.7] });
          if (m && w.fire) A.bank(m.light, x0 * W, x1 * W, hor + 2, h * S, { tones: ['#ffffff'], seed: sd + seed, t: held });
        }
        f.fillStyle = w.sea; f.fillRect(0, hor, W, H - hor);
        // wavelets in rows, longer and wider apart the nearer they are
        for (let i = 0; i < 90; i++) {
          const u = Restyle.hash(i * 3.7 + seed) ** 1.8, y = hor + (H - hor) * (0.012 + u), l = (30 + 330 * u) * S * (0.5 + Restyle.hash(i * 7.1)), x = ((Restyle.hash(i * 9.3 + seed) * (W + l * 2) + held * (8 + 60 * u) * S) % (W + l * 2)) - l;
          A.stroke(f, [[x, y], [x + l * 0.4, y - 4 * S * u], [x + l * 0.7, y + 5 * S * u], [x + l, y]], (1.2 + 9 * u) * S * (0.4 + Restyle.hash(i)), { color: w.mark, in: 0.5, out: 0.5, step: l / 10 });
        }
      },
      finish(g, t, o, ctx, light) {
        const A = kit(ctx), copy = ctx.layer();
        copy.g.drawImage(g.canvas, 0, 0, ctx.W, ctx.H);
        // the light mask only says where, so it takes the picture's own colour
        const lamp = ctx.layer(); lamp.g.drawImage(light, 0, 0); lamp.g.globalCompositeOperation = 'source-in'; lamp.g.globalAlpha = 0.5; lamp.g.drawImage(copy.c, 0, 0);
        A.finish(g, copy.c, lamp.c, look, t, o.film || {});
      },
    });
  }
  add('animetv', 'tv'); add('ova', 'ova'); add('animefilm', 'film'); add('animedigital', 'digital');
  add('feature', 'feature'); add('shadowless', 'flat'); add('genga', 'genga'); add('memory', 'memory');
});
