// Handle: picking things up, carrying them, putting them down, pushing and pulling, with the body doing the work and
// the prop in the hands the whole way. A prop that jumps into a hand reads as a cut; an animator has the figure bend
// for it (a hinge at the hips with soft knees for something light, a squat with a straight back for something
// heavy), reach, close the hands on it, brace, lift with the legs, and stand up changed by the weight. Here the prop
// has a place and an angle at every moment and the hands are solved onto its grip points, so the film draws the
// prop exactly in the hands, and the feet stay planted while the body bends.
//
// Units are the figure's own: about 175 tall, feet on y = 0, y down, x forward (the way the figure faces) and z
// toward the viewer for a figure facing right, as Body3D has it. Poses come out in People's and Body3D's terms
// (lean, tilt, face, legs, arms, feet, dx, bob, side, armOut). The film draws the figure and the prop.
//
//   const P = Handle.pick({ prop: 'crate', from: 'floor', start: 0, end: 4 });   // a heavy crate: a squat
//   const F = P.at(t);
//   // F.pose goes to the figure; F.prop is { kind, at: [x, y, z], angle, roll, ...sizes } to draw the prop at
//   // (Handle.world(F.prop, q) places a point q of the prop's own frame);
//   // F.hands are [far, near], each { shape, grip: [x, y, z] or null, palm } with the hand's shape
//   B3.draw(g, look, F.pose, x, y, s, yaw, { pass: 'body' }); drawProp(F.prop); B3.draw(..., { pass: 'front' });
//
//   Handle.pick(o), Handle.put(o)   plans: picking a prop up off the floor, a table or a shelf, and putting it down.
//     o: { body, prop, from (pick) | onto (put): 'floor' | 'table' | 'shelf', top (the surface's height, negative),
//          edge (the front edge of a table or shelf), at ([x, y] where the prop rests), style: 'hinge' | 'squat' |
//          'reach' | 'up', hands (1 or 2), hand (0 far or 1 near, for one hand), carry (the carry it ends or starts
//          in), heavy (0..1, from the prop), feet ([far, near] ankle x), start, end }
//     pick times: start..down bends and reaches, down..lift grasps and braces (a heavy thing pauses at the bottom),
//     lift..up lifts and stands, up..end settles into the carry (a basket goes up onto the head, a sack onto the
//     shoulder). put runs the other way: start..lower takes it out of the carry, lower..set lowers it onto the
//     surface, set..free lets go, free..end stands up empty. Leave the inner times out to get them from the weight.
//     plan.at(t) gives the frame, plan.keys() the telling moments for an onion skin, plan.rest the resting prop.
//   Handle.carry(base, kind, o)   an overlay: changes the arms and lean of any base pose (People.stand, People.walk
//     or another module's pose) to carry a prop. kind is 'front' (a box in both arms, leaning back against it),
//     'side' (a bucket or bag hanging in one hand, the body leaning away and the free arm out), 'shoulder' (a sack on
//     the far shoulder behind the head, held by the far hand, or both with o.hands: 2), 'head' (a basket or water
//     pot on the head, steadied by the far hand, or o.hands: 0 for none) or 'cradle' (a baby across the arms, its head
//     in the crook of the far elbow). o: { body, prop, heavy, hand, hands }. It leaves the legs alone, so the base's
//     feet stay where its own module put them.
//   Handle.push(t, o), Handle.pull(t, o)   pushing a cart or a heavy door, pulling a rope or a handcart, as a stride
//     cycle (t in strides of two steps) with planted feet, the lean into it, the arms locked or bent and the back
//     leg driving. o: { body, kind, heavy, step }. The frame's travel is how far the figure has gone. A door swings
//     away on its hinge as the hands go forward with it; past about 45 degrees the hands come off and the figure
//     straightens and walks through, so a door push runs about a stride and a half.
//   Handle.stand(o)   a standing frame with the feet planted, to carry on.
//   Handle.check(src, o)   how far each hand misses its grip point on the prop, and how far the feet slide, sink
//     or hover, over a plan, a list of frames or a function of t, in units.
//   Handle.project(p, yaw, elev)   a point in figure units seen as Body3D draws it, for drawing props in the round.
//   Handle.world(prop, q), Handle.outline(prop), Handle.joints(frame), Handle.PROPS, Handle.BODY   helpers and tables.
//
// A frame is { phase, u, pose, hands: [far, near], prop, planted: [far, near], travel, layer, body }. Hand shapes are
// 'relaxed', 'open', 'hold', 'fist' and 'pinch', as js/hands.js draws them. layer says where to draw the prop for a
// figure facing right: 'back' before the figure, 'between' after Body3D's 'body' pass and before its 'front' pass
// (the far arm behind the prop, the near arm over it), 'front' after the figure. grip is where the hand holds the
// prop, palm how far past the wrist along the hand that is (Body3D draws the hand 1 to 10 past the wrist).
//
// pose.side is a lean to the figure's own right (+), drawn by rolling the whole figure about its feet as Dance.place
// does (roll = -side * sin(yaw)). Draw the prop inside that same roll. A prop hanging from one hand carries the
// opposite roll in prop.roll, so it still hangs plumb.
//
// Body3D's hand can't bend at the wrist, so it points along the forearm: a palm flat on a door shows as the fingers
// against it. People draws arms in the profile plane, so a hand target with a depth (z) reaches the same wrist in
// the picture but its elbow stays in the plane.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Handle = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const { sin, cos, atan2, hypot, sqrt, abs, max, min, PI } = Math;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => (b > a ? clamp((t - a) / (b - a), 0, 1) : t >= b ? 1 : 0);
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const ease = (t, a, b) => smooth(seg(t, a, b));
  const frac = v => v - Math.floor(v);
  const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), mul = (a, k) => a.map(v => v * k);
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), len = a => sqrt(dot(a, a));
  const unit = a => { const l = len(a) || 1; return a.map(v => v / l); };
  const mix = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const rot = (p, a) => [p[0] * cos(a) - p[1] * sin(a), p[0] * sin(a) + p[1] * cos(a)];
  const r2 = v => Math.round(v * 100) / 100;

  // ---------- bodies ----------
  // People's bone lengths, and Body3D's shoulder half-width (sh), hip half-width (hipW) and the front of the chest
  // from the spine (chest), so hands and props land where those figures draw them
  const BODY = {
    man: { torso: 54, thigh: 43, shin: 42, up: 29, fore: 27, head: 1, sh: 17, hipW: 8.5, chest: 11 },
    old: { torso: 52, thigh: 42, shin: 40, up: 28, fore: 26, head: 1, sh: 17, hipW: 8.5, chest: 11 },
    woman: { torso: 50, thigh: 40, shin: 38, up: 26, fore: 24, head: 0.95, sh: 14.5, hipW: 9, chest: 10 },
    big: { torso: 58, thigh: 44, shin: 42, up: 30, fore: 28, head: 1.08, sh: 20, hipW: 10, chest: 13 },
    child: { torso: 34, thigh: 26, shin: 25, up: 18, fore: 16, head: 0.82, sh: 10.5, hipW: 5.5, chest: 7.5 },
  };
  const bodyOf = b => (b && typeof b === 'object' ? (b.thigh ? b : Object.assign({}, BODY[b.name] || BODY.man, b)) : Object.assign({ name: b || 'man' }, BODY[b] || BODY.man));
  const sizeOf = B => B.thigh / 43;

  // People stands the lower ankle 5 above the floor. Body3D draws the foot from the heel (3.5 back and 4 below the
  // ankle, 3.4 round) to the toe (18 along the foot and 4.5 below, 2.6 round), so a flat foot's heel bottoms out at
  // 2.4: that is the floor here, and a foot on its toes pivots about the toe tip.
  const ANKLE = 5, FLOOR = 2.4, TOE = 18, PALM = 5.5, PAD = 2.5;

  // ---------- props ----------
  // sizes in figure units; heavy is 0 (a cup) .. 1 (as much as the figure can lift); carry is how it is carried
  const PROPS = {
    box: { kind: 'box', w: 34, d: 28, h: 26, heavy: 0.3, carry: 'front' },
    crate: { kind: 'box', w: 40, d: 32, h: 30, heavy: 0.85, carry: 'front' },
    shoebox: { kind: 'box', w: 26, d: 18, h: 13, heavy: 0.15, carry: 'front' },
    bucket: { kind: 'bucket', r: 11, h: 24, bail: 13, heavy: 0.6, carry: 'side' },
    bag: { kind: 'bag', w: 12, d: 26, h: 28, strap: 12, heavy: 0.35, carry: 'side' },
    sack: { kind: 'sack', l: 56, r: 13, heavy: 0.75, carry: 'shoulder' },
    basket: { kind: 'basket', r: 17, h: 15, heavy: 0.4, carry: 'head' },
    pot: { kind: 'pot', r: 13, h: 26, heavy: 0.65, carry: 'head' },
    baby: { kind: 'baby', l: 44, r: 8, heavy: 0.2, carry: 'cradle' },
    cup: { kind: 'cup', r: 3.5, h: 9, heavy: 0, carry: 'hand' },
  };
  // A preset is sized for a man and scales with the figure (a child's box is a child's size); sizes given in the
  // prop object are kept as they are.
  const SIZES = ['w', 'd', 'h', 'r', 'l', 'bail', 'strap'];
  function propOf(p, B) {
    const k = B ? sizeOf(B) : 1, base = PROPS[typeof p === 'string' ? p : p && (p.name || p.kind)] || PROPS.box, out = Object.assign({ name: typeof p === 'string' ? p : base.name }, base);
    for (const n of SIZES) if (out[n] != null) out[n] *= k;
    return typeof p === 'string' ? out : Object.assign(out, p || {});
  }
  const ONE = { bucket: 1, bag: 1, cup: 1 };
  const SOLID = { box: 1, bucket: 1, bag: 1, basket: 1, pot: 1, sack: 1, baby: 1, cup: 1 };
  // a prop's outline in its own frame (x along it, y down), for the floor and the knees; standing props have their
  // origin at the bottom centre, a sack and a baby at their middle
  function outline(P) {
    if (P.kind === 'sack') return [[-P.l / 2, -P.r], [P.l / 2, -P.r], [P.l / 2, P.r], [-P.l / 2, P.r]];
    if (P.kind === 'baby') return [[-P.r, -P.r], [P.r, -P.r], [P.r, P.r], [-P.r, P.r]];
    const hx = P.d != null ? P.d / 2 : P.r, h = P.h;
    return [[-hx, -h], [hx, -h], [hx, 0], [-hx, 0]];
  }
  // how far the prop reaches to its side across the body (z), for one held at its middle
  const halfW = P => (P.w != null ? P.w / 2 : P.kind === 'sack' ? P.r : P.kind === 'baby' ? P.l / 2 : P.r);
  // a point in the prop's frame placed in the figure's: rotated by angle in the profile plane, then moved to at
  // a point turned about the forward axis by roll, + toward the figure's right (z), as a side lean rolls it
  const rollX = (p, r) => (r ? [p[0], p[1] * cos(r) + p[2] * sin(r), -p[1] * sin(r) + p[2] * cos(r)] : p);
  // A point in the prop's frame placed in the figure's: turned by angle in the profile plane and by roll about the
  // forward axis, then moved to at. A prop hanging from a hand while the figure leans to the side carries the
  // opposite roll, so it hangs plumb once the figure is rolled.
  const world = (pr, q) => { const p = rot([q[0], q[1]], pr.angle), r = rollX([p[0], p[1], q[2] || 0], pr.roll || 0); return [pr.at[0] + r[0], pr.at[1] + r[1], pr.at[2] + r[2]]; };
  // a hanging prop re-hung from the point its grip gl is at, with a roll
  const hangFrom = (pr, gl, roll) => { const G = world(pr, gl), r = rollX(rot([gl[0], gl[1]], pr.angle).concat(gl[2] || 0), roll); return Object.assign({}, pr, { roll, at: sub(G, r) }); };
  // where the hands hold each prop, in its own frame, far hand first: 'lift' to pick it up and set it down, 'carry'
  // once it is carried. null is a hand that doesn't hold it.
  function gripsOf(P, phase, o = {}) {
    const one = (g, hand) => (hand ? [null, g] : [g, null]), hand = o.hand ?? 1;
    switch (P.kind) {
      case 'box': return [-1, 1].map(s => [P.d * 0.06, -P.h * 0.32, s * (P.w / 2 + PAD)]);
      case 'bucket': return one([0, -(P.h + P.bail), 0], hand);
      case 'bag': return one([0, -(P.h + P.strap), 0], hand);
      case 'cup': return one([0, -P.h * 0.55, 0], hand);
      case 'sack':
        // hugged round its upper middle as it stands on end; on the far shoulder, held by its front end with the far
        // hand (and the near one across the chest only when asked for two)
        if (phase === 'lift') return [-1, 1].map(s => [P.l * 0.14, 0, s * (P.r + PAD)]);
        return o.hands === 2 ? [[P.l * 0.4, P.r + 1, 0], [P.l * 0.3, -P.r - 1, 0]] : [[P.l * 0.38, P.r * 0.6, -P.r * 0.3], null];
      case 'basket': case 'pot': {
        const side = [-1, 1].map(s => [0, -P.h * 0.5, s * (P.r + PAD)]);
        if (phase === 'lift') return side;
        if (o.hands === 0) return [null, null];
        return [[0, P.kind === 'pot' ? -P.h * 0.7 : -P.h + 2, -(P.r * (P.kind === 'pot' ? 0.85 : 1) + PAD)], null];
      }
      case 'baby':
        // lying across in front, the head to the far side: scooped with a hand under the shoulders and one under the
        // bottom, then cradled with the head in the crook of the far elbow
        if (phase === 'lift') return [[0, P.r * 0.55, -P.l * 0.28], [0, P.r * 0.55, P.l * 0.2]];
        return [[0, P.r + 2, P.l * 0.14], [P.r * 0.3, P.r + 2, -P.l * 0.06]];
    }
    return [null, null];
  }
  // how each prop's grip sits in the hand: how far past the wrist along the hand, the hand's shape
  const palmOf = P => (P.kind === 'bucket' || P.kind === 'bag' ? 4.5 : PALM);
  const shapeOf = P => (P.kind === 'cup' ? 'pinch' : 'hold');

  // ---------- the figure's joints, as People and Body3D place them ----------
  // People's hip, neck point, head and shoulders for a pose: the lower ankle 5 above the floor, the torso turned by
  // lean about the hip, the shoulders a little off the neck point. Shoulders are 3D, at Body3D's shoulder width.
  function trunk(B, pose) {
    const L = pose.legs.map(([a, b], i) => {
      const h = [i ? 1.5 : -1.5, 0], k = [h[0] + sin(a) * B.thigh, cos(a) * B.thigh];
      return { h, k, an: [k[0] + sin(a - b) * B.shin, k[1] + cos(a - b) * B.shin], a, b };
    });
    const lift = max(L[0].an[1], L[1].an[1]) + ANKLE, hip = [pose.dx || 0, -lift + (pose.dy || 0) + (pose.bob || 0)];
    const legs = L.map(l => ({ hip: add(l.h, hip), knee: add(l.k, hip), ankle: add(l.an, hip), a: l.a, b: l.b }));
    const lean = pose.lean || 0, tilt = pose.tilt || 0, neck = add(hip, rot([0, -B.torso], lean));
    const head = add(neck, rot([3, -18 * B.head], lean + tilt * 0.3)), nod = lean + tilt * 0.8;
    const top = add(head, rot([0, -10.5 * B.head], nod));
    const shoulders = [0, 1].map(i => { const s = add(neck, rot([i ? 1.5 : -2.5, 3], lean)); return [s[0], s[1], (i ? 1 : -1) * B.sh]; });
    return { hip, neck, head, top, nod, lean, shoulders, legs };
  }
  // Body3D's two-bone reach in 3D, from shoulder S toward T, the elbow bowed toward pole
  function reach3(S, T, a, b, pole) {
    const d = sub(T, S), full = len(d) || 1e-6, L = clamp(full, abs(a - b) + 0.5, (a + b) * 0.999), u = mul(d, 1 / full);
    const cosA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), sinA = sqrt(1 - cosA * cosA);
    let n = sub(pole, mul(u, dot(pole, u)));
    if (len(n) < 1e-4) n = cross(u, [0, 0, 1]);
    n = unit(n);
    return { sh: S, el: add(S, add(mul(u, a * cosA), mul(n, a * sinA))), wr: add(S, mul(u, L)) };
  }
  // People's two-bone reach in the profile plane; bend 1 hangs the elbow down and back, -1 lifts it up and out
  function reach2(s, t, a, b, bend) {
    const dx = t[0] - s[0], dy = t[1] - s[1], full = hypot(dx, dy) || 1e-6, d = min(full, (a + b) * 0.999);
    const ang = atan2(dy, dx) + (bend ?? 1) * Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), r = full > d ? d / full : 1;
    return { el: [s[0] + cos(ang) * a, s[1] + sin(ang) * a], wr: [s[0] + dx * r, s[1] + dy * r] };
  }
  // an arm as Body3D draws it: a hand target with a depth reached in 3D, anything else People's arm in the profile
  // plane at the shoulder's depth, turned out by armOut and its forearm rolled by armRoll
  function armOf(B, pose, T, i) {
    const q = pose.arms[i], S = T.shoulders[i], sg = i ? 1 : -1;
    if (q && q.to && q.z != null) return reach3(S, [q.to[0], q.to[1], q.z], B.up, B.fore, q.pole || [-0.25, 1, sg]);
    let e, w;
    if (Array.isArray(q)) { e = [S[0] + sin(q[0]) * B.up, S[1] + cos(q[0]) * B.up]; w = [e[0] + sin(q[0] + q[1]) * B.fore, e[1] + cos(q[0] + q[1]) * B.fore]; }
    else { const t = q.to || [T.neck[0] + q.rel[0], T.neck[1] + q.rel[1]], A = reach2(S, t, B.up, B.fore, q.bend); e = A.el; w = A.wr; }
    let el = [e[0], e[1], S[2]], wr = [w[0], w[1], S[2]];
    const turn = (p, a) => { const dy = p[1] - S[1], dz = p[2] - S[2], c = cos(a), s = sin(a); return [p[0], S[1] + dy * c - dz * s, S[2] + dy * s + dz * c]; };
    const ao = ((pose.armOut || [])[i] || 0) * sg;
    if (ao) { el = turn(el, ao); wr = turn(wr, ao); }
    const ar = ((pose.armRoll || [])[i] || 0) * sg;
    if (ar) {
      const k = unit(sub(el, S)), v = sub(wr, el), c = cos(ar), s = sin(ar);
      wr = add(el, add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c))));
    }
    return { sh: S, el, wr };
  }
  // the point palm units past the wrist along the hand, which points along the forearm
  const handPt = (A, palm) => add(A.wr, mul(unit(sub(A.wr, A.el)), palm));
  // the wrist that puts the hand's grip, palm units along the hand, on G
  function wristFor(B, S, G, palm, pole) {
    let W = sub(G, mul(unit(sub(G, S)), palm));
    for (let k = 0; k < 8; k++) { const A = reach3(S, W, B.up, B.fore, pole); W = sub(G, mul(unit(sub(A.wr, A.el)), palm)); }
    return W;
  }
  // a hand target holding G, for People (to, bend) and for Body3D (to, z, pole)
  function gripArm(B, S, G, palm, pole, bend = 1) {
    const W = wristFor(B, S, G, palm, pole);
    return { to: [W[0], W[1]], z: W[2], pole, bend };
  }
  // Body3D's foot: its heel and toe bottoms, from the leg and the pose's foot angle
  function footOf(L, f) {
    const a = (L.a - L.b) * 0.45 - (f || 0);
    return { heel: [L.ankle[0] - 3.5, L.ankle[1] + 7.4], toe: [L.ankle[0] + TOE * cos(a), L.ankle[1] + 4.5 - TOE * sin(a) + 2.6], a };
  }

  // ---------- legs on planted feet ----------
  // a two-bone leg from the hip to an ankle target, the knee bending forward; out of reach, it points at it
  function leg2(hip, target, thigh, shin) {
    const dx = target[0] - hip[0], dy = target[1] - hip[1], d = hypot(dx, dy) || 1e-6;
    const r = min(d, (thigh + shin) * 0.9999), cosA = clamp((thigh * thigh + r * r - shin * shin) / (2 * thigh * r), -1, 1);
    const a = atan2(dy, dx) - Math.acos(cosA), knee = [hip[0] + cos(a) * thigh, hip[1] + sin(a) * thigh];
    const sa = atan2(target[1] - knee[1], target[0] - knee[0]);
    return { knee, ankle: d > thigh + shin ? [knee[0] + cos(sa) * shin, knee[1] + sin(sa) * shin] : target.slice() };
  }
  // a foot planted with its toe tip at x (so its ankle is TOE behind when flat), its heel raised by phi (radians
  // toward the toes): the ankle, and the foot's drawn angle
  function footAt(x, phi = 0) {
    return { ankle: [x - TOE * cos(phi), min(-ANKLE, FLOOR - 7.1 - TOE * sin(phi))], a: -phi };
  }
  // the legs solved from the hip to two feet ({ ankle, a } each), with People's bob that puts the hip where it was
  // asked for and Body3D's foot angles that draw each foot at its angle
  function legsTo(B, hip, feet) {
    const legs = [], ankles = [], fa = [];
    feet.forEach((f, i) => {
      const h = [hip[0] + (i ? 1.5 : -1.5), hip[1]], L = leg2(h, f.ankle, B.thigh, B.shin);
      const ta = atan2(L.knee[0] - h[0], L.knee[1] - h[1]), sa = atan2(L.ankle[0] - L.knee[0], L.ankle[1] - L.knee[1]);
      legs.push([ta, ta - sa]); ankles.push(L.ankle); fa.push((ta - (ta - sa)) * 0.45 - f.a);
    });
    return { legs, feet: fa, bob: max(ankles[0][1], ankles[1][1]) + ANKLE, dx: hip[0], knees: null };
  }
  // the hip's height standing on two feet (ankle x), knees bent by kb, hip x at hx
  function standY(B, xs, hx, kb = 0.1) {
    const r = sqrt(B.thigh * B.thigh + B.shin * B.shin + 2 * B.thigh * B.shin * cos(kb));
    return max(...xs.map((x, i) => -ANKLE - sqrt(max(0, r * r - (x - (hx + (i ? 1.5 : -1.5))) ** 2))));
  }
  // the lowest the hip can be raised to and still reach both planted ankles
  function reachY(B, hip, feet) {
    const L = (B.thigh + B.shin) * 0.995;
    return max(...feet.map((f, i) => f.ankle[1] - sqrt(max(0, L * L - (f.ankle[0] - (hip[0] + (i ? 1.5 : -1.5))) ** 2))));
  }

  // ---------- a body spec to a pose ----------
  // spec: { hip: [x, y], lean, tilt, face, side }, feet: [{ ankle, a }, ..], arms: [far, near] targets
  function poseOf(B, spec, feet, arms, extra) {
    const hip = [spec.hip[0], max(spec.hip[1], reachY(B, spec.hip, feet))], L = legsTo(B, hip, feet);
    return Object.assign({ lean: spec.lean, tilt: spec.tilt || 0, face: spec.face || 'rest', legs: L.legs, arms, feet: L.feet, dx: L.dx, bob: L.bob, side: spec.side || 0 }, extra || {});
  }
  // the centre of mass in x, roughly: head, trunk, arms (shoulder to hand), legs, and a load at m
  function comX(B, pose, hands, load) {
    const T = trunk(B, pose);
    let m = 0, x = 0;
    const put = (w, px) => { m += w; x += w * px; };
    put(0.08, T.head[0]);
    put(0.46, lerp(T.hip[0], T.neck[0], 0.45));
    T.shoulders.forEach((s, i) => put(0.05, (s[0] + (hands[i] ? hands[i][0] : s[0])) / 2));
    T.legs.forEach(l => { put(0.1, (l.hip[0] + l.knee[0]) / 2); put(0.08, (l.knee[0] + l.ankle[0]) / 2 + 3); });
    if (load) put(load.m, load.x);
    return x / m;
  }
  // the hip x that balances a spec over its feet (the middle of the feet, or the toes when it is on them)
  function balance(B, spec, feet, hands, load) {
    const target = feet.reduce((s, f) => s + f.ankle[0] + lerp(5, TOE * cos(-f.a) - 5, clamp(-f.a / 0.3, 0, 1)), 0) / feet.length;
    const hx0 = spec.hip[0];
    let hx = hx0;
    for (let k = 0; k < 6; k++) {
      const at = x => { const s = Object.assign({}, spec, { hip: [x, spec.hip[1]] }); return comX(B, poseOf(B, s, feet, [[0, 0], [0, 0]]), hands, load && { m: load.m, x: load.x + (load.rides ? x - hx0 : 0) }); };
      const c = at(hx), dc = (at(hx + 1) - c) || 0.8;
      hx -= (c - target) / dc;
    }
    return hx;
  }

  // ---------- hands that hang ----------
  // People's standing arms, and the same arm as a 3D target whose elbow stays in the profile plane, so a hand that
  // lets go of a prop comes back to hang without its elbow popping
  const HANG = [[-0.08, 0.2], [0.08, 0.25]], HANG_POLE = [-0.3, 1, 0];
  function hangAt(B, T, i, arm = HANG[i]) {
    const S = T.shoulders[i], e = [S[0] + sin(arm[0]) * B.up, S[1] + cos(arm[0]) * B.up];
    return [e[0] + sin(arm[0] + arm[1]) * B.fore, e[1] + cos(arm[0] + arm[1]) * B.fore, S[2]];
  }
  const hangArm = (B, T, i) => { const w = hangAt(B, T, i); return { to: [w[0], w[1]], z: w[2], pole: HANG_POLE, bend: 1 }; };
  // a target arm between two others, the wrist moved along a line that bows out to the arm's own side
  function mixArm(a, b, u, out = 0, i = 1) {
    const z = lerp(a.z, b.z, u) + (i ? 1 : -1) * out * sin(PI * u);
    return { to: mix(a.to, b.to, u), z, pole: mix(a.pole, b.pole, u), bend: u < 0.5 ? a.bend : b.bend };
  }

  // ---------- carrying ----------
  const POLE = {
    front: s => [-0.5, 1, s * 0.6], side: s => [-0.3, 1, s * 0.3], shoulder: s => [0.3, 1, s * 0.5], head: s => [0.2, 0.15, s],
    cradle: s => [-0.3, 1, s * 0.7], hand: s => [-0.4, 1, s * 0.3], floor: s => [-0.4, 1, s * 0.5], up: s => [0.4, 0.8, s * 0.7],
  };
  // where to draw a prop for a figure facing right: wholly to the near side of the body after it, wholly to the far
  // side before it, and otherwise between the far arm and the near one
  const layerOf = pr => (!pr || !pr.at ? 'between' : pr.at[2] - halfW(pr) > 4 ? 'front' : pr.at[2] + halfW(pr) < -4 ? 'back' : 'between');
  // the lean a carry gives the body, and how far it bends away to the side (+ to its own right), for heavy 0..1
  function carryLean(kind, heavy, hand) {
    const away = hand ? -1 : 1;
    switch (kind) {
      case 'front': return { lean: -(0.07 + 0.22 * heavy), side: 0 };
      case 'side': return { lean: 0.02, side: away * (0.06 + 0.12 * heavy) };
      case 'shoulder': return { lean: 0.05 + 0.08 * heavy, side: 0.03 + 0.05 * heavy };
      case 'head': return { lean: 0, side: 0, upright: true };
      case 'cradle': return { lean: -0.05, side: 0 };
    }
    return { lean: 0, side: 0 };
  }
  // where a carried prop sits, from the trunk: { at, angle }
  function carryPlace(kind, B, T, P, o) {
    const lean = T.lean, up = [sin(lean), -cos(lean)], fw = [cos(lean), sin(lean)], heavy = o.heavy;
    const along = (u, f) => add(T.hip, add(mul(up, u), mul(fw, f)));
    switch (kind) {
      case 'front': {
        // the back face against the belly, the bottom a little above the hip (lower when heavier), tilted with the trunk
        const p = along(B.torso * (0.12 - 0.3 * heavy), B.chest + 2 + P.d / 2);
        return { at: [p[0], p[1], 0], angle: lean * 0.8 };
      }
      case 'shoulder': {
        // across the far shoulder, front end down, a third of it in front
        const s = T.shoulders[0], p = add([s[0], s[1]], add(mul(up, P.r + 3), mul(fw, P.l * 0.1)));
        return { at: [p[0], p[1], -(B.sh + 4)], angle: lean + 0.3 };
      }
      case 'head': {
        // the bottom on the crown, on a cloth ring, level with the head
        const p = add(T.top, rot([0, -(o.pad ?? 2)], T.nod));
        return { at: [p[0], p[1], 0], angle: T.nod };
      }
      case 'cradle': {
        const p = along(B.torso * 0.5, B.chest + 2 + P.r);
        return { at: [p[0], p[1], 0], angle: lean * 0.5 };
      }
    }
    return null;
  }
  // the hug used on the way to the head or shoulder: held in front of the chest, the sack upright
  function hugPlace(B, T, P) {
    const lean = T.lean, up = [sin(lean), -cos(lean)], fw = [cos(lean), sin(lean)];
    if (P.kind === 'sack') { const p = add(T.hip, add(mul(up, B.torso * 0.42), mul(fw, B.chest + 2 + P.r))); return { at: [p[0], p[1], 0], angle: -PI / 2 - 0.12 }; }
    const p = add(T.hip, add(mul(up, B.torso * 0.32), mul(fw, B.chest + 2 + P.r)));
    return { at: [p[0], p[1], 0], angle: lean * 0.8 };
  }
  function carry(base, kind, o = {}) {
    const B = bodyOf(o.body), P = propOf(o.prop || DEFAULT_PROP[kind], B), heavy = clamp(o.heavy ?? P.heavy, 0, 1);
    const hand = o.hand ?? 1, hands = o.hands ?? (kind === 'head' || kind === 'shoulder' || kind === 'side' || kind === 'hand' ? 1 : 2);
    const lean = carryLean(kind, heavy, hand), pose = Object.assign({}, base);
    pose.arms = base.arms.slice();
    pose.armOut = (base.armOut || [0, 0]).slice();
    pose.lean = lean.upright ? (base.lean || 0) * 0.3 : (base.lean || 0) + lean.lean;
    if (lean.upright) pose.tilt = 0;
    if (kind === 'cradle') { pose.tilt = 0.3; pose.face = 'glad'; }
    pose.side = (base.side || 0) + lean.side;
    const T = trunk(B, pose), out = { phase: 'carry', u: 0, pose, prop: null, hands: [{ shape: 'relaxed', grip: null, palm: PALM }, { shape: 'relaxed', grip: null, palm: PALM }], planted: o.planted || [true, true], travel: 0, layer: 'between', body: B.name };
    if (kind === 'side' || kind === 'hand') {
      // the carrying arm hangs nearly still, out a little to clear the leg; the prop hangs plumb from the hand
      const i = hand, j = 1 - i, sw = Array.isArray(base.arms[i]) ? base.arms[i][0] * 0.2 : 0;
      // out by the side lean too, so the rolled figure keeps the prop clear of its leg
      const S = T.shoulders[i], sg = i ? 1 : -1, outA = kind === 'side' ? 0.16 + 0.08 * heavy + 1.3 * abs(lean.side) : 0.05;
      const palm = palmOf(P), k = sizeOf(B), reachL = (B.up + B.fore) * 0.975 + palm;
      const low = kind === 'side' ? [S[0] + sin(sw) * reachL, S[1] + cos(sw) * reachL * cos(outA), S[2] + sg * reachL * sin(outA)] : [S[0] + 22 * k, S[1] + 42 * k, S[2] * 0.7];
      const g = gripsOf(P, 'carry', { hand: i })[i], arm = gripArm(B, S, low, palm, POLE[kind](sg));
      const A = reach3(S, [arm.to[0], arm.to[1], arm.z], B.up, B.fore, arm.pole), G = handPt(A, palm);
      pose.arms[i] = arm;
      out.prop = hangFrom(Object.assign({}, P, { at: [G[0] - g[0], G[1] - g[1], G[2] - g[2]], angle: 0 }), g, -(pose.side || 0));
      out.hands[i] = { shape: shapeOf(P), grip: G, palm };
      if (kind === 'side') {
        // the free arm out for balance
        pose.armOut[j] = (pose.armOut[j] || 0) + 0.3 + 0.4 * heavy;
        if (Array.isArray(base.arms[j])) pose.arms[j] = [base.arms[j][0] * 0.6, max(base.arms[j][1], 0.3)];
        out.hands[j] = { shape: 'open', grip: null, palm: PALM };
      }
      out.layer = layerOf(out.prop);
      return out;
    }
    const pl = carryPlace(kind, B, T, P, { heavy, pad: o.pad });
    out.prop = Object.assign({}, P, pl);
    const grips = gripsOf(P, 'carry', { hand, hands }), palm0 = palmOf(P), Lh = (B.up + B.fore) * 0.97 + palm0 * 0.9;
    if (kind === 'head') grips.forEach((g, i) => {
      // a short arm steadies the pot lower down its side
      if (!g) return;
      for (let n = 0; n < 12 && len(sub(world(out.prop, g), T.shoulders[i])) > Lh; n++) g[1] += P.h * 0.08;
    });
    else out.prop.at = add(out.prop.at, inReach(B, T, out.prop, grips, palm0));
    grips.forEach((g, i) => {
      if (!g) return;
      const sg = i ? 1 : -1, G = world(out.prop, g), palm = palmOf(P);
      pose.arms[i] = gripArm(B, T.shoulders[i], G, palm, POLE[kind](sg), kind === 'head' ? -1 : 1);
      out.hands[i] = { shape: kind === 'head' ? 'open' : shapeOf(P), grip: G, palm };
    });
    out.layer = layerOf(out.prop);
    return out;
  }
  const DEFAULT_PROP = { front: 'box', side: 'bucket', shoulder: 'sack', head: 'basket', cradle: 'baby', hand: 'cup' };

  // ---------- standing ----------
  // o: { body, feet ([far, near] ankle x), knees (bend), lean, tilt, face, dx (the hip; balanced if left out) }
  function standSpec(B, xs, o = {}) {
    const feet = xs.map(x => footAt(x + TOE, 0)), hx = o.dx ?? (xs[0] + xs[1]) / 2 + 0.5;
    return { spec: { hip: [hx, standY(B, xs, hx, o.knees ?? 0.1)], lean: o.lean ?? 0.02, tilt: o.tilt ?? 0, face: o.face || 'rest' }, feet };
  }
  function stand(o = {}) {
    const B = bodyOf(o.body), xs = o.feet || [-6, 5], S = standSpec(B, xs, o);
    const pose = poseOf(B, S.spec, S.feet, HANG.map(a => a.slice()));
    return { phase: 'stand', u: 0, pose, hands: [0, 1].map(() => ({ shape: 'relaxed', grip: null, palm: PALM })), prop: null, planted: [true, true], travel: 0, layer: 'front', body: B.name };
  }
  // standing with a load in its carry, balanced over the feet with the load in front, knees softer when heavier
  function carryStand(B, xs, kind, P, heavy, o) {
    const kb = 0.1 + 0.14 * heavy, S = standSpec(B, xs, { knees: kb }), co = Object.assign({}, o, { body: B, prop: P, heavy });
    let base = S.spec, C;
    for (let k = 0; k < 3; k++) {
      C = carry(poseOf(B, base, S.feet, HANG.map(a => a.slice())), kind, co);
      const load = C.prop ? { m: 0.12 + 0.4 * heavy, x: C.prop.at[0], rides: true } : null;
      const hx = balance(B, { hip: base.hip, lean: C.pose.lean, tilt: C.pose.tilt || 0 }, S.feet, [null, null], load);
      base = Object.assign({}, base, { hip: [hx, standY(B, xs, hx, kb)] });
    }
    C = carry(poseOf(B, base, S.feet, HANG.map(a => a.slice())), kind, co);
    return { spec: Object.assign({}, base, { lean: C.pose.lean, tilt: C.pose.tilt || 0, face: C.pose.face || 'rest', side: C.pose.side || 0 }), feet: S.feet, C };
  }

  // how far forward a prop must move to keep its back out of the chest and the face, for a prop across the middle of
  // the body (a sack on the far shoulder sits beside the head, not in it)
  function bodyFront(B, T, y) {
    let f = -1e9;
    const lo = T.hip[1] + 6, hi = T.neck[1];
    if (y <= lo && y >= hi && lo > hi) { const v = (T.hip[1] - y) / (T.hip[1] - T.neck[1]); f = lerp(T.hip[0], T.neck[0], clamp(v, 0, 1)) + B.chest + 2; }
    const R = 10.5 * B.head + 1.5, dy = y - T.head[1];
    if (abs(dy) < R) f = max(f, T.head[0] + sqrt(R * R - dy * dy) + 1.5);
    return f;
  }
  // how far to move a prop ([dx, dz]) so it clears the chest and face: forward, or for a prop hanging from one hand,
  // out to its side
  function clearBody(B, T, pr) {
    if (abs(pr.at[2]) - halfW(pr) > 6) return [0, 0];
    let need = 0;
    const ol = outline(pr), pts = ol.concat(ol.map((p, i) => mix(p, ol[(i + 1) % ol.length], 0.5)));
    for (const q of pts) { const p = world(pr, q); need = max(need, bodyFront(B, T, p[1]) - p[0]); }
    if (!ONE[pr.kind] || need <= 0) return [need, 0];
    const sg = pr.at[2] < 0 ? -1 : 1;
    return [0, sg * max(0, B.sh - 3 + halfW(pr) + 1 - abs(pr.at[2])) * clamp(need / 4, 0, 1)];
  }
  // how far to move a prop toward the shoulders so every hand on it is within reach
  function inReach(B, T, pr, grips, palm) {
    let best = [0, 0, 0];
    grips.forEach((g, i) => {
      if (!g) return;
      const S = T.shoulders[i], G = world(pr, g), d = len(sub(G, S)), L = (B.up + B.fore) * 0.97 + palm * 0.9;
      if (d > L) { const m = mul(sub(S, G), (d - L) / d); if (len(m) > len(best)) best = m; }
    });
    return best;
  }

  // ---------- picking up and putting down ----------
  // surface heights for a man; they scale with the figure unless top is given
  const SURF = { floor: 0, table: -74, shelf: -180 };
  // How the body goes down for it. Each style is a cost over the lean, the hip's drop (scaled to the body) and the
  // heels raised onto the toes (phi): a hinge spends lean before knees, a squat knees before lean (its back
  // straight and fairly upright, the head up), a reach to a table leans a little, and a reach up rises onto the toes.
  // The pose is the cheapest that brings every grip within reach and keeps the knees out of the prop.
  const STYLES = {
    hinge: { lean: [0.2, 1.4], drop: [4, 46], phi: [0, 0], cost: (l, d) => 8 * l + d + 40 * max(0, l - 1.25) ** 2, tilt: l => -0.15 - 0.15 * l },
    squat: { lean: [0.3, 1.15], drop: [20, 62], phi: [0, 0], cost: (l, d) => 40 * (l - 0.7) ** 2 + 0.03 * (d - 44) ** 2, tilt: l => -0.55 * l },
    reach: { lean: [0, 1.1], drop: [1, 20], phi: [0, 0], cost: (l, d) => 10 * l + 2 * d, tilt: l => 0.1 * l },
    up: { lean: [-0.06, 0.45], drop: [0, 0], phi: [0.2, 0.7], cost: (l, d, f) => f + 5 * abs(l), tilt: () => -0.4 },
  };
  const GRID = {};
  function gridOf(name) {
    if (GRID[name]) return GRID[name];
    const St = STYLES[name], pts = [], n = (r, k) => (r[1] > r[0] ? Math.round((r[1] - r[0]) / k) : 0);
    for (let i = 0; i <= n(St.lean, 0.025); i++) for (let j = 0; j <= n(St.drop, 1); j++) for (let m = 0; m <= n(St.phi, 0.02); m++) {
      const l = St.lean[0] + i * 0.025, d = St.drop[0] + j, f = St.phi[0] + m * 0.02;
      pts.push({ l, d, f, c: St.cost(l, d, f) });
    }
    return (GRID[name] = pts.sort((p, q) => p.c - q.c));
  }
  function bottom(B, xs, style, grips, palm, poles, prop) {
    const St = STYLES[style], k = sizeOf(B), Lr = (B.up + B.fore) * 0.95, hx0 = (xs[0] + xs[1]) / 2;
    const box = prop.outline.map(p => world(prop, p)), bx = min(...box.map(p => p[0])), by = [min(...box.map(p => p[1])), max(...box.map(p => p[1]))];
    let best = null, bestMiss = 1e9;
    for (const q of gridOf(style)) {
      const feet = xs.map(x => footAt(x + TOE, q.f)), rise = -ANKLE - feet[0].ankle[1];
      const spec = { hip: [hx0, standY(B, xs, hx0, 0.12) + q.d * k - rise], lean: q.l, tilt: St.tilt(q.l), phi: q.f };
      spec.hip[0] = balance(B, spec, feet, grips, null);
      spec.hip[1] = max(spec.hip[1], reachY(B, spec.hip, feet));
      const T = trunk(B, poseOf(B, spec, feet, [[0, 0], [0, 0]]));
      // a knee in front of the prop's back face, at its height, is in the prop
      if (prop.onFloor && T.legs.some(l => l.knee[1] + 5 > by[0] && l.knee[1] - 5 < by[1] && l.knee[0] + 5 > bx - 1)) continue;
      const miss = max(...grips.map((g, i) => (g ? len(sub(wristFor(B, T.shoulders[i], g, palm, poles[i]), T.shoulders[i])) - Lr : -1)));
      if (miss <= 0) return { spec, feet };
      if (miss < bestMiss) { bestMiss = miss; best = { spec, feet }; }
    }
    return best;
  }
  // a path in polar terms about a pivot, so a prop swung between two places goes round the outside, not through the
  // body; bulge pushes it further out on the way
  function polar(a, b, u, bulge = 0) {
    const ra = hypot(a[0], a[1]), rb = hypot(b[0], b[1]);
    let aa = atan2(a[1], a[0]), ab = atan2(b[1], b[0]);
    if (ab - aa > PI) ab -= 2 * PI; else if (aa - ab > PI) ab += 2 * PI;
    const r = lerp(ra, rb, u) + bulge * sin(PI * u), t = lerp(aa, ab, u);
    return [cos(t) * r, sin(t) * r];
  }

  function plan(o, putting) {
    const B = bodyOf(o.body), P = propOf(o.prop, B), heavy = clamp(o.heavy ?? P.heavy, 0, 1);
    const kind = o.carry || P.carry, hand = o.hand ?? 1, hands = o.hands ?? (ONE[P.kind] ? 1 : 2);
    const surf = (putting ? o.onto : o.from) || 'floor', top = o.top ?? SURF[surf] * sizeOf(B), xs = o.feet || [-6, 5], toe = max(...xs) + TOE;
    const palm = palmOf(P), copt = { hand, hands: kind === 'head' || kind === 'shoulder' ? (o.carryHands ?? 1) : hands };
    // the end of a pick (the start of a put): standing with it in its carry
    const E = carryStand(B, xs, kind, P, heavy, copt);
    // where it rests, and the front edge of the table or shelf under it
    const ol = outline(P), back = -min(...ol.map(p => p[0])), lowY = max(...ol.map(p => p[1]));
    const edge = o.edge ?? toe + (surf === 'shelf' ? 14 : 4);
    const restX = o.at ? o.at[0] : surf === 'floor' ? toe + (P.kind === 'sack' ? P.r + 3 : back + 3) : edge + back + 2;
    const restY = o.at ? o.at[1] : top - lowY;
    const zRest = hands === 1 ? (hand ? 1 : -1) * B.hipW : 0;
    const rest = Object.assign({}, P, { at: [restX, restY, zRest], angle: P.kind === 'sack' ? -PI / 2 : 0 });
    if (P.kind === 'sack' && !o.at) rest.at[1] = top - P.l / 2;
    const liftG = gripsOf(P, 'lift', { hand }), restG = liftG.map(g => g && world(rest, g));
    const style = o.style || (surf === 'floor' ? (heavy >= 0.5 ? 'squat' : 'hinge') : surf === 'shelf' ? 'up' : 'reach');
    const poleDown = style === 'up' ? POLE.up : POLE.floor, poles = [poleDown(-1), poleDown(1)];
    // the way off the surface: up clear of it, then back off a table or shelf past its edge
    const clear = 3 + 2 * (1 - heavy), W1 = add(rest.at, [0, -clear, 0]);
    // backed off past the edge only when it will be carried lower than the surface (a bucket at the side, or anything
    // coming down off a shelf)
    const carryLow = max(...ol.map(p => world(E.C.prop, p)[1]));
    // (a prop that will hang at the side swings out to that side as it comes back off)
    const W2 = surf === 'floor' || carryLow < top - 2 ? W1 : [min(W1[0], edge - back - 1.5), W1[1], ONE[P.kind] ? E.C.prop.at[2] : W1[2]];
    const reachTo = restG.map(g => g && (style === 'up' ? add(g, [0, -clear, 0]) : g));
    const S1 = bottom(B, xs, style, reachTo, palm, poles, Object.assign({}, rest, { outline: ol, onFloor: surf === 'floor' }));
    // braced: hips set a little lower, the back set
    const S1b = { spec: Object.assign({}, S1.spec, { hip: add(S1.spec.hip, [0, 2.5 * heavy]), lean: S1.spec.lean - 0.05 * heavy }), feet: S1.feet };
    // the hug on the way to the head or shoulder
    const hoist = kind === 'head' || kind === 'shoulder';
    const Tend = trunk(B, poseOf(B, E.spec, E.feet, HANG));
    let mid = hoist ? Object.assign({}, P, hugPlace(B, Tend, P)) : E.C.prop;
    // a hanging prop is carried by its grip, then rolled plumb under the figure's side lean
    const hangG = ONE[P.kind] ? liftG[hand] : null;
    if (hangG) mid = Object.assign({}, mid, { at: sub(E.C.hands[hand].grip, hangG), angle: 0, roll: 0 });
    const carryP = E.C.prop;

    // times: forward (a pick); a put runs a pick backward
    const t0 = o.start ?? 0, t4 = o.end ?? 1, span = t4 - t0;
    const fr = { down: lerp(0.3, 0.26, heavy), brace: lerp(0.04, 0.16, heavy), lift: lerp(0.3, 0.34, heavy) };
    if (!hoist) fr.lift += 0.18;
    const R = t => t0 + t4 - t;
    let down = t0 + span * fr.down, lift = down + span * fr.brace, up = lift + span * fr.lift;
    if (!putting) { down = o.down ?? down; lift = o.lift ?? lift; up = o.up ?? up; }
    else { if (o.lower != null) up = R(o.lower); if (o.set != null) lift = R(o.set); if (o.free != null) down = R(o.free); }
    // the neck at a time in the lift, for carrying the prop with the body
    // Between two body specs the hip moves as a leg folds: the shin and thigh of a leg standing on the middle of the
    // feet turn from one pose's angles to the other's, so the knees travel one way only and never jut out mid-squat.
    const feetAt = (A, Bs, u) => A.map((f, i) => footAt(xs[i] + TOE, lerp(-f.a, -Bs[i].a, u)));
    const midAnkle = F => mix(F[0].ankle, F[1].ankle, 0.5);
    const legAngles = (hip, F) => { const A = midAnkle(F), K = leg2(hip, A, B.thigh, B.shin).knee; return [atan2(K[0] - A[0], A[1] - K[1]), atan2(K[0] - hip[0], K[1] - hip[1])]; };
    // ut and ul ease the thigh and the lean on their own: lifting, the knees get out of the way first while the back
    // keeps its angle, then the hips come through
    const specAt = (A, Bs, u, FA, FB, ut = u, ul = u) => {
      const F = feetAt(FA, FB, u), a = legAngles(A.hip, FA), b = legAngles(Bs.hip, FB), M = midAnkle(F);
      const sg = lerp(a[0], b[0], u), th = lerp(a[1], b[1], ut), K = [M[0] + sin(sg) * B.shin, M[1] - cos(sg) * B.shin];
      const hip = [K[0] - sin(th) * B.thigh, K[1] - cos(th) * B.thigh];
      return { hip, lean: lerp(A.lean, Bs.lean, ul), tilt: lerp(A.tilt || 0, Bs.tilt || 0, ul), phi: lerp(A.phi || 0, Bs.phi || 0, u), side: lerp(A.side || 0, Bs.side || 0, u), face: u < 0.5 ? A.face : Bs.face };
    };
    const liftSpec = u => {
      const e = effort(seg(u, bodyStart, 1));
      if (surf !== 'floor') return { spec: specAt(S1b.spec, E.spec, e, S1b.feet, E.feet), feet: feetAt(S1b.feet, E.feet, e) };
      return { spec: specAt(S1b.spec, E.spec, e, S1b.feet, E.feet, effort(seg(u, 0.06, 1)), effort(seg(u, 0.2, 1))), feet: feetAt(S1b.feet, E.feet, e) };
    };
    const neckOf = (spec, feet) => trunk(B, poseOf(B, spec, feet, HANG)).neck;
    // effort: a heavy thing comes off the floor slowly, then speeds up, then slows at the top
    const effort = u => { const k = 1 + 1.6 * heavy, e = u < 0.5 ? 0.5 * (2 * u) ** k : 1 - 0.5 * (2 - 2 * u) ** 2; return e; };
    // Off the floor the prop rides with the body from the first moment, as on straight arms, its x held until it is
    // clear of the floor. Off a table or shelf the arms first lift it clear and draw it back past the edge with the
    // body still, then it rides with the body, kept above the surface while it is over it.
    const bodyStart = surf === 'floor' ? 0 : 0.3, handoff = surf === 'floor' ? 0 : 0.4, Ws = surf === 'floor' ? rest.at : W2;
    const LH = liftSpec(handoff), neckHand = neckOf(LH.spec, LH.feet);
    const relMid = sub(mid.at.slice(0, 2), Tend.neck);
    function propAt(u, T) {
      const neck = T.neck, e = smooth(seg(u, handoff + (surf === 'floor' ? 0.1 : 0), 1)), angle = lerp(rest.angle, mid.angle, e);
      let at;
      if (u < handoff) at = add(mix(rest.at, W1, ease(u, 0, handoff * 0.4)), mul(sub(W2, W1), ease(u, handoff * 0.4, handoff)));
      else {
        // in the neck's frame, straight from where it left the surface to its place in front, bowed a little forward
        const r0 = sub(Ws.slice(0, 2), neckHand), rel = add(mix(r0, relMid, e), [(hoist ? 0 : 4) * sin(PI * e), 0]);
        at = [neck[0] + rel[0], neck[1] + rel[1], lerp(Ws[2], mid.at[2], ease(u, handoff, lerp(handoff, 1, 0.55)))];
        // off the floor it goes straight up past the knees before it comes in to the body
        if (surf === 'floor') { at[1] = min(at[1], rest.at[1]); at[0] = lerp(rest.at[0], at[0], smooth((rest.at[1] - at[1]) / clear) * ease(u, 0.25, 0.7)); }
      }
      const pr = Object.assign({}, P, { at, angle });
      if (u >= handoff) {
        const c = clearBody(B, T, pr); at[0] += c[0]; at[2] += c[1];
        pr.at = add(at, inReach(B, T, pr, liftG, palm));
      }
      return pr;
    }
    // the frame at forward time t
    function fwd(t) {
      const out = { phase: '', u: 0, pose: null, hands: null, prop: null, planted: [true, true], travel: 0, layer: 'between', body: B.name };
      if (t >= t4) return Object.assign(out, { phase: 'carry', u: 1, pose: E.C.pose, hands: E.C.hands, prop: E.C.prop, layer: E.C.layer });
      let spec, feet, prop, arms = [null, null], hs = [null, null];
      const strain = heavy >= 0.6;
      if (t < down) {
        // bending and reaching, the hands opening on the way
        const u = seg(t, t0, down), e = smooth(u), eh = ease(u, 0.15, 1);
        const S0 = standSpec(B, xs, { knees: 0.1 });
        spec = specAt(S0.spec, S1.spec, e, S0.feet, S1.feet); feet = feetAt(S0.feet, S1.feet, e); prop = rest;
        const T = trunk(B, poseOf(B, spec, feet, HANG));
        [0, 1].forEach(i => {
          const hang = hangArm(B, T, i);
          if (!restG[i]) { arms[i] = hang; hs[i] = { shape: 'relaxed', grip: null, palm: PALM }; return; }
          const grab = gripArm(B, T.shoulders[i], restG[i], palm, poles[i]);
          arms[i] = mixArm(hang, grab, eh, 4, i);
          hs[i] = { shape: eh > 0.35 ? 'open' : 'relaxed', grip: eh >= 1 ? restG[i] : null, palm };
        });
        Object.assign(out, { phase: 'reach', u });
      } else if (t < lift) {
        // grasped, and braced for a heavy thing: hips set, eyes shut with the strain
        const u = seg(t, down, lift), e = smooth(u / 0.7);
        spec = specAt(S1.spec, S1b.spec, e, S1.feet, S1b.feet); feet = S1.feet; prop = rest;
        if (strain && u > 0.5) spec.face = 'closed';
        Object.assign(out, { phase: 'grasp', u });
      } else if (t < up) {
        const u = seg(t, lift, up), eb = effort(seg(u, bodyStart, 1)), LS = liftSpec(u);
        spec = LS.spec; feet = LS.feet;
        if (strain && u < 0.75) spec.face = 'closed';
        if (hoist) spec.lean = lerp(S1b.spec.lean, E.spec.lean - 0.06, eb);
        const T = trunk(B, poseOf(B, spec, feet, HANG));
        prop = propAt(u, T);
        if (hangG) prop = hangFrom(prop, hangG, -(spec.side || 0));
        Object.assign(out, { phase: 'lift', u });
      } else {
        // settling into the carry: up onto the head or shoulder, the grip changing; a light dip under a heavy load
        const u = seg(t, up, t4), e = smooth(u);
        spec = Object.assign({}, E.spec);
        if (hoist) spec.lean = lerp(E.spec.lean - 0.06, E.spec.lean, e);
        else spec.hip = add(E.spec.hip, [0, 2 * heavy * sin(PI * u)]);
        feet = E.feet;
        const T = trunk(B, poseOf(B, spec, feet, HANG));
        if (hoist) {
          const rel = polar(relMid, sub(carryP.at.slice(0, 2), Tend.neck), ease(u, 0, 0.75), P.kind === 'sack' ? 6 : 12);
          prop = Object.assign({}, P, { at: [T.neck[0] + rel[0], T.neck[1] + rel[1], lerp(mid.at[2], carryP.at[2], ease(u, 0, 0.4))], angle: lerp(mid.angle, carryP.angle, ease(u, 0.1, 0.8)) });
          prop.at[0] += clearBody(B, T, prop)[0];
          prop.at = add(prop.at, inReach(B, T, prop, liftG.map((g, i) => (g && gripsOf(P, 'carry', copt)[i] ? mix(g, gripsOf(P, 'carry', copt)[i], ease(u, 0.55, 0.95)) : g)), palm));
        } else prop = Object.assign({}, carryP, { at: add(carryP.at, [0, 2 * heavy * sin(PI * u), 0]) });
        Object.assign(out, { phase: 'settle', u });
      }
      // the hands on the prop's grips (sliding from the lifting grip to the carrying one as it settles)
      if (t >= down) {
        const u = t >= up ? seg(t, up, t4) : 0, T = trunk(B, poseOf(B, spec, feet, HANG)), carryG = E.C.hands;
        [0, 1].forEach(i => {
          const sg = i ? 1 : -1, cg = gripsOf(P, 'carry', copt)[i];
          if (!liftG[i] && !cg) {
            // a free hand: hanging, then easing into the carry's free arm (out for balance beside a bucket)
            const fa = E.C.pose.arms[i];
            arms[i] = t < up ? hangArm(B, T, i) : Array.isArray(fa) ? mix(HANG[i], fa, ease(u, 0, 0.8)) : fa;
            hs[i] = t < up ? { shape: 'relaxed', grip: null, palm: PALM } : E.C.hands[i];
            return;
          }
          const gripMove = hoist ? ease(u, 0.55, 0.95) : ease(u, 0, 1);
          const local = liftG[i] && cg ? mix(liftG[i], cg, gripMove) : liftG[i] || cg;
          const pole = t < up ? mix(poles[i], POLE[kind](sg), smooth(seg(t, lift, up))) : POLE[kind](sg);
          const G = world(prop, local);
          let arm = gripArm(B, T.shoulders[i], G, palm, pole, kind === 'head' && u > 0.6 ? -1 : 1);
          let h = { shape: t < down + (lift - down) * 0.3 ? 'open' : shapeOf(P), grip: G, palm };
          if (liftG[i] && !cg) {
            // this hand lets go once the prop is up: it opens and comes down to hang
            const r = ease(u, 0.75, 1), free = E.C.pose.arms[i], hang = Array.isArray(free) ? hangArm(B, T, i) : free;
            if (r > 0) { arm = mixArm(arm, hang, r, 6, i); h = { shape: r > 0.1 ? 'open' : h.shape, grip: r > 0 ? null : G, palm }; }
            if (r >= 1) h.shape = 'relaxed';
          }
          if (!liftG[i] && cg) {
            const r = ease(u, 0, 0.6);
            arm = mixArm(hangArm(B, T, i), arm, r, 6, i);
            h = { shape: r < 1 ? 'open' : h.shape, grip: r >= 1 ? G : null, palm };
          }
          arms[i] = arm; hs[i] = h;
        });
      }
      const ao = t >= up ? (E.C.pose.armOut || [0, 0]).map(v => v * ease(t, up, up + (t4 - up) * 0.8)) : [0, 0];
      out.pose = poseOf(B, spec, feet, arms, { armOut: ao });
      out.hands = hs; out.prop = prop;
      out.resting = t < lift;
      out.layer = layerOf(prop);
      return out;
    }
    const NAMES = { reach: 'rise', grasp: 'release', lift: 'lower', settle: 'prepare', carry: 'carry' };
    function at(t) {
      if (!putting) return t <= t0 ? Object.assign(fwd(t0), { phase: 'stand' }) : fwd(t);
      const F = fwd(R(t));
      F.phase = t <= t0 ? 'carry' : t >= t4 ? 'stand' : NAMES[F.phase] || F.phase;
      // letting go: the hands hold until halfway through, then open
      if (F.phase === 'release') F.hands = F.hands.map(h => (h.grip && F.u < 0.5 ? Object.assign({}, h, { shape: 'open' }) : h));
      if (F.phase === 'rise') F.hands = F.hands.map(h => Object.assign({}, h, { shape: F.u > 0.65 ? 'relaxed' : 'open' }));
      F.u = 1 - F.u;
      return F;
    }
    // the telling moments: at the bottom with the hands on it, halfway up, and standing with it
    function keys() {
      const T = putting ? [t0 + t4 - up, t0 + t4 - (lift + up) / 2, t0 + t4 - down] : [down, (lift + up) / 2, t4];
      return T.map(t => Object.assign({ t }, at(t)));
    }
    const times = putting ? { start: t0, lower: R(up), set: R(lift), free: R(down), end: t4 } : { start: t0, down, lift, up, end: t4 };
    return Object.assign({ at, keys, rest, style, kind, heavy, body: B.name, surface: surf, top, edge }, times);
  }
  const pick = o => plan(o || {}, false);
  const put = o => plan(o || {}, true);

  // ---------- pushing and pulling ----------
  // A stride cycle with planted feet: each foot stands while the hip goes past it, its heel peeling up at the end
  // as the leg drives, then swings to its next place. t is in strides (two steps), travel is how far the figure has
  // gone, and dir 1 walks forward, -1 backward (stepping back on a rope).
  const KINDS = {
    cart: { dir: 1, step: 24, lean: 0.3, heavyLean: 0.16, foot: -6, sink: 5, duty: 0.66 },
    door: { dir: 1, step: 17, lean: 0.48, heavyLean: 0.2, foot: -10, sink: 7, duty: 0.7 },
    rope: { dir: -1, step: 15, lean: -0.32, heavyLean: -0.2, foot: 9, sink: 4, duty: 0.7 },
    handcart: { dir: 1, step: 24, lean: 0.3, heavyLean: 0.14, foot: -6, sink: 5, duty: 0.66 },
  };
  function gaitFeet(t, K, S) {
    return [0, 1].map(i => {
      const off = i ? 0 : 0.5, ph = frac(t + off), k = Math.floor(t + off), duty = K.duty;
      const plant = c => K.dir * 2 * S * (c - off + duty / 2) + K.foot;
      if (ph < duty) {
        // standing; a driving foot peels its heel up at the end, about the toe tip
        const peel = K.dir > 0 ? 0.55 * smooth(seg(ph, duty - 0.28, duty)) : 0;
        const F = footAt(plant(k) + TOE, peel);
        return { ankle: F.ankle, a: F.a, planted: true, world: true };
      }
      const v = (ph - duty) / (1 - duty), A = footAt(plant(k) + TOE, K.dir > 0 ? 0.55 : 0), Bf = footAt(plant(k + 1) + TOE, 0);
      const x = lerp(A.ankle[0], Bf.ankle[0], smooth(v)), y = lerp(A.ankle[1], Bf.ankle[1], smooth(v)) - (7 + 2 * S / 24) * sin(PI * v) ** 2;
      const a = v < 0.5 ? lerp(A.a, 0.15, smooth(v / 0.5)) : lerp(0.15, 0, smooth((v - 0.5) / 0.5));
      return { ankle: [x, y], a, planted: false, world: true };
    });
  }
  const gaitCache = new Map();
  function gait(t, o, kind) {
    const B = bodyOf(o.body), K = Object.assign({}, KINDS[kind], o.gait || {}), heavy = clamp(o.heavy ?? 0.5, 0, 1), k = sizeOf(B);
    const S = (o.step ?? K.step) * k, travel = K.dir * 2 * S * t;
    const lean = K.lean + K.heavyLean * heavy;
    const feet = gaitFeet(t, K, S).map(f => Object.assign({}, f, { ankle: [f.ankle[0] - travel, f.ankle[1]] }));
    // the hip: low and driving, a little bob, and never higher than both planted feet allow
    const base = standY(B, [-5, 5], 0, 0.1) + (K.sink + 4 * heavy) * k, bob = 1.2 * cos(4 * PI * t);
    let hy = base + bob;
    const need = reachY(B, [0, hy], feet.filter(f => f.planted).length ? feet.map(f => (f.planted ? f : { ankle: [0, -ANKLE] })) : feet);
    hy = (hy + need + sqrt((hy - need) ** 2 + 4)) / 2;
    const spec = { hip: [0, hy], lean: lean + 0.02 * sin(4 * PI * t), tilt: -lean * 0.6, face: heavy > 0.6 ? 'closed' : 'rest' };
    return { B, K, S, travel, feet, spec, heavy, k };
  }
  // where the hands hold, fixed in the travelling frame (the cart and the rope move with the figure), chosen once
  // from the shoulders over a whole stride so the arms stay locked without overreaching
  function holdsFor(o, kind) {
    const key = kind + JSON.stringify(o, (k, v) => (k === 't' ? undefined : v));
    if (gaitCache.has(key)) return gaitCache.get(key);
    const G0 = gait(0, o, kind), B = G0.B, L = B.up + B.fore, sh = [[], []], necks = [];
    for (let n = 0; n < 24; n++) { const G = gait(n / 24, o, kind), T = trunk(B, poseOf(B, G.spec, G.feet, HANG)); T.shoulders.forEach((s, i) => sh[i].push(s)); necks.push(T.neck); }
    const avg = a => a[0].map((_, j) => a.reduce((s, p) => s + p[j], 0) / a.length);
    const N = avg(necks), hipY = G0.spec.hip[1], k = G0.k;
    // the furthest each hand's shoulder ever is from a hold, over the whole stride
    const far = (H, i) => max(...sh[i].map(S => len(sub(H, S))));
    // the hold x along a line (y, z fixed) at which the further arm is at reach f of its length (plus the hand)
    const solveX = (y, zs, f, palm) => {
      let lo = N[0] - 20, hi = N[0] + 2 * L;
      for (let n = 0; n < 40; n++) { const x = (lo + hi) / 2; if (max(...zs.map((z, i) => far([x - (zs.dx ? zs.dx[i] : 0), y, z], i))) > f * L + palm) hi = x; else lo = x; }
      return lo;
    };
    let H;
    if (kind === 'cart') {
      // a handlebar at the waist, the arms locked nearly straight to it
      const y = o.handle ?? hipY - 10 * k, zs = [-(B.sh + 1), B.sh + 1], x = solveX(y, zs, 0.975, PALM * 0.85);
      H = zs.map(z => [x, y, z]);
    } else if (kind === 'door') {
      // the hands flat on the door at the chest, elbows bent, leaning in with the shoulders
      const y = N[1] + 16 * k, zs = [-(B.sh - 2), B.sh - 2], x = solveX(y, zs, 0.62, 9);
      H = zs.map(z => [x, y, z]);
    } else if (kind === 'rope') {
      // a rope at the right hip, the left (far) hand forward on it and the right behind, the arms long
      const y = hipY - 12 * k, z = B.hipW + 2, zs = [z, z];
      zs.dx = [0, 13 * k];
      const x = solveX(y, zs, 0.93, PALM * 0.85);
      H = [[x, y, z], [x - 13 * k, y + 1.5, z]];
    } else {
      // a handcart's shafts beside the hips, the arms hanging straight down to them
      const y = hipY - 3, zs = [-(B.sh + 4), B.sh + 4], x = min(N[0] + 2, solveX(y, zs, 0.975, PALM * 0.85));
      H = zs.map(z => [x, y, z]);
    }
    const out = { H, door: kind === 'door' ? { hingeZ: -48 * k, x0: H[0][0], width: 80 * k } : null };
    gaitCache.set(key, out);
    return out;
  }
  function drive(t, o, kind) {
    const G = gait(t, o, kind), { B, travel, feet } = G, holds = holdsFor(o, kind);
    // a door swings away as the hands go forward with the body; past about 45 degrees the near hand would have to
    // chase it, so the hands come off, the body straightens and the door swings on as the figure walks through
    const th = kind === 'door' ? Math.atan(travel / -holds.door.hingeZ) : 0, free = kind === 'door' ? smooth((th - 0.72) / 0.25) : 0;
    const spec = Object.assign({}, G.spec, { lean: lerp(G.spec.lean, 0.06, free), tilt: lerp(G.spec.tilt, 0, free) });
    const T = trunk(B, poseOf(B, spec, feet, HANG)), arms = [], hands = [];
    const shape = kind === 'door' ? 'open' : 'fist', palm = kind === 'door' ? 9 : PALM;
    let prop, layer = 'between';
    let H = holds.H;
    if (kind === 'door') {
      // a heavy door hinged on the far side, swinging away as the hands go forward with the body: the plane's x at
      // each hand's depth follows its angle
      const D = holds.door;
      H = H.map(h => { const xd = D.x0 + (h[2] - D.hingeZ) * Math.tan(th); return [xd - travel, h[1], h[2]]; });
      prop = { kind: 'door', hinge: [D.x0 - travel, 0, D.hingeZ], angle: th, width: D.width, height: 190 * G.k, thick: 4, at: [D.x0 - travel, 0, D.hingeZ] };
      layer = 'back';
    } else if (kind === 'cart') {
      prop = { kind: 'cart', at: [H[0][0], H[0][1], 0], angle: 0, handle: H[0][0], w: 2 * (B.sh + 4), d: 70 * G.k, h: 34 * G.k, wheel: 13 * G.k };
    } else if (kind === 'rope') {
      const dir = unit(sub(H[0], H[1])), far = add(H[0], mul([dir[0], dir[1] - 0.02, 0], 400));
      prop = { kind: 'rope', at: H[1], angle: atan2(dir[1], dir[0]), points: [[H[1][0] - 14, H[1][1] + 6, H[1][2]], [H[1][0] - 30, -1, H[1][2] + 4], [H[1][0] - 52, -1, H[1][2] + 6]], ahead: far };
    } else {
      prop = { kind: 'handcart', at: [H[0][0], H[0][1], 0], angle: 0.08, shafts: H.map(h => h.slice()), back: 60 * G.k, wheel: 18 * G.k, w: 2 * (B.sh + 4) };
      layer = 'between';
    }
    [0, 1].forEach(i => {
      const sg = i ? 1 : -1, pole = kind === 'door' ? [-0.2, 0.8, sg * 0.9] : kind === 'handcart' ? [-0.5, 1, sg * 0.3] : kind === 'rope' ? [-0.2, 1, sg * 0.6] : [-0.3, 1, sg * 0.4];
      const arm = gripArm(B, T.shoulders[i], H[i], palm, pole);
      arms.push(free > 0 ? mixArm(arm, hangArm(B, T, i), free, 4, i) : arm);
      hands.push(free > 0 ? { shape: free > 0.6 ? 'relaxed' : 'open', grip: null, palm } : { shape, grip: H[i].slice(), palm });
    });
    const pose = poseOf(B, spec, feet, arms, { armOut: [0, 0] });
    const ph = frac(t), u = ph;
    return { phase: free > 0 ? 'through' : kind, u, pose, hands, prop, planted: feet.map(f => f.planted), travel, layer, body: B.name };
  }
  const push = (t, o = {}) => drive(t, o, o.kind === 'door' ? 'door' : 'cart');
  const pull = (t, o = {}) => drive(t, o, o.kind === 'cart' || o.kind === 'handcart' ? 'handcart' : 'rope');

  // ---------- checking ----------
  // a frame's joints as the figure draws them: hands at their grip distance past the wrist, feet as Body3D draws them
  function joints(F) {
    const B = bodyOf(F.body), T = trunk(B, F.pose), arms = [0, 1].map(i => armOf(B, F.pose, T, i));
    const feet = T.legs.map((l, i) => footOf(l, (F.pose.feet || [])[i]));
    return { T, arms, feet, B };
  }
  // the signed distance from p to a polygon in the profile plane, + outside
  function sdPoly(p, poly) {
    let d = 1e9, inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[j], b = poly[i], e = [b[0] - a[0], b[1] - a[1]], w = [p[0] - a[0], p[1] - a[1]];
      const t = clamp((w[0] * e[0] + w[1] * e[1]) / (e[0] * e[0] + e[1] * e[1] || 1), 0, 1);
      d = min(d, hypot(w[0] - e[0] * t, w[1] - e[1] * t));
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) inside = !inside;
    }
    return inside ? -d : d;
  }
  // misses for one frame: hand (how far each hand's grip misses the prop's grip point), sink (anything below the
  // floor), hover (a planted foot above it), prop (the prop below the floor), knee and body (how far a knee, or the
  // chest or head, is inside the prop where they overlap in depth)
  function frameCheck(F) {
    const J = joints(F), B = J.B, r = { hand: 0, sink: 0, hover: 0, prop: 0, knee: 0, body: 0 };
    F.hands.forEach((h, i) => { if (h.grip) { const p = handPt(J.arms[i], h.palm ?? PALM), g = h.grip; r.hand = max(r.hand, len(sub(p, g.length > 2 ? g : [g[0], g[1], p[2]]))); } });
    J.feet.forEach((f, i) => {
      const low = max(f.heel[1], f.toe[1]);
      r.sink = max(r.sink, low - FLOOR);
      if (F.planted[i]) r.hover = max(r.hover, FLOOR - low);
    });
    if (F.prop && SOLID[F.prop.kind]) {
      const poly = outline(F.prop).map(p => world(F.prop, p)), zr = [F.prop.at[2] - halfW(F.prop), F.prop.at[2] + halfW(F.prop)];
      r.prop = max(0, ...poly.map(p => p[1]));
      J.T.legs.forEach((l, i) => { const z = (i ? 1 : -1) * B.hipW; if (z + 6 > zr[0] && z - 6 < zr[1]) r.knee = max(r.knee, 5 - sdPoly(l.knee, poly)); });
      if (zr[0] < 6 && zr[1] > -6) {
        for (let k = 0; k <= 8; k++) r.body = max(r.body, B.chest - sdPoly(mix(J.T.hip, J.T.neck, 0.15 + 0.85 * k / 8), poly));
        r.body = max(r.body, 10.5 * B.head - sdPoly(J.T.head, poly));
      }
    }
    return r;
  }
  // src: a plan (checked at o.n times from its start to its end), an array of frames in time order, or a function
  // of t with o.times. slide is how far a planted heel or toe moves along the floor while it is down.
  function check(src, o = {}) {
    let frames;
    if (Array.isArray(src)) frames = src;
    else if (typeof src === 'function') frames = (o.times || []).map(t => src(t));
    else { const n = o.n ?? 160, a = src.start, b = src.end; frames = Array.from({ length: n + 1 }, (_, k) => src.at(a + (b - a) * k / n)); }
    const out = { hand: 0, slide: 0, sink: 0, hover: 0, prop: 0, knee: 0, body: 0, frames: frames.length };
    const anchor = [{}, {}];
    frames.forEach(F => {
      const r = frameCheck(F);
      for (const k of ['hand', 'sink', 'hover', 'prop', 'knee', 'body']) out[k] = max(out[k], r[k]);
      const J = joints(F);
      J.feet.forEach((f, i) => {
        if (!F.planted[i]) { anchor[i] = {}; return; }
        for (const part of ['heel', 'toe']) {
          const p = f[part], x = p[0] + (F.travel || 0);
          if (abs(p[1] - FLOOR) < 0.6) { if (anchor[i][part] == null) anchor[i][part] = x; out.slide = max(out.slide, abs(x - anchor[i][part])); }
          else anchor[i][part] = null;
        }
      });
    });
    for (const k of ['hand', 'slide', 'sink', 'hover', 'prop', 'knee', 'body']) out[k] = r2(max(0, out[k]));
    return out;
  }

  // a point in figure units as Body3D draws it, turned by yaw and seen from elev above: [x, y, depth toward us]
  function project(p, yaw = 0, elev = 0.1) {
    const x = p[0] * cos(yaw) - (p[2] || 0) * sin(yaw), z = p[0] * sin(yaw) + (p[2] || 0) * cos(yaw);
    return [x, p[1] * cos(elev) + z * sin(elev), z * cos(elev) - p[1] * sin(elev)];
  }

  return { pick, put, carry, push, pull, stand, check, project, joints, outline, world, PROPS, BODY, FLOOR };
});
