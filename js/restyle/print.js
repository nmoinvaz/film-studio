// Restyle print: styles from the press, in ink on paper.
//   newspaper   a front page: the frame as a halftone photograph among columns of type, under a masthead
//   ukiyoe      an Edo woodblock print: sumi keylines, flat blues and vermilion, bokashi skies, a great wave
//   woodcut     black ink cut away in gouges that follow the forms, with one flat accent block
//   engraving   a banknote's fine swelling lines and crosshatching in one ink, inside a guilloche border
//   riso        a risograph: the frame separated into fluorescent spot inks that overprint, off register
//   silkscreen  flat bright stencils off register under a black halftone key, as in a Pop screenprint
//   zine        a photocopied collage of torn scraps, taped down, under a title cut from magazines
//   receipt     a till receipt seen close, the frame printed large in ordered dither among the lines of a sale
//   stencil     spray paint through stencils on a brick wall, with overspray, speckle and drips
//   wpa         a park poster in layered silkscreen inks: banded sky, stacked ridges, pines and a type band
//   tattoo      tattoo flash: heavy outlines, a few saturated inks, whip shading and a banner, on yellowed paper
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';

  // words that read as text at a glance, made from syllables, never real sentences
  function prose(rnd, n) {
    const syl = ['the', 'an', 'or', 'mer', 'ton', 'sel', 'ri', 'ca', 'den', 'lo', 'ver', 'est', 'in', 'pa', 'sto', 'ne', 'al', 'ing', 'tur', 'ble', 'for', 'ma', 'is', 'de', 'son'];
    const out = [];
    for (let i = 0; i < n; i++) {
      const k = rnd() < 0.3 ? 1 : 1 + Math.floor(rnd() * 3);
      let w = '';
      for (let j = 0; j < k; j++) w += syl[Math.floor(rnd() * syl.length)];
      out.push(w);
    }
    return out;
  }
  // fills a column with justified lines of type from x, y, w wide, down to y1
  function column(g, rnd, x, y, w, y1, size, lead) {
    g.font = `${size}px Times, serif`;
    let words = prose(rnd, 400), wi = 0;
    for (let ly = y; ly < y1; ly += lead) {
      const line = [];
      let width = 0;
      while (wi < words.length) {
        const ww = g.measureText(words[wi]).width;
        if (width + ww + (line.length ? size * 0.3 : 0) > w) break;
        width += ww + (line.length ? size * 0.3 : 0);
        line.push(words[wi++]);
      }
      // a paragraph ends short now and then
      const last = rnd() < 0.12;
      if (rnd() < 0.08 && ly > y) { ly += lead * 0.4; }
      const gap = line.length > 1 && !last ? (w - line.reduce((a, s) => a + g.measureText(s).width, 0)) / (line.length - 1) : size * 0.3;
      let cx = x;
      for (const s of line) { g.fillText(s, cx, ly); cx += g.measureText(s).width + gap; }
      if (wi >= words.length) { words = prose(rnd, 400); wi = 0; }
    }
  }

  // ---------- newspaper ----------
  // the photograph is the frame screened at 45 degrees in warm black on newsprint, a little uneven in the ink
  const NEWS_POST = `
void main() {
  vec2 p = px();
  float cell = 13. * k, ang = .785398;
  vec2 c = cellCentre(p, cell, ang);
  float v = 1. - luma(blur(c, cell * .4));
  // whites print clean and the darks go solid sooner, as newsprint drinks the ink
  v = clamp((v - .08) * 1.3, 0., 1.);
  v = mix(v, v * v * (3. - 2. * v), .5);
  float wob = noise(p * .25) - .5;
  float ink = halftone(p + wob * 1.5 * k, v, cell, ang) * (.84 + .16 * noise(p * .7));
  vec3 sheet = mix(vec3(.84, .82, .76), vec3(.92, .9, .85), paper(p, 1.));
  vec3 inkc = vec3(.12, .11, .1) + .06 * noise(p * .03);
  vec3 col = mix(sheet, inkc, ink);
  col *= vignette(p, .2);
  o = vec4(col, 1.);
}`;
  // the page, set once: newsprint, the masthead and its rules, the headline and the columns of type
  let PAGE = null, PAGE_KEY = '';
  function page(ctx, o) {
    const { W, H, S, env } = ctx, key = [W, H, o.paper, o.headline, o.dateline, o.seed].join('|');
    if (PAGE && PAGE_KEY === key) return PAGE;
    const c = env.makeCanvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#e3dfd3'; g.fillRect(0, 0, W, H);
    // the newsprint's fibres and foxing
    const img = g.getImageData(0, 0, W, H), d = img.data, rnd = Restyle.rng(o.seed || 1);
    for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.8; }
    g.putImageData(img, 0, 0);
    const ink = '#1d1b19', L = 0.03 * W, R = 0.97 * W;
    g.fillStyle = ink; g.strokeStyle = ink;
    // the masthead
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = `${Math.round(96 * S)}px "Old English Text MT", "UnifrakturMaguntia", "Engravers MT", Didot, Times, serif`;
    g.fillText(o.paper, W / 2, 104 * S);
    g.font = `italic ${Math.round(17 * S)}px Times, serif`;
    g.textAlign = 'left'; g.fillText(o.motto, L, 60 * S);
    g.textAlign = 'right'; g.fillText(`Price ${o.price}`, R, 60 * S);
    const rule = (y, w) => { g.lineWidth = w * S; g.beginPath(); g.moveTo(L, y * S); g.lineTo(R, y * S); g.stroke(); };
    rule(122, 3); rule(128, 1); rule(156, 1); rule(162, 3);
    g.font = `${Math.round(16 * S)}px Times, serif`;
    g.textAlign = 'left'; g.fillText(o.dateline, L, 148 * S);
    g.textAlign = 'center'; g.fillText(o.edition, W / 2, 148 * S);
    g.textAlign = 'right'; g.fillText(o.weather, R, 148 * S);
    // the headline, condensed and heavy, across the photograph's column
    g.textAlign = 'center';
    let hs = 58;
    g.font = `bold ${Math.round(hs * S)}px "Times New Roman", Times, serif`;
    while (g.measureText(o.headline.toUpperCase()).width > 0.62 * W && hs > 30) { hs -= 2; g.font = `bold ${Math.round(hs * S)}px "Times New Roman", Times, serif`; }
    g.fillText(o.headline.toUpperCase(), W / 2, 222 * S);
    // two columns either side of the photograph and three across the foot, each under a small head
    const [bx, by, bw, bh] = newsBox(ctx);
    const colW = (bx - L - 0.012 * W * 2) / 2, rnd2 = Restyle.rng((o.seed || 1) + 7);
    g.textAlign = 'left';
    const heads = o.heads;
    [[L, by], [L + colW + 0.012 * W, by], [bx + bw + 0.012 * W, by], [bx + bw + 0.024 * W + colW, by]].forEach(([x, y], i) => {
      g.font = `bold ${Math.round(19 * S)}px Times, serif`;
      g.fillText(heads[i % heads.length], x, y + 14 * S, colW);
      column(g, rnd2, x, y + 40 * S, colW, H - 30 * S, Math.round(14.5 * S), 17.5 * S);
    });
    g.lineWidth = 1 * S;
    for (const x of [L + colW + 0.006 * W, bx - 0.006 * W, bx + bw + 0.006 * W, bx + bw + 0.018 * W + colW]) { g.beginPath(); g.moveTo(x, by); g.lineTo(x, H - 40 * S); g.stroke(); }
    // the photograph's caption, and type under it
    g.font = `italic ${Math.round(17 * S)}px Times, serif`;
    g.fillText(o.caption, bx, by + bh + 26 * S, bw);
    g.font = `bold ${Math.round(19 * S)}px Times, serif`;
    g.fillText(heads[(heads.length + 2) % heads.length], bx, by + bh + 64 * S);
    column(g, rnd2, bx, by + bh + 90 * S, bw * 0.48, H - 30 * S, Math.round(14.5 * S), 17.5 * S);
    column(g, rnd2, bx + bw * 0.52, by + bh + 90 * S, bw * 0.48, H - 30 * S, Math.round(14.5 * S), 17.5 * S);
    PAGE = c; PAGE_KEY = key;
    return c;
  }
  function newsBox(ctx) {
    const { W, H, S } = ctx, bw = 0.5 * W, bh = bw * H / W;
    return [(W - bw) / 2, 250 * S, bw, bh];
  }
  Restyle.add({
    name: 'newspaper', title: 'Newspaper halftone', family: 'print',
    defaults: { paper: 'The Evening Light', motto: 'All the news that fits', price: 'Five Cents', edition: 'LATE CITY EDITION',
      weather: 'Fair and mild', heads: ['Council Meets at Noon', 'Harbour Ice Breaks Up', 'Rail Fares to Rise', 'Letters to the Editor', 'Shipping News'] },
    post: NEWS_POST,
    paint: { ink: '#1d1b19', line: 1.5, shade: 0.25, dark: '#1d1b19' },
    box: newsBox,
    under(g, t, o, ctx) {
      const [y, m, d] = o.date || [1951, 3, 14];
      const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      const oo = { ...o, headline: o.headline || o.caption || o.title || '', dateline: `${months[(m - 1) % 12]} ${d}, ${y}`, caption: o.photoCaption || o.title || '' };
      g.drawImage(page(ctx, oo), 0, 0);
    },
    dress(g, t, o, ctx) {
      const [bx, by, bw, bh] = newsBox(ctx);
      g.strokeStyle = '#1d1b19'; g.lineWidth = 1.5 * ctx.S; g.strokeRect(bx, by, bw, bh);
    },
  });

  // ---------- shared ----------
  const glsl3 = c => { const [r, g, b] = Restyle.hex(c); return `vec3(${(r / 255).toFixed(3)}, ${(g / 255).toFixed(3)}, ${(b / 255).toFixed(3)})`; };
  const rgb = c => Restyle.hex(c).map(v => v / 255);
  // GLSL for the print styles: a triangle wave, saturation, and a stripe field for carved and engraved lines that
  // runs level across the block and bends round the forms near their edges
  const PLIB = `
float tri(float x) { return abs(fract(x) - .5) * 2.; }
float chroma(vec3 c) { float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)); return mx > 0. ? (mx - mn) / mx : 0.; }
float contour(vec2 p, float d, float r, float bend) {
  return p.y / d + (luma(blur(p, r)) - luma(S(p))) * bend + .25 * fbm(p * .003 / k);
}
`;
  // a flat path of points in 1080p units, scaled to the frame
  const pts = (ctx, a) => a.map(([x, y]) => [x * ctx.S, y * ctx.S]);
  function disc(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  function sunInto(m, o) {
    if (!m || !o.sun) return;
    for (const g of [m.heat, m.light]) disc(g, o.sun[0], o.sun[1], o.sun[2]);
  }

  // ---------- ukiyoe ----------
  const UK = { prussian: '#1e3a64', blue: '#4f75a3', pale: '#9db7cf', washi: '#e9dfc5', vermilion: '#c94a33', ochre: '#e0a54a',
    green: '#8fa86b', dgreen: '#3e6448', sumi: '#2a2a2e', brown: '#7a4a2e', tan: '#b8865a', beni: '#d9927a', grey: '#8c8a80' };
  // The colour blocks print a little off the keyblock. Light blue sky takes a bokashi of Prussian blue graded down
  // from the top, and blue water darkens just under the horizon. The ink lies thin where the baren pressed lightly
  // and follows the grain of the block, on washi with its fibres.
  const UKIYOE_POST = PLIB + `
uniform float horizon;
const vec3 WASHI = ${glsl3(UK.washi)}, SUMI = ${glsl3(UK.sumi)}, PRUSSIAN = ${glsl3(UK.prussian)};
void main() {
  vec2 p = px(), q = p + vec2(2., -1.4) * k;
  vec3 s = S(q), c = nearest(saturation(s, 1.15));
  float blue = smoothstep(.02, .1, s.b - s.r) * (1. - subject(q));
  float sky = blue * step(q.y, horizon) * smoothstep(.45, .6, luma(s));
  c = mix(c, PRUSSIAN, sky * smoothstep(horizon * .6, 0., q.y) * .92);
  c = mix(c, PRUSSIAN, blue * step(horizon, q.y) * smoothstep(horizon + 150. * k, horizon, q.y) * .55);
  float grainw = tri((p.y + 26. * fbm(p * vec2(.0015, .012) / k)) / (9. * k));
  float dens = .84 + .16 * fbm(p * .012 / k) - .07 * smoothstep(.6, 1., grainw);
  vec3 col = mix(WASHI, c, clamp(dens, 0., 1.));
  float e = max(edges(p, 1.7 * k), subjectEdge(p, 1.6 * k));
  col = mix(col, SUMI, smoothstep(.1, .28, e) * (.82 + .18 * noise(p * .4 / k)));
  float fib = paper(p, 1.3);
  col *= .95 + .08 * fib;
  col = mix(col, WASHI * 1.03, step(.975, noise(p * vec2(.03, .35) / k)) * .12);
  o = vec4(col, 1.);
}`;
  // the great wave: its body, the curve of its back for the inner stripes, and its crest for the foam
  const WAVE = [[-40, 870], [-40, 560], [20, 420], [110, 300], [230, 215], [360, 175], [480, 180], [580, 225], [650, 300], [676, 372],
    [636, 346], [584, 306], [524, 294], [474, 322], [458, 382], [492, 472], [560, 596], [640, 716], [716, 812], [770, 870]];
  const CREST = [[60, 350], [110, 300], [230, 215], [360, 175], [480, 180], [580, 225], [650, 300], [676, 372]];
  function ukiyoeBackdrop(f, t, o, ctx, m) {
    const { W, H, S, curve, path, rng } = ctx, hor = o.horizon, deck = (o.floor || 905 * S) - 45 * S;
    f.fillStyle = UK.pale; f.fillRect(0, 0, W, hor + 2);
    if (o.sun) { f.fillStyle = UK.vermilion; disc(f, o.sun[0], o.sun[1], o.sun[2]); sunInto(m, o); }
    // banded clouds, long and flat with rounded ends
    const band = (x, y, w, h, c) => { f.fillStyle = c; f.beginPath(); f.roundRect(x * S, y * S, w * S, h * S, h * S / 2); f.fill(); };
    for (const [x, y, w, h] of [[1060, 120, 560, 30], [1180, 166, 420, 22], [70, 96, 440, 26], [1420, 600, 330, 20], [760, 214, 260, 18]]) {
      band(x, y, w, h, UK.washi); band(x + 30, y + h * 0.62, w - 60, h * 0.38, UK.beni);
    }
    // the far cone, dark blue under a cap of snow with a ragged hem
    const mx = 1540;
    f.fillStyle = UK.prussian;
    f.fill(curve(pts(ctx, [[mx - 330, hor / S], [mx - 160, hor / S - 70], [mx - 60, hor / S - 190], [mx - 36, hor / S - 236], [mx + 36, hor / S - 236], [mx + 60, hor / S - 190], [mx + 160, hor / S - 70], [mx + 330, hor / S]]), true));
    f.fillStyle = UK.washi;
    f.fill(path(pts(ctx, [[mx - 82, hor / S - 168], [mx - 40, hor / S - 232], [mx + 40, hor / S - 232], [mx + 84, hor / S - 166], [mx + 60, hor / S - 150], [mx + 44, hor / S - 172], [mx + 26, hor / S - 140], [mx + 6, hor / S - 170], [mx - 14, hor / S - 136], [mx - 34, hor / S - 168], [mx - 56, hor / S - 146]])));
    // the sea, with swells drawn as white-lipped arcs
    f.fillStyle = UK.blue; f.fillRect(0, hor, W, deck - hor + 2);
    const r = rng(11);
    f.strokeStyle = UK.washi; f.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const y = hor + (8 + r() * (deck - hor) / S * 0.9) * S, x = (500 + r() * 1500) * S, w = (30 + r() * 60) * S;
      f.lineWidth = (2 + 2.5 * (y - hor) / (deck - hor)) * S;
      f.beginPath(); f.moveTo(x - w, y); f.quadraticCurveTo(x, y - w * 0.32, x + w, y); f.stroke();
    }
    // a smaller wave under the cone, lifting its own crest of foam
    f.fillStyle = UK.prussian;
    f.fill(curve(pts(ctx, [[1150, 842], [1190, 790], [1250, 762], [1320, 760], [1372, 790], [1360, 802], [1330, 790], [1300, 806], [1340, 842]]), true));
    f.strokeStyle = UK.washi; f.lineWidth = 7 * S;
    f.stroke(curve(pts(ctx, [[1190, 790], [1250, 762], [1320, 760], [1372, 790]]), false));
    // the great wave, with stripes of light blue running along its back
    const body = curve(pts(ctx, WAVE), true);
    f.fillStyle = UK.prussian; f.fill(body);
    f.save(); f.clip(body);
    for (let i = 1; i <= 13; i++) {
      const u = i * 0.07, a = [240, 980];
      f.strokeStyle = i % 3 ? UK.pale : UK.washi; f.lineWidth = (i % 3 ? 7 : 4) * S;
      f.stroke(curve(pts(ctx, CREST.map(([x, y]) => [x + (a[0] - x) * u, y + (a[1] - y) * u])), false));
    }
    f.restore();
    // the foam: a white lip along the crest, combed into claws that reach forward and down
    const crest = pts(ctx, CREST);
    f.strokeStyle = UK.washi; f.lineWidth = 26 * S; f.lineJoin = 'round';
    f.stroke(curve(crest, false));
    // each claw is a finger of foam that reaches out from the lip and hooks back, tapering to its tip
    f.lineCap = 'round';
    for (let i = 3; i < crest.length - 1; i++) {
      const [x0, y0] = crest[i], [x1, y1] = crest[i + 1];
      for (let j = 0; j < 3; j++) {
        const u = (j + 0.5) / 3, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
        const l = Math.hypot(x1 - x0, y1 - y0), tx = (x1 - x0) / l, ty = (y1 - y0) / l, nx = ty, ny = -tx, L = (34 + 22 * r()) * S;
        const a = [x, y], b = [x + nx * L * 0.7 + tx * L * 0.5, y + ny * L * 0.7 + ty * L * 0.5], c = [x + tx * L * 1.1 + nx * L * 0.15, y + ty * L * 1.1 + ny * L * 0.15];
        for (let s = 0; s < 6; s++) {
          const q0 = s / 6, q1 = (s + 1) / 6, at = q => [(1 - q) ** 2 * a[0] + 2 * q * (1 - q) * b[0] + q * q * c[0], (1 - q) ** 2 * a[1] + 2 * q * (1 - q) * b[1] + q * q * c[1]];
          f.lineWidth = (13 - 9 * q0) * S;
          f.beginPath(); f.moveTo(...at(q0)); f.lineTo(...at(q1)); f.stroke();
        }
      }
    }
    // spray thrown off the lip
    f.fillStyle = UK.washi;
    for (let i = 0; i < 70; i++) { const a = r(), x = (380 + a * 340 + r() * 60) * S, y = (150 + (1 - a) * 40 + r() * 150 * a) * S; disc(f, x, y, (2.5 + r() * 5) * S); }
    // a deck of planks for the figure to sit on
    f.fillStyle = UK.tan; f.fillRect(0, deck, W, H - deck);
    f.fillStyle = UK.brown;
    for (let y = deck, i = 0; y < H; y += (26 + i * 9) * S, i++) {
      f.fillRect(0, y, W, 3 * S);
      for (let x = ((i * 377) % 300) * S; x < W; x += (300 + i * 40) * S) f.fillRect(x, y, 3 * S, (26 + i * 9) * S);
    }
  }
  Restyle.add({
    name: 'ukiyoe', title: 'Ukiyo-e woodblock', family: 'print',
    defaults: { cartouche: '静けさ', seal: '山' },
    palette: Object.values(UK),
    post: UKIYOE_POST,
    uniforms: (o, t, ctx) => ({ horizon: o.horizon ?? ctx.H * 2 / 3 }),
    paint: { ink: UK.sumi, line: 1.4 },
    backdrop: ukiyoeBackdrop,
    dress(g, t, o, ctx) {
      const { S } = ctx;
      if (o.cartouche) {
        // a tall cartouche at the top right with the title set down it, and a red seal beside it
        const n = [...o.cartouche].length, x = 1772 * S, y = 46 * S, w = 82 * S, h = (60 + 62 * n) * S;
        g.fillStyle = '#efe4c8'; g.fillRect(x, y, w, h);
        g.strokeStyle = UK.sumi; g.lineWidth = 2.5 * S; g.strokeRect(x, y, w, h); g.lineWidth = 1 * S; g.strokeRect(x + 6 * S, y + 6 * S, w - 12 * S, h - 12 * S);
        g.fillStyle = UK.sumi; g.font = ctx.font(54, '"Hiragino Mincho ProN", "Yu Mincho", serif', '600'); g.textAlign = 'center'; g.textBaseline = 'middle';
        [...o.cartouche].forEach((ch, i) => g.fillText(ch, x + w / 2, y + (60 + 62 * i) * S));
        if (o.seal) {
          const sx = x - 50 * S, sy = y + h - 44 * S;
          g.globalAlpha = 0.88; g.fillStyle = '#b8382a'; g.fillRect(sx, sy, 40 * S, 44 * S);
          g.fillStyle = '#efe4c8'; g.font = ctx.font(30, '"Hiragino Mincho ProN", serif', '600'); g.fillText(o.seal, sx + 20 * S, sy + 23 * S);
          g.globalAlpha = 1;
        }
      }
    },
  });

  // ---------- woodcut ----------
  // Black ink on cream, cut away in gouges that run level across the block and bend round the forms. The darker a
  // place, the less was cut. Strong reds and oranges print as one flat accent block under the black, which keeps
  // only its outlines there. Solids are a little starved where the paper's tooth stands up.
  const WOODCUT_POST = PLIB + `
uniform vec3 accent;
const vec3 PAPER = vec3(.92, .88, .79), INK = vec3(.08, .07, .07);
void main() {
  vec2 p = px();
  vec3 c = S(p);
  float v = 1. - luma(c);
  float acc = smoothstep(.17, .3, c.r - max(c.g, c.b)) * smoothstep(.35, .5, c.r);
  float cell = 14. * k, cf = contour(p, cell, 30. * k, 5.) + .5 * noise(p * .008 / k), row = floor(cf), s = tri(cf);
  // each gouge tapers and wanders along its length, and some stop short
  float thr = clamp(v * 1.25 - .15 + .45 * (noise(vec2(p.x * .01 / k, row * 3.7)) - .5), 0., 1.);
  float aa = 2.4 / cell;
  float cut = smoothstep(thr + aa, thr - aa, s);
  // stray chips taken out of the solids
  vec2 cg = p / (vec2(34., 13.) * k), ci = floor(cg), cfr = fract(cg) - .5;
  float chip = step(.8, h21(ci)) * step(length(cfr * vec2(1., 2.4)), .38 * h21(ci + 5.)) * step(.75, v);
  cut *= 1. - chip;
  float key = smoothstep(.12, .3, max(edges(p, 2.2 * k), subjectEdge(p, 2. * k)));
  float ink = max(key, cut * (1. - acc));
  float tooth = paper(p, 1.);
  ink *= 1. - .35 * step(.82, tooth + .2 * noise(p * .4 / k));
  vec3 col = mix(PAPER, accent * (.92 + .08 * fbm(p * .01 / k)), acc * .95);
  col = mix(col, INK, ink * (.9 + .1 * noise(p * .05 / k)));
  col *= .96 + .06 * tooth;
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'woodcut', title: 'Woodcut', family: 'print',
    defaults: { accent: '#c23b22' },
    post: WOODCUT_POST,
    uniforms: o => ({ accent: rgb(o.accent) }),
    paint: { ink: '#141212', line: 2.2, mark: '#efe6d0' },
  });

  // ---------- engraving ----------
  // Fine lines engraved in one ink, swelling with the tone and bending round the forms, with a second set crossing
  // them in the darks and a third in the deepest shadows, inside a guilloche border like a banknote's.
  const INKS = { green: ['#1f4d3a', '#eef0e2'], black: ['#161616', '#f1efe8'], sepia: ['#4b2e1d', '#f1e8d6'] };
  const ENGRAVING_POST = PLIB + `
