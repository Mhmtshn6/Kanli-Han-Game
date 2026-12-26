// Kanlı Han v3 — 3D sahne (Three.js r149).
// İki mekân: han salonu (lobi, gündüz, oylama, oyun sonu) ve gece köyü (her oyuncunun bir evi var).
// Dışarıya: window.Scene3D = { ok, init(kap, {onPick, onCard}), update(model), setLite(bool) }
// model: { space:'in'|'out', shot, mood, players:[{id,name,alive,me,host,off,partner,sel,pickable,mark,tag,badge}],
//          hanged:[isim], card:{emoji,name,desc,extra,vamp,open}|null }
(function () {
  const T = window.THREE;
  const API = { ok: false, init() {}, update() {}, setLite() {} };
  window.Scene3D = API;
  if (!T) return;

  let renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: (localStorage.getItem('kh_q') || 'high') !== 'low', powerPreference: 'high-performance' });
  } catch (e) { return; }
  API.ok = true;

  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } } };
  // grafik kalitesi: high (tam) | mid (dengeli) | low (performans modu)
  let Q = store.get('kh_q') || (store.get('kh_lite') === '1' ? 'low' : (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)||window.Capacitor?'mid':'high'));
  const QS = { high: { dpr: 1.5, shadow: 1536, rain: 1400, bats: 10, fog: 8, fps: 0 }, mid: { dpr: 1.1, shadow: 1024, rain: 600, bats: 5, fog: 4, fps: 0 }, low: { dpr: .85, shadow: 0, rain: 0, bats: 0, fog: 0, fps: 30 } };
  const QC = () => QS[Q] || QS.high;
  // aynı geometriyi her karakter/ev için yeniden üretmemek için önbellek
  const GEO = new Map();
  const G = (type, ...args) => { const k = type + JSON.stringify(args); let v = GEO.get(k); if (!v) { v = new T[type](...args); GEO.set(k, v); } return v; };
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const canvas = renderer.domElement; canvas.className = 's3-canvas';
  const labelBox = document.createElement('div'); labelBox.className = 's3-labels';

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(50, 1, 0.1, 400);
  const clock = new T.Clock();
  const rnd = (a, b) => a + Math.random() * (b - a);
  let seed = 7; const srnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const flames = [], fireCones = [];

  // ---------- dokular (resim dosyası yok, hepsi tuvalde çizilir) ----------
  function tex(w, h, draw, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    return t;
  }
  const noise = (g, w, h, n, a, b) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${a},${rnd(.03, b)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 4), rnd(1, 4)); } };
  const TX = {
    planks: tex(512, 512, (g, w, h) => {
      const rows = 8, rh = h / rows;
      for (let r = 0; r < rows; r++) {
        let x = -rnd(0, 200);
        while (x < w) {
          const len = rnd(160, 320), l = rnd(22, 34);
          g.fillStyle = `hsl(25, 38%, ${l}%)`; g.fillRect(x, r * rh, len, rh - 3);
          g.strokeStyle = 'rgba(0,0,0,.18)';
          for (let k = 0; k < 6; k++) { g.beginPath(); const y = r * rh + rnd(4, rh - 6); g.moveTo(x, y); g.bezierCurveTo(x + len * .3, y + rnd(-3, 3), x + len * .6, y + rnd(-3, 3), x + len, y + rnd(-2, 2)); g.stroke(); }
          g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x + len - 2, r * rh, 2, rh);
          x += len;
        }
        g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, r * rh + rh - 3, w, 3);
      }
    }, [3, 3]),
    stone: tex(512, 512, (g, w, h) => {
      g.fillStyle = '#2b2420'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 46) for (let x = (y / 46 % 2) * -40; x < w; x += 84) {
        g.fillStyle = `hsl(${rnd(20, 35)}, 10%, ${rnd(26, 40)}%)`;
        g.beginPath(); if (g.roundRect) g.roundRect(x + 3, y + 3, 78, 40, 10); else g.rect(x + 3, y + 3, 78, 40); g.fill();
      }
      noise(g, w, h, 2500, '0,0,0', .25);
    }, [3, 1.5]),
    plaster: tex(256, 256, (g, w, h) => { g.fillStyle = '#cdbb9c'; g.fillRect(0, 0, w, h); noise(g, w, h, 3000, '90,70,50', .2); noise(g, w, h, 800, '255,255,255', .2); }, [2, 1]),
    wood: tex(256, 256, (g, w, h) => {
      g.fillStyle = '#5a3a22'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(30,15,5,.35)';
      for (let i = 0; i < 40; i++) { g.beginPath(); const y = rnd(0, h); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + rnd(-8, 8), w * .7, y + rnd(-8, 8), w, y + rnd(-6, 6)); g.stroke(); }
    }),
    tabletop: tex(512, 512, (g, w, h) => {
      g.fillStyle = '#6b4426'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 6; i++) { g.fillStyle = `hsl(26, 40%, ${rnd(24, 32)}%)`; g.fillRect(i * w / 6, 0, w / 6 - 3, h); }
      g.strokeStyle = 'rgba(20,10,3,.3)'; for (let i = 0; i < 90; i++) { g.beginPath(); const x = rnd(0, w); g.moveTo(x, 0); g.bezierCurveTo(x + rnd(-10, 10), h * .3, x + rnd(-10, 10), h * .7, x + rnd(-6, 6), h); g.stroke(); }
      for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(30,8,8,.25)'; g.beginPath(); g.arc(rnd(60, w - 60), rnd(60, h - 60), rnd(6, 26), 0, 7); g.fill(); }
    }),
    grass: tex(256, 256, (g, w, h) => { g.fillStyle = '#26331f'; g.fillRect(0, 0, w, h); noise(g, w, h, 4000, '60,80,40', .4); noise(g, w, h, 2000, '10,15,8', .4); }, [40, 40]),
    cobble: tex(256, 256, (g, w, h) => {
      g.fillStyle = '#2a2622'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) { g.fillStyle = `hsl(30, 6%, ${rnd(28, 42)}%)`; g.beginPath(); g.ellipse(rnd(0, w), rnd(0, h), rnd(8, 14), rnd(6, 11), rnd(0, 3), 0, 7); g.fill(); }
    }, [6, 6]),
    roof: tex(256, 256, (g, w, h) => {
      for (let y = 0; y < h; y += 16) for (let x = (y / 16 % 2) * -12; x < w; x += 24) { g.fillStyle = `hsl(${rnd(8, 18)}, 35%, ${rnd(20, 30)}%)`; g.fillRect(x, y, 22, 15); }
    }, [2, 2])
  };
  const M = (o) => new T.MeshStandardMaterial(Object.assign({ roughness: .9, metalness: 0 }, o));
  const MAT = {
    floor: M({ map: TX.planks }), stone: M({ map: TX.stone }), plaster: M({ map: TX.plaster }), wood: M({ map: TX.wood, roughness: .8 }),
    dark: M({ color: 0x2a1a10 }), table: M({ map: TX.tabletop, roughness: .6 }), iron: M({ color: 0x2a2a2e, metalness: .6, roughness: .5 }),
    grass: M({ map: TX.grass }), cobble: M({ map: TX.cobble }), candle: M({ color: 0xeee0c0, roughness: .6 }),
    flame: new T.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: .95, blending: T.AdditiveBlending, depthWrite: false }),
    glass: new T.MeshBasicMaterial({ color: 0x2a3a7a }), litWin: new T.MeshBasicMaterial({ color: 0xffc766 }), offWin: new T.MeshBasicMaterial({ color: 0x14121a }),
    leaf: M({ color: 0x1a2a1c }), trunk: M({ color: 0x2b1d12 })
  };
  function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true, recv = true) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; return m; }
  const box = (w, h, d, mat, x, y, z) => mesh(new T.BoxGeometry(w, h, d), mat, x, y, z);
  function glowSprite(color, size) {
    const t = tex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
    const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    s.scale.set(size, size, size); return s;
  }
  function candle(x, y, z, h = .3) {
    const g = new T.Group(); g.position.set(x, y, z);
    g.add(mesh(new T.CylinderGeometry(.045, .05, h, 10), MAT.candle, 0, h / 2, 0));
    const f = mesh(new T.ConeGeometry(.035, .12, 8), MAT.flame, 0, h + .07, 0, false, false); g.add(f);
    const gl = glowSprite('rgba(255,190,90,.55)', .55); gl.position.y = h + .08; g.add(gl);
    g.userData.flame = f; g.userData.glow = gl; flames.push(g);
    return g;
  }

  // ================= HAN SALONU =================
  const inside = new T.Group(); scene.add(inside);
  const ROOM = 22, H = 10;
  let winPane, chandelierGroup;
  (function buildTavern() {
    const floor = mesh(new T.PlaneGeometry(ROOM, ROOM), MAT.floor, 0, 0, 0, false); floor.rotation.x = -Math.PI / 2; inside.add(floor);
    const wallGeo = new T.PlaneGeometry(ROOM, H);
    [[0, H / 2, -ROOM / 2, 0], [0, H / 2, ROOM / 2, Math.PI], [-ROOM / 2, H / 2, 0, Math.PI / 2], [ROOM / 2, H / 2, 0, -Math.PI / 2]].forEach(([x, y, z, r], i) => {
      const w = mesh(wallGeo, i === 0 ? MAT.stone : MAT.plaster, x, y, z, false); w.rotation.y = r; inside.add(w);
    });
    const ceil = mesh(new T.PlaneGeometry(ROOM, ROOM), MAT.dark, 0, H, 0, false); ceil.rotation.x = Math.PI / 2; inside.add(ceil);
    for (let i = -4; i < 4; i++) inside.add(box(.35, .4, ROOM, MAT.wood, i * 2.8 + 1.4, H - .2, 0));
    [-ROOM / 2 + .15, ROOM / 2 - .15].forEach(x => [-7, 0, 7].forEach(z => inside.add(box(.3, H, .3, MAT.wood, x, H / 2, z))));
    // şömine (sol duvar)
    const fp = new T.Group(); fp.position.set(-ROOM / 2 + .6, 0, -3); fp.rotation.y = Math.PI / 2; inside.add(fp);
    fp.add(box(3.4, 2.4, 1, MAT.stone, 0, 1.2, 0)); fp.add(box(3.8, .25, 1.3, MAT.wood, 0, 2.45, .1));
    fp.add(box(1.6, 1.2, .5, new T.MeshBasicMaterial({ color: 0x0a0503 }), 0, .7, .3));
    fp.add(box(1.2, H - 2.4, .9, MAT.stone, 0, (H + 2.4) / 2, -.05));
    for (let i = 0; i < 5; i++) { const f = mesh(new T.ConeGeometry(rnd(.12, .22), rnd(.5, .8), 8), MAT.flame, rnd(-.45, .45), .45, .55, false, false); fireCones.push(f); fp.add(f); }
    const fg = glowSprite('rgba(255,130,40,.8)', 2.6); fg.position.set(0, .8, .7); fp.add(fg);
    // pencere (arka duvar)
    const win = new T.Group(); win.position.set(4.5, 3.6, -ROOM / 2 + .05); inside.add(win);
    winPane = mesh(new T.PlaneGeometry(2, 2.4), MAT.glass.clone(), 0, 0, 0, false, false); win.add(winPane);
    win.add(box(2.3, .14, .2, MAT.wood, 0, 1.25, .05)); win.add(box(2.3, .14, .2, MAT.wood, 0, -1.25, .05));
    win.add(box(.14, 2.6, .2, MAT.wood, -1.08, 0, .05)); win.add(box(.14, 2.6, .2, MAT.wood, 1.08, 0, .05));
    win.add(box(.08, 2.4, .12, MAT.wood, 0, 0, .05)); win.add(box(2, .08, .12, MAT.wood, 0, 0, .05));
    // raflar ve şişeler (sağ duvar)
    const sh = new T.Group(); sh.position.set(ROOM / 2 - .4, 0, -2); sh.rotation.y = -Math.PI / 2; inside.add(sh);
    [1.8, 2.8].forEach(y => {
      sh.add(box(4, .1, .5, MAT.wood, 0, y, 0));
      for (let i = 0; i < 9; i++) {
        const c = new T.Color().setHSL(rnd(.05, .4), .5, rnd(.15, .35));
        sh.add(mesh(new T.CylinderGeometry(.07, .09, rnd(.3, .45), 8), M({ color: c, roughness: .2, metalness: .1, transparent: true, opacity: .85 }), -1.8 + i * .45, y + .22, rnd(-.1, .1)));
      }
    });
    // fıçılar
    [[ROOM / 2 - 1.2, 5.5], [ROOM / 2 - 2.4, 6], [-ROOM / 2 + 1.3, 5.6]].forEach(([x, z]) => {
      const bg = new T.Group(); bg.userData.procBarrel = true; inside.add(bg);
      bg.add(mesh(new T.CylinderGeometry(.55, .55, 1.2, 14), MAT.wood, x, .6, z));
      [.25, .95].forEach(y => { const r = mesh(new T.TorusGeometry(.56, .03, 6, 18), MAT.iron, x, y, z); r.rotation.x = Math.PI / 2; bg.add(r); });
    });
    // masa
    inside.add(mesh(new T.CylinderGeometry(2.4, 2.4, .14, 40), MAT.table, 0, .98, 0));
    inside.add(mesh(new T.CylinderGeometry(2.45, 2.45, .06, 40), MAT.dark, 0, .9, 0));
    inside.add(mesh(new T.CylinderGeometry(.35, .6, .9, 12), MAT.wood, 0, .45, 0));
    // masadaki mumlar
    [[0, 0, .34], [.18, .1, .24], [-.16, .12, .28], [.05, -.18, .2]].forEach(([x, z, h]) => inside.add(candle(x, 1.05, z, h)));
    inside.add(mesh(new T.CylinderGeometry(.32, .36, .05, 20), MAT.iron, 0, 1.06, 0));
    // kupalar
    for (let i = 0; i < 5; i++) { const a = i * 1.3 + .4; inside.add(mesh(new T.CylinderGeometry(.08, .07, .18, 10), MAT.iron, Math.cos(a) * 1.5, 1.14, Math.sin(a) * 1.5)); }
    // asılı avize
    const ch = new T.Group(); ch.position.set(0, 5.4, 0); inside.add(ch); chandelierGroup = ch;
    const ring = mesh(new T.TorusGeometry(1, .04, 6, 30), MAT.iron); ring.rotation.x = Math.PI / 2; ch.add(ring);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ch.add(candle(Math.cos(a), 0, Math.sin(a), .22)); }
    ch.add(mesh(new T.CylinderGeometry(.012, .012, H - 5.4, 4), MAT.iron, 0, (H - 5.4) / 2, 0));
  })();

  // salon ışıkları
  const inHemi = new T.HemisphereLight(0xffd9a8, 0x1a0f0a, .35); inside.add(inHemi);
  const chandelier = new T.SpotLight(0xffb36b, 1.4, 18, Math.PI / 3.2, .6, 1.2); chandelier.position.set(0, 5.7, 0); chandelier.target.position.set(0, 0, 0);
  chandelier.castShadow = true; chandelier.shadow.mapSize.set(QC().shadow || 512, QC().shadow || 512); chandelier.shadow.bias = -.0008; inside.add(chandelier, chandelier.target);
  const fireLight = new T.PointLight(0xff7a2a, 1.6, 14, 1.6); fireLight.position.set(-ROOM / 2 + 1.6, 1, -3); inside.add(fireLight);
  const tableLight = new T.PointLight(0xffb060, .9, 6, 1.8); tableLight.position.set(0, 1.6, 0); inside.add(tableLight);
  // yüzler karanlıkta kalmasın: kamera tarafından sıcak, yumuşak dolgu ışığı
  const faceFill = new T.DirectionalLight(0xffc89a, .55); faceFill.position.set(0, 5, 9); faceFill.target.position.set(0, 1, 0); inside.add(faceFill, faceFill.target);
  const sunBeam = new T.DirectionalLight(0xfff0d0, 0); sunBeam.position.set(6, 9, -14); sunBeam.target.position.set(-1, 0, 2); inside.add(sunBeam, sunBeam.target);

  // ================= GECE KÖYÜ =================
  const outside = new T.Group(); scene.add(outside);
  const VC = new T.Vector3(0, 0, -48); // köy meydanı
  let gallows, torchLight, stars, trees;
  (function buildVillage() {
    const g = mesh(new T.PlaneGeometry(260, 260), MAT.grass, 0, 0, -40, false); g.rotation.x = -Math.PI / 2; outside.add(g);
    const sq = mesh(new T.CircleGeometry(9, 40), MAT.cobble, VC.x, .02, VC.z, false); sq.rotation.x = -Math.PI / 2; outside.add(sq);
    const road = mesh(new T.PlaneGeometry(4, 40), MAT.cobble, 0, .015, -22, false); road.rotation.x = -Math.PI / 2; outside.add(road);
    // ağaçlar: tek tek mesh yerine örneklenmiş (instanced) çizim
    const spots = [];
    for (let i = 0; i < 70; i++) {
      const an = srnd() * Math.PI * 2, r = 27 + srnd() * 26;
      const x = VC.x + Math.cos(an) * r, z = VC.z + Math.sin(an) * r;
      if (Math.abs(x) < 10 && z > -30) continue;
      spots.push([x, z, .8 + srnd() * .8, srnd() * 6]);
    }
    const parts = [[new T.CylinderGeometry(.18, .25, 1.6, 6), MAT.trunk, .8], [new T.ConeGeometry(2.6, 2.6, 7), MAT.leaf, 2.2], [new T.ConeGeometry(2, 2.4, 7), MAT.leaf, 3.3], [new T.ConeGeometry(1.3, 2.2, 7), MAT.leaf, 4.3]];
    const m4 = new T.Matrix4(), q4 = new T.Quaternion(), sc4 = new T.Vector3(), p4 = new T.Vector3();
    trees = parts.map(([geo, mat, y]) => {
      const im = new T.InstancedMesh(geo, mat, spots.length); im.castShadow = true; im.receiveShadow = true;
      spots.forEach(([x, z, s0, r0], i) => { q4.setFromEuler(new T.Euler(0, r0, 0)); m4.compose(p4.set(x, y * s0, z), q4, sc4.set(s0, s0, s0)); im.setMatrixAt(i, m4); });
      outside.add(im); return im;
    });
    // darağacı: yüksek platform, merdiven, tuzak kapağı, kol (dünya birimi = metre)
    const gw = new T.Group(); gw.position.copy(VC); outside.add(gw);
    const DK = 2.2; // platform yüksekliği
    [[-.9, 0, 2.4, 3], [1.8, 0, .6, 3], [.9, -1, 1.2, 1], [.9, 1, 1.2, 1]].forEach(([x, z, w, d]) => gw.add(box(w, .15, d, MAT.wood, x, DK - .075, z)));
    [[-2, -1.4], [2, -1.4], [-2, 1.4], [2, 1.4], [-.2, -1.4], [-.2, 1.4]].forEach(([x, z]) => gw.add(box(.22, DK, .22, MAT.wood, x, DK / 2, z)));
    [-1.4, 1.4].forEach(z => { const b = box(.12, 2.9, .12, MAT.wood, 0, DK / 2, z); b.rotation.z = Math.atan2(4, DK); b.scale.y = 1.55; gw.add(b); });
    for (let i = 0; i < 8; i++) gw.add(box(.32, .1, 1.3, MAT.wood, -2.25 - i * .28, DK - .275 * (i + 1) + .05, 0)); // merdiven
    [-.65, .65].forEach(z => { const r = box(.08, .08, 2.9, MAT.wood, -3.2, DK * .55, z); r.rotation.y = Math.PI / 2; r.rotation.x = -Math.atan2(DK, 2.24); r.scale.z = 1; gw.add(r); });
    gw.add(box(.28, 3.4, .28, MAT.wood, -1.6, DK + 1.7, 0)); // dikme
    gw.add(box(3.1, .26, .26, MAT.wood, -.25, DK + 3.3, 0)); // kiriş
    const brace = box(.16, 1.5, .16, MAT.wood, -1.12, DK + 2.75, 0); brace.rotation.z = -Math.PI / 4; gw.add(brace);
    const ropeM = M({ color: 0x8a6a40 });
    const rope = mesh(new T.CylinderGeometry(.025, .025, 1, 5), ropeM, .9, 0, 0); gw.add(rope);
    const noose = mesh(new T.TorusGeometry(.15, .035, 6, 14), ropeM, .9, 0, 0); gw.add(noose);
    const setRope = (bottom) => { const top = DK + 3.2; rope.scale.y = Math.max(.05, top - bottom); rope.position.y = (top + bottom) / 2; noose.position.y = bottom - .12; };
    setRope(DK + 2.1);
    const holeM = new T.MeshBasicMaterial({ color: 0x050302 });
    const hole = mesh(new T.PlaneGeometry(1.2, 1), holeM, .9, DK - .16, 0, false, false); hole.rotation.x = -Math.PI / 2; gw.add(hole);
    const trapL = new T.Group(); trapL.position.set(.3, DK, 0); trapL.add(box(.6, .08, 1, MAT.wood, .3, -.04, 0)); gw.add(trapL);
    const trapR = new T.Group(); trapR.position.set(1.5, DK, 0); trapR.add(box(.6, .08, 1, MAT.wood, -.3, -.04, 0)); gw.add(trapR);
    gw.add(box(.12, .9, .12, MAT.wood, -.6, DK + .45, 1.05)); // kol yuvası
    const lever = new T.Group(); lever.position.set(-.6, DK + .85, 1.05); lever.add(box(.07, .8, .07, M({ color: 0x3a3a3a, metalness: .5 }), 0, .4, 0)); lever.rotation.x = -.5; gw.add(lever);
    gw.userData = { DK, rope, noose, setRope, trapL, trapR, lever };
    gallows = gw;
    // meşaleler
    [[-3.2, 2.2], [3.2, -2.2]].forEach(([x, z]) => {
      const t = new T.Group(); t.position.set(VC.x + x, 0, VC.z + z); outside.add(t);
      t.add(mesh(new T.CylinderGeometry(.06, .08, 2.2, 6), MAT.wood, 0, 1.1, 0));
      const f = mesh(new T.ConeGeometry(.14, .45, 8), MAT.flame, 0, 2.4, 0, false, false); t.add(f); fireCones.push(f);
      const gl = glowSprite('rgba(255,140,50,.7)', 2.2); gl.position.y = 2.4; t.add(gl);
    });
    torchLight = new T.PointLight(0xff8a3a, 1.4, 22, 1.5); torchLight.position.set(VC.x, 3, VC.z); outside.add(torchLight);
    // handın dış cephesi (salonu saran bina)
    const ex = new T.Group(); ex.userData.procInn = true; outside.add(ex);
    ex.add(box(ROOM + .6, H + .3, ROOM + .6, MAT.plaster, 0, (H + .3) / 2, 0));
    const roof = mesh(new T.ConeGeometry(17, 6, 4), M({ map: TX.roof }), 0, H + 2.6, 0); roof.rotation.y = Math.PI / 4; ex.add(roof);
    for (let i = -4; i <= 4; i++) ex.add(box(.3, H + .3, .3, MAT.wood, i * 2.7, (H + .3) / 2, -ROOM / 2 - .35));
    ex.add(box(2, 3, .3, MAT.dark, 0, 1.5, -ROOM / 2 - .4));
    [[-4.5, 4.3], [4.5, 4.3], [-4.5, 1.8], [4.5, 1.8]].forEach(([x, y]) => { const w = mesh(new T.PlaneGeometry(1.4, 1.6), MAT.litWin, x, y, -ROOM / 2 - .32, false, false); w.rotation.y = Math.PI; ex.add(w); });
    const signT = tex(512, 160, (g2, w, h) => { g2.fillStyle = '#3a2412'; g2.fillRect(0, 0, w, h); g2.strokeStyle = '#a07040'; g2.lineWidth = 8; g2.strokeRect(6, 6, w - 12, h - 12); g2.fillStyle = '#f2d39a'; g2.font = 'bold 80px Georgia, serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText('KANLI HAN', w / 2, h / 2 + 4); });
    const sg = mesh(new T.PlaneGeometry(4.4, 1.4), new T.MeshStandardMaterial({ map: signT, roughness: .8 }), 0, 3.9, -ROOM / 2 - .5, false, false); sg.rotation.y = Math.PI; ex.add(sg);
    const lamp = new T.PointLight(0xffa050, 1.2, 12, 1.6); lamp.position.set(0, 3.2, -ROOM / 2 - 2); ex.add(lamp);
    // gökyüzü
    const sp = []; for (let i = 0; i < 700; i++) { const a = Math.random() * Math.PI * 2, b = Math.random() * .48 * Math.PI + .06; sp.push(Math.cos(a) * Math.cos(b) * 180, Math.sin(b) * 180, Math.sin(a) * Math.cos(b) * 180 - 40); }
    const sg2 = new T.BufferGeometry(); sg2.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
    stars = new T.Points(sg2, new T.PointsMaterial({ color: 0xffffff, size: 1.1, sizeAttenuation: false, transparent: true, opacity: .9, fog: false }));
    outside.add(stars);
    const moon = new T.Group(); moon.position.set(-60, 70, -170); outside.add(moon);
    moon.add(new T.Mesh(new T.SphereGeometry(7, 24, 16), new T.MeshBasicMaterial({ color: 0xf2f0e6, fog: false })));
    const mg = glowSprite('rgba(200,215,255,.55)', 50); mg.material.fog = false; moon.add(mg);
    const mh = glowSprite('rgba(140,165,255,.16)', 150); mh.material.fog = false; moon.add(mh);
  })();
  function dressWorld() {
    if (!GLL) return;
    asset('b_Inn').then(gl => {
      const m = gl.scene.clone(true), b = new T.Box3().setFromObject(m), sz = b.getSize(new T.Vector3());
      const s = (ROOM + 3) / Math.max(sz.x, sz.z); m.scale.setScalar(s); const nb = new T.Box3().setFromObject(m), c = nb.getCenter(new T.Vector3());
      const inn = new T.Group(); m.position.set(-c.x, -nb.min.y, -c.z); inn.add(m); inn.rotation.y = Math.PI; outside.add(inn);
      m.traverse(o => { if (o.isMesh) { o.castShadow = Q !== 'low'; o.receiveShadow = true; const fx = (mt) => { if ('metalness' in mt) { mt.metalness = 0; mt.roughness = Math.max(.8, mt.roughness); } if (/window/i.test(mt.name)) { const w = mt.clone(); w.emissive && w.emissive.set(0xffa040); w.emissiveIntensity = 1.4; return w; } return mt; }; o.material = Array.isArray(o.material) ? o.material.map(fx) : fx(o.material); } });
      outside.children.forEach(ch => { if (ch.userData.procInn) ch.visible = false; });
    }).catch(() => {});
    // meydan: kuyu, şenlik ateşi, pazar tezgâhları, araba, fıçılar, saman
    prop('p_Well', outside, VC.x - 7, VC.z - 6, .6, 2.2);
    prop('p_MarketStand_1', outside, VC.x + 8, VC.z - 5, -2.2, 2.8);
    prop('p_MarketStand_2', outside, VC.x - 8.5, VC.z + 3, 2.0, 2.8);
    prop('p_Cart', outside, VC.x + 5, VC.z + 8, .9, 2.4);
    prop('p_Bonfire_Lit', outside, VC.x + 6.5, VC.z + 1.5, 0, 1.3);
    [[-6, 7], [7, -8], [-9, -3], [3, -9.5]].forEach(([x, z], i) => prop(i % 2 ? 'p_Barrel' : 'p_Crate', outside, VC.x + x, VC.z + z, i, .9));
    [[-5, 8.5], [9, 4]].forEach(([x, z], i) => prop('p_Hay', outside, VC.x + x, VC.z + z, i, 1.1));
    for (let i = 0; i < 6; i++) { prop('p_Fence', outside, -3.4, -14 - i * 3.6, Math.PI / 2, 3.4); prop('p_Fence', outside, 3.4, -14 - i * 3.6, Math.PI / 2, 3.4); }
    for (let i = 0; i < 14; i++) { const a = srnd() * Math.PI * 2, r = 22 + srnd() * 8; prop('p_Rock_' + (1 + i % 3), outside, VC.x + Math.cos(a) * r, VC.z + Math.sin(a) * r, srnd() * 6, .6 + srnd() * 1.2); }
    // han içi: fıçılar, sandıklar, çuvallar, şöminede kazan, duvar dibinde sıralar
    [[ROOM / 2 - 1.2, 5.5], [ROOM / 2 - 2.3, 6.3], [ROOM / 2 - 1.1, 6.8], [-ROOM / 2 + 1.3, 5.6]].forEach(([x, z], i) => prop('p_Barrel', inside, x, z, i, 1.3));
    [[-ROOM / 2 + 1.4, -7], [-ROOM / 2 + 2.6, -7.6], [ROOM / 2 - 1.5, -7.2]].forEach(([x, z], i) => prop('p_Crate', inside, x, z, i * .7, 1));
    prop('p_Bags', inside, ROOM / 2 - 2.2, -6, .4, 1.4);
    prop('p_Cauldron', inside, -ROOM / 2 + 1.1, -3, 0, 1);
    prop('p_Bench_1', inside, 0, -ROOM / 2 + .8, 0, 3.2); prop('p_Bench_1', inside, -4.5, ROOM / 2 - .8, Math.PI, 3.2);
    inside.children.forEach(ch => { if (ch.userData.procBarrel) ch.visible = false; });
  }
  const moonLight = new T.DirectionalLight(0x9fb4ff, .8); moonLight.position.set(-30, 50, -90); moonLight.target.position.copy(VC);
  moonLight.castShadow = true; moonLight.shadow.mapSize.set(QC().shadow || 512, QC().shadow || 512);
  Object.assign(moonLight.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 10, far: 160 }); moonLight.shadow.bias = -.001;
  outside.add(moonLight, moonLight.target);
  const outHemi = new T.HemisphereLight(0x5a6aa8, 0x0a0c10, .35); outside.add(outHemi);

  // ================= KAOS: yağmur, şimşek, yarasalar, sürünen sis, rüzgâr =================
  const chaos = { nextHowl: 9, flash: 0, nextBolt: 6, gust: 0, nextGust: 10, shake: 0, heart: 0 };
  const RAIN_MAX = 1400, rainPos = new Float32Array(RAIN_MAX * 6), rainV = new Float32Array(RAIN_MAX);
  const rainGeo = new T.BufferGeometry(); rainGeo.setAttribute('position', new T.BufferAttribute(rainPos, 3));
  const rain = new T.LineSegments(rainGeo, new T.LineBasicMaterial({ color: 0x8fa0c8, transparent: true, opacity: .45 }));
  rain.frustumCulled = false; outside.add(rain);
  function seedRain(i, top) {
    const x = VC.x + rnd(-34, 34), z = VC.z + rnd(-34, 34), y = top ? rnd(20, 34) : rnd(0, 34), l = rnd(.7, 1.4);
    rainPos.set([x, y, z, x - .12, y - l, z - .05], i * 6); rainV[i] = rnd(26, 38);
  }
  for (let i = 0; i < RAIN_MAX; i++) seedRain(i, false);
  const batTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.font = '52px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🦇', 32, 36); return new T.CanvasTexture(c); })();
  const bats = Array.from({ length: 10 }, (_, i) => { const sp = new T.Sprite(new T.SpriteMaterial({ map: batTex, transparent: true, depthWrite: false, color: 0x000000 })); sp.userData = { r: rnd(6, 16), h: rnd(6, 13), sp: rnd(.4, .9) * (i % 2 ? 1 : -1), ph: rnd(0, 6) }; outside.add(sp); return sp; });
  const fogTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(200,205,230,.55)'); gr.addColorStop(1, 'rgba(200,205,230,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
  const fogs = Array.from({ length: 8 }, () => { const m = new T.Mesh(G('PlaneGeometry', 26, 26), new T.MeshBasicMaterial({ map: fogTex, transparent: true, opacity: .35, depthWrite: false, fog: false })); m.rotation.x = -Math.PI / 2; m.position.set(VC.x + rnd(-30, 30), rnd(.4, 1.6), VC.z + rnd(-30, 30)); m.userData.v = rnd(.6, 1.6); outside.add(m); return m; });
  // ---- gece atmosferi: bulutlar, ateşböcekleri, şenlik ateşi kıvılcımları, baca dumanı ----
  const softTex = (rgba) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, rgba); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); };
  const cloudTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 16; i++) { const px = 30 + Math.random() * 196, py = 45 + Math.random() * 40, r = 18 + Math.random() * 34; const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(34,40,64,.6)'); g.addColorStop(1, 'rgba(34,40,64,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 128); } return new T.CanvasTexture(c); })();
  const clouds = Array.from({ length: 7 }, () => { const sp = new T.Sprite(new T.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: .9 })); sp.scale.set(rnd(80, 120), rnd(30, 44), 1); sp.position.set(rnd(-180, 140), rnd(52, 86), rnd(-160, -120)); sp.userData.v = rnd(1.5, 3); outside.add(sp); return sp; });
  const dotTex = softTex('rgba(255,255,255,1)');
  const FF = 70, ffPos = new Float32Array(FF * 3), ffSeed = [];
  for (let i = 0; i < FF; i++) { const a = Math.random() * 6.28, r = rnd(5, 17); ffSeed.push([VC.x + Math.cos(a) * r, rnd(.4, 2.6), VC.z + Math.sin(a) * r, Math.random() * 6.28, rnd(.3, .9)]); }
  const ffGeo = new T.BufferGeometry(); ffGeo.setAttribute('position', new T.BufferAttribute(ffPos, 3));
  const fireflies = new T.Points(ffGeo, new T.PointsMaterial({ color: 0xd8ff8a, size: .22, map: dotTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); fireflies.frustumCulled = false; outside.add(fireflies);
  const EM = 40, emPos = new Float32Array(EM * 3), emSeed = [], BF = new T.Vector3(VC.x + 6.5, 0, VC.z + 1.5);
  for (let i = 0; i < EM; i++) emSeed.push([Math.random() * 2.4, rnd(.5, 1.3), rnd(-.5, .5), rnd(-.5, .5)]);
  const emGeo = new T.BufferGeometry(); emGeo.setAttribute('position', new T.BufferAttribute(emPos, 3));
  const embers = new T.Points(emGeo, new T.PointsMaterial({ color: 0xffa04a, size: .14, map: dotTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); embers.frustumCulled = false; outside.add(embers);
  const smokeTex = softTex('rgba(150,150,165,.55)');
  function updateAtmos(dt, t) {
    const nightish = model.mood === 'night' || model.mood === 'dusk', fancy = Q !== 'low';
    clouds.forEach(c => { c.position.x += c.userData.v * dt; if (c.position.x > 160) c.position.x = -200; c.material.opacity = .9 * (1 - chaos.flash * .7); });
    fireflies.visible = nightish && fancy;
    if (fireflies.visible) { ffSeed.forEach(([x, y, z, ph, sp], i) => { ffPos[i * 3] = x + Math.sin(t * sp + ph) * 1.4; ffPos[i * 3 + 1] = y + Math.sin(t * sp * 1.7 + ph * 2) * .5; ffPos[i * 3 + 2] = z + Math.cos(t * sp * .8 + ph) * 1.4; }); ffGeo.attributes.position.needsUpdate = true; fireflies.material.opacity = .55 + Math.sin(t * 3.1) * .25; }
    embers.visible = fancy;
    if (embers.visible) { emSeed.forEach(([o, sp, dx, dz], i) => { const a = (t * sp + o) % 2.4; emPos[i * 3] = BF.x + dx * a + Math.sin(t * 3 + i) * .12; emPos[i * 3 + 1] = .7 + a * 1.7; emPos[i * 3 + 2] = BF.z + dz * a; }); emGeo.attributes.position.needsUpdate = true; }
    for (const [, o] of houses) {
      const U = o.g.userData; if (o.ph === undefined) o.ph = Math.random() * 6.28;
      if (U.lit && U.wins) U.wins.forEach(mt => { if (mt.emissive) mt.emissiveIntensity = 1.6 * (.82 + .12 * Math.sin(t * 2.3 + o.ph) + .06 * Math.sin(t * 11.7 + o.ph * 3)); });
      if (!fancy) { if (o.smoke) o.smoke.forEach(sm => { sm.visible = false; }); continue; }
      if (!o.smoke) o.smoke = Array.from({ length: 5 }, (_, j) => { const sm = new T.Sprite(new T.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 })); sm.userData.ph = j / 5; o.g.add(sm); return sm; });
      const top = (U.top || 6.5) - 1.1;
      o.smoke.forEach(sm => { const life = (t * .16 + sm.userData.ph + o.ph) % 1; sm.visible = U.lit !== false; sm.position.set(1.5 + Math.sin(t * .7 + o.ph + life * 3) * .35 + life * .8, top + life * 4.5, -1.3 - life); const sc = 1.1 + life * 3.2; sm.scale.set(sc, sc, 1); sm.material.opacity = .26 * Math.sin(Math.PI * life); });
    }
    if (model.mood === 'night') { chaos.nextHowl -= dt; if (chaos.nextHowl <= 0) { chaos.nextHowl = rnd(20, 40); window.KHFX && KHFX.play('howl'); } }
  }
  function applyChaosQuality() {
    const c = QC();
    rainGeo.setDrawRange(0, c.rain * 2); rain.visible = c.rain > 0;
    bats.forEach((b, i) => { b.visible = i < c.bats; });
    fogs.forEach((f, i) => { f.visible = i < c.fog; });
  }

  // ---------- köylü (tamamen geometriden) ----------
  // Her isim kendi görünümünü alır (boy, en, şapka, sakal, renk). Rol biliniyorsa (kendi karakterin gece,
  // sürü arkadaşların, ölüler ve oyun sonu) role özel kıyafet ve eşya giyer.
  const SKINS = [0xe8c4a0, 0xd8a880, 0xc08860, 0xf0d0b0, 0xa87050, 0x8a5a3a];
  const CLOAKS = [0x5a2a2a, 0x2a3a5a, 0x3a4a2a, 0x4a3a28, 0x3a2a4a, 0x2a4a4a, 0x5a4a2a, 0x4a2a3a, 0x353535, 0x6a3a1a, 0x2a2a4a, 0x4a4a3a];
  const HAIRS = [0x2a1a10, 0x4a3020, 0x111111, 0x7a5a30, 0x8a8a8a, 0xa04a20];
  const HATS = ['hood', 'cap', 'brim', 'none', 'beanie', 'hood', 'bandana', 'straw', 'fedora'];
  const BEARDS = ['none', 'none', 'mustache', 'beard', 'long', 'none'];
  // role özel görünüm: kıyafet rengi, şapka, sakal, eldeki eşya, ekler
  const LOOK = {
    koylu: { robe: 0x6a5a3a, hat: 'straw', prop: 'pitchfork', beard: 'mustache' },
    vampir: { wolf: true, robe: 0x2a1e18, skin: 0x3a2c22, eyes: 0xff2020, broad: true },
    sinsi: { robe: 0x0e0e12, skin: 0xd8d0d8, eyes: 0xff2020, hat: 'collar', hair: 0x0a0a0a },
    hekim: { robe: 0x161616, hat: 'plague', prop: 'bag' },
    kahin: { robe: 0x3a1a6a, hat: 'hood', prop: 'orb', inner: 0xc9a0ff },
    sarhos: { robe: 0x3a1a6a, hat: 'hood', prop: 'orb', inner: 0xc9a0ff },
    bilge: { robe: 0x5a5a6a, hat: 'hood', beard: 'longwhite', prop: 'scroll' },
    kasap: { robe: 0x5a2a2a, hat: 'bandana', apron: 0xdcd6cc, prop: 'cleaver', broad: true, beard: 'beard' },
    bekci: { robe: 0x2a3a2a, hat: 'helmet', prop: 'lantern' },
    cadi: { robe: 0x1a2a1a, skin: 0x9ab88a, hat: 'witch', prop: 'flask', hair: 0x2a2a2a },
    pehlivan: { robe: 0x7a2020, broad: true, hat: 'headband', beard: 'bigmustache', bare: true },
    rahip: { robe: 0x121212, hat: 'none', collar: true, cross: true, hair: 0x555555 },
    avukat: { robe: 0x1a1a2a, hat: 'wig', prop: 'book', collar: true },
    gardiyan: { robe: 0x2a2a3a, hat: 'helmet', prop: 'keys', broad: true, beard: 'beard' },
    muhurcu: { robe: 0x5a1a1a, hat: 'cap', prop: 'stamp' },
    mezarci: { robe: 0x2a2a22, hat: 'brim', prop: 'shovel', beard: 'beard' },
    demirci: { robe: 0x3a2a1a, apron: 0x5a3a1a, prop: 'hammer', broad: true, hat: 'bandana', beard: 'beard', bare: true },
    tellal: { robe: 0xa07a20, hat: 'cap', prop: 'horn', inner: 0x2a4a8a },
    yagci: { robe: 0x3a3a1a, hat: 'beanie', prop: 'oilcan' },
    cellat: { robe: 0x0e0e0e, hat: 'executioner', prop: 'axe', broad: true },
    vebali: { robe: 0x4a4a2a, skin: 0x9aa870, hat: 'hood', eyes: 0xaaff44 },
    muhtar: { robe: 0x2a2a4a, hat: 'tophat', sash: 0xa01818, beard: 'mustache' },
    soytari: { robe: 0x8a1a6a, hat: 'jester', inner: 0xe0c020 },
    supheli: { robe: 0x8a7a5a, hat: 'fedora', collarUp: true }
  };
  const KITS = Object.keys(LOOK).filter(k => !['vampir', 'sinsi', 'sarhos'].includes(k));
  function hashName(n) { let h = 0; for (const c of String(n)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; }
  function limb(mat, a, b, r) {
    const d = new T.Vector3().subVectors(b, a), len = d.length();
    const m = mesh(G('CylinderGeometry', r, r * .85, Math.round(len * 100) / 100, 8), mat); m.position.copy(a).addScaledVector(d, .5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return m;
  }
  const at = (m, x, y, z, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };
  function makeProcVillager(name, standing, role) {
    // rol bilinmiyorsa (handa herkes) isme göre rastgele bir kıyafet kiti giyer; kurt kılığı asla rastgele çıkmaz
    const h = hashName(name), kit = role || KITS[(h >>> 4) % KITS.length], L = LOOK[kit] || {}, mats = [];
    const Mk = (o) => { const m = M(o); mats.push(m); return m; };
    const skin = Mk({ color: L.skin || SKINS[h % SKINS.length], roughness: .7 });
    const cloak = Mk({ color: L.robe || CLOAKS[(h >>> 3) % CLOAKS.length], roughness: .95 });
    const inner = Mk({ color: L.inner || new T.Color(CLOAKS[(h >>> 7) % CLOAKS.length]).multiplyScalar(1.6).getHex(), roughness: .9 });
    const hair = Mk({ color: L.hair || HAIRS[(h >>> 5) % HAIRS.length], roughness: 1 });
    const hatM = Mk({ color: [0x3a2a1a, 0x1a1a1a, 0x5a3a20, 0x2a3a4a, 0x6a2a1a][(h >>> 13) % 5], roughness: .9 });
    const dark = Mk({ color: 0x1a1410, roughness: .8 }), metal = Mk({ color: 0x8a8a92, metalness: .7, roughness: .35 }), wood = Mk({ color: 0x6a4a2a, roughness: .8 });
    const eye = new T.MeshBasicMaterial({ color: L.eyes || 0x111111 });
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const y0 = standing ? .55 : 0;
    const wide = L.broad ? 1.28 : .86 + ((h >>> 9) % 5) * .07, tall = .92 + ((h >>> 17) % 4) * .05;
    // gövde: yukarı daralan pelerin
    const pts = []; [[.47, 0], [.46, .3], [.42, .7], [.36, 1.05], [.3, 1.3], [.18, 1.45], [.08, 1.5]].forEach(([r, y]) => pts.push(new T.Vector2(r, y)));
    const robe = mesh(G('LatheGeometry', pts, 16), cloak, 0, .3 + y0, 0); robe.scale.set(wide, tall, .9 + (wide - 1) * .5); body.add(robe);
    body.add(mesh(G('BoxGeometry', .22, .7, .05), inner, 0, 1.15 + y0, .33));
    if (L.apron) body.add(at(mesh(G('BoxGeometry', .5, .85, .04), Mk({ color: L.apron, roughness: .9 })), 0, 1.0 + y0, .4 * wide));
    if (L.sash) body.add(at(mesh(G('BoxGeometry', .12, .95, .05), Mk({ color: L.sash })), 0, 1.25 + y0, .36, 0, 0, .7));
    if (L.cross) { const gold = Mk({ color: 0xd8b04a, metalness: .6, roughness: .3 }); body.add(at(mesh(G('BoxGeometry', .05, .22, .03), gold), 0, 1.33 + y0, .36), at(mesh(G('BoxGeometry', .14, .05, .03), gold), 0, 1.38 + y0, .36)); }
    if (L.collar) body.add(at(mesh(G('BoxGeometry', .18, .06, .04), Mk({ color: 0xf2f2f2 })), 0, 1.7 + y0, .16));
    if (L.collarUp) body.add(at(mesh(G('CylinderGeometry', .25, .2, .22, 12, 1, true), Mk({ color: L.robe, side: T.DoubleSide })), 0, 1.78 + y0, -.02));
    // bacaklar (yürürken sallanır)
    const legs = [];
    if (standing) [-.15, .15].forEach(x => { const p = new T.Group(); p.position.set(x, .62, 0); const l = mesh(G('CylinderGeometry', .1, .09, .62, 6), dark, 0, -.31, 0); p.add(l); body.add(p); legs.push(p); });
    // kafa
    const head = new T.Group(); head.position.set(0, 1.98 + y0 + (tall - 1) * 1.2, 0); body.add(head);
    const hs = .95 + ((h >>> 21) % 3) * .05; head.scale.setScalar(hs);
    if (L.wolf) {
      // kurt adam: tüylü kafa, uzun burun, sivri kulaklar, kırmızı gözler
      const fur = skin;
      head.add(mesh(G('SphereGeometry', .23, 18, 14), fur, 0, 0, 0));
      head.add(at(mesh(G('ConeGeometry', .12, .34, 10), fur), 0, -.06, .3, Math.PI / 2));
      head.add(mesh(G('SphereGeometry', .045, 8, 6), Mk({ color: 0x050505 }), 0, -.06, .47));
      [-1, 1].forEach(s => head.add(at(mesh(G('ConeGeometry', .07, .2, 6), fur), s * .13, .22, -.02, 0, 0, -s * .25)));
      [-.08, .08].forEach(x => head.add(mesh(G('SphereGeometry', .032, 8, 6), eye, x, .06, .19, false, false)));
      const teeth = Mk({ color: 0xf0eee0 }); [-.04, .04].forEach(x => head.add(at(mesh(G('ConeGeometry', .015, .06, 4), teeth), x, -.13, .36, Math.PI)));
    } else {
      head.add(mesh(G('SphereGeometry', .21, 20, 16), skin, 0, 0, 0));
      head.add(mesh(G('SphereGeometry', .05, 8, 6), skin, 0, -.02, .2));
      [-.075, .075].forEach(x => head.add(mesh(G('SphereGeometry', .026, 8, 6), eye, x, .04, .185, false, false)));
      const hat = L.hat || HATS[(h >>> 11) % HATS.length];
      if (!['executioner', 'wig'].includes(hat)) { const cap = mesh(G('SphereGeometry', .225, 16, 12, 0, Math.PI * 2, 0, Math.PI * .55), hair, 0, .02, -.01); cap.rotation.x = -.25; head.add(cap); }
      addHat(head, hat, { hatM, cloak, dark, metal, Mk });
      const beard = L.beard || BEARDS[(h >>> 14) % BEARDS.length];
      addBeard(head, beard, L.beard === 'longwhite' ? Mk({ color: 0xeeeeee }) : hair, Mk);
    }
    // kollar ve eller
    const handY = standing ? .95 : 1.08, handZ = standing ? .2 : .8, armM = L.bare ? skin : cloak, sw = .34 * wide;
    body.add(limb(armM, new T.Vector3(-sw, 1.55 + y0, .02), new T.Vector3(-.22, handY, handZ - .02), .085 * (L.broad ? 1.3 : 1)));
    body.add(limb(armM, new T.Vector3(sw, 1.55 + y0, .02), new T.Vector3(.22, handY, handZ - .02), .085 * (L.broad ? 1.3 : 1)));
    const hand = L.wolf ? skin : skin;
    body.add(mesh(G('SphereGeometry', .075, 10, 8), hand, -.22, handY, handZ), mesh(G('SphereGeometry', .075, 10, 8), hand, .22, handY, handZ));
    if (L.wolf) { const claw = Mk({ color: 0xeeeeee }); [-.22, .22].forEach(x => [-.03, 0, .03].forEach(dx => body.add(at(mesh(G('ConeGeometry', .012, .07, 4), claw), x + dx, handY - .03, handZ + .07, Math.PI / 2)))); }
    if (L.prop) body.add(makeProp(L.prop, .26, handY, handZ, standing, { metal, wood, dark, Mk }));
    g.userData = { body, head, eye, mats, legs, phase: Math.random() * 6, look: 0 };
    return g;
  }
  function addHat(head, hat, m) {
    const { hatM, cloak, dark, metal, Mk } = m;
    const add = (o) => { head.add(o); return o; };
    switch (hat) {
      case 'hood': { const hood = mesh(G('SphereGeometry', .29, 16, 12, Math.PI * .1, Math.PI * 1.8, 0, Math.PI * .62), cloak, 0, .02, -.03); hood.rotation.y = Math.PI; add(hood); break; }
      case 'cap': add(mesh(G('CylinderGeometry', .2, .22, .1, 14), hatM, 0, .17, 0)); add(at(mesh(G('BoxGeometry', .24, .02, .16), hatM), 0, .13, .2, -.15)); break;
      case 'brim': add(mesh(G('CylinderGeometry', .17, .2, .2, 14), hatM, 0, .24, 0)); add(mesh(G('CylinderGeometry', .38, .38, .02, 20), hatM, 0, .14, 0)); break;
      case 'fedora': { const f = new T.Group(); f.add(mesh(G('CylinderGeometry', .16, .2, .16, 14), hatM, 0, .1, 0), mesh(G('CylinderGeometry', .34, .34, .02, 20), hatM, 0, .02, 0), mesh(G('CylinderGeometry', .205, .205, .04, 14), dark, 0, .04, 0)); at(f, 0, .14, .02, .12, 0, .1); add(f); break; }
      case 'beanie': add(mesh(G('SphereGeometry', .235, 16, 10, 0, Math.PI * 2, 0, Math.PI * .5), Mk({ color: 0x8a2a2a }), 0, .02, 0)); add(mesh(G('TorusGeometry', .2, .035, 6, 16), Mk({ color: 0x6a1a1a }), 0, .05, 0)).rotation.x = Math.PI / 2; break;
      case 'bandana': { const b = Mk({ color: 0xa02020 }); add(at(mesh(G('TorusGeometry', .205, .035, 6, 18), b), 0, .1, 0, Math.PI / 2 - .15)); add(at(mesh(G('ConeGeometry', .06, .16, 4), b), 0, .06, -.24, -.9)); break; }
      case 'straw': { const s = Mk({ color: 0xd8b86a, roughness: 1 }); add(mesh(G('ConeGeometry', .44, .2, 18), s, 0, .22, 0)); break; }
      case 'helmet': add(mesh(G('SphereGeometry', .255, 16, 10, 0, Math.PI * 2, 0, Math.PI * .5), metal, 0, .03, 0)); add(at(mesh(G('TorusGeometry', .25, .025, 6, 20), metal), 0, .05, 0, Math.PI / 2)); add(at(mesh(G('BoxGeometry', .04, .18, .04), metal), 0, -.04, .24)); break;
      case 'witch': { const w = Mk({ color: 0x1a1a22 }); add(at(mesh(G('ConeGeometry', .2, .6, 14), w), 0, .44, -.04, -.18)); add(mesh(G('CylinderGeometry', .42, .42, .02, 22), w, 0, .14, 0)); add(at(mesh(G('TorusGeometry', .19, .025, 6, 16), Mk({ color: 0x6a2a8a })), 0, .18, 0, Math.PI / 2)); break; }
      case 'tophat': { const t = Mk({ color: 0x111111 }); add(mesh(G('CylinderGeometry', .16, .16, .4, 16), t, 0, .34, 0)); add(mesh(G('CylinderGeometry', .3, .3, .02, 20), t, 0, .15, 0)); add(mesh(G('CylinderGeometry', .165, .165, .05, 16), Mk({ color: 0xa01818 }), 0, .19, 0)); break; }
      case 'plague': { const t = Mk({ color: 0x111111 }); add(mesh(G('CylinderGeometry', .17, .2, .2, 14), t, 0, .26, 0)); add(mesh(G('CylinderGeometry', .4, .4, .02, 20), t, 0, .16, 0)); add(at(mesh(G('ConeGeometry', .08, .36, 10), Mk({ color: 0xe0d6b8 })), 0, -.05, .34, Math.PI / 2)); [-.08, .08].forEach(x => add(mesh(G('SphereGeometry', .05, 10, 8), Mk({ color: 0x223344, metalness: .5, roughness: .1 }), x, .04, .17))); break; }
      case 'wig': { const w = Mk({ color: 0xf0f0ea }); [[-.2, 0, 0], [.2, 0, 0], [-.18, -.15, -.05], [.18, -.15, -.05], [0, .12, -.08], [-.12, .12, 0], [.12, .12, 0], [0, -.05, -.18]].forEach(([x, y, z]) => add(mesh(G('SphereGeometry', .1, 10, 8), w, x, y, z))); break; }
      case 'executioner': { add(mesh(G('SphereGeometry', .235, 16, 12), Mk({ color: 0x0a0a0a }), 0, .02, 0)); add(at(mesh(G('ConeGeometry', .24, .3, 14), Mk({ color: 0x0a0a0a })), 0, .3, 0)); [-.075, .075].forEach(x => add(mesh(G('SphereGeometry', .03, 8, 6), new T.MeshBasicMaterial({ color: 0xff3020 }), x, .04, .22, false, false))); break; }
      case 'jester': { const cs = [Mk({ color: 0xc01a6a }), Mk({ color: 0x1a6ac0 }), Mk({ color: 0xe0c020 })], bell = Mk({ color: 0xffd84a, metalness: .6, roughness: .3 }); [[-1, 0], [1, 1], [0, 2]].forEach(([s, i]) => { const c = at(mesh(G('ConeGeometry', .08, .42, 10), cs[i]), s * .2, .3, s === 0 ? -.05 : 0, s === 0 ? -.3 : 0, 0, -s * .9); add(c); add(mesh(G('SphereGeometry', .045, 8, 6), bell, s * .38, s === 0 ? .5 : .4, s === 0 ? -.12 : 0)); }); add(at(mesh(G('TorusGeometry', .2, .04, 6, 16), cs[2]), 0, .1, 0, Math.PI / 2)); break; }
      case 'headband': add(at(mesh(G('TorusGeometry', .205, .03, 6, 18), Mk({ color: 0xc02020 })), 0, .1, 0, Math.PI / 2 - .1)); break;
      case 'collar': { const c = Mk({ color: 0x0a0a0a, side: T.DoubleSide }), r = Mk({ color: 0x8a0a1a, side: T.DoubleSide }); [-1, 1].forEach(s => { head.add(at(mesh(G('PlaneGeometry', .3, .45), c), s * .16, -.1, -.12, 0, s * .6, 0)); head.add(at(mesh(G('PlaneGeometry', .27, .4), r), s * .15, -.1, -.11, 0, s * .6, 0)); }); break; }
    }
  }
  function addBeard(head, beard, mat, Mk) {
    if (beard === 'mustache') head.add(at(mesh(G('BoxGeometry', .14, .03, .04), mat), 0, -.07, .2));
    else if (beard === 'bigmustache') [-1, 1].forEach(s => head.add(at(mesh(G('CylinderGeometry', .025, .012, .16, 6), mat), s * .07, -.08, .2, 0, 0, s * 1.2)));
    else if (beard === 'beard') { const b = mesh(G('SphereGeometry', .16, 12, 10), mat, 0, -.14, .08); b.scale.set(1.1, .9, .8); head.add(b); }
    else if (beard === 'long' || beard === 'longwhite') head.add(at(mesh(G('ConeGeometry', .15, .45, 10), mat), 0, -.3, .1, Math.PI + .15));
  }
  // eldeki eşya
  function makeProp(kind, x, y, z, standing, m) {
    const { metal, wood, dark, Mk } = m, p = new T.Group(); p.position.set(x, y, z);
    const glow = (c) => new T.MeshBasicMaterial({ color: c });
    switch (kind) {
      case 'pitchfork': p.add(mesh(G('CylinderGeometry', .025, .025, 1.7, 6), wood, 0, .2, 0)); [-.07, 0, .07].forEach(dx => p.add(mesh(G('CylinderGeometry', .012, .012, .25, 4), metal, dx, 1.12, 0))); p.add(mesh(G('BoxGeometry', .18, .03, .03), metal, 0, 1.0, 0)); break;
      case 'shovel': p.add(mesh(G('CylinderGeometry', .025, .025, 1.5, 6), wood, 0, .1, 0)); p.add(mesh(G('BoxGeometry', .2, .26, .03), metal, 0, -.7, 0)); break;
      case 'lantern': p.add(mesh(G('BoxGeometry', .14, .2, .14), dark, 0, -.16, 0)); p.add(mesh(G('BoxGeometry', .1, .14, .1), glow(0xffc04a), 0, -.16, 0, false, false)); break;
      case 'orb': p.add(mesh(G('SphereGeometry', .11, 16, 12), glow(0xb08aff), 0, .12, 0, false, false)); break;
      case 'scroll': p.add(at(mesh(G('CylinderGeometry', .04, .04, .3, 8), Mk({ color: 0xe8d8b0 })), 0, 0, 0, 0, 0, Math.PI / 2)); break;
      case 'cleaver': p.add(mesh(G('CylinderGeometry', .025, .025, .18, 6), wood, 0, -.06, 0)); p.add(mesh(G('BoxGeometry', .04, .2, .16), metal, 0, .12, .04)); break;
      case 'keys': p.add(at(mesh(G('TorusGeometry', .07, .012, 6, 14), metal), 0, -.08, 0)); [-.04, .04].forEach(dx => p.add(mesh(G('BoxGeometry', .02, .12, .02), metal, dx, -.18, 0))); break;
      case 'hammer': p.add(mesh(G('CylinderGeometry', .025, .025, .4, 6), wood, 0, .1, 0)); p.add(mesh(G('BoxGeometry', .1, .1, .22), metal, 0, .32, 0)); break;
      case 'horn': p.add(at(mesh(G('ConeGeometry', .1, .38, 12, 1, true), Mk({ color: 0xd8a84a, metalness: .6, roughness: .3, side: T.DoubleSide })), 0, .08, .12, Math.PI / 2 + .4)); break;
      case 'oilcan': p.add(mesh(G('CylinderGeometry', .09, .1, .22, 12), Mk({ color: 0x4a4a3a, metalness: .4 }), 0, -.1, 0)); p.add(at(mesh(G('CylinderGeometry', .015, .02, .2, 6), metal), 0, .02, .1, .9)); break;
      case 'axe': p.add(mesh(G('CylinderGeometry', .03, .03, 1.2, 6), wood, 0, .2, 0)); p.add(at(mesh(G('CylinderGeometry', .22, .22, .03, 16, 1, false, 0, Math.PI), metal), 0, .7, .02, Math.PI / 2, 0, Math.PI / 2)); break;
      case 'flask': p.add(mesh(G('SphereGeometry', .09, 12, 10), glow(0x5aff7a), 0, .04, 0, false, false)); p.add(mesh(G('CylinderGeometry', .03, .03, .1, 8), Mk({ color: 0xaaddaa, transparent: true, opacity: .6 }), 0, .15, 0)); break;
      case 'bag': p.add(mesh(G('BoxGeometry', .26, .2, .14), Mk({ color: 0x3a2412 }), 0, -.12, 0)); break;
      case 'book': p.add(mesh(G('BoxGeometry', .2, .26, .05), Mk({ color: 0x7a1a1a }), 0, 0, 0)); break;
      case 'stamp': p.add(mesh(G('CylinderGeometry', .06, .07, .08, 12), Mk({ color: 0xa01818 }), 0, -.06, 0)); p.add(mesh(G('CylinderGeometry', .02, .02, .14, 6), wood, 0, .04, 0)); p.add(mesh(G('SphereGeometry', .04, 8, 6), wood, 0, .12, 0)); break;
    }
    return p;
  }
  function makeChair() {
    const c = new T.Group();
    c.add(box(.9, .1, .8, MAT.wood, 0, .55, -.05));
    c.add(box(.9, 1.3, .1, MAT.wood, 0, 1.25, -.45));
    [[-.38, -.4], [.38, -.4], [-.38, .3], [.38, .3]].forEach(([x, z]) => c.add(box(.08, .55, .08, MAT.wood, x, .27, z)));
    return c;
  }

  // ---------- ev ----------
  function makeProcHouse(name) {
    const h = hashName(name), g = new T.Group();
    const w = 3 + (h % 3) * .4, d = 3, ht = 2.4 + ((h >>> 2) % 3) * .35;
    const wallM = M({ map: TX.plaster, color: new T.Color().setHSL(.08 + ((h >>> 4) % 5) * .02, .25, .72 + ((h >>> 6) % 3) * .04) });
    g.add(box(w, ht, d, wallM, 0, ht / 2, 0));
    [-w / 2 + .06, w / 2 - .06].forEach(x => g.add(box(.14, ht, .14, MAT.wood, x, ht / 2, d / 2 + .02)));
    g.add(box(w, .14, .14, MAT.wood, 0, ht - .1, d / 2 + .02));
    const roof = mesh(G('ConeGeometry', Math.max(w, d) * .82, 1.8, 4), M({ map: TX.roof, color: new T.Color().setHSL(.02 + ((h >>> 8) % 4) * .03, .5, .5) }), 0, ht + .9, 0);
    roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, d / w); g.add(roof);
    g.add(box(.5, 1.4, .5, MAT.stone, w * .25, ht + 1.2, -.4));
    // açılabilen kapı (menteşe solda) ve içerideki ışık
    const doorLight = mesh(G('PlaneGeometry', .8, 1.4), new T.MeshBasicMaterial({ color: 0xffb860 }), 0, .7, d / 2 + .01, false, false);
    g.add(doorLight);
    const hinge = new T.Group(); hinge.position.set(-.4, 0, d / 2 + .04); g.add(hinge);
    hinge.add(mesh(G('BoxGeometry', .8, 1.4, .06), MAT.dark, .4, .7, 0));
    hinge.add(mesh(G('SphereGeometry', .04, 6, 6), M({ color: 0xc9a04a, metalness: .6 }), .7, .7, .05));
    const wins = [-w * .3, w * .3].map(x => { const m = mesh(G('PlaneGeometry', .55, .6), MAT.litWin, x, ht * .6, d / 2 + .04, false, false); g.add(m); return m; });
    const glow = glowSprite('rgba(255,190,90,.35)', 2.4); glow.position.set(0, ht * .6, d / 2 + .4); g.add(glow);
    const grave = new T.Group(); grave.position.set(0, 0, d / 2 + 1.4); grave.visible = false; g.add(grave);
    grave.add(box(.16, 1, .12, MAT.stone, 0, .5, 0)); grave.add(box(.6, .16, .12, MAT.stone, 0, .72, 0));
    grave.add(mesh(G('SphereGeometry', .5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M({ color: 0x2a2018 }), 0, 0, 0));
    const ring = mesh(G('RingGeometry', 2.4, 2.75, 40), new T.MeshBasicMaterial({ color: 0xff4a5e, transparent: true, opacity: .9, side: T.DoubleSide, depthWrite: false }), 0, .06, 0, false, false);
    ring.rotation.x = -Math.PI / 2; ring.visible = false; g.add(ring);
    g.userData = { wins, glow, grave, ring, top: ht + 2.2, hinge, doorLight, door: 0, doorGoal: 0, d };
    return g;
  }
  // kapının dışındaki nokta (dünya koordinatı) ve kapının içi
  function doorPoint(o, out = 1.3) { return new T.Vector3(0, 0, o.g.userData.d / 2 + out).applyMatrix4(o.g.matrixWorld); }

  // ================= GERÇEK 3D MODELLER (Quaternius, CC0) =================
  // Karakterler animasyonlu (durma, yürüme, oturma, ölme, zafer). Yüklenemezse eski kod şekilleri kullanılır.
  const GLL = window.GLTFLoader ? new window.GLTFLoader() : null, SU = window.SkeletonUtils;
  const ASSET = new Map(), MIXERS = new Set();
  function asset(name) {
    if (!GLL) return Promise.reject(new Error('no loader'));
    let pr = ASSET.get(name);
    if (!pr) { pr = new Promise((res, rej) => GLL.load('models/' + name + '.glb', res, undefined, rej)); ASSET.set(name, pr); }
    return pr;
  }
  // handda herkes isme göre rastgele bir kıyafet giyer; rolle ilgisi yoktur
  const KIT_MODELS = ['ch_Worker_Male', 'ch_Worker_Female', 'ch_OldClassy_Male', 'ch_OldClassy_Female', 'ch_Viking_Male', 'ch_Viking_Female', 'ch_Chef_Male', 'ch_Chef_Female', 'ch_Pirate_Male', 'ch_Casual_Bald', 'ch_Doctor_Female_Old', 'ch_Doctor_Male_Old', 'ch_Knight_Male', 'ch_Witch', 'ch_Wizard', 'ch_Cowboy_Hair'];
  // gece kendi rolünün kıyafeti
  const ROLE_MODEL = {
    vampir: 'werewolf', sinsi: 'ch_Vampir', hekim: 'ch_Hekim', cadi: 'ch_Cadi', kahin: 'ch_Kahin', sarhos: 'ch_Sarhos', bilge: 'rpg_Monk',
    kasap: 'ch_Kasap', bekci: 'ch_Bekci', gardiyan: 'ch_Knight_Male', rahip: 'ch_Rahip', avukat: 'ch_OldClassy_Male', muhurcu: 'ch_OldClassy_Female',
    mezarci: 'ch_Cowboy_Hair', demirci: 'ch_Viking_Male', tellal: 'ch_Pirate_Male', yagci: 'ch_Worker_Female', cellat: 'rpg_Rogue', vebali: 'ch_Zombie_Male',
    muhtar: 'ch_Muhtar', soytari: 'ch_Soytari', pehlivan: 'ch_Pehlivan', supheli: 'ch_Viking_Female', koylu: 'ch_Koylu'
  };
  const MIXAMO = new Set(['ch_Hekim', 'ch_Rahip', 'ch_Kasap', 'ch_Kahin', 'ch_Vampir', 'ch_Koylu', 'ch_Cadi', 'ch_Sarhos', 'ch_Bekci', 'ch_Muhtar', 'ch_Soytari', 'ch_Pehlivan']); // bunlar sandalye yüksekliğinde oturur
  const ALIAS = { Walk: ['Walk', 'Walking'], Idle: ['Idle'], SitDown: ['SitDown', 'Idle'], Defeat: ['Defeat', 'Death'], Death: ['Death', 'Defeat'], Victory: ['Victory', 'Spell1', 'Idle'], Spell1: ['Spell1', 'Victory', 'Idle'] };
  function makeVillager(name, standing, role) {
    if (!GLL || !SU) return makeProcVillager(name, standing, role);
    const h = hashName(name);
    const key = role && role.startsWith('L:') && KIT_MODELS.includes(role.slice(2)) ? role.slice(2) : role ? (ROLE_MODEL[role] || KIT_MODELS[h % KIT_MODELS.length]) : KIT_MODELS[(h >>> 3) % KIT_MODELS.length];
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const U = { body, head: new T.Object3D(), eye: new T.MeshBasicMaterial(), mats: [], legs: [], phase: Math.random() * 6, look: 0, actions: {}, cur: null, want: standing ? 'Idle' : 'SitDown', wantOpt: standing ? {} : { once: true }, ghost: false, key, ready: false };
    U.play = (n, o = {}) => {
      U.want = n; U.wantOpt = o; if (!standing && U.mixer) body.position.y = n === 'SitDown' ? (MIXAMO.has(U.key) ? .12 : .46) : 0; body.position.z = n === 'SitDown' && U.key === 'ch_Kahin' ? .24 : 0; // pelerin sandalyenin arkalığına girmesin // oturma animasyonu yere oturtur: sandalye yüksekliğine kaldır
      if (!U.mixer) return;
      const a = (ALIAS[n] || [n]).map(x => U.actions[x]).find(Boolean); if (!a) return;
      if (a === U.cur && !o.restart) { a.timeScale = o.speed ?? 1; return; }
      a.reset(); a.setLoop(o.once ? T.LoopOnce : T.LoopRepeat, Infinity); a.clampWhenFinished = !!o.once; a.timeScale = o.speed ?? 1; a.enabled = true; a.setEffectiveWeight(1);
      if (U.cur && U.cur !== a) a.crossFadeFrom(U.cur, o.fade ?? .35, false);
      a.play(); U.cur = a;
    };
    U.applyGhost = () => { U.mats.forEach(mt => { mt.transparent = U.ghost; mt.opacity = U.ghost ? .3 : 1; mt.depthWrite = !U.ghost; if (mt.emissive) mt.emissive.set(U.ghost ? 0x3050a0 : (U.baseEm || 0x000000)); }); };
    g.userData = U;
    asset(key).then(gl => {
      const m = SU.clone(gl.scene);
      const box = new T.Box3().setFromObject(m), sz = box.getSize(new T.Vector3()), ctr = box.getCenter(new T.Vector3());
      let s;
      if (key === 'wolf') {
        s = 2.7 / Math.max(sz.x, sz.z);
        // kurt yan dönük modellenmiş: burnu +z'ye (yürüme yönüne) çevir
        let headObj = null; m.traverse(c => { if (!headObj && c.isBone && /head/i.test(c.name)) headObj = c; });
        if (sz.x > sz.z) { const hp = headObj ? headObj.getWorldPosition(new T.Vector3()) : new T.Vector3(1, 0, 0); m.rotation.y = hp.x > ctr.x ? -Math.PI / 2 : Math.PI / 2; }
        if (headObj) { // karanlıkta parlayan kırmızı gözler
          [-1, 1].forEach(sd => { const e = glowSprite('rgba(255,40,30,.95)', 60); headObj.add(e); e.position.set(sd * 12, 18, 30); e.material.depthTest = false; });
        }
      } else if (key === 'werewolf') {
        s = (standing ? 2.3 : 1.85) / sz.y; // insanlardan iri
      } else if (MIXAMO.has(key)) s = (standing ? 1.95 : 2.1) / sz.y; // gerçek oranlı gövde: iri kafalı köylülerin yanında küçük kalmasın
      else s = (standing ? 1.8 : 1.62) / sz.y;
      m.scale.multiplyScalar(s); m.position.y = key === 'werewolf' ? 0 : -box.min.y * s; // kurt adamın animasyonlarında ayaklar zaten sıfırda
      m.traverse(c => {
        if (!c.isMesh) return;
        c.castShadow = Q !== 'low'; c.receiveShadow = true; c.frustumCulled = false;
        const one = (x) => { const y = x.clone(); if (key === 'wolf') { y.color.multiplyScalar(.32); if (y.emissive) y.emissive.set(0x120204); } if (key === 'werewolf') { y.color.setRGB(.9, .85, .85); if (y.emissive) y.emissive.set(0x0c0203); } if ('metalness' in y) { y.metalness = 0; y.roughness = Math.max(.75, y.roughness); } /* ortam yansıması yok: metalik yüzey siyah görünür */ U.mats.push(y); return y; };
        c.material = Array.isArray(c.material) ? c.material.map(one) : one(c.material);
      });
      if (key === 'ch_Vampir') ['EyeL', 'EyeR'].forEach(n => { const b = m.getObjectByName(n); if (!b) return; const e = glowSprite('rgba(255,20,10,1)', .09); e.material.blending = T.NormalBlending; b.add(e); }); // kızıl gözler
      body.add(m);
      U.mixer = new T.AnimationMixer(m); MIXERS.add(U.mixer);
      gl.animations.forEach(cl => { U.actions[cl.name] = U.mixer.clipAction(cl); });
      U.ready = true; U.applyGhost(); U.play(U.want, U.wantOpt);
      U.mixer.update(Math.random() * 2); // herkes aynı anda nefes almasın
    }).catch(() => { const v = makeProcVillager(name, standing, role); body.add(v); U.mats.push(...v.userData.mats); U.applyGhost(); });
    return g;
  }

  // ---------- ev modelleri ----------
  const HOUSE_MODELS = ['b_House_1', 'b_House_2', 'b_House_3', 'b_House_1', 'b_House_2', 'b_Blacksmith', 'b_Stable', 'b_House_3', 'b_Mill', 'b_House_4'];
  function makeHouse(name) {
    if (!GLL) return makeProcHouse(name);
    const h = hashName(name), g = new T.Group();
    const doorLight = mesh(G('PlaneGeometry', 1.1, 1.9), new T.MeshBasicMaterial({ color: 0xffb860 }), 0, .95, 2.6, false, false); doorLight.visible = false; g.add(doorLight);
    const glow = glowSprite('rgba(255,165,70,.5)', 8); glow.position.set(0, 2.4, 2.9); g.add(glow);
    const grave = new T.Group(); grave.visible = false; g.add(grave);
    grave.add(box(.22, 1.3, .16, MAT.stone, 0, .65, 0)); grave.add(box(.8, .2, .16, MAT.stone, 0, .95, 0));
    grave.add(mesh(G('SphereGeometry', .7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M({ color: 0x2a2018 }), 0, 0, 0));
    const ring = mesh(G('RingGeometry', 3.6, 4.1, 48), new T.MeshBasicMaterial({ color: 0xff4a5e, transparent: true, opacity: .9, side: T.DoubleSide, depthWrite: false }), 0, .06, 0, false, false);
    ring.rotation.x = -Math.PI / 2; ring.visible = false; g.add(ring);
    const U = { wins: [], glow, grave, ring, top: 6.5, hinge: new T.Object3D(), doorLight, door: 0, doorGoal: 0, d: 5, lit: true };
    U.setLit = (on) => { U.lit = on; U.wins.forEach(mt => { if (mt.emissive) { mt.emissive.set(on ? 0xffa040 : 0x000000); mt.emissiveIntensity = on ? 1.6 : 0; } }); glow.visible = on; };
    const place = (dd) => { U.d = dd; doorLight.position.z = dd / 2 + .03; glow.position.z = dd / 2 + .5; grave.position.set(1.6, 0, dd / 2 + 2); };
    place(5);
    g.userData = U;
    const key = HOUSE_MODELS[h % HOUSE_MODELS.length];
    asset(key).then(gl => {
      const m = gl.scene.clone(true);
      const b0 = new T.Box3().setFromObject(m), sz = b0.getSize(new T.Vector3());
      const FOOT = { b_House_1: 7.5, b_House_2: 7.8, b_House_3: 8.2, b_House_4: 8.6, b_Blacksmith: 9, b_Stable: 9.5, b_Mill: 7.5 };
      const s = (FOOT[key] || 8) / Math.max(sz.x, sz.z); m.scale.setScalar(s);
      const b = new T.Box3().setFromObject(m), c = b.getCenter(new T.Vector3());
      m.position.set(-c.x, -b.min.y, -c.z);
      m.traverse(o => {
        if (!o.isMesh) return; o.castShadow = Q !== 'low'; o.receiveShadow = true;
        const fix = (mt) => { if ('metalness' in mt) { mt.metalness = 0; mt.roughness = Math.max(.8, mt.roughness); } if (/window/i.test(mt.name)) { const w = mt.clone(); U.wins.push(w); return w; } return mt; };
        o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
      });
      g.add(m);
      const nb = new T.Box3().setFromObject(m), ns = nb.getSize(new T.Vector3());
      place(ns.z); U.top = ns.y + .9; U.setLit(U.lit);
      ring.scale.setScalar(Math.max(ns.x, ns.z) / 7);
    }).catch(() => {});
    return g;
  }
  // köy ve han eşyaları
  function prop(key, parent, x, z, rotY, size, y = 0) {
    asset(key).then(gl => {
      const m = gl.scene.clone(true), b = new T.Box3().setFromObject(m), sz = b.getSize(new T.Vector3());
      const s = size / Math.max(sz.x, sz.y, sz.z); m.scale.setScalar(s);
      const nb = new T.Box3().setFromObject(m), c = nb.getCenter(new T.Vector3());
      const holder = new T.Group(); holder.position.set(x, y, z); holder.rotation.y = rotY; m.position.set(-c.x, -nb.min.y, -c.z); holder.add(m);
      m.traverse(o => { if (o.isMesh) { o.castShadow = Q !== 'low'; o.receiveShadow = true; (Array.isArray(o.material) ? o.material : [o.material]).forEach(mt => { if ('metalness' in mt) { mt.metalness = 0; mt.roughness = Math.max(.8, mt.roughness); } }); } });
      parent.add(holder);
    }).catch(() => {});
  }

  // ---------- rol kartı ----------
  const card = new T.Group(); inside.add(card);
  const cardInner = new T.Group(); card.add(cardInner);
  const CW = .8, CH = 1.15;
  const backTex = tex(256, 368, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, h * .7); gr.addColorStop(0, '#5a1424'); gr.addColorStop(1, '#1b0a10'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c99a4a'; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 24); g.lineWidth = 2; g.strokeRect(22, 22, w - 44, h - 44);
    g.font = '90px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🩸', w / 2, h / 2);
  });
  const cardBack = mesh(new T.PlaneGeometry(CW, CH), new T.MeshStandardMaterial({ map: backTex, roughness: .6 }), 0, 0, .002, true, false);
  const cardFrontMat = new T.MeshStandardMaterial({ roughness: .7 });
  const cardFront = mesh(new T.PlaneGeometry(CW, CH), cardFrontMat, 0, 0, -.002, false, false); cardFront.rotation.y = Math.PI;
  cardInner.add(cardBack, cardFront);
  cardBack.userData.card = cardFront.userData.card = true;
  let cardKey = '', cardFlip = 0, cardLift = 0, cardOpen = false;
  function wrap(g, text, x, y, maxW, lh, maxLines) {
    const words = String(text).split(' '); let line = '', n = 0;
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y); y += lh; line = w; if (++n >= maxLines - 1) { line += '…'; break; } } else line = t;
    }
    g.fillText(line, x, y); return y + lh;
  }
  function drawCard(c) {
    const key = JSON.stringify([c.emoji, c.name, c.desc, c.extra, c.vamp]); if (key === cardKey) return; cardKey = key;
    if (cardFrontMat.map) cardFrontMat.map.dispose();
    cardFrontMat.map = tex(512, 736, (g, w, h) => {
      g.fillStyle = c.vamp ? '#2a0a10' : '#efe0c0'; g.fillRect(0, 0, w, h);
      if (!c.vamp) for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(120,80,40,${Math.random() * .08})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
      g.strokeStyle = c.vamp ? '#c0182f' : '#8a5a2a'; g.lineWidth = 10; g.strokeRect(16, 16, w - 32, h - 32); g.lineWidth = 3; g.strokeRect(32, 32, w - 64, h - 64);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      // simgenin arkasında koyu madalyon (açık renkli emojiler parşömende kaybolmasın)
      const md = g.createRadialGradient(w / 2, 150, 10, w / 2, 150, 100); md.addColorStop(0, c.vamp ? '#5a0f1e' : '#4a2e16'); md.addColorStop(1, c.vamp ? '#1d070c' : '#20120a');
      g.fillStyle = md; g.beginPath(); g.arc(w / 2, 150, 100, 0, Math.PI * 2); g.fill();
      g.strokeStyle = c.vamp ? '#c0182f' : '#c99a4a'; g.lineWidth = 5; g.stroke();
      g.font = '130px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",serif'; g.fillText(c.emoji, w / 2, 150);
      g.fillStyle = c.vamp ? '#ff4a5e' : '#5a1a12'; g.font = 'bold 58px Georgia, serif'; g.fillText(c.name, w / 2, 290);
      g.fillStyle = c.vamp ? '#f0d0d4' : '#2b1b10'; g.font = '27px system-ui, sans-serif'; g.textBaseline = 'alphabetic';
      let y = wrap(g, c.desc, w / 2, 360, w - 100, 34, 8);
      if (c.extra) { g.fillStyle = c.vamp ? '#ffb3bd' : '#7a2a12'; g.font = 'bold 26px system-ui, sans-serif'; c.extra.split('\n').forEach(l => { y = wrap(g, l, w / 2, y + 10, w - 90, 32, 3); }); }
    });
    cardFrontMat.needsUpdate = true;
  }

  // ---------- durum ----------
  let model = { space: 'out', shot: 'home', mood: 'dusk', players: [] };
  const people = new Map(), houses = new Map(), labels = new Map();
  let hangedFig = null, onPick = () => {}, onCard = () => {};
  const tmp = new T.Vector3();

  function label(key) {
    let el = labels.get(key);
    if (!el) { el = document.createElement('div'); el.className = 's3-lbl'; labelBox.appendChild(el); labels.set(key, el); }
    return el;
  }
  function seatOf(i, n, m) { const a = Math.PI / 2 + (i - m) * Math.PI * 2 / n; return { x: Math.cos(a) * 3.35, z: Math.sin(a) * 3.35 }; }

  function syncPeople() {
    const list = model.players || [], n = Math.max(list.length, 1), m = Math.max(0, list.findIndex(p => p.me));
    const keep = new Set();
    list.forEach((p, i) => {
      keep.add(p.id);
      let o = people.get(p.id);
      if (!o) {
        const g = new T.Group(); const chair = makeChair(); if (GLL) chair.scale.setScalar(.72); g.add(chair);
        g.scale.set(.01, .01, .01); inside.add(g);
        const marker = mesh(G('ConeGeometry', .16, .34, 4), new T.MeshBasicMaterial({ color: 0xff4a5e }), 0, 2.75, 0, false, false); marker.rotation.x = Math.PI; marker.visible = false; g.add(marker);
        o = { g, chair, marker, pop: 0, gear: undefined }; people.set(p.id, o);
      }
      // rol kıyafeti değiştiyse karakteri yeniden giydir
      const gear = p.gear || null;
      if (o.gear !== gear) {
        if (o.v) o.g.remove(o.v);
        o.v = makeVillager(p.name, false, gear); o.g.add(o.v); o.gear = gear;
        o.v.userData.pid = p.id; o.v.traverse(c => { if (c.isMesh) c.userData.pid = p.id; });
      }
      const s = seatOf(i, n, m); o.p = p;
      o.g.position.set(s.x, 0, s.z); o.g.lookAt(0, 0, 0);
      const dead = !p.alive, U = o.v.userData;
      if (U.applyGhost) { U.ghost = dead; U.applyGhost(); U.play(model.shot === 'over' && !dead ? 'Victory' : 'SitDown', model.shot === 'over' && !dead ? {} : { once: true }); }
      else U.mats.forEach(mt => { mt.transparent = dead; mt.opacity = dead ? .28 : 1; mt.emissive.set(dead ? 0x3050a0 : 0x000000); mt.depthWrite = !dead; });
      if (!gear) U.eye.color.set(p.partner ? 0xff1a2a : 0x111111);
      o.v.visible = !(p.me && model.shot !== 'over');
      o.chair.visible = o.v.visible;
      o.marker.visible = !!p.sel || !!p.mark;
      o.marker.material.color.set(p.sel ? 0xffd166 : 0xff4a5e);
    });
    for (const [id, o] of people) if (!keep.has(id)) { inside.remove(o.g); people.delete(id); const l = labels.get('p' + id); if (l) { l.remove(); labels.delete('p' + id); } }
  }
  function syncHouses() {
    const list = model.players || [], n = Math.max(list.length, 1), keep = new Set();
    list.forEach((p, i) => {
      keep.add(p.id);
      let o = houses.get(p.id);
      if (!o) { const g = makeHouse(p.name); g.userData.hid = p.id; outside.add(g); o = { g, id: p.id }; houses.set(p.id, o); g.traverse(c => { if (c.isMesh) c.userData.hid = p.id; }); }
      const hh = hashName(p.name), R0 = Math.max(19, n * 10.5 / (Math.PI * 2) + 4);
      const a = Math.PI / 2 + i * Math.PI * 2 / n + ((hh % 7) - 3) * .012, r = R0 + ((hh >> 3) % 5) * .5;
      o.g.position.set(VC.x + Math.cos(a) * r, 0, VC.z + Math.sin(a) * r); o.g.lookAt(VC.x, 0, VC.z); o.g.rotateY(((hh >> 6) % 7 - 3) * .03); o.g.updateMatrixWorld();
      const U = o.g.userData, dead = !p.alive;
      if (U.setLit) U.setLit(!dead); else { U.wins.forEach(w => { w.material = dead ? MAT.offWin : MAT.litWin; }); U.glow.visible = !dead; }
      U.grave.visible = dead;
      U.ring.visible = !!(p.sel || p.mark || p.pickable);
      U.ring.material.color.set(p.sel ? 0xffd166 : p.mark ? 0xff4a5e : 0x9fb0ff);
      o.p = p;
      // kapısının önünde bekleyen köylü (kendi karakterin rol kıyafetiyle)
      const gear = p.gear || null;
      if (o.fig === undefined || o.figGear !== gear || o.figName !== p.name) {
        if (o.fig) outside.remove(o.fig);
        o.fig = makeVillager(p.name, true, gear); o.figGear = gear; o.figName = p.name; outside.add(o.fig);
        o.fig.traverse(c => { if (c.isMesh) { c.userData.hid = p.id; c.castShadow = Q !== 'low'; } });
      }
      o.fig.visible = !!o.walking; // gece kimse kapı önünde beklemez; sadece yola çıkan görünür
      if (!o.walking) placeIdle(o);
    });
    for (const [id, o] of houses) if (!keep.has(id)) { outside.remove(o.g); if (o.fig) outside.remove(o.fig); houses.delete(id); const l = labels.get('h' + id); if (l) { l.remove(); labels.delete('h' + id); } }
    // darağacında sallanan beden
    const name = (model.hanged || [])[0];
    if (name && (!hangedFig || hangedFig.userData.name !== name || hangedFig.userData.role !== (model.hangedRole || null))) {
      if (hangedFig) gallows.remove(hangedFig);
      hangedFig = new T.Group(); hangedFig.position.set(.9, gallows.userData.DK + 3.2, 0); const v = makeVillager(name, true, model.hangedRole || null); v.position.y = -3.4 - 1.5; v.userData.play('Idle', { speed: .08 }); hangedFig.add(v); hangedFig.userData.v = v; hangedFig.position.set(.8, 0, 0);
      hangedFig.userData.name = name; hangedFig.userData.role = model.hangedRole || null; gallows.add(hangedFig);
    } else if (!name && hangedFig) { gallows.remove(hangedFig); hangedFig = null; }
    if (!cine) gallows.userData.setRope(hangedFig ? gallows.userData.DK - .05 : gallows.userData.DK + 2.1);
    if (!cine && gallows.userData.trapL) { const o = hangedFig ? 1.5 : 0; gallows.userData.trapL.rotation.z = -o; gallows.userData.trapR.rotation.z = o; }
  }
  const FS = 1; // modeller gerçek insan boyunda
  function placeIdle(o) { const p = doorPoint(o, 1.3); o.fig.position.copy(p); o.fig.lookAt(VC.x, 0, VC.z); o.fig.scale.setScalar(FS * (1)); o.fig.userData.legs.forEach(l => { l.rotation.x = 0; }); }

  // ================= GECE AKSİYONLARI: evden çık, hedefe yürü, kapıda rolün efekti =================
  // Sadece bu oyuncunun ekranında oynar: kendi hamlesi (ve kurt adamsa sürüsünün hamleleri). Kimse başkasının rolünü görmez.
  const ACT = {
    vampir: { fx: ['🐾', '🩸', '🩸'], col: 0xff2030, enter: true }, sinsi: { fx: ['🦇', '🩸', '🦇'], col: 0xff2030, enter: true },
    hekim: { fx: ['✚', '💚', '✨'], col: 0x40ff90, enter: true }, kahin: { fx: ['🔮', '✨', '👁️'], col: 0xa070ff, side: true }, sarhos: { fx: ['🔮', '✨', '👁️'], col: 0xa070ff, side: true },
    bilge: { fx: ['📜', '⚖️', '✨'], col: 0xe0d090 }, kasap: { fx: ['🔪', '🩸', '🩸'], col: 0xff3030, enter: true },
    bekci: { fx: ['🔦', '👁️'], col: 0xffd060, stay: true, behind: true }, cadi: { fx: ['🧪', '🫧', '☠️'], col: 0x50ff60, enter: true },
    rahip: { fx: ['🕯️', '✝️', '✨'], col: 0xffe0a0, enter: true }, avukat: { fx: ['⚖️', '📜'], col: 0xa0c0ff },
    gardiyan: { fx: ['⛓️', '🔒', '⛓️'], col: 0xb0b0c0, stay: true, slam: true }, muhurcu: { fx: ['🔒', '🟥'], col: 0xd02020, slam: true },
    mezarci: { fx: ['🪦', '💀', '🦴'], col: 0x9090b0, grave: true }, demirci: { fx: ['🛠️', '✨', '🛡️'], col: 0xffa040, enter: true },
    tellal: { fx: ['📣', '🔊', '❗'], col: 0xffd060, square: true }, yagci: { fx: ['🛢️', '👣', '💧'], col: 0x9a8a40 },
    cellat: { fx: ['🎯', '🪓'], col: 0xff2030 }, vebali: { fx: ['🦠', '🤢', '🦠'], col: 0x90ff40, enter: true }
  };
  const walkers = [], sparks = [], EMO = new Map();
  const actLight = new T.PointLight(0xffffff, 0, 14, 1.6); outside.add(actLight);
  function emoTex(ch) {
    let t = EMO.get(ch); if (t) return t;
    const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
    x.font = '76px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(ch, 48, 54);
    t = new T.CanvasTexture(c); EMO.set(ch, t); return t;
  }
  function burst(pos, chars, n) {
    n = Math.max(3, Math.round(n * (Q === 'low' ? .4 : Q === 'mid' ? .7 : 1)));
    for (let i = 0; i < n; i++) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: emoTex(chars[i % chars.length]), transparent: true, depthWrite: false }));
      s.position.copy(pos).add(new T.Vector3(rnd(-.4, .4), rnd(1, 2), rnd(-.4, .4)));
      const a = rnd(0, Math.PI * 2), v = rnd(1, 3.2);
      s.userData = { v: new T.Vector3(Math.cos(a) * v, rnd(2.5, 5.5), Math.sin(a) * v), life: rnd(1.2, 2), age: 0, s: rnd(.5, 1) };
      outside.add(s); sparks.push(s);
    }
  }
  // yol darağacının içinden geçmesin: meydanın çevresinden (yarıçap 8) yay çizerek dolaşır
  function curveBetween(a, b) {
    if (a.distanceTo(b) < 1) return null;
    const R = 8.5, ang = (v) => Math.atan2(v.z - VC.z, v.x - VC.x);
    const a0 = ang(a), a1 = ang(b); let da = a1 - a0; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    const pts = [new T.Vector3(a.x, 0, a.z)];
    const steps = Math.max(1, Math.ceil(Math.abs(da) / .5));
    for (let i = 0; i <= steps; i++) { const q = a0 + da * i / steps; pts.push(new T.Vector3(VC.x + Math.cos(q) * R, 0, VC.z + Math.sin(q) * R)); }
    pts.push(new T.Vector3(b.x, 0, b.z));
    return new T.CatmullRomCurve3(pts);
  }
  function act(o) {
    const me = houses.get(o.id); if (!me || !me.fig || me.walking) return 0;
    const A = ACT[o.role] || { fx: ['✨'], col: 0xffffff };
    const targets = (o.targets || []).map(id => houses.get(id)).filter(Boolean);
    if (A.square) targets.length = 0;
    const fig = me.fig, steps = [], legs = fig.userData.legs, WS = 4.8; // koşar adım (m/sn), Walk animasyonu hızlandırılarak uyumlu
    const play = (n, opt) => { fig.userData.play && fig.userData.play(n, opt); };
    const still = () => { legs.forEach(l => { l.rotation.x = 0; }); fig.userData.body.position.y = 0; fig.userData.body.rotation.set(0, 0, 0); };
    let pos = doorPoint(me, 1.3);
    // düz çizgide yürü (kapı önü ↔ içerisi gibi kısa mesafeler)
    const stroll = (from, to, extra = {}) => {
      const a = from.clone(), b = to.clone(), dur = Math.max(.35, a.distanceTo(b) / WS);
      steps.push({ dur, start: () => { fig.visible = true; play('Walk', { speed: 1.1 }); extra.start && extra.start(); }, run: (k, t) => {
        fig.position.lerpVectors(a, b, k); if (a.distanceTo(b) > .01) fig.lookAt(b.x, 0, b.z);
        legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 6 + i * Math.PI) * .6; }); extra.run && extra.run(k);
      } });
      steps.push({ dur: .01, run: () => { still(); play('Idle'); extra.end && extra.end(); } });
      pos = b.clone();
    };
    // meydanın çevresinden dolaşarak yürü (uzun mesafe)
    const walk = (to) => {
      const c = curveBetween(pos.clone(), to.clone()); pos = to.clone();
      if (!c) return;
      steps.push({ dur: c.getLength() / WS, start: () => play('Walk', { speed: 1.1 }), run: (k, t) => { const p = c.getPointAt(Math.min(1, k)); fig.position.copy(p); const nx = c.getPointAt(Math.min(1, k + .02)); if (nx.distanceTo(p) > .001) fig.lookAt(nx.x, 0, nx.z); legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 6 + i * Math.PI) * .6; }); } });
      steps.push({ dur: .01, run: () => { still(); play('Idle'); } });
    };
    const door = (h, open) => { h.g.userData.doorGoal = open ? 1 : 0; };
    const effect = (h, at) => { // rolün etkisi: iz bırakır, ses çalar, evin içinde kısa bir ışık yanar
      if (h || A.grave) leaveMark(o.role, h || null, at);
      actLight.color.set(A.col); actLight.position.set(at.x, 1.6, at.z); actLight.intensity = 2.5;
      window.KHFX && KHFX.play(o.role === 'vampir' || o.role === 'sinsi' ? 'claw' : o.role === 'kasap' ? 'stab' : o.role === 'hekim' ? 'healed' : o.role === 'gardiyan' ? 'jail' : 'pick');
    };
    // kapıdan içeri gir, işini yap, çık
    const visit = (h) => {
      const outP = doorPoint(h, 1.1), inP = doorPoint(h, -.8);
      if (pos.distanceTo(outP) > .05) stroll(pos, outP);
      steps.push({ dur: .35, start: () => { fig.lookAt(inP.x, 0, inP.z); door(h, true); }, run: () => {} });
      stroll(outP, inP, { run: (k) => { if (k > .8) fig.visible = false; } });
      steps.push({ dur: 2.2, start: () => { fig.visible = false; door(h, false); }, run: (k) => { if (!steps.cur.fired && k > .35) { steps.cur.fired = true; effect(h, doorPoint(h, -.5)); } } });
      steps.push({ dur: .3, start: () => door(h, true), run: () => {} });
      stroll(inP, outP, { start: () => { fig.visible = true; }, end: () => door(h, false) });
    };
    // dışarıda dur ve bak (bekçi, gardiyan, mezarcı, tellal)
    const watch = (h, spot, faceTo) => {
      if (pos.distanceTo(spot) > .05) walk(spot);
      steps.push({ dur: 2.6, start: () => { still(); play('Idle'); if (faceTo) fig.lookAt(faceTo.x, 0, faceTo.z); }, run: (k) => { if (!steps.cur.fired && k > .3) { steps.cur.fired = true; effect(h, spot); } } });
    };
    // 0) rol sırası gelene kadar evde bekle
    if (o.delay) steps.push({ dur: o.delay, start: () => { fig.visible = false; }, run: () => {} });
    // 1) evden çık: kapı açılır, içeriden kapı önüne yürür, kapı kapanır
    const homeIn = doorPoint(me, -.8), homeOut = doorPoint(me, 1.3);
    steps.push({ dur: .3, start: () => { fig.visible = false; door(me, true); }, run: () => {} });
    pos = homeIn; stroll(homeIn, homeOut, { run: (k) => { fig.visible = k > .15; }, end: () => door(me, false) });
    // 2) hedeflere git
    if (A.square) { const sq = VC.clone().add(new T.Vector3(0, 0, 4)); watch(null, sq, VC); }
    else targets.forEach(h => {
      if (A.grave) { const sp = doorPoint(h, 2.3); watch(null, sp, doorPoint(h, 2.3 + 1.6)); return; }
      if (A.behind) { const sp = doorPoint(h, -(h.g.userData.d + 1.6)); watch(h, sp, h.g.position); return; }
      if (A.stay) { const sp = doorPoint(h, 1.6); watch(h, sp, h.g.position); return; }
      if (h !== me) walk(doorPoint(h, 1.1));
      visit(h);
    });
    // nöbetçi (bekçi, gardiyan) sabaha kadar orada kalır; diğerleri eve döner
    if (A.stay && targets.length) { const h = targets[targets.length - 1]; steps.push({ dur: .5, run: () => { const hp = h.g.position; if (!A.behind) fig.lookAt(fig.position.x * 2 - hp.x, 0, fig.position.z * 2 - hp.z); } }); }
    else {
      walk(homeOut);
      steps.push({ dur: .3, start: () => { fig.lookAt(homeIn.x, 0, homeIn.z); door(me, true); }, run: () => {} });
      stroll(homeOut, homeIn, { run: (k) => { if (k > .85) fig.visible = false; }, end: () => door(me, false) });
    }
    const busy = steps.reduce((a, x) => a + x.dur, 0) - (o.delay || 0);
    if (o.max && busy > o.max) steps.forEach((x, i) => { if (i || !o.delay) x.dur *= o.max / busy; });
    const wk = { me, steps, i: -1, t: 0, follow: !!o.follow, stay: !!A.stay && targets.length > 0 };
    steps.cur = null; me.walking = true; fig.visible = false; fig.scale.setScalar(FS); walkers.push(wk);
    return steps.reduce((a, x) => a + x.dur, 0); // bu hamlenin toplam süresi (bekleme dahil)
  }

  // ---------- kapıda kalan izler (sabaha kadar) ----------
  const marks = [];
  const emis = (c) => new T.MeshBasicMaterial({ color: c });
  function onHouse(h, obj, x, y, zOut) { obj.position.set(x, y, h.g.userData.d / 2 + zOut); h.g.add(obj); marks.push([h.g, obj]); return obj; }
  function leaveMark(role, h, at) {
    if (!h) return;
    switch (role) {
      case 'yagci': { const m = new T.Mesh(G('CircleGeometry', 1, 24), new T.MeshStandardMaterial({ color: 0x0b0905, roughness: .05, metalness: .2, transparent: true, opacity: .92 })); m.rotation.x = -Math.PI / 2; m.scale.setScalar(.05); m.userData.grow = 1.3; onHouse(h, m, 0, .03, 1.1); break; }
      case 'muhurcu': { const m = new T.Mesh(G('CircleGeometry', .22, 20), emis(0xc0141e)); onHouse(h, m, 0, 1.05, .08); break; }
      case 'cellat': { const g = new T.Group(); [.7, -.7].forEach(r => { const b = new T.Mesh(G('BoxGeometry', .07, .75, .02), emis(0xff1a2a)); b.rotation.z = r; g.add(b); }); onHouse(h, g, 0, 1.1, .08); break; }
      case 'vampir': case 'sinsi': { const g = new T.Group(); [-.15, 0, .15].forEach(x => { const b = new T.Mesh(G('BoxGeometry', .05, .7, .02), emis(0x8a0010)); b.position.x = x; b.rotation.z = .35; g.add(b); }); onHouse(h, g, 0, 1.1, .08); break; }
      case 'rahip': { const c = candle(0, 0, 0, .35); c.scale.setScalar(1.6); onHouse(h, c, .7, 0, .5); break; }
      case 'avukat': { const m = new T.Mesh(G('CylinderGeometry', .07, .07, .45, 8), M({ color: 0xeadfc0 })); m.rotation.z = Math.PI / 2; onHouse(h, m, -.3, .08, .6); break; }
      case 'vebali': { const g = glowSprite('rgba(120,255,60,.35)', 7); onHouse(h, g, 0, 1.5, -1); g.userData.pulse = 1; break; }
      case 'demirci': [0, .35, .7].forEach(d => setTimeout(() => burst(at, ['✨', '🔥', '⚒️'], 6), d * 1000)); break;
      case 'gardiyan': { const m = new T.Mesh(G('BoxGeometry', .9, .08, .08), emis(0x9a9aa8)); onHouse(h, m, 0, .95, .1); break; } // kapıya kilit çubuğu
    }
  }
  function updateMarks(dt, t) { marks.forEach(([, o]) => { if (o.userData.grow && o.scale.x < o.userData.grow) o.scale.setScalar(Math.min(o.userData.grow, o.scale.x + dt * .9)); if (o.userData.pulse) o.material.opacity = .25 + Math.sin(t * 2) * .12; }); }
  function clearMarks() { marks.forEach(([g, o]) => { g.remove(o); const i = flames.indexOf(o); if (i >= 0) flames.splice(i, 1); }); marks.length = 0; }
  function updateWalkers(dt, t) {
    updateMarks(dt, t);
    for (let w = walkers.length - 1; w >= 0; w--) {
      const wk = walkers[w], st = wk.steps;
      if (wk.i < 0 || wk.t >= st[wk.i].dur) {
        wk.i++; wk.t = 0;
        if (wk.i >= st.length) { walkers.splice(w, 1); if (!wk.stay) { wk.me.walking = false; placeIdle(wk.me); wk.me.fig.visible = false; } continue; }
        st.cur = st[wk.i]; st.cur.start && st.cur.start();
      }
      wk.t += dt; st.cur = st[wk.i];
      st[wk.i].run(Math.min(1, wk.t / st[wk.i].dur), t);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i], u = s.userData; u.age += dt;
      if (u.age >= u.life) { outside.remove(s); s.material.dispose(); sparks.splice(i, 1); continue; }
      u.v.y -= 4 * dt; s.position.addScaledVector(u.v, dt);
      const k = u.age / u.life; s.scale.setScalar(u.s * (.6 + k * .8)); s.material.opacity = 1 - k * k;
    }
    actLight.intensity *= Math.pow(.05, dt);
    for (const o of houses.values()) {
      const U = o.g.userData; U.door += (U.doorGoal - U.door) * Math.min(1, dt * 6);
      U.hinge.rotation.y = -U.door * 1.6; U.doorLight.visible = U.door > .04;
      if (o.fig && o.fig.visible && !o.walking) { const B = o.fig.userData; B.body.scale.y = 1 + Math.sin(t * 1.6 + B.phase) * .012; if (Math.random() < .004) B.look = rnd(-.7, .7); B.head.rotation.y += (B.look - B.head.rotation.y) * dt * 2; }
    }
  }
  function clearWalkers() {
    walkers.length = 0; clearMarks();
    for (const o of houses.values()) { o.walking = false; o.g.userData.doorGoal = 0; if (o.fig) { placeIdle(o); o.fig.visible = false; } }
  }
  function followTarget() { const w = walkers.find(x => x.follow); return w ? w.me.fig : null; }

  // ================= SİNEMATİKLER: asılma ve Rahip'in kahrı (rolü zaten herkese açıklanmış kişiler) =================
  let cine = null; const cineCam = { pos: null, at: null };
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  function endCine() {
    if (!cine) return;
    (cine.objs || []).forEach(o => outside.remove(o));
    (cine.candles || []).forEach(c => { const i = flames.indexOf(c); if (i >= 0) flames.splice(i, 1); });
    if (hangedFig) hangedFig.visible = true;
    if (cine.cones) cine.cones.forEach(fl => { const i = fireCones.indexOf(fl); if (i >= 0) fireCones.splice(i, 1); });
    if (cine.type === 'hang') { const U = gallows.userData; U.trapL.rotation.z = U.trapR.rotation.z = 0; U.lever.rotation.x = -.5; U.rope.position.x = U.noose.position.x = .9; }
    cine = null; cineCam.pos = null;
  }
  function startCine(o) {
    endCine();
    cine = Object.assign({ t: 0, objs: [] }, o);
    const add = (x) => { outside.add(x); cine.objs.push(x); return x; };
    if (o.type === 'hang') {
      const U = gallows.userData, DK = U.DK, G0 = gallows.position;
      const f = add(makeVillager(o.name, true, o.role || null)); f.scale.setScalar(FS); cine.fig = f;
      cine.path = new T.CatmullRomCurve3([new T.Vector3(VC.x - 9, 0, VC.z - 6), new T.Vector3(VC.x - 6.5, 0, VC.z - 2), new T.Vector3(VC.x - 5, 0, VC.z - .3), new T.Vector3(VC.x - 4.4, 0, VC.z), new T.Vector3(VC.x - 2.1, DK, VC.z), new T.Vector3(VC.x - .6, DK, VC.z), new T.Vector3(VC.x + .9, DK, VC.z)]);
      f.position.copy(cine.path.getPointAt(0));
      // cellat kolun başında
      const ex = add(makeVillager('Cellat', true, 'cellat')); ex.scale.setScalar(FS); ex.position.set(G0.x - 1, DK, G0.z + 1.1); ex.lookAt(G0.x + 1, DK, G0.z + 1.1); cine.ex = ex;
      // meşaleli kalabalık
      cine.crowd = [];
      for (let i = 0; i < 9; i++) {
        const a = .35 + i / 8 * 2.4, r = 6 + (i % 3) * 1.1;
        const v = add(makeVillager('köylü' + (i * 7 + 3), true, null)); v.scale.setScalar(FS);
        v.position.set(G0.x + Math.cos(a) * r, 0, G0.z + Math.sin(a) * r); v.lookAt(G0.x + .9, 0, G0.z); cine.crowd.push(v);
        if (i % 2 === 0) {
          const t = new T.Group(); t.position.set(v.position.x + .35, 0, v.position.z); add(t);
          t.add(mesh(new T.CylinderGeometry(.035, .045, 1.6, 6), MAT.wood, 0, .8, 0, false, false));
          const fl = mesh(new T.ConeGeometry(.11, .34, 8), MAT.flame, 0, 1.72, 0, false, false); t.add(fl); fireCones.push(fl); (cine.cones = cine.cones || []).push(fl);
          const gl = glowSprite('rgba(255,140,50,.65)', 1.8); gl.position.y = 1.72; t.add(gl);
        }
      }
      cine.crowdLight = add(new T.PointLight(0xff8a3a, 2.2, 16, 1.4)); cine.crowdLight.position.set(G0.x, 2.2, G0.z + 6);
      cine.rope = U.rope; cine.dur = 13;
      U.trapL.rotation.z = 0; U.trapR.rotation.z = 0; U.lever.rotation.x = -.5; U.setRope(DK + 3.0);
    } else if (o.type === 'trailer') {
      const wolf = add(makeVillager('Kurt', true, 'vampir')); wolf.scale.setScalar(FS * 1.2); cine.fig = wolf;
      const ang = Math.PI * 1.4, pt = (r) => new T.Vector3(VC.x + Math.cos(ang) * r, 0, VC.z + Math.sin(ang) * r); // iki ev arasındaki boşluktan iner
      cine.path = new T.CatmullRomCurve3([pt(37), pt(30), pt(22), pt(15), pt(10)]);
      wolf.position.copy(cine.path.getPointAt(0)); wolf.lookAt(VC.x, 0, VC.z); cine.dur = 26;
    } else if (o.type === 'priest') {
      const h = houses.get(o.id);
      const f = add(makeVillager(o.name, true, 'rahip')); f.scale.setScalar(FS); cine.fig = f;
      const spot = new T.Vector3(VC.x, 0, VC.z + 5.5); cine.spot = spot;
      const start = h ? doorPoint(h, 1.3) : new T.Vector3(VC.x + 12, 0, VC.z);
      cine.path = new T.CatmullRomCurve3([start, start.clone().lerp(spot, .5).setY(0), spot]);
      f.position.copy(start);
      cine.candles = [];
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const c = candle(spot.x + Math.cos(a) * 2.2, 0, spot.z + Math.sin(a) * 2.2, .5); c.scale.setScalar(2.2); c.visible = false; add(c); cine.candles.push(c); }
      cine.beam = add(new T.Mesh(G('CylinderGeometry', .9, 3, 34, 24, 1, true), new T.MeshBasicMaterial({ color: 0xffe8b0, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })));
      cine.beam.position.set(spot.x, 17, spot.z);
      const ghost = add(makeVillager(o.name, true, 'rahip')); ghost.scale.setScalar(FS); ghost.visible = false;
      ghost.userData.ghost = true; ghost.userData.applyGhost && ghost.userData.applyGhost();
      cine.ghost = ghost;
      cine.light = add(new T.PointLight(0xffc070, 0, 14, 1.5)); cine.light.position.set(spot.x, 2, spot.z);
      cine.dur = 13.5;
    }
  }
  function walkFig(f, k, path, t) {
    const p = path.getPointAt(Math.min(1, k)); f.position.copy(p);
    const n = path.getPointAt(Math.min(1, k + .02)); if (n.distanceTo(p) > .001) f.lookAt(n.x, p.y, n.z);
    f.userData.legs.forEach((l, i) => { l.rotation.x = k < 1 ? Math.sin(t * 10 + i * Math.PI) * .6 : 0; });
  }
  function updateCine(dt, t) {
    if (!cine) return;
    const c = cine, f = c.fig; if (!c.hold) c.t += dt; const T0 = c.t;
    if (c.type === 'hang') {
      const U = gallows.userData, DK = U.DK, G0 = gallows.position, HX = G0.x + .9; let NECK = c.neck || 1.5;
      if (hangedFig) hangedFig.visible = false;
      const cam = (p, a, cutNow) => { cineCam.pos = p; cineCam.at = a; if (cutNow) cineCam.cut = true; };
      if (T0 < 2) { // açılış: kalabalık ve darağacı
        if (!c.open) { c.open = 1; chaos.flash = .5; window.KHFX && KHFX.play('vote'); cam([G0.x + 8, 4, G0.z + 8], [G0.x, 2.5, G0.z], true); }
        const a = T0 * .12; cam([G0.x + Math.cos(.8 + a) * 11, 4.5 + T0 * .6, G0.z + Math.sin(.8 + a) * 11], [G0.x, 3, G0.z]);
      }
      if (T0 >= 2 && T0 < 6.4) { // darağacına yürüyüş, merdivenden çıkış
        if (!c.w) { c.w = 1; f.userData.play('Walk', { speed: .8 }); }
        const k = (T0 - 2) / 4.4; walkFig(f, k, c.path, t);
        const p = f.position; cam([G0.x - 2.5, 3.2 + p.y * .6, G0.z + 6.5], [p.x, p.y + 1.3, p.z], T0 < 2.05);
      }
      if (T0 >= 6.4 && !c.faced) { c.faced = 1; const bb = new T.Box3().setFromObject(f), hg = bb.max.y - bb.min.y; c.neck = NECK = hg > 1 ? hg * .84 : 1.5; f.userData.play('Idle'); f.position.set(HX, DK, G0.z); f.lookAt(HX, DK, G0.z + 10); f.userData.legs.forEach(l => { l.rotation.x = 0; }); }
      if (T0 >= 6.4 && T0 < 7.2) U.setRope(DK + 3.0 - (3.0 - NECK - .15) * clamp01((T0 - 6.4) / .8)); // ilmik boynuna iner
      if (T0 >= 6.4 && T0 < 8.2) { // yakın plan: yüz
        const k = clamp01((T0 - 6.4) / 1.8); cam([HX + .4, DK + 1.6, G0.z + 3.2 - k * 1.1], [HX, DK + 1.45, G0.z], T0 < 6.45);
        if (T0 > 7.2) f.userData.head.rotation.x = .35 * clamp01((T0 - 7.2) * 2);
      }
      if (T0 >= 8.2 && T0 < 8.9) { // cellat kolu çeker
        if (!c.lv) { c.lv = 1; cam([G0.x - 2.8, DK + 1.7, G0.z + 3.4], [G0.x - .4, DK + 1, G0.z + .8], true); c.ex.lookAt(G0.x - .6, DK, G0.z + 1.05); }
        U.lever.rotation.x = -.5 + 1.2 * clamp01((T0 - 8.45) / .25);
      }
      if (T0 >= 8.9 && !c.dropped) { c.dropped = 1; c.dropT = T0; chaos.shake = .38; chaos.flash = .45; window.KHFX && KHFX.play('rope'); burst(new T.Vector3(HX, DK + 3.3, G0.z), ['🪶', '🪶', '🦇'], 10); c.crowd.forEach((v, i) => { if (i % 3 === 0) v.userData.play('Victory'); }); }
      if (c.dropped) {
        const k = T0 - c.dropT;
        const open = clamp01(k / .18); U.trapL.rotation.z = -1.5 * open; U.trapR.rotation.z = 1.5 * open;
        const fall = Math.min(1, (k / .3) ** 2) * (NECK + .2), bounce = k > .3 ? Math.sin((k - .3) * 18) * .14 * Math.exp(-(k - .3) * 5) : 0;
        f.position.set(HX + Math.sin(k * 2.1) * .25 * Math.exp(-k * .35) * (k > .3 ? 1 : 0), DK - fall + bounce, G0.z);
        f.rotation.z = Math.sin(k * 2.1) * .12 * Math.exp(-k * .35);
        U.setRope(f.position.y + NECK + .15);
        U.rope.position.x = .9 + (f.position.x - HX) * .5; U.noose.position.x = .9 + (f.position.x - HX);
        if (k < 1.6) cam([HX + 3, DK - .9, G0.z - 6], [HX, DK + .3, G0.z], k < .02); // alttan geniş plan
        else { const a = (k - 1.6) * .08; cam([HX + Math.sin(a + 2.6) * 9, DK + .5 + (k - 1.6) * .3, G0.z + Math.cos(a + 2.6) * 9], [HX, DK + .4, G0.z]); }
      }
      (c.cones || []).forEach(() => {});
      if (c.crowdLight) c.crowdLight.intensity = 2 + Math.sin(t * 13) * .25 + Math.sin(t * 7.3) * .2;
    } else if (c.type === 'trailer') {
      const k01 = (a, b, x) => clamp01((x - a) / (b - a)), cam = (p, a, cutNow) => { cineCam.pos = p; cineCam.at = a; if (cutNow) cineCam.cut = true; };
      const run = k01(4.5, 17, T0), p = c.path.getPointAt(run), nx = c.path.getPointAt(Math.min(1, run + .02));
      if (T0 >= 4.5 && !c.w) { c.w = 1; f.userData.play('Walk', { speed: 1.5 }); }
      if (T0 >= 4.5 && run < 1) { f.position.copy(p); if (nx.distanceTo(p) > .001) f.lookAt(nx.x, 0, nx.z); f.userData.legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 9 + i * Math.PI) * .6; }); }
      if (T0 >= 17 && !c.roar) { c.roar = 1; f.userData.legs.forEach(l => { l.rotation.x = 0; }); f.lookAt(VC.x + 1, 0, VC.z + 40); f.userData.play('Attack', { once: true, speed: .5, restart: true }); chaos.flash = 1; chaos.shake = .12; window.KHFX && KHFX.play('thunder'); burst(f.position.clone().add(new T.Vector3(0, 3, 0)), ['🦇', '🦇', '🌙'], 10); }
      const w = f.position, out = new T.Vector3(Math.cos(Math.PI * 1.4), 0, Math.sin(Math.PI * 1.4)); // köyden dışarı (kurdun geldiği yön)
      if (T0 < 4.5) { if (!c.sa) { c.sa = 1; cam([VC.x + 4, 3, VC.z + 9], [w.x, w.y + 2.5, w.z], true); } cam([VC.x + 4, 3 - T0 * .1, VC.z + 9 - T0 * .7], [w.x, w.y + 2.5, w.z]); }
      else if (T0 < 10) { if (!c.sb) { c.sb = 1; cam([VC.x + 3, 1.4, VC.z + 6], [w.x, w.y + 1.4, w.z], true); } cam([VC.x + 3, 1.4, VC.z + 6 - (T0 - 4.5) * .3], [w.x, w.y + 1.4, w.z]); }
      else if (T0 < 17) { if (!c.sc) { c.sc = 1; } cam([w.x + out.x * 6.5, 3.4, w.z + out.z * 6.5], [w.x, w.y + 1.5, w.z], T0 < 10.05); }
      else { const q = T0 - 17; if (!c.sd) { c.sd = 1; cam([w.x + 5.5, .55, w.z + 6.2], [w.x, w.y + 2.3, w.z], true); } cam([w.x + 5.5 - q * .12, .55 + q * .04, w.z + 6.2 - q * .3], [w.x, w.y + 2.3 + q * .02, w.z]); }
    } else if (c.type === 'priest') {
      if (T0 > 2 && T0 < 5.2) { if (!c.w) { c.w = 1; f.userData.play('Walk'); } walkFig(f, (T0 - 2) / 3.2, c.path, t); }
      if (T0 >= 5.2 && !c.knelt) { c.knelt = 1; f.userData.play('Spell1'); f.lookAt(c.spot.x, 0, c.spot.z + 10); c.base = f.quaternion.clone(); c.candles.forEach(x => { x.visible = true; }); window.KHFX && KHFX.play('priest'); burst(c.spot.clone(), ['✨'], 8); }
      if (T0 >= 5.2 && T0 < 10.2) c.light.intensity = 4 * (1 - (T0 - 5.2) / 8);
      c.candles.forEach((cd, i) => { const at = 6.4 + i * .5; if (T0 > at && !cd.userData.out) { cd.userData.out = 1; cd.userData.flame.visible = false; cd.userData.glow.visible = false; burst(cd.position.clone().add(new T.Vector3(0, 1, 0)), ['💨'], 2); window.KHFX && KHFX.play('gust'); } });
      c.beam.material.opacity = T0 < 6 ? 0 : T0 < 9 ? (T0 - 6) / 3 * .3 : Math.max(0, .3 - (T0 - 10.5) * .2);
      if (T0 >= 10.2 && !c.fell) { c.fell = 1; f.userData.play('Death', { once: true }); chaos.shake = .18; c.ghost.visible = true; c.ghost.position.copy(f.position).setY(0); c.ghost.quaternion.copy(c.base); burst(c.spot.clone().add(new T.Vector3(0, 1, 0)), ['🕊️', '✝️', '💧'], 10); }
      if (T0 >= 10.2) {
        const k = clamp01((T0 - 10.2) / .7);
        c.ghost.position.y = (T0 - 10.2) * 1.6; c.ghost.userData.mats.forEach(m => { m.transparent = true; m.opacity = Math.max(0, .35 - (T0 - 10.2) * .12); });
      }
      if (T0 < 5.2) { const p = f.position; cineCam.pos = [p.x + 6, 6, p.z + 8]; cineCam.at = [p.x, 1.6, p.z]; }
      else { const a = (T0 - 5.2) * .12; cineCam.pos = [c.spot.x + Math.sin(a) * 9, 4.5, c.spot.z + Math.cos(a) * 9]; cineCam.at = [c.spot.x, 1.2, c.spot.z]; }
    }
    if (c.t > c.dur && !c.hold) endCine();
  }

  // ---------- kamera planları ----------
  const SHOTS = {
    home: (t) => ({ pos: [Math.sin(t * .05 + 3.4) * 30, 9, Math.cos(t * .05 + 3.4) * 30 - 4], at: [0, 4, -4] }),
    lobby: (t) => ({ pos: [Math.sin(t * .08) * 1.2, 6.2, 6.8], at: [0, .6, -1.3] }),
    table: (t) => ({ pos: [Math.sin(t * .1) * .25, 5.6, 7.2], at: [0, .6, -1.2] }),
    vote: (t) => ({ pos: [Math.sin(t * .12) * .4, 7.2, 6.6], at: [0, .3, -1.3] }),
    over: (t) => ({ pos: [Math.sin(t * .08) * 8.5, 6.5, Math.cos(t * .08) * 8.5], at: [0, .6, 0] }),
    cine: (t) => ({ pos: [VC.x + 10, 7, VC.z + 14], at: [VC.x, 2, VC.z] }),
    night: (t) => ({ pos: [VC.x + Math.sin(t * .035) * 27, 19, VC.z + Math.cos(t * .035) * 27], at: [VC.x, 1, VC.z] })
  };
  const MOODS = {
    dusk: { bg: 0x2a1830, fog: [0x2a1830, .014], moon: .5, mc: 0xffb59a, hemi: .4, torch: 1.4, star: .5 },
    dawn: { bg: 0x3a2638, fog: [0x4a3646, .012], moon: .5, mc: 0xffb090, hemi: .7, torch: .7, star: .15 },
    night: { bg: 0x070b24, fog: [0x0b1030, .011], moon: 1.25, mc: 0xa8bcff, hemi: .42, torch: 1.9, star: 1 },
    lobby: { bg: 0x0a0604, hemi: .32, chand: 1.5, fire: 1.8, table: .9, sun: 0, win: 0x1c2858, tint: 0xffb36b },
    day: { bg: 0x0a0604, hemi: .7, chand: 1.0, fire: 1.0, table: .6, sun: 1.6, win: 0xfff1c8, tint: 0xffd9a8 },
    vote: { bg: 0x080202, hemi: .16, chand: 2.0, fire: 2.2, table: 1.1, sun: 0, win: 0x4a0a14, tint: 0xff5a40 },
    good: { bg: 0x0a0604, hemi: .85, chand: 1.6, fire: 1.2, table: .9, sun: 1.8, win: 0xfff1c8, tint: 0xffe0a0 },
    bad: { bg: 0x080103, hemi: .18, chand: 1.6, fire: 2.4, table: 1, sun: 0, win: 0x5a0a14, tint: 0xff2a3a }
  };
  const cur = { hemi: .3, chand: 1.4, fire: 1.6, table: .9, sun: 0, moon: .6, torch: 1.2, star: .5, fogD: .016 };
  const colTmp = new T.Color(), bgCol = new T.Color(0x2a1830), winCol = new T.Color(0x1c2858), tintCol = new T.Color(0xffb36b), fogCol = new T.Color(0x2a1830), mcCol = new T.Color(0x9fb4ff);
  scene.fog = new T.FogExp2(0x2a1830, .016);
  scene.background = bgCol;
  const camPos = new T.Vector3(0, 8, -40), camAt = new T.Vector3(0, 2, -6);
  let lastSpace = null;

  // ---------- etkileşim ----------
  const ray = new T.Raycaster(), ptr = new T.Vector2(); let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; }, { passive: true });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) return; down = null;
    const r = canvas.getBoundingClientRect(); ptr.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const objs = [];
    if (model.space === 'in') { if (model.card) objs.push(cardBack, cardFront); for (const o of people.values()) if (o.v.visible) objs.push(o.v); }
    else for (const o of houses.values()) objs.push(o.g);
    const hit = ray.intersectObjects(objs, true)[0]; if (!hit) return;
    let ob = hit.object; while (ob && !ob.userData.pid && !ob.userData.hid && !ob.userData.card) ob = ob.parent;
    const u = ob ? ob.userData : {};
    if (u.card) return onCard();
    const id = u.pid || u.hid; if (!id) return;
    const p = (model.players || []).find(q => q.id === id);
    if (p && p.pickable) onPick(id);
  });

  // ---------- boyut ve kalite ----------
  let host = null, W = 1, Hh = 1;
  function resize() {
    if (!host) return;
    W = host.clientWidth || innerWidth; Hh = host.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, QC().dpr));
    renderer.setSize(W, Hh, false); camera.aspect = W / Hh;
    camera.fov = W / Hh < .7 ? 76 : 52; camera.updateProjectionMatrix();
  }
  function applyQuality() {
    const sh = QC().shadow > 0;
    renderer.shadowMap.enabled = sh; chandelier.castShadow = moonLight.castShadow = sh;
    renderer.shadowMap.type = Q === 'high' ? T.PCFSoftShadowMap : T.PCFShadowMap;
    [chandelier, moonLight].forEach(l => { if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } l.shadow.mapSize.set(QC().shadow || 512, QC().shadow || 512); });
    if (trees) trees.forEach(tr => { tr.castShadow = Q !== 'low'; });
    flames.forEach(c => { c.userData.glow.visible = Q !== 'low'; });
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    applyChaosQuality(); resize();
  }
  let fpsT = 0, fpsN = 0, autoDone = false, lastFrame = 0, onAutoLow = () => {};

  function isShown(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
  // ---------- kare döngüsü ----------
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || !host) return;
    if (QC().fps && now - lastFrame < 1000 / QC().fps - 2) return; // performans modunda kare sınırı
    lastFrame = now;
    const dt = Math.min(clock.getDelta(), .1), t = clock.elapsedTime, k = 1 - Math.exp(-dt * 2.2), fk = 1 - Math.exp(-dt * 4);
    // otomatik kalite: ilk saniyelerde yavaşsa bir kademe düşür
    if (!autoDone) { fpsT += dt; fpsN++; if (fpsT > 5) { autoDone = true; const f = fpsN / fpsT; if (f < 26 && Q !== 'low') { Q = Q === 'high' && f > 18 ? 'mid' : 'low'; applyQuality(); onAutoLow(Q); } } }
    const sp = model.space;
    inside.visible = sp === 'in'; outside.visible = sp === 'out';
    const s = (SHOTS[model.shot] || SHOTS.home)(t);
    // gece kendi karakterin yürürken kamera onu takip eder
    const ff = sp === 'out' && model.shot === 'night' ? followTarget() : null;
    if (ff) { const f = ff.position; let dx = VC.x - f.x, dz = VC.z - f.z; const L = Math.hypot(dx, dz); if (L < 2) { dx = 0; dz = 1; } else { dx /= L; dz /= L; } s.pos = [f.x + dx * 6.4 - dz * 2, 4.2, f.z + dz * 6.4 + dx * 2]; s.at = [f.x, 1.2, f.z]; }
    if (sp === 'out' && model.shot === 'cine' && cineCam.pos) { s.pos = cineCam.pos.slice(); s.at = cineCam.at.slice(); }
    // dikey telefon ekranında masanın tamamı görünsün diye kamera geri çekilir
    const zf = sp === 'in' ? Math.min(1.6, Math.max(1, .62 / camera.aspect)) : (camera.aspect < .75 && !(cine && cine.type === 'trailer') ? 1.5 : 1);
    for (let i = 0; i < 3; i++) s.pos[i] = s.at[i] + (s.pos[i] - s.at[i]) * zf;
    if (sp === 'in') { s.pos[1] = Math.min(s.pos[1], H - 1); s.pos[2] = Math.max(-ROOM / 2 + .6, Math.min(s.pos[2], ROOM / 2 - .6)); s.pos[0] = Math.max(-ROOM / 2 + .6, Math.min(s.pos[0], ROOM / 2 - .6)); }
    // mekân değişince kamera kesme ile geçer (aşama perdesinin arkasında), sonra yavaşça yerine süzülür
    if (sp !== lastSpace) {
      lastSpace = sp;
      camPos.set(s.pos[0], s.pos[1] + (sp === 'out' ? 10 : 1.2), s.pos[2] + (sp === 'out' ? 8 : 1.5)); camAt.set(s.at[0], s.at[1], s.at[2]);
    }
    camPos.lerp(tmp.set(s.pos[0], s.pos[1], s.pos[2]), ff ? fk : k * .9); camAt.lerp(tmp.set(s.at[0], s.at[1], s.at[2]), ff ? fk : k);
    if (cineCam.cut && sp === 'out' && model.shot === 'cine') { cineCam.cut = false; camPos.set(s.pos[0], s.pos[1], s.pos[2]); camAt.set(s.at[0], s.at[1], s.at[2]); }
    if (sp === 'out' && model.shot === 'cine' && cine) { camPos.lerp(tmp.set(s.pos[0], s.pos[1], s.pos[2]), Math.min(1, dt * 6)); camAt.lerp(tmp.set(s.at[0], s.at[1], s.at[2]), Math.min(1, dt * 7)); }
    camera.position.copy(camPos); camera.lookAt(camAt);
    // sarsıntı (ölüm efektleri, şimşek, oylamada kalp atışı)
    if (chaos.shake > .001) { camera.position.x += rnd(-1, 1) * chaos.shake; camera.position.y += rnd(-1, 1) * chaos.shake; chaos.shake *= Math.pow(.03, dt); }

    // ---- kaos zamanlayıcıları ----
    const night = model.mood === 'night', votey = model.mood === 'vote' || model.mood === 'bad';
    if ((sp === 'out' && model.shot !== 'home') || votey) {
      chaos.nextBolt -= dt;
      if (chaos.nextBolt <= 0) {
        chaos.nextBolt = rnd(night ? 7 : 10, night ? 16 : 22); chaos.flash = 1; chaos.shake = Math.max(chaos.shake, .06);
        setTimeout(() => { chaos.flash = Math.max(chaos.flash, .7); }, 140);
        setTimeout(() => window.KHFX && KHFX.play('thunder'), rnd(250, 1100));
      }
    }
    chaos.flash *= Math.pow(.004, dt);
    if (sp === 'in') {
      chaos.nextGust -= dt;
      if (chaos.nextGust <= 0) { chaos.nextGust = rnd(12, 24); chaos.gust = 1; window.KHFX && KHFX.play('gust'); }
      chaos.gust *= Math.pow(.25, dt);
    }
    const gustDim = 1 - chaos.gust * .55;
    chaos.heart = votey ? Math.pow(Math.max(0, Math.sin(t * 7.5)), 12) + Math.pow(Math.max(0, Math.sin(t * 7.5 - .9)), 12) * .6 : 0;

    // ışık ve renk geçişleri
    const md = MOODS[model.mood] || MOODS.lobby;
    const L = (key, v) => { if (v !== undefined) cur[key] += (v - cur[key]) * k; return cur[key]; };
    bgCol.lerp(colTmp.set(md.bg), k);
    if (sp === 'out') {
      fogCol.lerp(colTmp.set(md.fog ? md.fog[0] : 0x080b22), k); scene.fog.color.copy(fogCol); scene.fog.density = L('fogD', md.fog ? md.fog[1] : .016);
      moonLight.intensity = L('moon', md.moon); mcCol.lerp(colTmp.set(md.mc || 0x9fb4ff), k); moonLight.color.copy(mcCol);
      outHemi.intensity = L('hemi', md.hemi); torchLight.intensity = L('torch', md.torch) * (1 + Math.sin(t * 9) * .08);
      stars.material.opacity = L('star', md.star) * (1 - chaos.flash * .5); stars.rotation.y = t * .004;
      // şimşek: gökyüzü ve her şey bir an beyaza keser
      outHemi.intensity += chaos.flash * 3.2; moonLight.intensity += chaos.flash * 2.5;
      bgCol.lerp(colTmp.set(0xb8c4ff), chaos.flash * .6);
      if (rain.visible) {
        const n = QC().rain;
        for (let i = 0; i < n; i++) { const o = i * 6, d = rainV[i] * dt; rainPos[o + 1] -= d; rainPos[o + 4] -= d; rainPos[o] -= d * .1; rainPos[o + 3] -= d * .1; if (rainPos[o + 4] < 0) seedRain(i, true); }
        rainGeo.attributes.position.needsUpdate = true;
      }
      bats.forEach(b => { if (!b.visible) return; const u = b.userData, a = t * u.sp + u.ph; b.position.set(VC.x + Math.cos(a) * u.r, u.h + Math.sin(t * 2 + u.ph) * 1.2, VC.z + Math.sin(a) * u.r); const f = .8 + Math.abs(Math.sin(t * 14 + u.ph)) * .6; b.scale.set(1.3 * f, 1.3 / f, 1); });
      updateWalkers(dt, t); updateCine(dt, t); updateAtmos(dt, t);
      fogs.forEach(f => { if (!f.visible) return; f.position.x += f.userData.v * dt; if (f.position.x > VC.x + 40) f.position.x = VC.x - 40; f.material.opacity = .3 + Math.sin(t * .3 + f.userData.v) * .1; });
    } else {
      scene.fog.density = 0;
      inHemi.intensity = L('hemi', md.hemi); chandelier.intensity = L('chand', md.chand); sunBeam.intensity = L('sun', md.sun);
      fireLight.intensity = L('fire', md.fire) * (1 + Math.sin(t * 11) * .07 + Math.sin(t * 17.3) * .05) * (1 - chaos.gust * .3);
      tableLight.intensity = L('table', md.table) * (1 + Math.sin(t * 13) * .04) * gustDim;
      chandelier.intensity *= gustDim * (1 + chaos.heart * .5);
      inHemi.intensity += chaos.flash * 1.6;
      chandelierGroup.rotation.z = Math.sin(t * 1.3) * (.015 + chaos.gust * .12); chandelierGroup.rotation.x = Math.sin(t * .9) * (.01 + chaos.gust * .08);
      if (chaos.heart > .5) chaos.shake = Math.max(chaos.shake, .012);
      winCol.lerp(colTmp.set(md.win), k); winPane.material.color.copy(winCol).lerp(colTmp.set(0xeef2ff), chaos.flash);
      tintCol.lerp(colTmp.set(md.tint), k); chandelier.color.copy(tintCol);
    }
    fireCones.forEach((f, i) => f.scale.set(1, .85 + Math.sin(t * 12 + i * 2.1) * .12 + Math.sin(t * 23 + i) * .06, 1));
    flames.forEach((c, i) => { const gm = 1 - chaos.gust * (.5 + (i % 3) * .2); c.userData.flame.scale.set(1 - chaos.gust * .3, (.9 + Math.sin(t * 14 + i * 1.7) * .1) * gm, 1); c.userData.flame.rotation.z = chaos.gust * Math.sin(t * 20 + i) * .6; c.userData.glow.material.opacity = (.75 + Math.sin(t * 9 + i) * .15) * gm; });

    // karakter animasyonları
    MIXERS.forEach(mx => { const r = mx.getRoot(); if (r.parent && r.parent.parent && isShown(r)) mx.update(dt); });
    // karakterler
    for (const o of people.values()) {
      o.pop = Math.min(1, o.pop + dt * 1.8);
      const e = 1 + 2.2 * Math.pow(o.pop - 1, 3) + 1.2 * Math.pow(o.pop - 1, 2); // yaylanarak oturur
      o.g.scale.setScalar(Math.max(.01, e) * 1.3);
      const U = o.v.userData, alive = o.p.alive;
      if (!U.mixer) U.body.scale.y = 1 + Math.sin(t * 1.6 + U.phase) * .012;
      U.body.position.y = alive ? 0 : .15 + Math.sin(t * 1.2 + U.phase) * .06;
      if (Math.random() < .004) U.look = rnd(-.6, .6);
      U.head.rotation.y += (U.look - U.head.rotation.y) * dt * 2;
      U.head.rotation.x = alive ? Math.sin(t * .7 + U.phase) * .05 + chaos.heart * .03 : .35;
      if (o.marker.visible) { o.marker.position.y = 2.75 + Math.sin(t * 4) * .08; o.marker.rotation.y = t * 2; }
      if (alive && U.mats.length) { const pu = o.p.sel ? .22 + Math.sin(t * 6) * .12 : 0; U.mats.forEach(mt => { if (mt.emissive) mt.emissive.setRGB(pu, pu * .75, pu * .2); }); }
    }
    for (const o of houses.values()) { const R = o.g.userData.ring; if (R.visible) { R.rotation.z = t * .6; R.material.opacity = (o.p.sel || o.p.mark ? .7 : .35) + Math.sin(t * 5) * .25; } }
    if (hangedFig) hangedFig.rotation.z = Math.sin(t * 1.3) * .07;
    if (hangedFig && !hangedFig.userData.fit) { const v = hangedFig.userData.v, bb = new T.Box3().setFromObject(v), hg = bb.max.y - bb.min.y; if (hg > 1) { hangedFig.userData.fit = 1; v.position.y = -3.4 - hg * .84; } }

    // rol kartı: masada ters; açılınca kameraya doğru kalkar ve döner
    if (model.card && sp === 'in') {
      card.visible = true;
      const goal = cardOpen ? 1 : 0; cardLift += (goal - cardLift) * Math.min(1, dt * 5); cardFlip += (goal - cardFlip) * Math.min(1, dt * 4.5);
      const lying = new T.Vector3(0, 1.065, 1.85);
      const held = new T.Vector3().subVectors(camAt, camera.position).normalize().multiplyScalar(camera.aspect < .75 ? 2.6 : 2).add(camera.position);
      card.position.copy(lying).lerp(held, cardLift);
      const qLie = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0));
      card.quaternion.copy(qLie).slerp(camera.quaternion, cardLift);
      cardInner.rotation.y = Math.PI * cardFlip; // arka yüz yukarıda; açılınca ön yüz kameraya döner
      card.scale.setScalar(1);
    } else card.visible = false;

    renderer.render(scene, camera);

    const showP = sp === 'in' && cardLift < .3, showH = sp === 'out'; // kart açıkken isimler kartın üstüne binmesin
    for (const [id, o] of people) placeLabel('p' + id, o, showP && o.v.visible, tmp.set(0, 1.95, 0).applyMatrix4(o.g.matrixWorld));
    for (const [id, o] of houses) placeLabel('h' + id, o, showH, tmp.set(0, o.g.userData.top, 0).applyMatrix4(o.g.matrixWorld));
  }
  const escH = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function placeLabel(key, o, show, v) {
    const el = label(key), p = o.p;
    if (!show || !p) { el.style.display = 'none'; return; }
    v.project(camera);
    if (v.z > 1 || v.x < -1.2 || v.x > 1.2) { el.style.display = 'none'; return; }
    el.style.display = '';
    const html = `<b>${escH(p.badge || '')}${escH(p.name)}</b>${p.tag ? `<i>${escH(p.tag)}</i>` : ''}`;
    if (el._h !== html) { el._h = html; el.innerHTML = html; }
    const cls = 's3-lbl' + (p.alive ? '' : ' dead') + (p.sel ? ' sel' : '') + (p.mark ? ' mark' : '') + (p.pickable ? ' pick' : '') + (p.partner ? ' v' : '') + (p.me ? ' me' : '');
    if (el.className !== cls) el.className = cls;
    el.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2 * W).toFixed(1)}px,${((1 - v.y) / 2 * Hh).toFixed(1)}px)`;
    el.onclick = p.pickable ? () => onPick(p.id) : null;
  }

  API.init = function (el, cb) {
    host = el; onPick = cb.onPick || onPick; onCard = cb.onCard || onCard;
    el.appendChild(canvas); el.appendChild(labelBox);
    onAutoLow = cb.onAutoLow || onAutoLow;
    addEventListener('resize', resize); window.ResizeObserver && new ResizeObserver(resize).observe(host); resize(); applyQuality(); dressWorld();
    requestAnimationFrame(frame);
  };
  API.update = function (m) {
    model = m;
    if (m.shot !== 'night' && walkers.length) clearWalkers();
    if (m.cine && (!cine || cine.key !== m.cine.key)) startCine(m.cine);
    else if (!m.cine && cine) endCine();
    syncPeople(); syncHouses();
    if (m.card) { drawCard(m.card); cardOpen = !!m.card.open; } else cardOpen = false;
  };
  API.cineDebug = { seek(t) { if (cine) cine.t = t; }, hold(b) { if (cine) cine.hold = b; }, info() { return cine && { t: cine.t, y: cine.fig.position.y, neck: cine.neck, dropped: cine.dropped, dropT: cine.dropT, kids: cine.fig.children.length } ; } };
  API.setQuality = function (q) { Q = q; autoDone = true; applyQuality(); };
  API.setLite = function (v) { API.setQuality(v ? 'low' : 'high'); };
  API.act = function (o) { try { return act(o) || 0; } catch (e) { console.warn(e); return 0; } };
  API.shake = function (a) { chaos.shake = Math.max(chaos.shake, Math.min(.35, a || .1)); };
  API.quality = () => Q;
})();
