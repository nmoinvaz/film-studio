// PixFig: people drawn in pixels from their joints, for pixel games and films. A figure is a few solid shapes laid
// on the bones of a pose, in a look's colours, with its face put in pixel by pixel and an ink outline round it all,
// so one figure runs, jumps, reaches and falls in any pose, at true proportions, without a frame drawn by hand.
//
//   const him = PixFig.create({ height: 44, colors: { skin: '#e2a57d', hair: '#33241f', shirt: '#ece4cf', ... },
//                               head: { glasses: '#1b1719', stubble: '#b98a6e' } });
//   const s = him.sprite(PixFig.run(0.25));          // { layer, x, y }: the sprite, and where his feet are in it
//   PixelKit.blit(fb, s.layer, footX - s.x, footY - s.y);
//
// A figure faces right. Angles are in radians from straight down, and + swings a limb forward. A leg is
// [thigh, knee] and an arm [shoulder, elbow], far one first. lean tips the body forward from the hips, tilt the
// head, and bob lifts the hips.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pixelkit.js'));
  else root.PixFig = factory(root.PixelKit);
})(typeof self !== 'undefined' ? self : this, function (PK) {
  'use strict';
  const TAU = Math.PI * 2;
  // a direction from an angle off straight down, in a layer whose y runs down
  const dir = a => [Math.sin(a), Math.cos(a)];
  // fractions of the height: where the joints are and how long and thick the parts are
  const BUILD = { head: 0.175, neck: 0.03, hip: 0.5, thigh: 0.245, shin: 0.235, foot: 0.12, upper: 0.18, fore: 0.17,
    chest: 0.2, waist: 0.17, thighW: 0.1, kneeW: 0.075, ankleW: 0.055, upperW: 0.07, foreW: 0.055 };

  // A capsule: every pixel within a radius of a segment, the radius running from r0 to r1 along it.
  function capsule(L, x0, y0, x1, y1, r0, r1, c) {
    const xa = Math.floor(Math.min(x0, x1) - Math.max(r0, r1) - 1), xb = Math.ceil(Math.max(x0, x1) + Math.max(r0, r1) + 1);
    const ya = Math.floor(Math.min(y0, y1) - Math.max(r0, r1) - 1), yb = Math.ceil(Math.max(y0, y1) + Math.max(r0, r1) + 1);
    const dx = x1 - x0, dy = y1 - y0, ll = dx * dx + dy * dy || 1;
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const px = x + 0.5 - x0, py = y + 0.5 - y0, u = PK.clamp((px * dx + py * dy) / ll, 0, 1);
      const ex = px - u * dx, ey = py - u * dy, r = r0 + (r1 - r0) * u;
      if (ex * ex + ey * ey <= r * r) PK.put(L, x, y, c);
    }
  }

  // create(look): look.height in px from the soles to the crown; look.colors: skin, skinShade, hair, hairShade,
  // shirt, shirtShade, collar, pants, pantsShade, shoe, shoeShade, ink; look.sleeves 'short' or 'long';
  // look.head: glasses (a colour, or none), lens, stubble, eye, mouth, and open for a mouth that hangs open;
  // look.build overrides the fractions in BUILD. The colours are '#hex' or packed.
  function create(look) {
    const H = look.height || 44, B = { ...BUILD, ...(look.build || {}) }, P = c => (typeof c === 'string' ? PK.pack(c) : c);
    const C = {}, raw = { skinShade: look.colors.skin, hairShade: look.colors.hair, shirtShade: look.colors.shirt, pantsShade: look.colors.pants, shoeShade: look.colors.shoe, collar: look.colors.shirt, ink: '#1a0f24', ...look.colors };
    for (const k in raw) C[k] = P(raw[k]);
    const head = look.head || {}, HC = { glasses: head.glasses && P(head.glasses), lens: P(head.lens || '#6f8fb0'), stubble: head.stubble && P(head.stubble), eye: P(head.eye || '#1b1719'), mouth: P(head.mouth || '#8a4a44') };
    const kept = new Map();

    function render(pose) {
      const pad = Math.ceil(H * 0.45), w = Math.ceil(H * 0.9) + 2 * pad, h = Math.ceil(H * 1.25) + pad, L = PK.layer(w, h);
      const fx = Math.round(w / 2), fy = h - pad;              // the point between his feet, in the layer
      const lean = pose.lean || 0, bob = pose.bob || 0;
      const hip = [fx, fy - H * B.hip - bob], up = dir(Math.PI + lean);
      const torso = H * (1 - B.hip - B.head - B.neck), chestR = H * B.chest / 2, waistR = H * B.waist / 2;
      const neck = [hip[0] + up[0] * torso, hip[1] + up[1] * torso];
      const shoulder = [neck[0] - up[0] * H * 0.035, neck[1] - up[1] * H * 0.035];
      // the bones of a leg, from the hip
      function leg([thigh, knee], side) {
        const h0 = [hip[0] + side * 0.4, hip[1]], k = h0.map((v, i) => v + dir(thigh)[i] * H * B.thigh);
        const a = k.map((v, i) => v + dir(thigh - knee)[i] * H * B.shin);
        return { h0, k, a };
      }
      function arm([sh, el], side) {
        const s0 = [shoulder[0] + side * 0.3, shoulder[1]], e = s0.map((v, i) => v + dir(sh)[i] * H * B.upper);
        const wr = e.map((v, i) => v + dir(sh + el)[i] * H * B.fore);
        return { s0, e, wr };
      }
      const legs = (pose.legs || [[0, 0], [0, 0]]).map((l, i) => leg(l, i ? 1 : -1));
      const arms = (pose.arms || [[0, 0.2], [0, 0.2]]).map((a, i) => arm(a, i ? 1 : -1));
      const sleeve = look.sleeves === 'long' ? 1 : 0.55;
      function drawLeg(g, far) {
        const pants = far ? C.pantsShade : C.pants, shoe = far ? C.shoeShade : C.shoe, fl = H * B.foot;
        capsule(L, g.h0[0], g.h0[1], g.k[0], g.k[1], H * B.thighW / 2, H * B.kneeW / 2, pants);
        capsule(L, g.k[0], g.k[1], g.a[0], g.a[1], H * B.kneeW / 2, H * B.ankleW / 2, pants);
        // the shoe runs forward from the heel, along the ground when the foot is down
        const toe = [g.a[0] + fl * 0.85, g.a[1] + H * 0.02];
        capsule(L, g.a[0] - fl * 0.15, g.a[1] + H * 0.015, toe[0], toe[1], H * 0.035, H * 0.03, shoe);
      }
      function drawArm(g, far) {
        const skin = far ? C.skinShade : C.skin, cloth = far ? C.shirtShade : C.shirt, cut = g.s0.map((v, i) => v + (g.e[i] - v) * sleeve);
        capsule(L, g.e[0], g.e[1], g.wr[0], g.wr[1], H * B.foreW / 2, H * B.foreW / 2 * 0.85, look.sleeves === 'long' ? cloth : skin);
        capsule(L, g.s0[0], g.s0[1], g.e[0], g.e[1], H * B.upperW / 2, H * B.foreW / 2, skin);
        capsule(L, g.s0[0], g.s0[1], cut[0], cut[1], H * B.upperW / 2 + 0.6, H * B.upperW / 2 + 0.4, cloth);
        // the hand
        const hd = dir((pose.arms || [[0, 0], [0, 0]])[far ? 0 : 1].reduce((a, b) => a + b, 0));
        PK.disc(L, g.wr[0] + hd[0] * 1.2, g.wr[1] + hd[1] * 1.2, H * 0.033, skin);
      }
      function drawTorso() {
        // the trousers to the belt, then the shirt over them, its back in shade
        const belt = [hip[0] + up[0] * H * 0.05, hip[1] + up[1] * H * 0.05], n = [up[1], -up[0]];
        capsule(L, hip[0], hip[1], belt[0], belt[1], waistR * 1.05, waistR, C.pants);
        const pts = [[belt[0] - n[0] * waistR, belt[1] - n[1] * waistR], [belt[0] + n[0] * waistR, belt[1] + n[1] * waistR], [shoulder[0] + n[0] * chestR, shoulder[1] + n[1] * chestR], [shoulder[0] - n[0] * chestR, shoulder[1] - n[1] * chestR]];
        PK.poly(L, pts, C.shirt);
        capsule(L, shoulder[0] - n[0] * (chestR - 1.6), shoulder[1] - n[1] * (chestR - 1.6), shoulder[0] + n[0] * (chestR - 1.6), shoulder[1] + n[1] * (chestR - 1.6), 1.7, 1.7, C.shirt);
        // the back of the shirt in shade, and a collar at the throat
        for (let k = 0; k < 2; k++) PK.line(L, pts[0][0] + n[0] * k, pts[0][1] + n[1] * k, pts[3][0] + n[0] * k, pts[3][1] + n[1] * k, C.shirtShade);
        PK.put(L, neck[0] + n[0] * 1.6 + 0.5, neck[1] + 1, C.collar); PK.put(L, neck[0] + n[0] * 0.6 + 0.5, neck[1] + 1.5, C.collar);
      }
      function drawHead() {
        const t = (pose.tilt || 0) + lean * 0.5, rx = H * B.head * 0.43, ry = H * B.head * 0.52, hu = dir(Math.PI + t);
        const c = [neck[0] + hu[0] * (H * B.neck + ry), neck[1] + hu[1] * (H * B.neck + ry)];
        capsule(L, neck[0], neck[1] + 1, c[0], c[1], H * 0.03, H * 0.03, C.skinShade);
        const x0 = Math.floor(c[0] - rx - 2), x1 = Math.ceil(c[0] + rx + 2), y0 = Math.floor(c[1] - ry - 2), y1 = Math.ceil(c[1] + ry + 2);
        const ey = Math.round(c[1] - ry * 0.05);
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const u = (x + 0.5 - c[0]) / rx, v = (y + 0.5 - c[1]) / ry;
          // the skull, with the jaw a little forward of it
          const inHead = u * u + v * v <= 1 || (v > 0.1 && v < 0.95 && u > -0.2 && u < 1.05 && (u - 0.35) * (u - 0.35) / 0.55 + (v - 0.35) * (v - 0.35) / 0.42 <= 1);
          if (!inHead) continue;
          let col = C.skin;
          // hair over the crown and down the back of the head, the hairline high at the brow
          if (v < -0.42 + Math.max(0, -u) * 0.25 || (u < -0.25 && v < 0.35) || (u < -0.55 && v < 0.6)) col = (x + y) % 5 === 0 ? C.hairShade : C.hair;
          else if (HC.stubble && v > 0.42 && u > -0.25) col = HC.stubble;
          else if (u < 0) col = C.skinShade;
          PK.put(L, x, y, col);
        }
        // an ear at the side of the head, a nose, and a mouth
        PK.put(L, Math.round(c[0] - rx * 0.12), ey + 1, C.skinShade);
        PK.put(L, Math.round(c[0] + rx) + 1, ey + 1, C.skin);
        if (head.open) { PK.rect(L, Math.round(c[0] + rx * 0.45), Math.round(c[1] + ry * 0.55), 2, 2, HC.mouth); }
        else PK.put(L, Math.round(c[0] + rx * 0.6), Math.round(c[1] + ry * 0.62), HC.mouth);
        const ex = Math.round(c[0] + rx * 0.45);
        if (HC.glasses) {
          // the near lens, framed, and the arm of the glasses back to the ear
          PK.rect(L, ex - 1, ey - 1, 4, 3, HC.glasses);
          PK.rect(L, ex, ey, 2, 1, HC.lens);
          PK.line(L, Math.round(c[0] - rx * 0.1), ey, ex - 1, ey - 1, HC.glasses);
        } else { PK.put(L, ex, ey, HC.eye); if (head.eyeWhite) PK.put(L, ex - 1, ey, P(head.eyeWhite)); }
      }
      // back to front: the far arm and leg, the body, the near leg, the head, the near arm
      drawArm(arms[0], true); drawLeg(legs[0], true);
      drawTorso(); drawLeg(legs[1], false);
      drawHead();
      if (pose.under) pose.under(L, { arms, legs, hip, shoulder, neck, H, fx, fy });
      drawArm(arms[1], false);
      if (pose.over) pose.over(L, { arms, legs, hip, shoulder, neck, H, fx, fy });
      return { layer: PK.outline(L, C.ink), x: fx + 1, y: fy + 1 };
    }
    // the same pose is drawn once and kept, by the name it is given
    function sprite(pose, name) {
      if (!name) return render(pose);
      let s = kept.get(name);
      if (!s) kept.set(name, s = render(pose));
      return s;
    }
    return { sprite, height: H, colors: C };
  }

  // ---------- poses ----------
  const stand = (o = {}) => ({ lean: 0.02, legs: [[-0.05, 0.04], [0.06, 0.04]], arms: [[-0.08, 0.22], [0.1, 0.28]], ...o });
  // a run, p the phase of a whole stride in [0, 1): the knee folds as the leg swings through, the arms swing
  // against the legs, the body leans in and lifts off each push
  function run(p, o = {}) {
    const a = p * TAU, s = Math.sin(a), lift = s => 0.25 + 1.25 * Math.max(0, Math.sin(s + 1.9));
    return { lean: 0.16, bob: 1.6 * Math.abs(Math.cos(a)), legs: [[0.7 * s, lift(a)], [-0.7 * s, lift(a + Math.PI)]],
      arms: [[-0.6 * s, 1.45 - 0.25 * s], [0.6 * s, 1.45 + 0.25 * s]], ...o };
  }
  // a walk is a run held back
  function walk(p, o = {}) {
    const a = p * TAU, s = Math.sin(a), lift = s => 0.08 + 0.55 * Math.max(0, Math.sin(s + 1.9));
    return { lean: 0.04, bob: 0.7 * Math.abs(Math.cos(a)), legs: [[0.42 * s, lift(a)], [-0.42 * s, lift(a + Math.PI)]],
      arms: [[-0.4 * s, 0.35], [0.4 * s, 0.35]], ...o };
  }
  return { create, capsule, stand, run, walk, BUILD };
});