uniform vec3 inkc, sheet;
void main() {
  vec2 p = px();
  float v = smoothstep(.06, .82, 1. - luma(blur(p, 1.5 * k)));
  float d = 6.5 * k, aa = 1.6 / d;
  float f = contour(p, d, 24. * k, 3.);
  float l1 = smoothstep(v + aa, v - aa, tri(f));
  float v2 = clamp((v - .45) * 1.7, 0., 1.);
  float l2 = smoothstep(v2 + aa, v2 - aa, tri(rot2(p, 1.05).y / d + f * .15));
  float v3 = clamp((v - .78) * 3., 0., 1.);
  float l3 = smoothstep(v3 + aa, v3 - aa, tri(rot2(p, -.9).y / (d * .8)));
  float key = smoothstep(.15, .35, max(edges(p, 1.3 * k), subjectEdge(p, 1.2 * k)));
  float ink = max(max(l1, l2), max(l3, key));
  vec3 col = mix(sheet, inkc, ink * (.92 + .08 * noise(p * .3 / k)));
  col *= .97 + .04 * paper(p, .8);
  o = vec4(col, 1.);
}`;
  // a band of guilloche round a rectangle: many fine waves that wind along it out of phase, so they interlace
  function guilloche(g, ctx, x, y, w, h, band, ink) {
    const { S } = ctx, per = 2 * (w + h), N = Math.round(per / (7 * S));
    const along = s => {
      s = ((s % per) + per) % per;
      if (s < w) return [x + s, y, 0, -1];
      if (s < w + h) return [x + w, y + s - w, 1, 0];
      if (s < 2 * w + h) return [x + w - (s - w - h), y + h, 0, 1];
      return [x, y + h - (s - 2 * w - h), -1, 0];
    };
    g.strokeStyle = ink; g.lineWidth = 0.9 * S;
    for (let k = 0; k < 9; k++) {
      g.beginPath();
      for (let i = 0; i <= N * 3; i++) {
        const s = i / 3 * per / N, [px, py, nx, ny] = along(s), a = band / 2 * (0.55 + 0.4 * Math.sin(s / (band * 0.45) + k * 0.7));
        const off = a * Math.sin(s / (band * 0.18) + k * Math.PI * 2 / 9);
        if (i) g.lineTo(px + nx * off, py + ny * off); else g.moveTo(px + nx * off, py + ny * off);
      }
      g.closePath(); g.stroke();
    }
  }
  function rosette(g, ctx, cx, cy, R, ink) {
    const { S } = ctx;
    g.strokeStyle = ink; g.lineWidth = 0.8 * S;
    for (let k = 0; k < 12; k++) {
      g.beginPath();
      for (let i = 0; i <= 360; i++) {
        const a = i / 360 * Math.PI * 2, r = R * (0.62 + 0.26 * Math.cos(9 * a + k * 0.52) + 0.08 * Math.cos(27 * a));
        const xx = cx + r * Math.cos(a), yy = cy + r * Math.sin(a);
        if (i) g.lineTo(xx, yy); else g.moveTo(xx, yy);
      }
      g.stroke();
    }
  }
  const engBox = (ctx, o) => {
    if (!o.border) return [0, 0, ctx.W, ctx.H];
    const s = 0.84;
    return [ctx.W * (1 - s) / 2, ctx.H * (1 - s) / 2, ctx.W * s, ctx.H * s];
  };
  Restyle.add({
    name: 'engraving', title: 'Line engraving', family: 'print',
    defaults: { ink: 'green', border: true, value: 'ONE' },
    post: ENGRAVING_POST,
    uniforms: o => { const [i, s] = INKS[o.ink] || INKS.green; return { inkc: rgb(i), sheet: rgb(s) }; },
    paint: { ink: '#161616', line: 1.2 },
    box: engBox,
    under(g, t, o, ctx) {
      if (!o.border) return;
      const [, sheet] = INKS[o.ink] || INKS.green;
      g.fillStyle = sheet; g.fillRect(0, 0, ctx.W, ctx.H);
    },
    dress(g, t, o, ctx) {
      if (!o.border) return;
      const { W, H, S } = ctx, [ink] = INKS[o.ink] || INKS.green, [bx, by, bw, bh] = engBox(ctx, o), m = 14 * S;
      // the band hugs the picture, centred between its edge and the sheet's border
      const band = by - m - 20 * S, e = 10 * S + band / 2;
      guilloche(g, ctx, bx - e, by - e, bw + 2 * e, bh + 2 * e, band, ink);
      g.strokeStyle = ink; g.lineWidth = 2 * S; g.strokeRect(bx, by, bw, bh); g.lineWidth = 1 * S; g.strokeRect(bx - 5 * S, by - 5 * S, bw + 10 * S, bh + 10 * S);
      g.strokeRect(m, m, W - 2 * m, H - 2 * m);
      // rosettes in the corners carry the value, and the title runs across the top band
      const R = (by - m) * 0.95;
      for (const [cx, cy] of [[bx, by], [bx + bw, by], [bx, by + bh], [bx + bw, by + bh]]) {
        g.fillStyle = (INKS[o.ink] || INKS.green)[1]; disc(g, cx, cy, R * 0.98);
        rosette(g, ctx, cx, cy, R, ink);
        g.fillStyle = ink; g.font = ctx.font(22, 'Copperplate, "Big Caslon", serif', 'bold'); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(o.value, cx, cy);
      }
      if (o.title) {
        g.font = ctx.font(26, 'Copperplate, "Big Caslon", serif', 'bold');
        const tw = g.measureText(o.title.toUpperCase()).width + 40 * S;
        g.fillStyle = (INKS[o.ink] || INKS.green)[1]; g.fillRect(W / 2 - tw / 2, m + 4 * S, tw, by - m - 12 * S);
        g.fillStyle = ink; g.fillText(o.title.toUpperCase(), W / 2, (m + by) / 2 - 2 * S);
      }
    },
  });

  // ---------- riso ----------
  // The frame is separated into two or three spot inks, as a risograph master would be: the densities that best
  // make each colour when the inks overprint, found in log space. Each drum prints a little off the others, the
  // ink lies in a coarse grain, and its density drifts across the sheet.
  const RISO_POST = PLIB + `
