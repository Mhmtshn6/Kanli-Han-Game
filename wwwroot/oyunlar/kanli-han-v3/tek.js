// Tek telefon modu: telefon elden ele geçer. Kurallar sunucuda aynen çalışır; bu dosya yalnızca sırayı ve gizlilik ekranlarını yönetir.
(() => {
  const box = document.createElement('div'); box.id = 'pass'; document.body.appendChild(box);
  const realFx = window.KHFX && KHFX.handle; if (realFx) KHFX.handle = () => {}; // özel sahneler yalnızca sahibine, kendi sırasında
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const cfg = load('kh_local_cfg', { names: [], roleMode: 'easy', custom: { vampir: 1, hekim: 1, kahin: 1 } });
  let game = load('kh_local_game', null); // { code, key, ids }
  let last = null, stage = '', queue = [], turn = null, step = '', seen = {};

  const show = (html) => { box.innerHTML = '<div class="pass-in">' + html + '</div>'; box.hidden = false; };
  const hide = () => { box.hidden = true; box.innerHTML = ''; };
  const btn = (id, label, cls = 'primary') => `<button class="btn ${cls} big" id="${id}">${label}</button>`;
  const on = (id, fn) => { const e = document.getElementById(id); if (e) e.onclick = () => { sfx('tap'); fn(); }; };
  const nameOf = (id) => ((last && last.players.find(p => p.id === id)) || {}).name || '';
  const seat = (id) => socket.emit('seat', { code: game.code, key: game.key, id });
  const announce = () => (last.announce || []).map(l => '<p class="pass-line">' + voteLine(l) + '</p>').join('');

  function setup() {
    step = 'setup'; game = null; save('kh_local_game', null); last = null; stage = '';
    const n = cfg.names.length, custom = cfg.roleMode === 'custom';
    const total = CUSTOM_ORDER.reduce((a, r) => a + (cfg.custom[r] || 0), 0);
    show(`<h2>📱 Tek telefon</h2><p class="mute">İsimleri oturma sırasıyla ekle.</p>
      <ol class="pass-names">${cfg.names.map((x, i) => `<li><span>${esc(x)}</span><button class="chip" data-del="${i}">✕</button></li>`).join('')}</ol>
      <form id="addName" class="pass-add"><input id="pName" maxlength="14" placeholder="İsim yaz…" autocomplete="off"><button class="btn primary">➕</button></form>
      <div class="seg">${MODES.map(m => `<button class="${cfg.roleMode === m[0] ? 'on' : ''}" data-m="${m[0]}">${m[1]}</button>`).join('')}</div>
      ${custom ? `<div class="pass-roles">${CUSTOM_ORDER.map(r => `<div><span>${ROLES[r][0]} <span>${ROLES[r][1]}</span></span><button class="chip" data-r="${r}" data-d="-1">−</button><b>${cfg.custom[r] || 0}</b><button class="chip" data-r="${r}" data-d="1">+</button></div>`).join('')}</div><p class="mute">Seçilen rol: ${total} / ${n}</p>` : ''}
      ${btn('pStart', '⚔️ Oyunu başlat')}<a class="btn ghost big" href="index.html">⬅️ Geri</a>`);
    document.getElementById('addName').onsubmit = (e) => {
      e.preventDefault(); const v = document.getElementById('pName').value.trim();
      if (v && cfg.names.length < 12 && !cfg.names.some(x => x.toLocaleLowerCase('tr') === v.toLocaleLowerCase('tr'))) cfg.names.push(v);
      save('kh_local_cfg', cfg); setup(); document.getElementById('pName').focus();
    };
    box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { cfg.names.splice(+b.dataset.del, 1); save('kh_local_cfg', cfg); setup(); });
    box.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { cfg.roleMode = b.dataset.m; save('kh_local_cfg', cfg); setup(); });
    box.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const r = b.dataset.r; cfg.custom[r] = Math.max(0, Math.min(4, (cfg.custom[r] || 0) + +b.dataset.d)); save('kh_local_cfg', cfg); setup(); });
    on('pStart', () => { if (cfg.names.length < 4) return toast('⚠️ En az 4 oyuncu gerekli.'); seen = {}; socket.emit('local', cfg); });
  }

  // "Sen X misin?" kapısı: onaylanınca cihaz o oyuncuya geçer
  function gate(id) {
    turn = id; step = 'gate';
    closeSheet(true); hideRole(); selected = null; picks = []; guess = ''; notesOpen = false; notesSeen = 0; // önceki oyuncunun izi kalmasın
    show(`<div class="re">🤝</div><p class="mute">Telefonu şu oyuncuya ver:</p><h2>${esc(nameOf(id))}</h2><p>Bu sen misin?</p>${btn('yes', '✅ Evet, benim')}${btn('quit', '🚪 Oyunu bitir', 'ghost')}`);
    on('yes', () => { step = 'seating'; seat(id); });
    on('quit', () => { if (confirm(window.KH_T ? KH_T('Oyun bitirilsin mi?') : 'Oyun bitirilsin mi?')) setup(); });
  }
  const next = () => { queue.shift(); queue.length ? gate(queue[0]) : done(); };

  function reveal() { // ilk rol gösterimi
    step = 'role';
    const partners = (last.partners || []).map(p => p.name).join(', ');
    show(`${roleCardBody()}${partners ? `<p>🗡️ <span>Diğer hainler:</span> <b>${esc(partners)}</b></p>` : ''}${btn('ok', '🙈 Tamam, gizle')}`);
    on('ok', next);
  }
  function news() { // sabah: herkes yalnızca kendi haberini görür
    step = 'news';
    const mine = (last.you.seerResults || []).filter(r => r.round === last.round || r.round === last.round - 1).filter(r => !seen[last.you.id + r.round + r.text]);
    mine.forEach(r => { seen[last.you.id + r.round + r.text] = 1; });
    show(`<div class="re">📬</div><h2>${esc(nameOf(last.you.id))}</h2>${mine.length ? mine.map(r => `<p class="pass-line">${esc(r.text)}</p>`).join('') : '<p class="mute">Sana özel başka bir haber yok.</p>'}${btn('ok', '🙈 Tamam, gizle')}`);
    realFx && realFx(last);
    on('ok', () => { if (!document.querySelector('.fxs')) next(); });
  }

  function done() { // kuyruk bitti
    turn = null;
    const host = game.ids[0];
    if (stage.startsWith('intro')) { step = 'wait'; show(`<div class="re">🌙</div><h2>Herkes rolünü gördü</h2><p class="mute">Telefonu ortaya koyun.</p>${btn('go', 'Geceyi başlat')}`); on('go', () => { seat(host); socket.emit('force'); }); }
    else if (stage.startsWith('day')) discuss();
  }
  function discuss() {
    step = 'wait';
    const alive = last.players.filter(p => p.alive).map(p => esc(p.name)).join(', ');
    show(`<div class="re">💬</div><h2>Tartışma zamanı</h2>${announce()}<p class="mute"><span>Hayatta olanlar:</span> ${alive}</p>${btn('go', '🗳️ Oylamaya geç')}`);
    on('go', () => { seat(game.ids[0]); socket.emit('force'); });
  }
  function over() {
    step = 'over';
    const w = WIN[last.winner] || ['🏁', 'OYUN BİTTİ', ''];
    show(`<div class="re">${w[0]}</div><h2>${w[1]}</h2>${announce()}${last.players.map(p => { const r = ROLES[p.role] || ['❔', '?']; return `<p class="pass-line">${esc(p.name)} · ${r[0]} <span>${r[1]}</span></p>`; }).join('')}${btn('again', '🔁 Yeni oyun')}`);
    on('again', setup);
  }

  // aşama değişince sırayı kur
  function begin() {
    const s = last, alive = s.players.filter(p => p.alive).map(p => p.id);
    queue = [];
    if (s.phase === 'intro') { queue = game.ids.slice(); gate(queue[0]); }
    else if (s.phase === 'night' && s.night && s.night.acting) { step = 'wait'; turn = null; show('<div class="re">🌙</div><h2>Gece sürüyor…</h2><p class="mute">Telefonu ortaya koyun.</p>'); }
    else if (s.phase === 'night') {
      step = 'wait'; turn = null;
      show(`<div class="re">🌙</div><h2><span>Gece</span> ${s.round}</h2>${s.round > 1 ? announce() : ''}<p class="mute">Herkes sırayla hamlesini yapacak.</p>${btn('go', 'Başla')}`);
      on('go', () => { queue = alive; gate(queue[0]); });
    } else if (s.phase === 'day' && !s.tieIds) {
      step = 'wait'; turn = null;
      show(`<div class="re">☀️</div><h2>Sabah oldu</h2>${announce()}<p class="mute">Herkes sırayla kendi haberine baksın.</p>${btn('go', 'Başla')}`);
      on('go', () => { queue = game.ids.filter(id => { const p = s.players.find(q => q.id === id); return p && (p.alive || announce().includes(esc(p.name))); }); queue.length ? gate(queue[0]) : discuss(); });
    } else if (s.phase === 'day') discuss();
    else if (s.phase === 'vote') { queue = alive; gate(queue[0]); }
    else if (s.phase === 'over') over();
  }

  socket.on('left', () => { if (step !== 'setup') setup(); }); // menüden çıkılırsa kurulum ekranına dön
  socket.on('local', (g) => { game = g; save('kh_local_game', g); stage = ''; seat(g.ids[0]); });
  socket.on('state', (s) => {
    if (!game || s.code !== game.code) return;
    last = s;
    const key = s.phase + ':' + s.round + ':' + (s.tieIds ? 't' : '') + (s.night && s.night.acting ? 'a' : '');
    // gece sırasında ölü oyuncuya geçilmez; aşama anahtarı gerçek değişimlerde yenilenir
    if (key !== stage) { stage = key; begin(); return; }
    if (step === 'seating' && s.you.id === turn) {
      if (s.phase === 'intro') reveal();
      else if (s.phase === 'day') news();
      else if ((s.phase === 'night' && s.night && s.night.done) || (s.phase === 'vote' && s.myVote)) next(); // hamlesini zaten yapmış (sayfa yenilendiyse)
      else { step = 'play'; hide(); realFx && realFx(s); }
      return;
    }
    if (step === 'play' && s.you.id === turn && ((s.phase === 'night' && s.night && s.night.done) || (s.phase === 'vote' && s.myVote))) next();
  });
  socket.on('err', (m) => { if (m === 'Böyle bir oda yok.') { toast('⚠️ ' + m); setup(); } });
  socket.on('connect', () => { if (game) { stage = ''; seat(game.ids[0]); } else setup(); });
  setup.ready = true;
  if (game) show('<p class="mute">Bağlanıyor…</p>'); else setup();
})();
