// Kanlı Han v3 — ses ve kişiye özel tam ekran efektler (tuval tabanlı parçacık motoru).
// Sunucu her oyuncuya yalnızca kendi efektlerini (you.fx) gönderir; burada sadece onlar oynatılır.
// Örn. kurt adamın öldürdüğü kişi pençe izlerini görür; Hekim birini kurtarınca ikisi de canlanma sahnesini görür.
(function () {
  const rnd = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  const Q = () => store.get('kh_q') || 'high';
  const QF = () => ({ high: 1, mid: .6, low: .3 }[Q()] || 1); // parçacık çarpanı
  const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  const clamp01 = (t) => Math.min(1, Math.max(0, t));

  // ================= SES (WebAudio, dosya yok) =================
  let ac = null;
  const unlock = () => {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    if (!ac) ac = new A(); if (ac.state === 'suspended') ac.resume();
  };
  document.addEventListener('pointerdown', unlock, { passive: true });
  const muted = () => store.get('kh_mute') === '1';
  const ready = () => ac && ac.state === 'running' && !muted() && !document.hidden;
  function tone(type, from, to, dur, vol, delay = 0) {
    if (!ready()) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + delay;
    o.type = type; o.connect(g); g.connect(ac.destination);
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.start(t); o.stop(t + dur + .05);
  }
  function noise(freq, dur, vol, delay = 0, type = 'lowpass') {
    if (!ready()) return;
    const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = buf; f.type = type; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(ac.destination); s.start(ac.currentTime + delay);
  }
  const arp = (fs, gap, dur, vol, type = 'sine') => fs.forEach((f, i) => tone(type, f, f, dur, vol, i * gap));
  const heart = (d) => { tone('sine', 70, 40, .18, .7, d); tone('sine', 62, 38, .2, .55, d + .22); };
  const SFX = {
    tap: () => tone('triangle', 520, 640, .07, .05),
    pick: () => tone('sine', 660, 880, .09, .07),
    join: () => arp([523, 784], .08, .2, .06),
    night: () => { tone('sine', 196, 147, 2.2, .14); tone('sine', 294, 220, 2.2, .06, .15); noise(500, 1.6, .15); },
    day: () => arp([392, 523, 659, 784], .12, .6, .08, 'triangle'),
    vote: () => [0, .32, .64].forEach(d => { tone('sine', 110, 55, .3, .5, d); noise(900, .1, .3, d); }),
    tie: () => { tone('sawtooth', 220, 210, .7, .07); tone('sawtooth', 233, 220, .7, .07, .35); },
    win: () => arp([523, 659, 784, 1047, 1319], .1, .7, .09, 'triangle'),
    lose: () => [0, .5, 1].forEach((d, i) => tone('triangle', [330, 294, 220][i], [320, 280, 196][i], .9, .1, d)),
    tick: () => tone('square', 1200, 1200, .04, .03),
    thunder: () => { noise(140, 2.6, 1.1); noise(400, .5, .5, .05); noise(90, 3, .8, .4); },
    howl: () => { tone('triangle', 300, 560, .7, .045); tone('triangle', 560, 610, 1.3, .045, .7); tone('triangle', 610, 360, 1.3, .04, 2); tone('sine', 1120, 1220, 1.3, .012, .7); },
    gust: () => noise(700, 1.8, .25, 0, 'bandpass'),
    heartbeat: () => [0, .9].forEach(heart),
    claw: () => { [0.15, .38, .61].forEach(d => { noise(2600, .28, .9, d, 'bandpass'); noise(600, .2, .5, d); }); tone('sawtooth', 150, 45, 1.2, .3, .1); tone('sawtooth', 90, 50, 1.4, .25, .8); },
    stab: () => { noise(5200, .15, .8, .05, 'highpass'); noise(4200, .18, .8, .35, 'highpass'); tone('sine', 110, 35, .8, .6, .4); },
    poison: () => { [0, .18, .34, .52, .75, .95, 1.2].forEach(d => tone('sine', rnd(180, 420), rnd(500, 900), .16, .13, d)); tone('sawtooth', 200, 60, 2.2, .07, .6); },
    plaguedeath: () => { tone('sawtooth', 160, 40, 2.2, .18); [0, .4, .9].forEach(d => noise(600, .3, .5, d, 'bandpass')); for (let i = 0; i < 8; i++) tone('sawtooth', rnd(180, 260), rnd(180, 260), .3, .02, rnd(0, 2)); },
    healed: () => { tone('sine', 880, 880, 1.2, .06); heart(1); heart(1.8); arp([523, 659, 784, 1047, 1319], .12, 1.2, .1, 'triangle'); },
    shield: () => { [880, 1320, 1975, 2640].forEach((f, i) => tone('square', f, f * .97, .6, .05, .25 + i * .05)); noise(3000, .2, .7, .25, 'highpass'); },
    armor: () => { tone('sawtooth', 90, 180, .6, .25, .1); tone('sine', 140, 40, .7, .6, .35); noise(2400, .5, .6, .4, 'highpass'); },
    sorrow: () => { [0, 1.2, 2.4].forEach(d => [220, 262, 330].forEach(f => tone('triangle', f, f * .93, 1.3, .08, d))); },
    holy: () => arp([392, 494, 587, 784, 988, 1175], .09, 2, .09, 'triangle'),
    purify: () => { arp([988, 784, 587, 392], .1, 1.4, .1, 'triangle'); tone('sine', 90, 30, 1.2, .5, .3); },
    jail: () => { [0.2, .5, .8].forEach(d => { tone('square', 190, 80, .25, .14, d); noise(1800, .2, .6, d, 'bandpass'); }); },
    seal: () => [.1, .22, .34, .5, .8].forEach(d => noise(3200, .12, .6, d, 'bandpass')),
    vision: () => { arp([440, 554, 659, 880, 1109], .16, 1.3, .08); tone('sine', 200, 900, 1.6, .05); },
    scales: () => arp([660, 495, 660, 880], .22, .7, .1, 'triangle'),
    lantern: () => { noise(900, .9, .2, 0, 'bandpass'); tone('triangle', 330, 392, 1, .08, .3); },
    oil: () => [.1, .4, .62, .95, 1.3].forEach(d => tone('sine', 300, 90, .2, .2, d)),
    grave: () => { noise(300, 1.4, .7); tone('sine', 98, 65, 2, .3, .4); tone('sine', 400, 600, 2, .03, 1); },
    target: () => { tone('square', 700, 700, .1, .08); tone('square', 700, 700, .1, .08, .25); tone('sawtooth', 200, 90, .7, .15, .5); },
    axe: () => { noise(2500, .35, .6, .35, 'highpass'); tone('sine', 120, 30, .9, .7, .55); arp([392, 523, 659, 784], .1, .8, .1, 'triangle'); },
    gavel: () => [.3, .62].forEach(d => { tone('sine', 220, 60, .3, .8, d); noise(1200, .12, .6, d); }),
    jester: () => arp([523, 784, 659, 988, 784, 1319, 1047, 1568], .09, .25, .1, 'square'),
    curse: () => { tone('sawtooth', 500, 60, 2, .15); tone('sawtooth', 508, 58, 2, .15); },
    rope: () => { noise(500, 1, .4, .2, 'bandpass'); tone('sine', 140, 35, 1.4, .5, 1); noise(200, .6, .9, 1); },
    horn: () => [0, .45].forEach(d => { tone('sawtooth', 233, 233, .4, .12, d); tone('sawtooth', 349, 349, .4, .09, d); }),
    feast: () => { tone('sawtooth', 280, 560, .7, .06); tone('triangle', 560, 300, 1.4, .14, .65); tone('sawtooth', 300, 800, 1.6, .05, .3); },
    plague: () => [0, .2, .45].forEach(d => tone('sawtooth', 120, 80, .35, .1, d)),
    fever: () => { [0, .35].forEach(d => noise(700, .25, .6, d, 'bandpass')); heart(.2); heart(.7); },
    brew: () => [0, .12, .26, .38, .55, .7].forEach(d => tone('sine', rnd(250, 500), rnd(600, 1000), .12, .11, d)),
    priest: () => { [0.2, 2.2, 4.2].forEach(d => [165, 330, 494].forEach((f, i) => tone('sine', f, f * .99, 1.9, .12 / (i + 1), d))); tone('sine', 90, 30, 1.3, .5, 5.8); }
  };
  SFX.keys = SFX.jail;
  const play = (n) => { try { SFX[n] && SFX[n](); } catch (e) {} };
  function buzz(p) { try { if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(p); } catch (e) {} }

  // ================= TUVAL MOTORU =================
  let host = null, cv = null, g = null, W = 0, H = 0, DPR = 1;
  function mount() {
    host = document.createElement('div'); host.className = 'fxs';
    cv = document.createElement('canvas'); host.appendChild(cv);
    host.insertAdjacentHTML('beforeend', '<div class="fxs-text"><b></b><span></span><small>dokun: geç</small></div><div class="fxs-bar"></div>');
    document.body.appendChild(host);
    DPR = Math.min(devicePixelRatio || 1, Q() === 'high' ? 2 : Q() === 'mid' ? 1.25 : 1);
    W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR;
    g = cv.getContext('2d'); g.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  // parçacıklar
  function P(o) { return Object.assign({ x: W / 2, y: H / 2, vx: 0, vy: 0, g: 0, drag: 0, life: 1, age: 0, size: 4, color: '#fff', shape: 'dot', rot: 0, vr: 0, fade: true, grow: 0 }, o); }
  function stepParts(ps, dt) {
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i]; p.age += dt; if (p.age >= p.life) { ps.splice(i, 1); continue; }
      p.vy += p.g * dt; p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.size += p.grow * dt;
    }
  }
  function drawParts(ps) {
    for (const p of ps) {
      const a = p.fade ? 1 - p.age / p.life : 1; if (a <= 0) continue;
      g.globalAlpha = Math.min(1, a);
      if (p.shape === 'dot') { g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, Math.max(.1, p.size), 0, TAU); g.fill(); }
      else if (p.shape === 'drop') { g.fillStyle = p.color; g.save(); g.translate(p.x, p.y); g.rotate(Math.atan2(p.vy, p.vx) - Math.PI / 2); g.beginPath(); g.ellipse(0, 0, p.size * .7, p.size * (1 + Math.min(2, Math.hypot(p.vx, p.vy) / 300)), 0, 0, TAU); g.fill(); g.restore(); }
      else if (p.shape === 'spark') { g.strokeStyle = p.color; g.lineWidth = p.size; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * .04, p.y - p.vy * .04); g.stroke(); }
      else if (p.shape === 'text') { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.font = `${p.size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.ch, 0, 0); g.restore(); }
      else if (p.shape === 'rect') { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.color; g.fillRect(-p.size, -p.size * .5, p.size * 2, p.size); g.restore(); }
      else if (p.shape === 'smoke') { const r = Math.max(1, p.size); const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); gr.addColorStop(0, p.color); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(p.x - r, p.y - r, r * 2, r * 2); }
    }
    g.globalAlpha = 1;
  }
  const N = (n) => Math.max(1, Math.round(n * QF()));
  function bg(c0, c1, a = 1) { const gr = g.createRadialGradient(W / 2, H * .45, 0, W / 2, H * .45, Math.max(W, H) * .8); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.globalAlpha = a; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  function vignette(color, strength) { const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .25, W / 2, H / 2, Math.max(W, H) * .75); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, color); g.globalAlpha = clamp01(strength); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  function emoji(ch, x, y, size, rot = 0, a = 1) { if (a <= 0 || size <= 0) return; g.save(); g.globalAlpha = clamp01(a); g.translate(x, y); g.rotate(rot); g.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 0, 0); g.restore(); }
  function rays(x, y, n, color, rot, len, a) { g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = clamp01(a); for (let i = 0; i < n; i++) { g.rotate(TAU / n); const gr = g.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(len, -len * .08); g.lineTo(len, len * .08); g.fill(); } g.restore(); g.globalAlpha = 1; }
  function ring(x, y, r, w, color, a) { if (a <= 0) return; g.globalAlpha = clamp01(a); g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.stroke(); g.globalAlpha = 1; }
  let shakeAmt = 0;
  const shake = (a) => { shakeAmt = Math.max(shakeAmt, a); if (window.Scene3D && Scene3D.shake) Scene3D.shake(a / 30); };

  // ---------- pençe izi: yırtık kenarlı yara şekli ----------
  function gash(x0, y0, x1, y1, w, prog, seedv) {
    const n = 26, pts = [], len = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
    let s = seedv; const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    for (let i = 0; i <= n; i++) {
      const k = i / n, t = k * prog;
      const bulge = Math.sin(Math.PI * k) * w * (1 - Math.abs(k - .45) * .8);
      pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, Math.max(1, bulge), (r() - .5) * w * .35]);
    }
    g.beginPath();
    pts.forEach(([x, y, b, j], i) => { const px = x + nx * (b + j), py = y + ny * (b + j); i ? g.lineTo(px, py) : g.moveTo(px, py); });
    for (let i = pts.length - 1; i >= 0; i--) { const [x, y, b, j] = pts[i]; g.lineTo(x - nx * (b * .9 - j * .5), y - ny * (b * .9 - j * .5)); }
    g.closePath();
  }
  function drawGash(x0, y0, x1, y1, w, prog, sd) {
    g.save();
    if (Q() !== 'low') { g.shadowColor = 'rgba(255,0,20,.8)'; g.shadowBlur = 18; }
    gash(x0, y0, x1, y1, w * 1.25, prog, sd); g.fillStyle = '#3a0006'; g.fill();
    g.shadowBlur = 0;
    gash(x0, y0, x1, y1, w, prog, sd + 7);
    const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, '#7a0010'); gr.addColorStop(.5, '#d0142c'); gr.addColorStop(1, '#6a000c');
    g.fillStyle = gr; g.fill();
    gash(x0 + 2, y0 + 1, x1 + 2, y1 + 1, w * .35, prog, sd + 3); g.fillStyle = 'rgba(255,140,150,.55)'; g.fill(); // ıslak parlaklık
    g.restore();
  }

  // ================= SAHNELER =================
  // her sahne: { k: tema, dur, t: başlık, s: alt yazı, init(S), draw(S, t, dt) }
  const SC = {};
  // --- KURT ADAM SALDIRISI: üç pençe izi ekranı yırtar, kan sıçrar ve akar ---
  SC.claw = { k: 'death', dur: 5200, t: 'PARÇALANDIN', s: 'Bir kurt adam kapını kırdı...',
    init(S) {
      S.ps = []; S.drips = [];
      S.cl = [0, 1, 2].map(i => ({ x0: W * (.62 + i * .16), y0: -30, x1: W * (.0 + i * .17), y1: H * (.8 + i * .06), at: .7 + i * .16, sd: 13 + i * 31, done: false }));
    },
    draw(S, t, dt) {
      bg('rgba(40,0,6,.82)', 'rgba(0,0,0,.95)', clamp01(t * 4));
      // karanlıkta parlayan kurt gözleri, sonra saldırı
      if (t < 1) { const a = Math.sin(clamp01(t / 1) * Math.PI); [-26, 26].forEach(dx => { g.globalAlpha = a; const gr = g.createRadialGradient(W / 2 + dx, H * .3, 0, W / 2 + dx, H * .3, 28); gr.addColorStop(0, '#ffe066'); gr.addColorStop(.3, '#ff6a00'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(W / 2 + dx - 28, H * .3 - 28, 56, 56); }); g.globalAlpha = 1; }
      if (t > .68 && t < .76) { g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, 0, W, H); }
      const w = Math.min(W, H) * .045;
      S.cl.forEach(c => {
        const p = ease((t - c.at) / .14); if (p <= 0) return;
        drawGash(c.x0, c.y0, c.x1, c.y1, w, p, c.sd);
        if (!c.done && p >= 1) {
          c.done = true; shake(26); buzz([120, 40, 160]);
          for (let i = 0; i < N(60); i++) { const tt = Math.random(); S.ps.push(P({ x: c.x0 + (c.x1 - c.x0) * tt, y: c.y0 + (c.y1 - c.y0) * tt, vx: rnd(-420, 420), vy: rnd(-380, 120), g: 1300, drag: .6, life: rnd(.6, 1.4), size: rnd(1.5, 5), color: Math.random() < .5 ? '#c0102a' : '#7a0010', shape: 'drop' })); }
          for (let i = 0; i < N(7); i++) { const tt = rnd(.2, .95); S.drips.push({ x: c.x0 + (c.x1 - c.x0) * tt + rnd(-6, 6), y: c.y0 + (c.y1 - c.y0) * tt, len: 0, sp: rnd(30, 90), max: rnd(60, 220), w: rnd(3, 7) }); }
        }
      });
      S.drips.forEach(d => { d.len = Math.min(d.max, d.len + d.sp * dt); g.fillStyle = '#9a0018'; g.fillRect(d.x - d.w / 2, d.y, d.w, d.len); g.beginPath(); g.arc(d.x, d.y + d.len, d.w * .8, 0, TAU); g.fill(); });
      stepParts(S.ps, dt); drawParts(S.ps);
      vignette('rgba(120,0,10,1)', .55 + Math.sin(t * 7) * .15);
    } };
  // --- BIÇAK ---
  SC.stab = { k: 'death', dur: 4400, t: 'BIÇAKLANDIN', s: 'Karanlıkta bir çelik parladı',
    init(S) { S.ps = []; S.hit = false; },
    draw(S, t, dt) {
      bg('rgba(20,0,4,.85)', 'rgba(0,0,0,.96)', clamp01(t * 4));
      if (t > .1 && t < .4) { const x = W * (1.2 - (t - .1) * 4.5); g.save(); g.translate(x, H * .45); g.rotate(-.45); const gr = g.createLinearGradient(-120, 0, 120, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-160, -2, 320, 4); g.restore(); }
      const p = ease((t - .35) / .14);
      if (p > 0) drawGash(-20, H * .64, W + 20, H * .34, Math.min(W, H) * .035, p, 77);
      if (p >= 1 && !S.hit) { S.hit = true; shake(22); for (let i = 0; i < N(90); i++) S.ps.push(P({ x: W * rnd(.3, .7), y: H * rnd(.45, .52), vx: rnd(-200, 500), vy: rnd(-700, -100), g: 1400, life: rnd(.7, 1.5), size: rnd(2, 6), color: '#b0102a', shape: 'drop' })); }
      stepParts(S.ps, dt); drawParts(S.ps);
      emoji('🔪', W / 2, H * .22, 90, -.6 + Math.sin(t * 2) * .05, clamp01((t - .5) * 3));
      vignette('rgba(100,0,10,1)', .6);
    } };
  // --- ZEHİR: yeşil dalgalar, kabarcıklar ---
  SC.poison = { k: 'death', dur: 4800, t: 'ZEHİRLENDİN', s: 'Bardağın tadı tuhaftı...',
    init(S) { S.ps = []; },
    draw(S, t, dt) {
      bg('rgba(10,40,10,.85)', 'rgba(0,8,2,.96)', clamp01(t * 3));
      for (let i = 0; i < 6; i++) { g.globalAlpha = .12; g.fillStyle = '#4cff6a'; g.beginPath(); for (let x = 0; x <= W; x += 12) { const y = H * (.15 + i * .15) + Math.sin(x * .02 + t * (2 + i * .3) + i) * 18 * Math.min(1, t); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.lineTo(W, H); g.lineTo(0, H); g.fill(); }
      g.globalAlpha = 1;
      if (Math.random() < .6 * QF()) S.ps.push(P({ x: rnd(0, W), y: H + 10, vy: rnd(-260, -120), vx: rnd(-20, 20), life: rnd(2, 3.5), size: rnd(4, 14), grow: 2 }));
      stepParts(S.ps, dt);
      S.ps.forEach(p => { g.globalAlpha = .7 * (1 - p.age / p.life); g.strokeStyle = '#a8ffb8'; g.lineWidth = 1.5; g.beginPath(); g.arc(p.x + Math.sin(p.age * 6) * 6, p.y, p.size, 0, TAU); g.stroke(); });
      g.globalAlpha = 1;
      emoji('☠️', W / 2 + Math.sin(t * 3) * 10, H * .32, 110 + Math.sin(t * 2) * 8, Math.sin(t * 1.7) * .15, clamp01((t - .4) * 2) * .9);
      vignette('rgba(0,40,0,1)', .5 + Math.sin(t * 2) * .2);
    } };
  // --- VEBA ---
  SC.plaguedeath = { k: 'death', dur: 4600, t: 'VEBA SENİ ALDI', s: 'Hastalık geç kalanı affetmez',
    init(S) { S.flies = Array.from({ length: N(70) }, () => ({ x: rnd(0, W), y: rnd(0, H), a: rnd(0, TAU) })); },
    draw(S, t, dt) {
      bg('rgba(30,34,10,.85)', 'rgba(4,4,0,.97)', clamp01(t * 3));
      S.flies.forEach(f => { f.a += rnd(-3, 3) * dt * 4; const tx = W / 2 + Math.cos(t + f.a) * 90, ty = H * .35 + Math.sin(t * 1.3 + f.a) * 70; f.x += ((tx - f.x) * .8 + Math.cos(f.a) * 120) * dt; f.y += ((ty - f.y) * .8 + Math.sin(f.a) * 120) * dt; g.fillStyle = '#111'; g.beginPath(); g.arc(f.x, f.y, 2.2, 0, TAU); g.fill(); g.fillStyle = 'rgba(200,200,200,.4)'; g.fillRect(f.x - 3, f.y - 3, 2, 2); g.fillRect(f.x + 1, f.y - 3, 2, 2); });
      emoji('☠️', W / 2, H * .35, 100, 0, clamp01(t - .3));
      vignette('rgba(30,30,0,1)', .6);
    } };
  // --- HEKİM KURTARDI: düz çizgi → kalp atışı → canlanma ışığı (hem kurtulan hem hekim görür) ---
  SC.healed = { k: 'save', dur: 5200, t: 'HAYATA DÖNDÜN', s: '',
    init(S) { S.ps = []; S.beatAt = [1, 1.8, 2.6, 3.4, 4.2]; S.burst = false; },
    draw(S, t, dt) {
      const alive = t > 1;
      bg(alive ? 'rgba(20,90,55,.85)' : 'rgba(30,30,34,.9)', 'rgba(0,10,6,.96)', clamp01(t * 3));
      if (alive) rays(W / 2, H * .36, 14, 'rgba(160,255,200,.45)', t * .3, Math.max(W, H), clamp01((t - 1) * 2) * .8);
      // EKG çizgisi
      const y0 = H * .56; g.lineWidth = 3; g.strokeStyle = alive ? '#7dffb0' : '#9aa'; if (Q() !== 'low') { g.shadowColor = g.strokeStyle; g.shadowBlur = 12; } g.beginPath();
      const head = (t * W * .55) % (W * .45);
      for (let x = 0; x <= W; x += 3) {
        let y = y0;
        if (alive) { const ph = ((x - head + W * 4) % (W * .45)) / (W * .45); if (ph > .4 && ph < .55) { const k = (ph - .4) / .15; y -= Math.sin(k * Math.PI * 2) * (k < .5 ? 60 : 24); } }
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke(); g.shadowBlur = 0;
      if (alive && !S.burst) { S.burst = true; shake(10); for (let i = 0; i < N(80); i++) { const a = rnd(0, TAU), v = rnd(100, 520); S.ps.push(P({ x: W / 2, y: H * .36, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.5, life: rnd(1, 2.2), size: rnd(2, 5), color: Math.random() < .5 ? '#b8ffd0' : '#ffe9a0', shape: 'spark' })); } }
      if (alive && Math.random() < .5 * QF()) S.ps.push(P({ x: rnd(0, W), y: H + 10, vy: rnd(-160, -60), life: rnd(2, 3), shape: 'text', ch: Math.random() < .5 ? '✚' : '✨', size: rnd(14, 26) }));
      stepParts(S.ps, dt); g.fillStyle = '#9dffbe'; drawParts(S.ps);
      const beat = S.beatAt.reduce((m, b) => Math.max(m, Math.exp(-Math.pow((t - b) * 9, 2))), 0);
      emoji(alive ? '❤️‍🩹' : '🖤', W / 2, H * .36, 110 * (1 + beat * .18), 0, alive ? 1 : .6);
      if (alive) for (const b of S.beatAt) if (t > b && t < b + .9) ring(W / 2, H * .36, (t - b) * 260, 3, '#9dffbe', 1 - (t - b) / .9);
    } };
  // --- ZIRH / KALKAN ---
  function hexShield(cx, cy, r, a, crack) {
    g.save(); g.globalAlpha = clamp01(a); g.strokeStyle = '#bfe6ff'; g.lineWidth = 2; if (Q() !== 'low') { g.shadowColor = '#7fd0ff'; g.shadowBlur = 14; }
    const s = Math.max(6, r / 5);
    for (let q = -6; q <= 6; q++) for (let k = -6; k <= 6; k++) {
      const x = cx + (q + (k % 2 ? .5 : 0)) * s * 1.73, y = cy + k * s * 1.5;
      if (Math.hypot(x - cx, y - cy) > r) continue;
      g.beginPath(); for (let i = 0; i < 6; i++) { const an = TAU / 6 * i + Math.PI / 6; const px = x + Math.cos(an) * s * .98, py = y + Math.sin(an) * s * .98; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.stroke();
    }
    if (crack) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); let x = cx + r * .1, y = cy - r * .9; g.moveTo(x, y); for (let i = 0; i < 7; i++) { x += Math.sin(i * 7.3) * 30; y += r * .26; g.lineTo(x, y); } g.stroke(); }
    g.restore();
  }
  SC.shield = { k: 'save', dur: 4000, t: 'ZIRH DAYANDI', s: '',
    init(S) { S.ps = []; S.hits = [.7, 1.1]; S.done = []; },
    draw(S, t, dt) {
      bg('rgba(20,40,70,.85)', 'rgba(0,4,12,.96)', clamp01(t * 3));
      const r = Math.min(W, H) * .32 * ease(t / .5);
      hexShield(W / 2, H * .38, r, .9, false);
      S.hits.forEach((h, i) => { if (t > h && !S.done[i]) { S.done[i] = 1; shake(16); const a = i ? -2.4 : -.6; const x = W / 2 + Math.cos(a) * r, y = H * .38 + Math.sin(a) * r; for (let k = 0; k < N(40); k++) { const b = a + rnd(-1, 1); S.ps.push(P({ x, y, vx: Math.cos(b) * rnd(200, 600), vy: Math.sin(b) * rnd(200, 600), g: 600, life: rnd(.4, .9), size: 2, color: '#ffe9a0', shape: 'spark' })); } } });
      stepParts(S.ps, dt); drawParts(S.ps);
      emoji('🛡️', W / 2, H * .38, 100, 0, clamp01(t * 2));
    } };
  SC.armor = { k: 'save', dur: 4200, t: 'YIKILMADIN', s: 'Zırhın kırıldı ama ayaktasın',
    init(S) { S.ps = []; S.broke = false; },
    draw(S, t, dt) {
      bg('rgba(60,40,10,.85)', 'rgba(8,4,0,.96)', clamp01(t * 3));
      const r = Math.min(W, H) * .32;
      if (t < 1.1) hexShield(W / 2, H * .38, r * ease(t / .4), .9, t > .7);
      else if (!S.broke) { S.broke = true; shake(28); for (let i = 0; i < N(70); i++) { const a = rnd(0, TAU); S.ps.push(P({ x: W / 2 + Math.cos(a) * r * rnd(.3, 1), y: H * .38 + Math.sin(a) * r * rnd(.3, 1), vx: Math.cos(a) * rnd(100, 500), vy: Math.sin(a) * rnd(100, 500), g: 900, vr: rnd(-8, 8), life: rnd(1, 2), size: rnd(4, 10), color: 'rgba(190,230,255,.85)', shape: 'rect' })); } }
      stepParts(S.ps, dt); drawParts(S.ps);
      emoji('💪', W / 2, H * .38, 100 * (1 + (t > 1.1 ? Math.exp(-(t - 1.1) * 6) * .4 : 0)), 0, 1);
    } };
  // --- RAHİP KAHRI: mumlar birer birer söner, haç çatlayıp düşer, karanlık çöker ---
  function candleRow(S, t, n, y, scale) {
    const gap = Math.min(W / (n + 1), 70 * scale);
    for (let i = 0; i < n; i++) {
      const x = W / 2 + (i - (n - 1) / 2) * gap, h = (60 + (i % 3) * 22) * scale, out = t > S.outAt[i];
      g.fillStyle = '#e9dcc0'; g.fillRect(x - 7 * scale, y - h, 14 * scale, h);
      g.fillStyle = '#c9b48e'; g.fillRect(x - 7 * scale, y - h, 4 * scale, h);
      if (!out) {
        const fl = 1 + Math.sin(t * 13 + i * 3) * .1 + Math.sin(t * 21 + i) * .06, fy = y - h - 14 * scale;
        const gr = g.createRadialGradient(x, fy, 0, x, fy, 80 * scale); gr.addColorStop(0, 'rgba(255,190,90,.35)'); gr.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = gr; g.fillRect(x - 80 * scale, fy - 80 * scale, 160 * scale, 160 * scale);
        g.fillStyle = '#ffd27a'; g.beginPath(); g.ellipse(x, fy, 6 * scale, 14 * scale * fl, 0, 0, TAU); g.fill();
        g.fillStyle = '#fff7d8'; g.beginPath(); g.ellipse(x, fy + 3 * scale, 3 * scale, 7 * scale * fl, 0, 0, TAU); g.fill();
      } else if (!S.smoked[i]) { S.smoked[i] = 1; play('gust'); for (let k = 0; k < N(18); k++) S.ps.push(P({ x, y: y - h - 10 * scale, vx: rnd(-12, 12), vy: rnd(-70, -30), life: rnd(1.5, 3), size: rnd(6, 14), grow: 14, color: 'rgba(200,200,210,.35)', shape: 'smoke' })); }
    }
  }
  function sorrowScene(S, t, dt, n) {
    const lit = S.outAt.filter(o => t < o).length / n;
    bg(`rgba(${Math.round(60 * lit)},${Math.round(36 * lit)},${Math.round(14 * lit)},.93)`, 'rgba(0,0,0,.98)', clamp01(t * 3));
    const fall = clamp01((t - S.crossAt) / 1.2), cx = W / 2, cy = H * .44 + ease(fall) * H * .3, rot = ease(fall) * .9;
    if (fall > 0 && !S.fell && fall >= 1) { S.fell = true; shake(14); }
    g.save(); g.translate(cx, cy); g.rotate(rot); g.globalAlpha = 1 - fall * .6;
    g.fillStyle = '#b89a5a'; g.fillRect(-9, -70, 18, 150); g.fillRect(-48, -38, 96, 16);
    if (t > S.crossAt - .6) { g.strokeStyle = '#2a1a08'; g.lineWidth = 3; g.beginPath(); g.moveTo(-4, -70); g.lineTo(5, -30); g.lineTo(-3, 0); g.lineTo(6, 40); g.stroke(); }
    g.restore(); g.globalAlpha = 1;
    candleRow(S, t, n, H * .86, Math.min(1.2, W / 420));
    if (Math.random() < .4 * QF() && t > 1) S.ps.push(P({ x: rnd(0, W), y: -10, vy: rnd(180, 320), life: 3, size: rnd(2, 3.5), color: 'rgba(170,200,255,.6)', shape: 'drop' }));
    stepParts(S.ps, dt); drawParts(S.ps);
    vignette('rgba(0,0,0,1)', .4 + (1 - lit) * .55);
  }
  SC.sorrow = { k: 'dark', dur: 6400, t: 'YANILDIN', s: 'Vicdanın bu yükü taşıyamadı',
    init(S) { S.ps = []; S.outAt = [1.2, 1.9, 2.5, 3.1, 3.7]; S.smoked = []; S.crossAt = 3.9; },
    draw(S, t, dt) { sorrowScene(S, t, dt, 5); } };
  // --- RAHİP DOĞRU BİLDİ / ARINDIRILDI ---
  SC.holy = { k: 'info', dur: 4400, t: 'DOĞRU BİLDİN', s: '',
    init(S) { S.ps = []; },
    draw(S, t, dt) {
      bg('rgba(90,70,20,.85)', 'rgba(10,6,0,.96)', clamp01(t * 3));
      rays(W / 2, H * .34, 18, 'rgba(255,240,190,.5)', t * .2, Math.max(W, H), clamp01(t * 2));
      if (Math.random() < .5 * QF()) S.ps.push(P({ x: W / 2 + rnd(-120, 120), y: H * .5, vy: rnd(-120, -40), vx: rnd(-30, 30), life: 2.5, shape: 'text', ch: Math.random() < .2 ? '🕊️' : '✨', size: rnd(14, 30) }));
      stepParts(S.ps, dt); drawParts(S.ps);
      emoji('✝️', W / 2, H * .34, 110, 0, clamp01(t * 2));
    } };
  SC.purify = { k: 'death', dur: 4600, t: 'SIRRIN BİLİNDİ', s: 'Bir rahip seni ismin ve rolünle andı',
    init(S) { S.ps = []; },
    draw(S, t, dt) {
      bg('rgba(60,50,30,.85)', 'rgba(0,0,0,.96)', clamp01(t * 3));
      const bw = W * .3 * ease(t / .6); const gr = g.createLinearGradient(W / 2 - bw, 0, W / 2 + bw, 0); gr.addColorStop(0, 'rgba(255,250,220,0)'); gr.addColorStop(.5, 'rgba(255,250,220,.85)'); gr.addColorStop(1, 'rgba(255,250,220,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      if (t > .6 && Math.random() < .9 * QF()) S.ps.push(P({ x: W / 2 + rnd(-bw * .6, bw * .6), y: H * rnd(.3, .9), vy: rnd(-200, -60), life: 2, size: rnd(1, 3), color: '#fff' }));
      stepParts(S.ps, dt); drawParts(S.ps);
      emoji('🫥', W / 2, H * .4, 110, 0, 1 - clamp01((t - 1.5) / 2));
    } };
  // --- HAPİS / MÜHÜR / ATEŞ ---
  function bars(t, at, n, color) {
    const drop = ease((t - at) / .35), bounce = t - at > .35 ? Math.sin((t - at - .35) * 30) * Math.exp(-(t - at - .35) * 8) * 14 : 0;
    for (let i = 0; i < n; i++) { const x = W * (i + .5) / n; const gr = g.createLinearGradient(x - 9, 0, x + 9, 0); gr.addColorStop(0, '#333'); gr.addColorStop(.5, color); gr.addColorStop(1, '#222'); g.fillStyle = gr; g.fillRect(x - 9, -H + H * drop + bounce, 18, H); }
    g.fillStyle = '#2a2a2a'; g.fillRect(0, H * .12 * drop - H * .12 + bounce, W, 20); g.fillRect(0, H * .88 * drop + bounce, W, 20);
  }
  // kapını açarsın: eşikte Gardiyan durur, sonra parmaklıklar iner
  function guard(x, y, sc, a) {
    g.save(); g.globalAlpha = clamp01(a); g.translate(x, y); g.scale(sc, sc); g.fillStyle = '#0a0a0e';
    g.beginPath(); g.ellipse(0, -150, 34, 38, 0, 0, TAU); g.fill();                       // kafa
    g.beginPath(); g.arc(0, -160, 40, Math.PI, 0); g.lineTo(46, -158); g.lineTo(-46, -158); g.fill(); // miğfer
    g.fillRect(-4, -200, 8, 18);
    g.beginPath(); g.moveTo(-70, -105); g.quadraticCurveTo(0, -130, 70, -105); g.lineTo(84, 120); g.lineTo(-84, 120); g.closePath(); g.fill(); // gövde
    g.fillStyle = '#ff3a30'; [-12, 12].forEach(dx => { g.beginPath(); g.arc(dx, -148, 4, 0, TAU); g.fill(); });        // gözler
    g.strokeStyle = '#c9c9d4'; g.lineWidth = 4; g.beginPath(); g.arc(60, 10, 14, 0, TAU); g.stroke();                // anahtarlar
    g.fillStyle = '#c9c9d4'; g.fillRect(56, 22, 4, 24); g.fillRect(64, 22, 4, 18);
    g.fillStyle = '#3a2a1a'; g.save(); g.translate(-70, 0); g.rotate(-.3); g.fillRect(-6, -10, 12, 120); g.restore();   // cop
    g.restore();
  }
  SC.jail = { k: 'dark', dur: 5200, t: 'HAPİSTESİN', s: 'Kapını açtın... Gardiyan eşikte bekliyordu',
    init(S) { S.ps = []; S.hit = false; },
    draw(S, t, dt) {
      bg('rgba(16,12,10,.94)', 'rgba(0,0,0,.98)', clamp01(t * 3));
      const dw = Math.min(W * .62, 260), dh = Math.min(H * .58, 420), dx = W / 2 - dw / 2, dy = H * .12;
      // dışarısı: gece, ay ışığı
      const gr = g.createLinearGradient(0, dy, 0, dy + dh); gr.addColorStop(0, '#1a2244'); gr.addColorStop(1, '#0a0c18'); g.fillStyle = gr; g.fillRect(dx, dy, dw, dh);
      // gardiyan eşikte belirir
      const ga = clamp01((t - .7) / .5); guard(W / 2, dy + dh * .78, Math.min(dw, dh) / 340 * (1 + ga * .06), ga);
      if (t > .9 && !S.g) { S.g = 1; shake(10); }
      // kapı kanadı içeri açılır (perspektif daralma)
      const open = ease((t - .15) / .55), pw = dw * (1 - open * .85);
      g.fillStyle = '#3a2614'; g.fillRect(dx, dy, pw, dh); g.fillStyle = '#2a1a0c'; for (let i = 1; i < 4; i++) g.fillRect(dx + pw * i / 4 - 2, dy, 4, dh);
      g.fillStyle = '#c9a04a'; g.beginPath(); g.arc(dx + pw * .88, dy + dh * .52, 5, 0, TAU); g.fill();
      // kapı kasası
      g.strokeStyle = '#5a3a1e'; g.lineWidth = 16; g.strokeRect(dx - 8, dy - 8, dw + 16, dh + 16);
      // parmaklıklar iner
      bars(t, 2.1, 7, '#bbb');
      if (t > 2.45 && !S.hit) { S.hit = true; shake(22); for (let i = 0; i < N(50); i++) S.ps.push(P({ x: rnd(0, W), y: H * .88, vx: rnd(-200, 200), vy: rnd(-400, -100), g: 1200, life: rnd(.4, .8), size: 2, color: '#ffcc66', shape: 'spark' })); }
      stepParts(S.ps, dt); drawParts(S.ps);
      vignette('rgba(0,0,0,1)', .5);
    } };
  SC.keys = { k: 'dark', dur: 3200, t: 'KİLİTLEDİN', s: '',
    init() {}, draw(S, t) { bg('rgba(30,30,36,.88)', 'rgba(0,0,0,.96)', clamp01(t * 3)); g.globalAlpha = .4; bars(t, .1, 7, '#999'); g.globalAlpha = 1; emoji('🗝️', W / 2, H * .4, 100, ease(t / .8) * Math.PI * 1.5, 1); } };
  SC.seal = { k: 'dark', dur: 3800, t: 'MÜHÜRLENDİN', s: 'Yeteneğin bu gece sustu',
    init(S) { S.ps = []; S.hit = false; },
    draw(S, t, dt) {
      bg('rgba(40,30,50,.9)', 'rgba(0,0,0,.97)', clamp01(t * 3));
      [[0, 0, W, H, .15], [W, 0, 0, H, .35]].forEach(([x0, y0, x1, y1, at]) => {
        const p = ease((t - at) / .35), n = 18;
        for (let i = 0; i < n * p; i++) { const k = i / n, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k; g.save(); g.translate(x, y); g.rotate(Math.atan2(y1 - y0, x1 - x0) + (i % 2 ? Math.PI / 2 : 0)); g.strokeStyle = '#9a9aa8'; g.lineWidth = 6; g.beginPath(); g.ellipse(0, 0, 22, 11, 0, 0, TAU); g.stroke(); g.restore(); }
      });
      if (t > .8 && !S.hit) { S.hit = true; shake(18); for (let i = 0; i < N(40); i++) { const a = rnd(0, TAU); S.ps.push(P({ x: W / 2, y: H * .4, vx: Math.cos(a) * rnd(100, 300), vy: Math.sin(a) * rnd(100, 300), drag: 2, life: 1.2, size: rnd(10, 22), grow: 20, color: 'rgba(160,150,170,.35)', shape: 'smoke' })); } }
      stepParts(S.ps, dt); drawParts(S.ps);
      if (t > .8) emoji('🔒', W / 2, H * .4, 110 * (1 + Math.exp(-(t - .8) * 8) * .5), 0, 1);
    } };
  SC.fever = { k: 'dark', dur: 3600, t: 'HASTASIN', s: 'Yeteneğini kullanacak gücün yok',
    init(S) { S.ps = []; },
    draw(S, t, dt) {
      bg('rgba(50,50,10,.85)', 'rgba(6,6,0,.96)', clamp01(t * 3));
      for (let i = 0; i < 10; i++) { g.globalAlpha = .08; g.fillStyle = '#ffee88'; g.fillRect(0, i * H / 10 + Math.sin(t * 4 + i) * 20, W, H / 20); }
      g.globalAlpha = 1;
      if (Math.random() < .3 * QF()) S.ps.push(P({ x: W / 2 + rnd(-60, 60), y: H * .3, vy: rnd(60, 160), g: 400, life: 1.5, size: 4, color: 'rgba(160,220,255,.8)', shape: 'drop' }));
      stepParts(S.ps, dt); drawParts(S.ps);
      emoji('🤒', W / 2 + Math.sin(t * 9) * 6, H * .35, 110, Math.sin(t * 3) * .1, 1);
    } };
  // --- KÂHİN: kristal küre girdabı ---
  SC.vision = { k: 'info', dur: 5000, t: 'KÜRE GÖSTERDİ', s: '',
    init(S) { S.st = Array.from({ length: N(140) }, () => ({ a: rnd(0, TAU), r: rnd(20, 160), sp: rnd(.5, 2), s: rnd(.5, 2.4) })); },
    draw(S, t) {
      bg('rgba(30,15,70,.88)', 'rgba(2,0,10,.97)', clamp01(t * 3));
      const cx = W / 2, cy = H * .36, R = Math.max(1, Math.min(W, H) * .26 * ease(t / .6));
      const gr = g.createRadialGradient(cx - R * .3, cy - R * .3, R * .1, cx, cy, R); gr.addColorStop(0, 'rgba(255,255,255,.65)'); gr.addColorStop(.4, 'rgba(160,120,255,.45)'); gr.addColorStop(1, 'rgba(40,10,120,.25)');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
      ring(cx, cy, R, 2, '#d8c8ff', .7);
      g.fillStyle = '#fff'; g.globalAlpha = .8;
      S.st.forEach(p => { const a = p.a + t * p.sp, r = p.r * (1 - .3 * Math.sin(t + p.a)) * (R / 160); g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * .9, p.s, 0, TAU); g.fill(); });
      g.globalAlpha = 1;
    } };
  SC.scales = { k: 'info', dur: 4400, t: 'TERAZİ TARTTI', s: '',
    init() {}, draw(S, t) {
      bg('rgba(50,40,20,.88)', 'rgba(4,2,0,.97)', clamp01(t * 3));
      const cx = W / 2, cy = H * .3, tilt = Math.sin(t * 2.4) * Math.exp(-t * .5) * .35;
      g.strokeStyle = '#e8c66a'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx, cy - 40); g.lineTo(cx, cy + 120); g.stroke();
      g.save(); g.translate(cx, cy - 30); g.rotate(tilt); g.beginPath(); g.moveTo(-110, 0); g.lineTo(110, 0); g.stroke();
      [-110, 110].forEach(x => { g.beginPath(); g.moveTo(x, 0); g.lineTo(x - 30, 70); g.moveTo(x, 0); g.lineTo(x + 30, 70); g.stroke(); g.beginPath(); g.ellipse(x, 72, 36, 9, 0, 0, Math.PI); g.stroke(); });
      g.restore();
    } };
  SC.lantern = { k: 'info', dur: 4600, t: 'FENER AYDINLATTI', s: '',
    init() {}, draw(S, t) {
      g.fillStyle = 'rgba(0,0,0,.95)'; g.fillRect(0, 0, W, H);
      const x = W / 2 + Math.sin(t * 1.4) * W * .3, y = H * .4;
      const gr = g.createRadialGradient(x, y, 0, x, y, Math.min(W, H) * .5); gr.addColorStop(0, 'rgba(255,200,110,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 6; i++) { const fx = W * (.15 + i * .14), fy = H * (.7 - i * .05); emoji('👣', fx, fy, 28, .3, clamp01(1 - Math.abs(fx - x) / 120)); }
      emoji('🏮', x, y - 40, 70, Math.sin(t * 2.8) * .2, 1);
    } };
  SC.oil = { k: 'info', dur: 4600, t: 'İZLER BELLİ OLDU', s: '',
    init(S) { S.bl = Array.from({ length: 9 }, () => ({ x: rnd(0, W), max: rnd(40, 120), at: rnd(0, .8) })); },
    draw(S, t) {
      bg('rgba(30,24,10,.9)', 'rgba(0,0,0,.97)', clamp01(t * 3));
      S.bl.forEach(b => { const r = Math.max(1, b.max * ease((t - b.at) / 1.2)); const gr = g.createRadialGradient(b.x - r * .3, H * .85 - r * .3, 0, b.x, H * .85, r); gr.addColorStop(0, '#5a4a20'); gr.addColorStop(1, '#151005'); g.fillStyle = gr; g.beginPath(); g.ellipse(b.x, H * .85, r, r * .35, 0, 0, TAU); g.fill(); });
      for (let i = 0; i < 6; i++) emoji('👣', W * (.2 + i * .12), H * (.8 - i * .07), 26, .4, clamp01((t - 1 - i * .25) * 3));
      emoji('🛢️', W / 2, H * .3, 90, Math.sin(t * 2) * .15, 1);
    } };
  SC.grave = { k: 'info', dur: 4600, t: 'MEZAR KONUŞTU', s: '',
    init(S) { S.ps = []; },
    draw(S, t, dt) {
      bg('rgba(26,30,40,.9)', 'rgba(0,0,0,.97)', clamp01(t * 3));
      if (Math.random() < .5 * QF()) S.ps.push(P({ x: rnd(-40, W + 40), y: H * rnd(.6, .95), vx: rnd(20, 60), life: 4, size: rnd(40, 90), grow: 10, color: 'rgba(170,180,200,.18)', shape: 'smoke' }));
      stepParts(S.ps, dt); drawParts(S.ps);
      emoji('🪦', W / 2, H * .62 - ease(t / 1.2) * H * .2, 110, 0, 1);
      emoji('👻', W / 2 + Math.sin(t * 2) * 30, H * .28 - t * 10, 60, 0, clamp01((t - 1) * 2) * .7);
    } };
  // --- CELLAT ---
  SC.target = { k: 'death', dur: 3800, t: 'HEDEFİN KİLİTLENDİ', s: '',
    init() {}, draw(S, t) {
      bg('rgba(40,0,6,.85)', 'rgba(0,0,0,.96)', clamp01(t * 3));
      const cx = W / 2, cy = H * .38, r = 160 - ease(t / .8) * 90;
      [1, .66, .33].forEach(k => ring(cx, cy, r * k, 3, '#ff4a5e', .8));
      g.strokeStyle = '#ff4a5e'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - r * 1.3, cy); g.lineTo(cx + r * 1.3, cy); g.moveTo(cx, cy - r * 1.3); g.lineTo(cx, cy + r * 1.3); g.stroke();
      if (t > .8 && Math.floor(t * 4) % 2) { g.fillStyle = '#ff4a5e'; g.beginPath(); g.arc(cx, cy, 6, 0, TAU); g.fill(); }
    } };
  SC.axe = { k: 'win', dur: 4200, t: 'GÖREV TAMAM', s: '',
    init(S) { S.ps = []; S.hit = false; },
    draw(S, t, dt) {
      bg('rgba(70,50,10,.85)', 'rgba(8,4,0,.96)', clamp01(t * 3));
      emoji('🪓', W / 2 + 40, H * .38, 110, -1.6 + ease(t / .45) * 1.9, 1);
      if (t > .45 && !S.hit) { S.hit = true; shake(22); for (let i = 0; i < N(60); i++) S.ps.push(P({ x: W / 2, y: H * .45, vx: rnd(-400, 400), vy: rnd(-700, -200), g: 1300, vr: rnd(-6, 6), life: 2, shape: 'text', ch: Math.random() < .6 ? '🪙' : '✨', size: rnd(16, 28) })); }
      stepParts(S.ps, dt); drawParts(S.ps);
    } };
  SC.gavel = { k: 'save', dur: 4000, t: 'İPTEN DÖNDÜN', s: '',
    init(S) { S.hit = [0, 0]; },
    draw(S, t) {
      bg('rgba(40,30,15,.85)', 'rgba(4,2,0,.96)', clamp01(t * 3));
      [.35, .7].forEach((h, i) => { if (t > h && !S.hit[i]) { S.hit[i] = 1; shake(16); } if (t > h) ring(W / 2, H * .42, (t - h) * 500, 4, '#ffe9a0', 1 - (t - h) * 1.5); });
      emoji('🔨', W / 2 + 30, H * .36, 100, (Math.sin(t * 9) > 0 ? -.4 : .2), 1);
      emoji('📜', W / 2, H * .55, 60, 0, clamp01((t - .8) * 2));
    } };
  SC.jester = { k: 'win', dur: 4600, t: 'HAHAHA! KANDIRDIN', s: 'Asıldın... ve kazandın',
    init(S) { S.ps = []; for (let i = 0; i < N(160); i++) S.ps.push(P({ x: rnd(0, W), y: rnd(-H, 0), vx: rnd(-40, 40), vy: rnd(120, 300), vr: rnd(-6, 6), life: 6, size: rnd(4, 8), color: `hsl(${rnd(0, 360)},90%,60%)`, shape: 'rect', fade: false })); },
    draw(S, t, dt) { bg('rgba(60,20,80,.85)', 'rgba(6,0,10,.96)', clamp01(t * 3)); stepParts(S.ps, dt); drawParts(S.ps); emoji('🤡', W / 2, H * .36, 120 * (1 + Math.sin(t * 8) * .05), Math.sin(t * 6) * .2, 1); } };
  SC.curse = { k: 'death', dur: 4400, t: 'LANETLENDİN', s: 'Soytarı seni de yanında götürdü',
    init(S) { S.hit = false; }, draw(S, t) {
      bg('rgba(40,0,50,.88)', 'rgba(0,0,0,.97)', clamp01(t * 3));
      if (!S.hit && t > .3) { S.hit = true; shake(20); }
      for (let i = 0; i < 9; i++) { const a = t * (2 + i * .2) + i, r = 40 + i * 22; emoji('🃏', W / 2 + Math.cos(a) * r, H * .38 + Math.sin(a) * r, 30, a, .8); }
      emoji('💀', W / 2, H * .38, 80 * ease(t), t * 3, 1);
    } };
  SC.rope = { k: 'death', dur: 4600, t: 'ASILDIN', s: 'Han hükmünü verdi',
    init(S) { S.hit = false; },
    draw(S, t) {
      bg('rgba(30,10,10,.9)', 'rgba(0,0,0,.97)', clamp01(t * 3));
      const drop = ease(t / .9), sw = t > .9 ? Math.sin((t - .9) * 2.6) * .22 * Math.exp(-(t - .9) * .4) : 0;
      if (t > .9 && !S.hit) { S.hit = true; shake(24); buzz([300]); }
      g.save(); g.translate(W / 2, -20); g.rotate(sw);
      g.strokeStyle = '#a07a46'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, H * .38 * drop); g.stroke();
      g.lineWidth = 9; g.beginPath(); g.ellipse(0, H * .38 * drop + 44, 30, 44, 0, 0, TAU); g.stroke();
      g.restore();
      vignette('rgba(0,0,0,1)', .5 + clamp01(t - 2) * .3);
    } };
  SC.horn = { k: 'info', dur: 3200, t: 'SESİN DUYULDU', s: '',
    init() {}, draw(S, t) { bg('rgba(60,40,10,.85)', 'rgba(6,4,0,.96)', clamp01(t * 3)); for (let i = 0; i < 4; i++) { const k = (t * .8 + i * .25) % 1; ring(W / 2, H * .38, k * Math.max(W, H) * .7, 6 * (1 - k), '#ffd27a', 1 - k); } emoji('📣', W / 2, H * .38, 100, Math.sin(t * 10) * .1, 1); } };
  // --- SÜRÜ: av başarılı (sadece kurt adamlar görür) ---
  SC.feast = { k: 'death', dur: 4200, t: 'AV BAŞARILI', s: '',
    init(S) { S.drips = Array.from({ length: N(14) }, () => ({ x: rnd(0, W), len: 0, sp: rnd(40, 120), max: rnd(80, 300), w: rnd(4, 9) })); },
    draw(S, t, dt) {
      bg('rgba(30,0,4,.88)', 'rgba(0,0,0,.97)', clamp01(t * 3));
      const my = H * .55 - ease(t / 1.4) * H * .3, R = Math.min(W, H) * .25;
      const gr = g.createRadialGradient(W / 2 - R * .3, my - R * .3, R * .1, W / 2, my, R); gr.addColorStop(0, '#ffb4a0'); gr.addColorStop(.55, '#d9363e'); gr.addColorStop(1, '#5a0a12');
      if (Q() !== 'low') { g.shadowColor = '#ff2030'; g.shadowBlur = 60; } g.fillStyle = gr; g.beginPath(); g.arc(W / 2, my, R, 0, TAU); g.fill(); g.shadowBlur = 0;
      emoji('🐺', W / 2, my + R * .6, 90, 0, clamp01((t - .8) * 2));
      S.drips.forEach(d => { d.len = Math.min(d.max, d.len + d.sp * dt); g.fillStyle = '#8a0016'; g.fillRect(d.x - d.w / 2, 0, d.w, d.len); g.beginPath(); g.arc(d.x, d.len, d.w * .8, 0, TAU); g.fill(); });
    } };
  SC.brew = { k: 'info', dur: 3600, t: 'ZEHİR İŞLEDİ', s: '',
    init(S) { S.ps = []; },
    draw(S, t, dt) {
      bg('rgba(20,50,20,.86)', 'rgba(0,6,0,.96)', clamp01(t * 3));
      if (Math.random() < .7 * QF()) S.ps.push(P({ x: W / 2 + rnd(-60, 60), y: H * .48, vy: rnd(-200, -80), vx: rnd(-30, 30), life: 1.6, size: rnd(4, 12), color: 'rgba(120,255,120,.6)' }));
      stepParts(S.ps, dt); drawParts(S.ps); emoji('⚗️', W / 2, H * .5, 110, Math.sin(t * 4) * .1, 1);
    } };
  SC.plague = { k: 'info', dur: 3600, t: 'SALGIN YAYILIYOR', s: '',
    init(S) { S.ps = []; for (let i = 0; i < N(50); i++) { const a = rnd(0, TAU); S.ps.push(P({ x: W / 2, y: H * .38, vx: Math.cos(a) * rnd(40, 220), vy: Math.sin(a) * rnd(40, 220), drag: .6, life: 3.5, shape: 'text', ch: '🦠', size: rnd(14, 30), vr: rnd(-2, 2) })); } },
    draw(S, t, dt) { bg('rgba(40,50,10,.86)', 'rgba(4,6,0,.96)', clamp01(t * 3)); stepParts(S.ps, dt); drawParts(S.ps); emoji('🦠', W / 2, H * .38, 100 * (1 + Math.sin(t * 6) * .08), 0, 1); } };

  const TEXT = {
    holy: (t) => `${t} arındırıldı`, keys: (t) => `${t} bu gece senin zindanında`, horn: (t) => `Bugün ${t} için oylar iki kat`,
    feast: (t) => `${t} artık yok`, brew: (t) => `${t} bardağı içti`, target: (t) => `${t} · 2 oylamada asılmalı`, axe: (t) => `${t} asıldı, kazandın (gizli)`
  };
  const VIB = { death: [200, 60, 120, 60, 300], save: [80, 60, 80], info: [60, 40, 60], dark: [150, 80, 150], win: [80, 50, 80, 50, 200] };

  // ================= OYNATICI =================
  const queue = []; let active = null, timer = null;
  const blocked = () => document.querySelector('.fxs.priest-scene') || document.hidden || document.body.classList.contains('curtain-on') || document.body.classList.contains('cine-on');
  function next() {
    if (active || !queue.length) return;
    if (blocked()) { clearTimeout(timer); timer = setTimeout(next, 500); return; }
    show(queue.shift());
  }
  function run(sc, text, title, onEnd, cls) {
    mount(); const el = host, ctx = g, cw = W, ch = H; el.classList.add('fxs-k-' + sc.k); if (cls) el.classList.add(cls);
    el.style.setProperty('--dur', sc.dur + 'ms');
    el.querySelector('.fxs-text b').textContent = title;
    el.querySelector('.fxs-text span').textContent = text;
    const S = {}; sc.init(S);
    if (window.KH_CARDS) el.classList.add('flat'); // kartlı mod: çizim ve sarsıntı yok, sadece yazı
    const t0 = performance.now(); let last = t0, raf = 0;
    const lowFps = Q() === 'low';
    function loop(now) {
      if (!el.isConnected) return;
      raf = requestAnimationFrame(loop);
      if (lowFps && now - last < 30) return; // performans modunda ~30 kare
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      g = ctx; W = cw; H = ch; // aynı anda iki sahne açılırsa karışmasın
      g.clearRect(0, 0, W, H);
      try { sc.draw(S, (now - t0) / 1000, dt); } catch (e) {}
      if (shakeAmt > .5) { el.style.transform = `translate(${rnd(-shakeAmt, shakeAmt).toFixed(1)}px,${rnd(-shakeAmt, shakeAmt).toFixed(1)}px)`; shakeAmt *= Math.pow(.02, dt); } else if (el.style.transform) el.style.transform = '';
    }
    if (!window.KH_CARDS) raf = requestAnimationFrame(loop);
    const close = () => { if (!el.isConnected || el.classList.contains('out')) return; el.classList.add('out'); setTimeout(() => { cancelAnimationFrame(raf); el.remove(); onEnd && onEnd(); }, 280); };
    const born = performance.now(), hold = sc.k === 'info' || window.KH_PASS;
    el.onclick = () => { if (!hold || performance.now() - born > 900) close(); }; // yanlışlıkla hemen kapanmasın
    if (hold) { el.querySelector('.fxs-text small').textContent = window.KH_T ? KH_T('kapatmak için dokun') : 'kapatmak için dokun'; el.querySelector('.fxs-bar').style.display = 'none'; }
    if (!hold) setTimeout(close, sc.dur);
    return el;
  }
  function show(ev) {
    const sc = SC[ev.type]; if (!sc) return next();
    const text = ev.text ? (TEXT[ev.type] ? TEXT[ev.type](ev.text) : ev.text) : sc.s;
    active = run(sc, text, sc.t, () => { active = null; timer = setTimeout(next, 250); });
    play(ev.type); buzz(VIB[sc.k] || [80]);
  }

  const seenFx = {};
  function handle(s) {
    if (!s || !s.you || !s.you.fx) return;
    const key = `kh4_fx_${s.code}_${s.you.id}`;
    let set = seenFx[key];
    if (!set) { set = seenFx[key] = new Set(); try { JSON.parse(sessionStorage.getItem(key) || '[]').forEach(i => set.add(i)); } catch (e) {} }
    // hamle aşamasında yalnızca hedefin kendi sahneleri (saldırı, kurtuluş...) oynar; diğerleri sabah başlayınca
    const acting = s.phase === 'night' && s.night && s.night.acting;
    const fresh = s.you.fx.filter(f => !set.has(f.id) && (!acting || f.ph === 'act'));
    if (!fresh.length) return;
    fresh.forEach(f => set.add(f.id));
    try { sessionStorage.setItem(key, JSON.stringify([...set].slice(-60))); } catch (e) {}
    const first = ['claw', 'stab', 'poison', 'plaguedeath', 'sorrow', 'purify', 'rope', 'jester', 'curse', 'gavel', 'healed', 'shield', 'armor', 'jail', 'seal', 'fever'];
    const rank = (f) => { const i = first.indexOf(f.type); return i < 0 ? 99 : i; };
    queue.push(...(acting ? fresh : fresh.sort((a, b) => rank(a) - rank(b))));
    let wait = 900;
    if (acting && !window.KH_CARDS) { // saldırı sahnesi, karakter hamleleri başladıktan biraz sonra başlasın
      const slotMs = (s.night.slotSec || 20) * 1000, start = (s.timerEnd || Date.now()) - slotMs * (s.night.slots || 1);
      wait = Math.max(900, start + 6000 - Date.now());
    }
    clearTimeout(timer); timer = setTimeout(next, wait);
  }

  // ---------- Rahip'in vicdan azabı: herkesin gördüğü sahne (duyuru herkese açık) ----------
  const PRIEST = { k: 'dark', dur: 7800, init(S) { S.ps = []; S.outAt = [1.4, 2.3, 3.1, 3.9, 4.6, 5.2, 5.7]; S.smoked = []; S.crossAt = 5.9; }, draw(S, t, dt) { sorrowScene(S, t, dt, 7); } };
  function priestScene() {
    if (active) active.click();
    run(PRIEST, 'Artık yok...', 'Bir Rahip varmış.', null, 'priest-scene');
    play('priest'); buzz([300, 100, 300, 100, 600]);
  }

  window.KHFX = { handle, play, priestScene, buzz, shake, types: Object.keys(SC), test: (type, text) => { queue.push({ id: 0, type, text }); next(); } };
})();