uniform vec3 inkA, inkB, inkC, solve[3];
uniform vec2 offA, offB, offC;
const vec3 PAPER = vec3(.95, .93, .88);
vec3 dens(vec2 q) {
  vec3 b = log(max(blur(q, 2.2 * k), .02) / PAPER);
  return clamp(vec3(dot(solve[0], b), dot(solve[1], b), dot(solve[2], b)), 0., 1.);
}
// a drum's ink: the density pushed toward flat solids, the middle tones in a dot screen at the drum's own angle,
// and the solids flecked with paper where the ink starved
float drum(vec2 p, float d, float s) {
  d = smoothstep(.1, .8, d) * (.9 + .2 * fbm(p * .005 / k + s * 3.1));
  float cell = 7. * k, ang = .26 + s * .52;
  float cov = halftone(p, d, cell, ang);
  return cov * (1. - .8 * step(.86, hash(floor(p / (1.4 * k)) + s * 17.3)) * step(.5, noise(p * .03 / k + s)));
}
void main() {
  vec2 p = px();
  float a = drum(p, dens(p + offA).x, 1.), b = drum(p, dens(p + offB).y, 2.), c = drum(p, dens(p + offC).z, 3.);
  vec3 col = PAPER * mix(vec3(1.), inkA, a) * mix(vec3(1.), inkB, b) * mix(vec3(1.), inkC, c);
  col *= .97 + .05 * paper(p, 1.);
  o = vec4(col, 1.);
}`;
  // the matrix taking log colour to ink densities: (AᵀA + λI)⁻¹ Aᵀ, where A's columns are each ink's log colour
  function separation(inks) {
    const A = [0, 1, 2].map(ch => inks.map(c => Math.log(Math.max(0.03, rgb(c)[ch]))));
    const AtA = [0, 1, 2].map(i => [0, 1, 2].map(j => A.reduce((s, row) => s + row[i] * row[j], 0) + (i === j ? 0.04 : 0)));
    const m = AtA, det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const inv = [
      [(m[1][1] * m[2][2] - m[1][2] * m[2][1]) / det, (m[0][2] * m[2][1] - m[0][1] * m[2][2]) / det, (m[0][1] * m[1][2] - m[0][2] * m[1][1]) / det],
      [(m[1][2] * m[2][0] - m[1][0] * m[2][2]) / det, (m[0][0] * m[2][2] - m[0][2] * m[2][0]) / det, (m[0][2] * m[1][0] - m[0][0] * m[1][2]) / det],
      [(m[1][0] * m[2][1] - m[1][1] * m[2][0]) / det, (m[0][1] * m[2][0] - m[0][0] * m[2][1]) / det, (m[0][0] * m[1][1] - m[0][1] * m[1][0]) / det],
    ];
    // row i of inv·Aᵀ gives ink i's density from the log colour
    return [0, 1, 2].flatMap(i => [0, 1, 2].map(ch => [0, 1, 2].reduce((s, j) => s + inv[i][j] * A[ch][j], 0)));
  }
  Restyle.add({
    name: 'riso', title: 'Risograph', family: 'print',
    defaults: { inks: ['#ff48b0', '#0078bf', '#ffe800'] },
    post: RISO_POST,
    uniforms(o, t, ctx) {
      const inks = [...o.inks, '#ffffff', '#ffffff'].slice(0, 3), S = ctx.S;
      return { inkA: rgb(inks[0]), inkB: rgb(inks[1]), inkC: rgb(inks[2]), solve: separation(inks), offA: [0, 0], offB: [4 * S, -3 * S], offC: [-3 * S, 4 * S] };
    },
    paint: { ink: '#1c2a6b', line: 1.8 },
  });

  // ---------- silkscreen ----------
  // Bright flat stencils pulled off register from the key, which prints last in black: the drawing's lines and a
  // coarse halftone of the shadows. The squeegee leaves the colour a touch heavier in streaks along each pull.
  const SILK = ['#ff4f9a', '#ffd21f', '#00a6d6', '#ff7f1e', '#7ccf3c', '#6b45c9', '#e8262c', '#1e3fa8', '#f4f2ec', '#2a2a30'];
  const SILK_POST = PLIB + `
