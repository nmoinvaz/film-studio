// Seat: sitting a side-view figure on a chair, bench, stool, bed, bike or the floor. Give it where the seat's top
// surface and front edge are and where the floor is. It rests the hips on the seat (not floating above it or sunk
// into it) and solves each leg as a two-bone chain so the feet land on the floor, or hang when the seat is too high.
// Guessing a hip height by eye is what makes seated figures look wrong, so pose every seated figure through this.
//
// Units are the figure's own, y down, x forward (the way the figure faces). Put the figure's origin at the seat's
// front edge on the floor, so seat = { top: -(seat height), edge: 0, floor: 0 }, and draw the figure there.
//
//   const S = Seat.sit({ thigh: 43, shin: 42, hipDrop: 9, ankle: 5 }, { top: -45, edge: 0, floor: 0 });
//   // S.hip, S.knees, S.ankles are joints; S.legs are [thigh angle, knee bend] pairs measured from straight down,
//   // + forward (the convention of the ink and charcoal films' figures); S.lap is where hands rest on the thighs
//   draw(figure, { seated: true, seat: -S.hip[1], dx: S.hip[0], legs: S.legs, arms: [{ to: S.lap }, ...] });
//
// A standing figure's feet are at y = 0; a seated one's hip joint sits hipDrop above the seat top (about the
// thickness of the thigh). Seat.check reports how far a solved pose misses the seat and the floor, in units.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Seat = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // a two-bone leg from the hip to an ankle target, the knee bending forward (toward +x); if the target is out of
  // reach, the leg points straight at it
  function leg(hip, target, thigh, shin) {
    const dx = target[0] - hip[0], dy = target[1] - hip[1], d = Math.hypot(dx, dy) || 1e-6;
    const reach = Math.min(d, (thigh + shin) * 0.9999), base = Math.atan2(dy, dx);
    const cosA = clamp((thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach), -1, 1);
    const a = base - Math.acos(cosA);
    const knee = [hip[0] + Math.cos(a) * thigh, hip[1] + Math.sin(a) * thigh];
    const sa = Math.atan2(target[1] - knee[1], target[0] - knee[0]);
    const ankle = d > thigh + shin ? [knee[0] + Math.cos(sa) * shin, knee[1] + Math.sin(sa) * shin] : target.slice();
    return { knee, ankle, reached: d <= thigh + shin };
  }
  // joint points to [thigh angle, knee bend], angles from straight down, + forward
  function angles(hip, knee, ankle) {
    const ta = Math.atan2(knee[0] - hip[0], knee[1] - hip[1]), sa = Math.atan2(ankle[0] - knee[0], ankle[1] - knee[1]);
    return [ta, ta - sa];
  }

  // body: { thigh, shin, hipDrop (hip joint above the seat surface), ankle (ankle joint above the floor),
  //         hipBack (hip joint behind the front edge; default 0.8 of the thigh), hipSpread (the two hips apart in x) }
  // seat: { top, edge, floor } as above
  // o: { reach (feet forward of straight-under-the-knee, in units; negative tucks them under the seat),
  //      spread (front foot ahead of the back one), feet ([x, y] to plant the feet somewhere else, like bike pegs),
  //      back (override of hipBack), dangle (let the feet hang even if they could reach the floor) }
  function sit(body, seat, o = {}) {
    const { thigh, shin } = body, drop = body.hipDrop ?? thigh * 0.2, ankleUp = body.ankle ?? 5;
    const back = o.back ?? body.hipBack ?? thigh * 0.8, hs = (body.hipSpread ?? 3) / 2;
    const hip = [seat.edge - back, seat.top - drop];
    const floorY = (o.feet ? o.feet[1] : seat.floor) - ankleUp;
    const out = { hip, knees: [], ankles: [], legs: [], dangling: false };
    [-1, 1].forEach((side, i) => {
      const h = [hip[0] + side * hs, hip[1]];
      let target;
      if (o.feet) target = [o.feet[0] + (i ? (o.spread ?? 0) : 0), floorY];
      else target = [h[0] + thigh * 0.97 + (o.reach ?? 0) + (i ? (o.spread ?? 4) : 0), floorY];
      let L;
      // the feet hang only when the floor is further below the hip than the leg is long; a target that is merely
      // too far forward gets a straight leg pointing at it
      if (o.dangle || target[1] - h[1] > (thigh + shin) * 0.985) {
        // too high for the feet to reach: the thigh along the seat and the shin hanging, swung a little forward
        const knee = [h[0] + thigh * 0.98, h[1] + thigh * 0.18];
        const sw = (o.swing ?? 0.15) + (i ? 0.08 : 0);
        L = { knee, ankle: [knee[0] + Math.sin(sw) * shin, knee[1] + Math.cos(sw) * shin], reached: false };
        out.dangling = true;
      } else L = leg(h, target, thigh, shin);
      out.knees.push(L.knee);
      out.ankles.push(L.ankle);
      out.legs.push(angles(h, L.knee, L.ankle));
    });
    // where hands rest: on top of the thighs, about two thirds of the way to the knees
    const k = out.knees[1];
    out.lap = [hip[0] + (k[0] - hip[0]) * 0.65, hip[1] + (k[1] - hip[1]) * 0.65 - drop];
    out.knee = k;
    out.seat = -hip[1];
    out.dx = hip[0];
    return out;
  }
  // sitting on the floor itself (or a mattress, the bed of a truck, a step): the seat top is the floor, and the
  // knees come up; o.knees 0 (legs out) .. 1 (hugged to the chest)
  function floor(body, y = 0, o = {}) {
    const k = clamp(o.knees ?? 0.8, 0, 1), L = (body.thigh + body.shin) * 0.97 - 6;
    const D = L * (1 - k) + body.thigh * 0.5 * k;
    return sit(body, { top: y, edge: 0, floor: y }, { back: 0, spread: 3, ...o, reach: D - body.thigh * 0.97 });
  }
  // how far a pose misses: sink (> 0 when the hips are sunk into the seat), float (> 0 when they hover above it),
  // feet (how far the lowest ankle is from its floor, + below), overhang (the knee behind the front edge)
  function check(S, body, seat) {
    const drop = body.hipDrop ?? body.thigh * 0.2, bottom = S.hip[1] + drop;
    const lowest = Math.max(...S.ankles.map(a => a[1])) + (body.ankle ?? 5);
    return {
      sink: +(bottom - seat.top).toFixed(2) > 0 ? +(bottom - seat.top).toFixed(2) : 0,
      float: +(seat.top - bottom).toFixed(2) > 0 ? +(seat.top - bottom).toFixed(2) : 0,
      feet: S.dangling ? 0 : +(lowest - seat.floor).toFixed(2),
      overhang: +(seat.edge - S.knee[0]).toFixed(2) > 0 ? +(seat.edge - S.knee[0]).toFixed(2) : 0,
    };
  }
  return { sit, floor, leg, angles, check };
});
