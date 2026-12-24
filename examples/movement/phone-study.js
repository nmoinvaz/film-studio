// Phone study: a tap, and what is on the screen, through js/phone.js, drawn by js/brush.js.
// t in [0, 8)           a message drops in, the finger opens the app at 3 on its icon, and the talk goes on
// t in [100, 101)       the tap at 0.5, 0.2 and 0 s before it lands, and 0.08, 0.16 and 0.5 s after
// t in [200, 201)       the home screen, the lock screen, a talk and a call
// t in [300, 301)       two phones in ink, in charcoal and in flat colour, turned and tipped
const PhoneStudy = { create(env) {
  const ch = Charcoal.create(env, { ink: [30, 30, 36], paper: [238, 233, 222], tooth: 0.25 }), pen = Ink.create(env), HN = Hand2D.create(env);
  const W = 960, H = 540, S = env.width / W, P = Phone.create(env, { apps: ['mail', 'camera', 'photos', 'music', 'maps', 'chat', 'weather', 'video', 'shop', 'games', 'food', 'notes'], dock: ['call', 'clock', 'wallet', 'car'] });
  const TAP = 3, tap = P.tap({ at: TAP, app: 'chat' }), NOTE = [{ at: 0.6, from: 'Ana', text: 'Are you coming up to the roof?' }];
  const LINES = [{ at: -9, text: 'Are you coming up to the roof?' }, { at: 4.2, me: true, text: 'On my way' }, { at: 5.6, typing: 0.8, text: 'Bring the blanket, it is cold' }];
  const hand = (g, at, s) => P.hand(HN, g, at, s, { sleeve: '#7a3b46' });
  const screen = t => { const s = tap(t), base = t < 2.1 ? P.lock({ time: '9:41', date: 'Saturday 9 May', t, notes: NOTE }) : P.home({ time: '9:41', battery: 38, ...s }); return P.open(base, s, P.chat({ t, name: 'Ana', battery: 38, lines: LINES })); };
  const back = (ctx, c = '#d9d2c4') => { ctx.setTransform(S, 0, 0, S, 0, 0); ctx.fillStyle = c; ctx.fillRect(0, 0, W, H); };
  function live(ctx, t) { back(ctx, '#33405a'); const at = Phone.place({ at: [430, 240], h: 400, turn: 0.24, tip: 0.12, roll: -0.05 }); P.draw(Brush.flat(ctx), at, screen(t)); hand(ctx, at, tap(t)); }
  function keys(ctx) {
    back(ctx, '#33405a');
    [-0.5, -0.2, 0, 0.08, 0.16, 0.5].forEach((d, i) => {
      const x = i * 160, at = Phone.place({ at: [x + 104, 430], h: 800 }), t = TAP + d;
      ctx.save(); ctx.beginPath(); ctx.rect(x + 2, 20, 156, 500); ctx.clip(); P.draw(Brush.flat(ctx), at, screen(t)); hand(ctx, at, tap(t)); ctx.restore();
    });
  }
  function screens(ctx) {
    back(ctx); const B = Brush.flat(ctx);
    [P.home({ battery: 38, app: 'music', lit: 1 }), P.lock({ time: '9:41', date: 'Saturday 9 May', notes: [...NOTE, { from: 'Mum', text: 'Dinner is at seven, everyone is here already', app: 'mail' }] }), P.chat({ name: 'Ana', t: 5.3, lines: LINES }), P.call({ name: 'Dad' })]
      .forEach((items, i) => P.draw(B, Phone.place({ at: [130 + i * 233, 270], h: 470 }), items));
  }
  const panel = env.makeCanvas(env.width, env.height), pc = panel.getContext('2d');
  function three(ctx) {
    const third = env.width / 3, at = [[90, 0.45, -0.12], [232, -0.3, 0.08]].map(([x, turn, roll]) => Phone.place({ at: [x, 270], h: 330, turn, tip: 0.2, roll })), talk = [P.chat({ name: 'Ana', lines: LINES }), P.home({ battery: 38, app: 'music', lit: 1 })];
    const both = B => talk.forEach((items, i) => P.draw(B, at[i], items));
    [g => { pen.begin(g); both(Brush.ink(pen, g)); }, g => { const c = ch.begin(0); both(Brush.charcoal(ch, c)); ch.finish(g); }, g => { back(g); both(Brush.flat(g)); }]
      .forEach((paint, i) => { pc.setTransform(1, 0, 0, 1, 0, 0); pc.clearRect(0, 0, env.width, env.height); paint(pc); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(panel, 0, 0, third, env.height, i * third, 0, third, env.height); });
  }
  return { draw(ctx, t) { if (t >= 300) three(ctx); else if (t >= 200) screens(ctx); else if (t >= 100) keys(ctx); else live(ctx, t); } };
} };