const vec3 PAPER = vec3(.96, .95, .92);
void main() {
  vec2 p = px(), q = p + vec2(9., -6.) * k;
  vec3 flatc = nearest(saturation(S(q), 1.9) * 1.06);
  float streak = .9 + .1 * noise(vec2(p.x * .0015, p.y * .05) / k);
  vec3 col = mix(PAPER, flatc, clamp(streak * (.95 + .05 * paper(p, 2.)), 0., 1.));
  float cell = 11. * k, ang = .26;
  float vk = smoothstep(.55, .97, 1. - luma(blur(cellCentre(p, cell, ang), 4. * k)));
  float key = max(halftone(p, vk, cell, ang), smoothstep(.13, .3, max(edges(p, 1.8 * k), subjectEdge(p, 1.6 * k))));
  col = mix(col, vec3(.07, .06, .07), key * .95);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'silkscreen', title: 'Screenprint', family: 'print',
    palette: SILK,
    post: SILK_POST,
    paint: { ink: '#121214', line: 1.6 },
  });

  // ---------- zine ----------
  // A photocopied collage: the frame cut into torn scraps, each copied its own way (stark toner, a coarse dot,
  // onto coloured paper, or reversed out) and pasted down crooked with shadows under their edges. Tape holds the
  // corners, and the title is cut letter by letter from magazines.
  const ZINE_POST = PLIB + `
uniform vec4 pc[5], pm[5];
const vec3 TONER = vec3(.07, .07, .08);
// where p falls in scrap i, in its own unrotated frame, and whether it is inside its torn edge
vec3 scrap(vec2 p, int i) {
  vec2 l = rot2(p - pc[i].xy, -pm[i].x);
  float tear = 9. * k * (noise(l * .045 / k + float(i) * 7.) - .5) + 3. * k * (noise(l * .3 / k) - .5);
  float inside = step(abs(l.x), pc[i].z + tear) * step(abs(l.y), pc[i].w + tear);
  return vec3(l, inside);
}
float xerox(vec2 q, float lo) {
  float l = luma(S(q)) + .16 * (noise(q * .35 / k) - .5) + .06 * (noise(q * .04 / k) - .5) - .25 * edges(q, 1.5 * k);
  return smoothstep(lo + .05, lo - .05, l);
}
void main() {
  vec2 p = px();
  vec3 col = vec3(.86, .85, .82) * (.94 + .08 * paper(p, 2.));
  col = mix(col, TONER, step(.996, hash(floor(p / (1.5 * k)))));
  int top = -1; vec2 lq = vec2(0.);
  for (int i = 0; i < 5; i++) { vec3 s = scrap(p, i); if (s.z > .5) { top = i; lq = s.xy; } }
  float shade = 0.;
  for (int i = 0; i < 5; i++) if (i > top && scrap(p - vec2(7., 9.) * k, i).z > .5) shade = 1.;
  col *= 1. - .35 * shade;
  if (top >= 0) {
    vec4 m = pm[top];
    vec2 q = pc[top].xy + lq + m.zw;
    float mode = m.y;
    vec3 sheet = mode == 2. ? vec3(1., .88, .29) : mode == 4. ? vec3(1., .44, .66) : vec3(.95, .94, .9);
    float ink;
    if (mode == 1.) {
      float cell = 9. * k;
      ink = halftone(p, clamp(1.1 - luma(blur(cellCentre(p, cell, .5), 3. * k)) * 1.1, 0., 1.), cell, .5);
    } else ink = xerox(q, mode == 3. ? .62 : .41);
    if (mode == 3.) { ink = 1. - ink; }
    ink = max(ink, step(.997, hash(floor(p / (1.4 * k)) + 3.)));
    float streak = smoothstep(.9, 1., noise(vec2(p.x * .03 / k, 1.)));
    col = mix(sheet, TONER, clamp(ink + .12 * streak, 0., 1.)) * (.95 + .07 * paper(p, 1.));
  }
  o = vec4(col, 1.);
}`;
  // the scraps in 1080p units: centre, half size, angle, how it was copied (0 toner, 1 dot, 2 yellow paper,
  // 3 reversed, 4 pink paper) and how far its copy is shifted; the last is on top
  const SCRAPS = [
    [300, 560, 310, 300, 0.06, 2, 0, 0], [1560, 650, 340, 270, -0.07, 1, 0, 0], [1290, 170, 400, 120, 0.04, 3, 0, 0],
    [250, 950, 230, 100, -0.08, 4, 0, 0], [935, 615, 440, 360, -0.025, 0, 0, 0],
  ];
  function letters(g, ctx, text, x, y, size, seed) {
    const { S, rng } = ctx, r = rng(seed);
    const faces = ['Impact', 'Georgia', '"Courier New"', '"Arial Black"', 'Didot', '"American Typewriter"', 'Futura', '"Bodoni 72"'];
    const looks = [['#111', '#f4f1e8'], ['#f4f1e8', '#111'], ['#e8262c', '#fff'], ['#ffe14a', '#111'], ['#fff', '#e8262c'], ['#ff6fa8', '#111']];
    let cx = x;
    for (const ch of text) {
      if (ch === ' ') { cx += size * 0.45 * S; continue; }
      const sz = size * (0.8 + 0.45 * r()) * S, [bg, fg] = looks[Math.floor(r() * looks.length)];
      g.save();
      g.font = `${r() < 0.5 ? 'bold ' : ''}${Math.round(sz)}px ${faces[Math.floor(r() * faces.length)]}`;
      const w = g.measureText(ch).width + sz * 0.3, h = sz * 1.15;
      g.translate(cx + w / 2, y + (r() - 0.5) * 16 * S);
      g.rotate((r() - 0.5) * 0.3);
      g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowOffsetX = 3 * S; g.shadowOffsetY = 4 * S; g.shadowBlur = 2 * S;
      g.fillStyle = bg; g.fillRect(-w / 2, -h / 2, w, h);
      g.shadowColor = 'transparent';
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 0, sz * 0.04);
      g.restore();
      cx += w + 4 * S;
    }
  }
  function tape(g, ctx, x, y, a, len) {
    const { S } = ctx, w = len * S, h = 34 * S;
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = 'rgba(236,224,170,0.62)';
    g.beginPath(); g.moveTo(-w / 2, -h / 2);
    for (let i = 0; i <= 6; i++) g.lineTo(w / 2 + (i % 2 ? 4 : -3) * S, -h / 2 + h * i / 6);
    for (let i = 6; i >= 0; i--) g.lineTo(-w / 2 + (i % 2 ? -4 : 3) * S, -h / 2 + h * i / 6);
    g.fill(); g.restore();
  }
  Restyle.add({
    name: 'zine', title: 'Photocopied zine', family: 'print',
    post: ZINE_POST,
    uniforms: (o, t, ctx) => ({
      pc: SCRAPS.flatMap(s => [s[0] * ctx.S, s[1] * ctx.S, s[2] * ctx.S, s[3] * ctx.S]),
      pm: SCRAPS.flatMap(s => [s[4], s[5], s[6] * ctx.S, s[7] * ctx.S]),
    }),
    paint: { ink: '#111', line: 2.4 },
    dress(g, t, o, ctx) {
      const { S } = ctx;
      // tape over a corner of each scrap
      SCRAPS.forEach((s, i) => {
        const c = Math.cos(s[4]), n = Math.sin(s[4]), sx = i % 2 ? 1 : -1, x = s[0] + sx * s[2] * c + s[3] * n, y = s[1] + sx * s[2] * n - s[3] * c;
        tape(g, ctx, x * S, y * S, s[4] + sx * 0.7, 150);
      });
      if (o.title) letters(g, ctx, o.title.toUpperCase(), 90 * S, 110 * S, 78, (o.seed || 1) + 5);
      if (o.caption) {
        g.save(); g.translate(1080 * S, 1010 * S); g.rotate(-0.02);
        g.font = ctx.font(26, '"American Typewriter", "Courier New", monospace');
        const w = g.measureText(o.caption).width + 30 * S;
        g.fillStyle = '#f4f1e8'; g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowOffsetY = 3 * S; g.fillRect(-w / 2, -24 * S, w, 44 * S);
        g.shadowColor = 'transparent'; g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.caption, 0, 0);
        g.restore();
      }
    },
  });

  // ---------- receipt ----------
  // A till receipt seen close on a counter, a little askew: the frame printed large by the thermal head in an
  // ordered dither, among the lines of a sale. The type is set once into a texture in the receipt's own frame, and
  // the shader lays the receipt down, prints the picture into it, fades the print in patches and leaves a pale
  // line down it where one element of the head has died.
  const RCPT = { w: 1100, h: 1400, pic: [40, 380, 1020, 574], dot: 3.2, ang: -0.03, z: 0.93 };
  const RECEIPT_POST = PLIB + `
uniform sampler2D sheet;
uniform vec2 sc, ssz;
uniform vec4 pic;
uniform float ang, dotw;
const vec3 PAPER = vec3(.955, .952, .935), INK = vec3(.19, .19, .22);
// the receipt's own frame: x across it and y down it, in px
vec2 local(vec2 p) { return rot2(p - sc, -ang) + ssz * .5; }
vec4 sheetAt(vec2 l) {
  if (l.x < 0. || l.y < 0. || l.x > ssz.x || l.y > ssz.y) return vec4(0.);
  return texture(sheet, vec2(l.x / ssz.x, 1. - l.y / ssz.y));
}
void main() {
  vec2 p = px(), l = local(p);
  // the counter, warm laminate under a lamp to the upper left
  vec3 col = mix(vec3(.2, .17, .15), vec3(.36, .31, .27), smoothstep(1.4, 0., length(p / res - vec2(.25, .1))));
  col *= .9 + .12 * fbm(vec2(p.x * .002, p.y * .03) / k);
  float sh = 0.;
  for (int i = 0; i < 8; i++) { float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 8.) * 22. * k; sh += sheetAt(local(p - vec2(14., 22.) * k + vec2(cos(a), sin(a)) * r)).a; }
  col *= 1. - .55 * sh / 8.;
  vec4 s = sheetAt(l);
  float ink = s.r;
  vec2 u = (l - pic.xy) / pic.zw;
  if (u.x >= 0. && u.y >= 0. && u.x <= 1. && u.y <= 1.) {
    // the picture: one dot of the head per cell, on or off by an ordered dither of the scene's brightness there
    vec2 cell = floor((l - pic.xy) / dotw), c = (cell + .5) * dotw / pic.zw * res;
    float sc = dotw / pic.z * res.x;
    float b = luma(blur(c, sc * .7));
    // the printer sharpens before it dithers, so outlines print as a dark line of dots
    b = clamp((b - .1) * 1.35 - .7 * max(edges(c, sc), subjectEdge(c, sc)), 0., 1.);
    ink = max(ink, step(b, bayer(cell)));
  }
  // the print fades in patches, and a dead element prints nothing down one line
  float fade = .62 + .38 * smoothstep(.2, .75, fbm(l * .0012 / k + 4.));
  float dead = step(abs(floor(l.x / dotw) - floor(ssz.x / dotw * .61)), .5);
  ink *= fade * (1. - .9 * dead);
  vec3 paperc = PAPER * (.97 + .03 * paper(l, 1.));
  // the receipt curls a little, darker toward its edges
  paperc *= 1. - .07 * pow(abs(l.x / ssz.x - .5) * 2., 3.);
  col = mix(col, mix(paperc, INK, ink), s.a);
  o = vec4(col, 1.);
}`;
  function torn(g, ctx, x, y0, w, y1, seed) {
    const { S, rng } = ctx, r = rng(seed), p = new ctx.env.Path2D(), step = 9 * S;
    p.moveTo(x, y0);
    for (let xx = x; xx <= x + w; xx += step) p.lineTo(xx, y0 + (r() * 8 - 2) * S);
    p.lineTo(x + w, y1);
    for (let xx = x + w; xx >= x; xx -= step) p.lineTo(xx, y1 + (r() * 8 - 6) * S);
    p.closePath();
    return p;
  }
  // the receipt in its own frame, set once: alpha is the paper and red is the ink of the type and barcode
  let SHEET = null, SHEET_KEY = '';
  function receiptSheet(ctx, o) {
    const S = ctx.S * RCPT.z, { env } = ctx, key = [S, o.store, o.street, JSON.stringify(o.items), String(o.date), o.title, o.seed].join('|');
    if (SHEET && SHEET_KEY === key) return SHEET;
    const TW = RCPT.w * S, TH = RCPT.h * S, c = env.makeCanvas(Math.round(TW), Math.round(TH)), g = c.getContext('2d');
    const edge = torn(g, { ...ctx, S }, 0, 30 * S, TW, TH - 30 * S, o.seed || 1);
    g.fillStyle = '#f00'; g.textBaseline = 'alphabetic';
    const L = 40 * S, R = TW - 40 * S, mono = (sz, bold) => `${bold ? 'bold ' : ''}${Math.round(sz * S)}px Menlo, "Courier New", monospace`;
    const line = (txt, y, a = 'left', size = 30, bold = false) => {
      g.font = mono(size, bold); g.textAlign = a; g.fillText(txt, a === 'left' ? L : a === 'right' ? R : TW / 2, y * S);
    };
    const [yy, mm, dd] = o.date || [2026, 10, 1], two = n => String(n).padStart(2, '0');
    const items = o.items.slice(0, 2), total = items.reduce((s, [, p]) => s + Number(p), 0);
    line(o.store, 206, 'center', 46, true);
    line(`${o.street}  ${two(dd)}/${two(mm)}/${yy}  09:41`, 248, 'center', 26);
    line('-'.repeat(48), 284, 'center', 26);
    items.forEach(([n, p], i) => { line(n, 324 + i * 36); line(p, 324 + i * 36, 'right'); });
    const y1 = RCPT.pic[1] + RCPT.pic[3];
    line(o.title ? o.title.toUpperCase() : '', y1 + 42, 'center', 28);
    line('-'.repeat(48), y1 + 74, 'center', 26);
    line('TOTAL', y1 + 122, 'left', 42, true); line(total.toFixed(2), y1 + 122, 'right', 42, true);
    line('THANK YOU, COME AGAIN', y1 + 168, 'center', 28, true);
    const r = ctx.rng(7);
    for (let x = L + 120 * S; x < R - 120 * S;) { const w = (1 + Math.floor(r() * 3)) * 2.4 * S; if (r() < 0.6) g.fillRect(x, (y1 + 190) * S, w, 70 * S); x += w + 2.4 * S; }
    g.globalCompositeOperation = 'destination-over';
    g.fillStyle = '#000'; g.fill(edge);
    SHEET = c; SHEET_KEY = key;
    return c;
  }
  Restyle.add({
    name: 'receipt', title: 'Thermal receipt', family: 'print',
    defaults: { store: 'STILLWATER GROCERY', street: '14 HARBOUR RD',
      items: [['OAT MILK 1L', '2.49'], ['RYE BREAD', '3.10'], ['APPLES 1.2KG', '2.88'], ['GREEN TEA', '4.25']] },
    post: RECEIPT_POST,
    uniforms(o, t, ctx) {
      const S = ctx.S * RCPT.z;
      return { sheet: receiptSheet(ctx, o), sc: [ctx.W / 2, ctx.H / 2 + 12 * S], ssz: [RCPT.w * S, RCPT.h * S], ang: RCPT.ang,
        pic: RCPT.pic.map(v => v * S), dotw: RCPT.dot * S };
    },
    paint: { ink: '#202024', line: 2 },
  });

  // ---------- stencil ----------
  // Sprayed through cut stencils onto a brick wall: a white base under the subject, then grey for the middle
  // tones, black for the darks and red for anything strongly red. Each layer has its overspray, a soft halo
  // speckled with droplets, and paint runs down from the lower edges of the dark layers. The wall's brick and
  // mortar show through everything.
  const STENCIL_POST = PLIB + `
uniform vec3 accent;
vec3 wall(vec2 p) {
  vec2 b = vec2(104., 44.) * k;
  float row = floor(p.y / b.y);
  vec2 q = vec2(p.x + mod(row, 2.) * b.x * .5, p.y), id = floor(q / b), f = (q - id * b) / k;
  float mort = 1. - smoothstep(4., 6., f.x) * smoothstep(4., 6., f.y);
  vec3 brick = mix(vec3(.5, .26, .2), vec3(.66, .36, .27), h21(id)) * (.86 + .22 * noise(p * .06 / k));
  vec3 c = mix(brick, vec3(.6, .58, .54) * (.9 + .15 * noise(p * .2 / k)), mort);
  return c * (.84 + .26 * fbm(p * .003 / k));
}
// which layer of paint a place takes: 0 none, 1 white, 2 grey, 3 black, 4 the accent
float layer(vec2 q) {
  vec3 c = S(q);
  float l = luma(c);
  if (c.r - max(c.g, c.b) > .25 && c.r > .45) return 4.;
  float sub = subject(q);
  if (l < .3) return 3.;
  if (l < mix(.4, .58, sub)) return 2.;
  return sub > .5 ? 1. : 0.;
}
float sprayed(vec2 p, float L, float r) {
  float n = 0.;
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996, q = sqrt((float(i) + .5) / 12.) * r; n += step(L - .5, layer(p + vec2(cos(a), sin(a)) * q)) * step(layer(p + vec2(cos(a), sin(a)) * q), L + .5); }
  return n / 12.;
}
float drip(vec2 p, float L) {
  float cw = 9. * k, cx = floor(p.x / cw);
  if (h21(vec2(cx, L * 3.)) < .72) return 0.;
  float len = (24. + 110. * h21(vec2(cx, 9. + L))) * k, x0 = (cx + .5) * cw + (h21(vec2(cx, 4.)) - .5) * cw * .6;
  float w = (1.3 + 1.6 * h21(vec2(cx, 11.))) * k;
  for (int i = 1; i <= 10; i++) {
    float d = len * float(i) / 10.;
    if (abs(layer(vec2(x0, p.y - d)) - L) < .5) {
      float ww = w * (1. - .55 * d / len) + (i == 10 ? 1.2 * k : 0.);
      return smoothstep(ww + .7 * k, ww - .7 * k, abs(p.x - x0));
    }
  }
  return 0.;
}
void main() {
  vec2 p = px();
  vec3 base = wall(p), col = base;
  float bump = luma(base) / .5;
  vec3 paints[5] = vec3[5](vec3(0.), vec3(.93, .92, .88), vec3(.52, .52, .54), vec3(.06, .06, .07), accent);
  vec2 off[5] = vec2[5](vec2(0.), vec2(0.), vec2(3., -2.), vec2(-2., 2.), vec2(4., 3.));
  for (int L = 1; L <= 4; L++) {
    vec2 q = p + off[L] * k;
    float cov = step(abs(layer(q) - float(L)), .5);
    float halo = sprayed(q, float(L), 7. * k);
    float specks = step(.55, halo * (.6 + .8 * hash(floor(p / (1.3 * k)) + float(L))));
    float paintc = max(cov, max(specks * .9, halo * .25));
    if (L >= 3) paintc = max(paintc, drip(q, float(L)));
    col = mix(col, paints[L] * (.85 + .15 * bump), paintc * (.93 + .07 * noise(p * .1 / k)));
  }
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'stencil', title: 'Street stencil', family: 'print',
    defaults: { accent: '#d12a26' },
    post: STENCIL_POST,
    uniforms: o => ({ accent: rgb(o.accent) }),
    paint: { line: 0 },
  });

  // ---------- wpa ----------
  // A park poster pulled in flat layered silkscreen inks: a sky in bands, ridges stacked into the distance, a lake
  // and dark pines, with a band of bold type across the foot.
  const WPA = { navy: '#2b3a67', indigo: '#4a4a85', plum: '#8a5a8f', coral: '#d0707a', orange: '#ef9a5a', gold: '#f6c36b', cream: '#f4e6c4',
    lavender: '#7d5f8f', slate: '#2f3d5a', green: '#2c4a3a', pine: '#1d3328', sage: '#4f8a4f', rust: '#a94d34', brown: '#6a4630', sky: '#7fa7c4', blue: '#3d6a9e' };
  const WPA_POST = PLIB + `
