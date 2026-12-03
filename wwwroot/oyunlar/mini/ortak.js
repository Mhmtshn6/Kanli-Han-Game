// Tüm oyunların ortak kullandığı araçlar: ekran, ses, efekt, rekor
const LW = 400, LH = 720; // mantıksal ekran boyutu
const cv = document.createElement('canvas');
document.body.appendChild(cv);
const ctx = cv.getContext('2d');
let SC = 1;

function boyutla() {
  const dpr = window.devicePixelRatio || 1;
  SC = Math.min(innerWidth / LW, innerHeight / LH);
  cv.style.width = LW * SC + 'px';
  cv.style.height = LH * SC + 'px';
  cv.width = Math.round(LW * SC * dpr);
  cv.height = Math.round(LH * SC * dpr);
  ctx.setTransform(SC * dpr, 0, 0, SC * dpr, 0, 0);
}
addEventListener('resize', boyutla);
boyutla();

function konum(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / SC, y: (e.clientY - r.top) / SC };
}

// ---- ses ----
let AC = null;
function ses(f = 440, d = 0.08, tip = 'sine', v = 0.12) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = tip;
    o.frequency.setValueAtTime(f, AC.currentTime);
    g.gain.setValueAtTime(v, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + d);
    o.connect(g).connect(AC.destination);
    o.start();
    o.stop(AC.currentTime + d + 0.02);
  } catch (e) {}
}
function olumSesi() { ses(220, 0.25, 'sawtooth', 0.1); setTimeout(() => ses(110, 0.4, 'sawtooth', 0.1), 120); }

// ---- efektler ----
const parcalar = [], yazilar = [];
let sarsinti = 0;
function patlat(x, y, renk, n = 14, hiz = 220) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = hiz * (0.3 + Math.random());
    parcalar.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, renk, r: 2 + Math.random() * 3 });
  }
}
function yaziEkle(x, y, t, renk = '#fff', boy = 28) { yazilar.push({ x, y, t, renk, boy, life: 1 }); }
function salla(m) { sarsinti = Math.max(sarsinti, m); }

function efektGuncelle(dt) {
  for (let i = parcalar.length - 1; i >= 0; i--) {
    const p = parcalar[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 400 * dt;
    p.life -= dt * 1.6;
    if (p.life <= 0) parcalar.splice(i, 1);
  }
  for (let i = yazilar.length - 1; i >= 0; i--) {
    const t = yazilar[i];
    t.y -= 50 * dt; t.life -= dt * 0.9;
    if (t.life <= 0) yazilar.splice(i, 1);
  }
  sarsinti = Math.max(0, sarsinti - dt * 40);
}
function efektCiz() {
  for (const p of parcalar) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.renk;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const t of yazilar) {
    ctx.globalAlpha = Math.min(1, t.life * 2);
    const b = t.boy * (1 + (1 - t.life) * 0.2);
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.6)';
    ctx.font = 'bold ' + b + 'px system-ui,sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeText(t.t, t.x, t.y);
    ctx.fillStyle = t.renk; ctx.fillText(t.t, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}
function sarsintiUygula() {
  if (sarsinti > 0) ctx.translate((Math.random() - 0.5) * sarsinti, (Math.random() - 0.5) * sarsinti);
}

// ---- çizim yardımcıları ----
function metin(t, x, y, boy, renk = '#fff', hiza = 'center') {
  ctx.font = 'bold ' + boy + 'px system-ui,sans-serif';
  ctx.fillStyle = renk; ctx.textAlign = hiza; ctx.textBaseline = 'middle';
  ctx.fillText(t, x, y);
}
function kutu(x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}
function arkaPlan(ust = '#1a1033', alt = '#0b0b16') {
  const g = ctx.createLinearGradient(0, 0, 0, LH);
  g.addColorStop(0, ust); g.addColorStop(1, alt);
  ctx.fillStyle = g; ctx.fillRect(0, 0, LW, LH);
}

// ---- rekor ----
function rekorAl(ad) { return +localStorage.getItem('rekor_' + ad) || 0; }
function rekorKaydet(ad, skor) {
  const eski = rekorAl(ad);
  if (skor > eski) { localStorage.setItem('rekor_' + ad, skor); return true; }
  return false;
}

// ---- bitiş ekranı ----
function bitisCiz(skor, rekor, yeniRekor, zaman) {
  ctx.fillStyle = 'rgba(0,0,0,' + Math.min(0.75, zaman * 2) + ')';
  ctx.fillRect(0, 0, LW, LH);
  if (zaman < 0.3) return;
  metin('OYUN BİTTİ', LW / 2, LH / 2 - 110, 42, '#ff4d6d');
  metin(skor, LW / 2, LH / 2 - 30, 64, '#fff');
  if (yeniRekor) {
    const s = 1 + Math.sin(zaman * 8) * 0.06;
    ctx.save(); ctx.translate(LW / 2, LH / 2 + 30); ctx.scale(s, s);
    metin('🏆 YENİ REKOR!', 0, 0, 30, '#ffd166'); ctx.restore();
  } else metin('Rekor: ' + rekor, LW / 2, LH / 2 + 30, 24, '#aaa');
  if (zaman > 0.8) metin('Tekrar oynamak için dokun', LW / 2, LH / 2 + 110, 20, 'rgba(255,255,255,' + (0.5 + Math.sin(zaman * 5) * 0.3) + ')');
}

function dongu(fn) {
  let son = performance.now();
  function f(t) {
    const dt = Math.min(0.033, (t - son) / 1000);
    son = t;
    fn(dt);
    requestAnimationFrame(f);
  }
  requestAnimationFrame(f);
}