void main() {
  vec2 p = px();
  vec3 c = nearest(S(p));
  c *= .95 + .05 * noise(vec2(p.x * .002, p.y * .03) / k) + .03 * (paper(p, 1.5) - .5);
  o = vec4(c, 1.);
}`;
  function wpaBackdrop(f, t, o, ctx, m) {
    const { W, H, S, curve, path, rng } = ctx, hor = o.horizon, r = rng(5);
    const bands = [WPA.navy, WPA.indigo, WPA.plum, WPA.coral, WPA.orange, WPA.gold];
    let y = 0;
    bands.forEach((c, i) => { const h = hor * (0.08 + 0.05 * i); f.fillStyle = c; f.fillRect(0, y, W, h + 2); y += h; });
    f.fillStyle = WPA.gold; f.fillRect(0, y, W, hor - y + 2);
    if (o.sun) { f.fillStyle = WPA.cream; disc(f, o.sun[0], o.sun[1], o.sun[2] * 0.8); sunInto(m, o); }
    // three ridges, paler and higher further off
    const ridge = (base, top, rough, c, seed) => {
      const rr = rng(seed), a = [[0, H]];
      for (let x = -40; x <= 1960; x += 80) a.push([x * S, (base - (top * (0.45 + 0.55 * Math.abs(Math.sin(x / 300 + seed)))) - rough * rr()) * S]);
      a.push([W, H]);
      f.fillStyle = c; f.fill(path(a));
    };
    ridge(hor / S, 290, 40, WPA.lavender, 1);
    ridge(hor / S, 190, 50, WPA.indigo, 2.4);
    ridge(hor / S + 10, 100, 30, WPA.slate, 4.1);
    // the lake, with long strokes of reflected light
    f.fillStyle = WPA.sky; f.fillRect(0, hor, W, 110 * S);
    f.fillStyle = WPA.gold;
    for (let i = 0; i < 14; i++) f.fillRect((o.sun ? o.sun[0] : W / 2) - (60 + r() * 140) * S, hor + (8 + i * 7) * S, (120 + r() * 280) * S, 3 * S);
    f.fillStyle = WPA.green; f.fill(curve(pts(ctx, [[-40, 860], [400, 830], [900, 842], [1400, 826], [1960, 850], [1960, 1100], [-40, 1100]]), true));
    // pines at both edges, stacked triangles on a dark trunk
    const pine = (x, base, h) => {
      f.fillStyle = WPA.pine;
      for (let i = 0; i < 5; i++) { const y0 = base - h * (i / 5), w = h * 0.32 * (1 - i / 6); f.fill(path([[x - w, y0], [x, y0 - h * 0.34], [x + w, y0]])); }
      f.fillRect(x - 6 * S, base - 10 * S, 12 * S, 40 * S);
    };
    for (const [x, h] of [[80, 620], [210, 460], [320, 340], [1640, 380], [1760, 520], [1880, 640]]) pine(x * S, 1000 * S, h * S);
  }
  Restyle.add({
    name: 'wpa', title: 'WPA park poster', family: 'print',
    defaults: { place: 'STILLWATER LAKE', kind: 'STATE PARK' },
    palette: Object.values(WPA),
    post: WPA_POST,
    paint: { line: 0, shade: 0.35, dark: WPA.pine },
    backdrop: wpaBackdrop,
    // frame false leaves off the lettered band and the margin, and fills the screen with the picture
    dress(g, t, o, ctx) {
      if (o.frame === false) return;
      const { W, H, S } = ctx, y0 = 924 * S;
      g.fillStyle = WPA.cream; g.fillRect(0, y0, W, H - y0);
      g.fillStyle = WPA.navy; g.fillRect(0, y0, W, 8 * S);
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.fillStyle = WPA.navy; g.font = ctx.font(86, '"Futura Condensed ExtraBold", Futura, "DIN Condensed", sans-serif', '800');
      g.letterSpacing = `${Math.round(8 * S)}px`;
      g.fillText(o.place, W / 2, y0 + 86 * S);
      g.fillStyle = WPA.rust; g.font = ctx.font(30, 'Futura, "DIN Condensed", sans-serif', '600');
      g.letterSpacing = `${Math.round(14 * S)}px`;
      g.fillText(o.kind, W / 2, y0 + 124 * S);
      g.letterSpacing = '0px';
      // the poster's own margin
      g.strokeStyle = WPA.cream; g.lineWidth = 22 * S; g.strokeRect(11 * S, 11 * S, W - 22 * S, H - 22 * S);
    },
  });

  // ---------- tattoo ----------
  // A sheet of tattoo flash: heavy black outlines, a few saturated inks, pale things left as the yellowed paper,
  // and black whip shading stippled in from the edges on the shadow side. A banner carries the title.
  const TAT = ['#c62a2a', '#2e7a3a', '#f1bf2e', '#141414', '#2a5592', '#7a4a2a', '#f0e2bf'];
  const TATTOO_POST = PLIB + `
const vec3 PAPER = vec3(.94, .88, .73), INK = vec3(.07, .06, .06);
void main() {
  vec2 p = px();
  vec3 c = S(p);
  float bare = smoothstep(.66, .78, luma(c)) * (1. - smoothstep(.3, .5, chroma(c)));
  vec3 f = nearest(saturation(c, 1.25));
  // blues are inked blue or left bare, never turned green
  if (c.b > max(c.r, c.g) + .06) { f = ${glsl3(TAT[4])}; bare = max(bare, smoothstep(.55, .62, luma(c))); }
  // whip shading, thickest where the shape ends a little way toward the lower right
  float sh = 0.;
  for (int i = 1; i <= 5; i++) {
    float d = float(i) * 4. * k;
    if (length(S(p + normalize(vec2(1., 1.3)) * d) - c) > .12) { sh = 1. - float(i - 1) / 5.; break; }
  }
  float whip = step(hash(floor(p / (2.6 * k))), sh * sh * .6) * (1. - bare);
  float line = smoothstep(.1, .24, max(edges(p, 2.8 * k), subjectEdge(p, 3. * k)));
  float tooth = paper(p, 1.3);
  vec3 col = mix(PAPER, f, (1. - bare) * (.9 + .1 * noise(p * .08 / k)));
  col = mix(col, INK, max(line, whip * .9));
  col *= .93 + .09 * tooth;
  vec2 v = p / res - .5;
  col = mix(col, vec3(.55, .4, .2), smoothstep(.25, .75, dot(v, v) * 2.4) * .35);
  o = vec4(col, 1.);
}`;
  function banner(g, ctx, cx, cy, w, h, text) {
    const { S } = ctx, x0 = cx - w / 2, x1 = cx + w / 2, sag = 26 * S, tail = 90 * S;
    g.save();
    g.lineJoin = 'round'; g.lineWidth = 6 * S; g.strokeStyle = '#141414';
    // the tails behind, folded under, shaded red
    for (const s of [-1, 1]) {
      const ex = s < 0 ? x0 : x1, p = new ctx.env.Path2D();
      p.moveTo(ex, cy - h / 2 + 20 * S); p.lineTo(ex + s * tail, cy - h / 2 + 20 * S + sag * 0.3); p.lineTo(ex + s * tail * 0.7, cy + 20 * S + sag * 0.2);
      p.lineTo(ex + s * tail, cy + h / 2 + 20 * S + sag * 0.3); p.lineTo(ex, cy + h / 2 + 20 * S); p.closePath();
      g.fillStyle = '#c62a2a'; g.fill(p); g.stroke(p);
    }
    const p = new ctx.env.Path2D();
    p.moveTo(x0, cy - h / 2); p.quadraticCurveTo(cx, cy - h / 2 + sag, x1, cy - h / 2);
    p.lineTo(x1, cy + h / 2); p.quadraticCurveTo(cx, cy + h / 2 + sag, x0, cy + h / 2); p.closePath();
    g.fillStyle = '#f3e3b6'; g.fill(p); g.stroke(p);
    g.fillStyle = '#141414'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = ctx.font(56, '"Bodoni 72", Didot, Georgia, serif', 'bold italic');
    g.fillText(text, cx, cy + sag * 0.5);
    g.restore();
  }
  Restyle.add({
    name: 'tattoo', title: 'Tattoo flash', family: 'print',
    palette: TAT,
    post: TATTOO_POST,
    paint: { ink: '#141414', line: 3.6 },
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx;
      if (o.banner || o.title) banner(g, ctx, W / 2, 985 * S, 820 * S, 92 * S, o.banner || o.title);
      // pinholes where the sheet hung on the shop wall
      for (const [x, y] of [[40, 40], [W / S - 40, 40]]) {
        g.fillStyle = 'rgba(40,25,10,0.55)'; disc(g, x * S, y * S, 5 * S);
        g.fillStyle = 'rgba(255,240,210,0.6)'; disc(g, x * S - 1.5 * S, y * S - 1.5 * S, 2 * S);
      }
    },
  });
});
