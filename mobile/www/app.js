// Kanlı Han v3 — 3D han ve köy arayüzü.
// Sunucu protokolü sade arayüzle (../kanli-han/app.js) birebir aynıdır:
//   giden: create, join, settings, start, pause, extend, night, skipDay, vote, force, leave, again
//   gelen: state, joined, err, left
// Lobi, gündüz, oylama ve oyun sonu han salonunda (masa başında); gece kamera köye çıkar, seçim evlere dokunarak yapılır.
const socket = io();
const $app = document.getElementById('app');
const $stage = document.getElementById('stage');
const $curtain = document.getElementById('curtain');

const ROLES = {
  koylu: ['🧑‍🌾', 'Köylü', 'Özel gücün yok ama oyun senin sezgilerinle kazanılır. Kurt Adamları bul ve ası.'],
  vampir: ['🧛', 'Kurt Adam', 'Her gece diğer kurt adamlarla ortak bir kurban seçersin. Gündüz masum köylü gibi davran.'],
  hekim: ['🩺', 'Hekim', 'Her gece bir kişiyi korursun (kendin dahil). Üst üste aynı kişiyi koruyamazsın.'],
  kahin: ['🔮', 'Kâhin', 'Birine bakıp kurt adam mı değil mi öğrenebilirsin, ama oyun boyunca sadece 2 hakkın var. Gecelerden hangisinde kullanacağına sen karar ver.'],
  bilge: ['📜', 'Bilge', 'İki kişi seçersin ve onların aynı takımda olup olmadığını öğrenirsin (ikisi de kurt adam ya da ikisi de değil). Oyun boyunca 2 hakkın var.'],
  kasap: ['🔪', 'Kasap', 'Kimsenin tarafında değilsin! Her gece birini öldürürsün (kurt adam ya da köylü fark etmez), kurt adamlar seni öldüremez. Ama her cinayette olay yerine adının baş harfi kalır. Son iki kişiden biri olursan tek başına kazanırsın.'],
  sarhos: ['🍺', 'Sarhoş', 'Kendini Kâhin sanırsın ama gördüğün sonuçlar rastgeledir! Kimse bilmiyor, sen bile.'],
  bekci: ['🔦', 'Bekçi', 'Bir evi gözleyip o gece oraya kimlerin geldiğini öğrenirsin. Oyun boyunca sadece 2 hakkın var. Ziyaretçi her zaman şüphelidir.'],
  cadi: ['🧪', 'Cadı', 'Tek kullanımlık zehrin var: istediğin gece birini zehirleyip öldürebilirsin. Tarafsızsın; son iki kişiden biri olursan tek başına kazanırsın.'],
  pehlivan: ['💪', 'Pehlivan', 'Kurt Adamlar sana ilk saldırdıklarında sağ çıkarsın. Bu zırh sadece bir kez işler, sonra sıradan biri olursun.'],
  rahip: ['🕯️', 'Rahip', 'Her gece (istediğin kadar) bir kişi seçip ROLÜNÜ tahmin edebilirsin: doğru bilirsen o ölür, yanlış bilirsen vicdan azabından sen ölürsün. Sadece Mühürcü seni engelleyebilir. Kurt adam ya da masum fark etmez, sadece rol bilgisi önemli. Emin olmadan kullanma.'],
  avukat: ['⚖️', 'Avukat', 'Tek hakkınla bir gece birini savunabilirsin: ertesi gün oylamada asılırsa kurtulur. Kendini de savunabilirsin.'],
  gardiyan: ['⛓️', 'Gardiyan', 'Tek hakkınla bir gece birini hapse atarsın: o gece yeteneğini kullanamaz, ama ona yapılan saldırılar da boşa gider (hapiste güvendedir).'],
  muhurcu: ['🔒', 'Mühürcü', '2 hakkın var: bir gece birinin yeteneğini mühürlersin. Kurt Adamsa saldıramaz, özel rolse yeteneği çalışmaz. Hedef öldürülmez, hapse de girmez.'],
  mezarci: ['🪦', 'Mezarcı', '2 hakkın var: ölü bir oyuncunun ölüm sebebini öğrenirsin (kurt adam saldırısı, bıçak, zehir, arındırma, asılma). Oyunda kurt adamdan başka katil olup olmadığını anlamanın yolu budur.'],
  demirci: ['🛠️', 'Demirci', 'Tek hakkınla bir gece birine zırh dövürsün: o gece ona gelen ilk saldırıyı (kurt adam, zehir, bıçak) önler. İkinci saldırıyı önleyemez.'],
  tellal: ['📣', 'Tellal', 'Tek hakkınla bir gece birinin adını haykırırsın: ertesi gün oylamada onun aldığı oylar iki kat sayılır. Birini korumak için de tuzak kurmak için de kullanılabilir.'],
  yagci: ['🛢️', 'Yağcı', '2 hakkın var: bir gece birinin kapısına yağ dökersin ve o gece nereye gittiğini (kimin evine uğradığını) öğrenirsin. Evden hiç çıkmadıysa onu da görürsün.'],
  cellat: ['🪓', 'Cellat', 'Bağımsızsın. İlk gece bir hedef seçersin; istersen ikinci gece değiştirirsin, sonra kilitlenir. Hedef kilitlendikten sonraki 2 oylamada asılırsa gizlice kazanırsın. Köy kazanırsa görevin başarısız olsa bile onlarla kazanırsın.'],
  vebali: ['🦠', 'Vebalı', 'Bağımsızsın. Her gece birini enfekte edebilirsin. Hasta 3 gün taşırsa sayılır (3. gün öksürür, o geceden sonra yeteneği çalışmaz, 5. günde ölür). 3 farklı kişiyi tamamlarsan gizlice kazanırsın. Hekim iyileştirebilir.'],
  muhtar: ['🎖️', 'Muhtar', 'Oylamada senin oyun iki sayılır. Ama oy verince kim olduğun anlaşılabilir.'],
  sinsi: ['🦇', 'Sinsi Vampir', 'Vampirsin. Kâhin sana baktığında masum görünürsün. Gardiyan seni hapse atamaz, Mühürcü yeteneğini mühürleyemez. Hapisteki birine saldırında hapis seni durdurmaz. Diğer kurt adamlarla birlikte avlanırsın.'],
  soytari: ['🤡', 'Soytarı', 'Tek amacın oylamayla asılmak! Asılırsan gizlice kazanırsın, oyun sürer ve sana oy verenlerden biri (rastgele) seninle birlikte ölür. Şüpheli görün ama çok belli etme.'],
  supheli: ['🕵️', 'Şüpheli', 'Köylüsün ama Kâhin sana bakarsa kurt adam görünürsün! Masumluğunu kanıtlamaya çalış.']
};
const VAMP_ROLES = ['vampir', 'sinsi'];
const SINGLE_ROLES = ['kasap', 'cellat', 'vebali'];
const LIMITED = ['kahin', 'sarhos', 'bekci', 'bilge', 'cadi', 'avukat', 'gardiyan', 'muhurcu', 'mezarci', 'demirci', 'tellal', 'yagci'];
const NO_SELF = ['kahin', 'sarhos', 'bekci', 'cadi', 'rahip', 'kasap', 'gardiyan', 'muhurcu', 'demirci', 'tellal', 'yagci', 'cellat', 'vebali'];
const MODES = [['easy', '🌱 Kolay', 'Sadece temel roller: Köylü, Kurt Adam, Hekim, Kâhin, Bekçi. Yeni başlayanlar için.'], ['adv', '🎭 Gelişmiş', 'Tüm roller rastgele gelir. Oyunu bilenler için.'], ['custom', '🛠️ Özel', 'Hangi rolün kaç kişi olacağını sen seçersin.']];
const LEVEL = { koylu: 1, vampir: 1, hekim: 1, kahin: 1, bekci: 1, bilge: 2, muhtar: 2, rahip: 2, avukat: 2, gardiyan: 2, demirci: 2 };
const BASIC = ['koylu', 'vampir', 'hekim', 'kahin', 'bekci'];
// erken erişimde açık roller (sunucudaki OpenSet ile aynı)
const OPEN = BASIC.concat(['muhtar', 'pehlivan', 'cadi', 'soytari', 'sarhos', 'sinsi', 'kasap']);
// üç takım: hainler, tarafsızlar, köylüler
const NEUTRAL = ['soytari', 'kasap', 'cadi', 'cellat', 'vebali'];
const teamName = (k) => ['vampir', 'sinsi'].includes(k) ? '🗡️ Hainler' : NEUTRAL.includes(k) ? '🎭 Tarafsızlar' : '🏡 Köylüler';
const CUSTOM_ORDER = ['vampir', 'sinsi', 'hekim', 'kahin', 'bilge', 'bekci', 'cadi', 'muhtar', 'sarhos', 'supheli', 'soytari', 'pehlivan', 'rahip', 'avukat', 'gardiyan', 'muhurcu', 'mezarci', 'demirci', 'tellal', 'yagci', 'kasap', 'cellat', 'vebali'].filter(r => OPEN.includes(r));
const TIME_OPTS = {
  dayTime: [[60, '1 dk'], [120, '2 dk'], [180, '3 dk'], [300, '5 dk'], [480, '8 dk'], [0, '∞']],
  nightTime: [[30, '30 sn'], [45, '45 sn'], [60, '1 dk'], [90, '1,5 dk'], [120, '2 dk'], [0, '∞']],
  extraTime: [[30, '30 sn'], [60, '1 dk'], [90, '1,5 dk'], [120, '2 dk'], [0, '∞']]
};
const TIME_LABELS = { dayTime: ['☀️', 'Gündüz tartışma'], nightTime: ['🌙', 'Gece süresi'], extraTime: ['⚖️', 'Beraberlikte ek süre'] };
const WIN = {
  koy: ['🏆', 'KÖY KAZANDI', 'Han yeniden huzura kavuştu'],
  vampir: ['🐺', 'HAİNLER KAZANDI', 'Hanın son ışığı da söndü'],
  cadi: ['🧪', 'CADI KAZANDI', 'Kazanı kaynatan sona kaldı'],
  soytari: ['🤡', 'SOYTARI KAZANDI', 'Herkesi parmağında oynattı'],
  kasap: ['🔪', 'KASAP KAZANDI', 'Geriye sadece kasap kaldı']
};
const NIGHT_TITLES = {
  vampir: '🐺 Kimi avlayalım?', sinsi: '🦇 Kimi avlayalım?', hekim: '🩺 Kimi koruyalım?', kahin: '🔮 Kime bakalım?', sarhos: '🔮 Kime bakalım?', bekci: '🔦 Hangi evi gözleyelim?', cadi: '🧪 Zehir vereceksen kime?',
  rahip: '🕯️ Kimin rolünü bildin?', avukat: '⚖️ Yarın kimi savunalım?', bilge: '📜 Hangi iki kişiyi karşılaştıralım?', kasap: '🔪 Bu gece kimi doğrayalım?',
  gardiyan: '⛓️ Kimi hapse atalım?', muhurcu: '🔒 Kimin yeteneğini mühürleyelim?', mezarci: '🪦 Hangi mezara bakalım?',
  demirci: '🛠️ Kime zırh dövelim?', tellal: '📣 Kimin adını haykıralım?', yagci: '🛢️ Kimin kapısına yağ dökelim?', vebali: '🦠 Kimi enfekte edelim?'
};
const NIGHT_HINTS = {
  rahip: 'Bir kişi seç ve rolünü tahmin et. Doğruysa o ölür, yanlışsa sen ölürsün! Seni sadece Mühürcü engelleyebilir.',
  avukat: 'Seçtiğin kişi yarın oylamada asılırsa kurtulur. Kendini de seçebilirsin. Tek hakkın var.',
  cadi: 'Seçtiğin kişi bu gece zehirlenip ölür. Tek hakkın var.',
  kahin: 'Seçtiğin kişinin kurt adam olup olmadığını öğrenirsin.',
  bekci: 'O gece seçtiğin kişiye kimlerin geldiğini öğrenirsin.',
  bilge: 'İki ev seç (kendin de olabilir). İkisinin aynı takımda olup olmadığını öğrenirsin.',
  kasap: 'Her gece bir kişi seçmelisin. Hedef ölür, ama olay yerinde adının baş harfi kalır. Kurt Adamlar seni öldüremez.',
  gardiyan: 'Hedef bu gece yeteneğini kullanamaz ama ona yapılan saldırılar da boşa gider. Tek hakkın var.',
  muhurcu: 'Hedefin bu geceki yeteneği (kurt adamsa saldırısı) çalışmaz. Hedef ölmez. 2 hakkın var.',
  mezarci: 'Bir mezar seç: nasıl öldüğünü öğrenirsin (kurt adam mı, bıçak mı, zehir mi...).',
  demirci: 'Hedefe gelen ilk saldırı (kurt adam, zehir, bıçak) önlenir. Tek hakkın var.',
  yagci: 'Seçtiğin kişi bu gece kimin evine giderse sabaha bunu öğrenirsin. 2 hakkın var.',
  tellal: 'Yarınki oylamada seçtiğin kişinin aldığı oylar iki kat sayılır; isim herkese duyurulur. Tek hakkın var.',
  vebali: 'Hedef 3 gün hasta kalırsa sayılır. Hekim iyileştirirse süreç sıfırlanır. İstersen bu gece kimseyi seçme.'
};

// ---------- yardımcılar ----------
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const sfx = (n) => window.KHFX && KHFX.play(n);
const vib = (p) => { try { const H = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Haptics; if (H) { if (Array.isArray(p)) H.notification({ type: 'WARNING' }); else H.impact({ style: p <= 30 ? 'LIGHT' : 'MEDIUM' }); return; } } catch (e) {} try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); } catch (e) {} };
const hue = (n) => { let h = 0; for (const c of String(n)) h = (h * 31 + c.codePointAt(0)) % 360; return h; };
const initial = (n) => esc(Array.from(String(n || '?'))[0] || '?').toLocaleUpperCase('tr');
let toastT = null;
function toast(m) {
  const t = document.getElementById('toast');
  t.textContent = m; t.classList.remove('on'); void t.offsetWidth; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), Math.max(3500, String(m).length * 90));
}

// ---------- durum ----------
let S = null, token = store.get('kh_token'), selected = null, picks = [], guess = '';
let showRole = false, roleTimer = null, lastPhaseKey = '', prevPhase = '', timerTotal = 0, lastTick = -1;
let justDied = new Set(), prevAlive = new Map(), hanged = [], annOpen = false, annTimer = null;
let enterNext = true; // giriş animasyonları sadece aşama değişince bir kez oynar
const params = new URLSearchParams(location.search);
let urlCode = (params.get('oda') || '').toUpperCase();
let savedCode = store.get('kh_code');
// grafik kalitesi: high (tam) | mid (dengeli) | low (performans modu)
const QUAL = { high: '✨ Grafik: Yüksek', mid: '⚖️ Grafik: Dengeli', low: '⚡ Performans modu' };
let quality = store.get('kh_q') || (store.get('kh_lite') === '1' ? 'low' : (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)||window.Capacitor?'mid':'high'));
function setQualityClass() { document.body.classList.remove('q-high', 'q-mid', 'q-low'); document.body.classList.add('q-' + quality); }
setQualityClass();

// ---------- 3D sahne ----------
const has3D = window.Scene3D && Scene3D.ok;
if (has3D) Scene3D.init($stage, {
  onPick: pick, onCard: () => toggleRole(),
  onAutoLow: (q) => { quality = q; store.set('kh_q', q); setQualityClass(); const l = document.getElementById('lite'); if (l) l.textContent = liteLabel(); toast(q === 'low' ? '⚡ Telefon zorlandı: performans moduna geçildi' : '⚖️ Grafik dengeli moda alındı'); }
});
else document.body.classList.add('no3d');

// ---------- bağlantı ----------
socket.on('connect', () => {
  if (window.KH_PASS) return; // tek telefon modunu tek.js yönetir
  if (runAuto()) return;
  const code = urlCode || savedCode;
  if (token && code && (!urlCode || urlCode === savedCode)) socket.emit('join', { code, token });
  else if (!S) render();
});
socket.on('err', (m) => {
  toast('⚠️ ' + m); vib(80);
  if (!S) { store.del('kh_token'); store.del('kh_code'); token = null; savedCode = null; render(); }
});
let wakeLock = null;
async function keepAwake() { try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {} }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || window.KH_PASS) return;
  if (S) keepAwake();
  // uyku sonrası bağlantı sessizce kopmuş olabilir: aynı jetonla yeniden katıl, sunucu güncel durumu yollar
  const code = savedCode || urlCode; if (token && code) socket.emit('join', { code, token });
});
addEventListener('online', () => { if (window.KH_PASS) return; const code = savedCode || urlCode; if (token && code) socket.emit('join', { code, token }); });
socket.on('left', () => {
  store.del('kh_token'); store.del('kh_code');
  token = null; savedCode = null; S = null; urlCode = ''; lastPhaseKey = ''; prevAlive = new Map(); hanged = [];
  history.replaceState(null, '', location.pathname);
  closeSheet(true); render();
});
socket.on('joined', ({ token: t, code }) => {
  socket.emit('cards', { on: !!window.KH_CARDS });
  token = t; savedCode = code;
  store.set('kh_token', t); store.set('kh_code', code);
  history.replaceState(null, '', '?oda=' + code);
});

// gece biterken köyde bir yürüyüş sürüyorsa (en fazla 9 sn) gündüze geçişi bekletir
let holdUntil = 0, held = null, heldT = null;

// gece sırası: önce gözlemciler, sonra katiller, en son koruyucular
const NIGHT_TIER = (r) => ['vampir', 'sinsi', 'kasap', 'cadi', 'vebali', 'rahip', 'cellat'].includes(r) ? 1 : ['hekim', 'demirci', 'avukat'].includes(r) ? 2 : 0;
let nightActs = new Map(), nightLog = [];
function logNight(acts) {
  const nm = (id) => (S.players.find(p => p.id === id) || {}).name;
  nightLog = acts.map(x => ({ e: (ROLES[x.role] || ['•'])[0], me: x.id === S.you.id, by: nm(x.id) || '?', to: (x.targets || []).map(nm).filter(Boolean).join(', ') }));
}
function nightLogHtml() {
  if (!nightLog.length || !S || !['night', 'day'].includes(S.phase)) return '';
  return `<aside class="nlog"><b class="nlog-h">🌙 Bu gece</b>${nightLog.map(l => `<div class="nlog-r"><span>${l.e}</span> ${l.me ? '<b>Sen</b>' : `<b>${esc(l.by)}</b>`} <i>→</i> ${l.to ? esc(l.to) : '<span>meydan</span>'}</div>`).join('')}</aside>`;
}
const SLOT_OF = { 1: 0, 0: 0, 2: 0 }; // herkes aynı anda kendi ekranında kendi hamlesini oynar
function playNightActs(ns) {
  if (nightActs.size && S) { logNight([...nightActs.values()]); setTimeout(renderUI, 0); }
  if (!has3D || !nightActs.size) { nightActs = new Map(); return 0; }
  let end = 0;
  const slotSec = (ns && ns.night && ns.night.slotSec) || 15, total = slotSec * ((ns && ns.night && ns.night.slots) || 3);
  const t0 = ns && ns.timerEnd ? ns.timerEnd - total * 1000 : Date.now();
  for (const a of nightActs.values()) { const delay = Math.max(0, (t0 + SLOT_OF[NIGHT_TIER(a.role)] * slotSec * 1000 - Date.now()) / 1000); const d = Scene3D.act(Object.assign({ delay, max: slotSec - 2 }, a)); if (d) end = Math.max(end, d); }
  nightActs = new Map();
  return end;
}
// telefon döndürülünce iOS yeni ölçüyü geç verir ve sayfa kaymış kalabilir: yerleşince yeniden ölç
function settleLayout() { [150, 450, 900].forEach((ms) => setTimeout(() => { scrollTo(0, 0); document.body.scrollTop = 0; dispatchEvent(new Event('resize')); }, ms)); }
addEventListener('orientationchange', settleLayout);
if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', settleLayout);
// sunucudaki surum.json uygulamadakinden yeniyse mağazaya yönlendirir
const STORE_URL = { ios: 'https://apps.apple.com/app/id6841895172', android: 'https://play.google.com/store/apps/details?id=com.msyazilim.kanlihan' };
function newer(a, b) { const x = String(a).split('.'), y = String(b).split('.'); for (let i = 0; i < 3; i++) { const d = (+x[i] || 0) - (+y[i] || 0); if (d) return d > 0; } return false; }
function checkUpdate() {
  if (!window.KH_APPVER || !window.Capacitor) return;
  const os = window.Capacitor.getPlatform(), link = STORE_URL[os]; if (!link) return;
  fetch(window.KH_SERVER + '/surum.json?t=' + Date.now()).then((r) => r.json()).then((v) => {
    if (!v[os] || !newer(v[os], window.KH_APPVER)) return;
    const w = openSheet('<h3>✨ Güncelleme geldi!</h3><p class="mute">Oyunun yeni sürümü mağazada.</p><button class="btn primary big" id="goStore">Güncelle</button><button class="btn ghost" data-close>Sonra</button>', 'update');
    const g = w.querySelector('#goStore'); if (g) g.onclick = () => window.open(link, '_blank');
  }).catch(() => {});
}
setTimeout(checkUpdate, 1200);
socket.on('state', (s) => {
  if (s.phase === 'night' && s.night && s.night.acting && !(S && S.night && S.night.acting && S.phase === 'night' && S.round === s.round) && nightActs.size) playNightActs(s);
  if (S && S.phase !== 'night' && s.phase === 'night') nightLog = [];
  if (S && S.phase === 'night' && s.phase !== 'night' && nightActs.size) { const e = playNightActs(); if (e) holdUntil = Date.now() + Math.min(24, e + .8) * 1000; }
  if (S && S.phase === 'night' && s.phase !== 'night' && Date.now() < holdUntil) {
    held = s; clearTimeout(heldT);
    heldT = setTimeout(() => { const h = held; held = null; holdUntil = 0; if (h) onState(h); }, holdUntil - Date.now());
    return;
  }
  if (held) { held = null; clearTimeout(heldT); holdUntil = 0; }
  onState(s);
});
function onState(s) {
  const key = s.phase + ':' + s.round + ':' + (s.tieIds ? 't' : '');
  const first = !S;
  justDied = new Set();
  if (prevAlive.size) s.players.forEach(p => { if (prevAlive.get(p.id) && !p.alive) justDied.add(p.id); });
  prevAlive = new Map(s.players.map(p => [p.id, p.alive]));
  if (key !== lastPhaseKey) {
    const was = S ? S.phase : '';
    selected = null; picks = []; guess = ''; lastPhaseKey = key;
    enterNext = true;
    hideRole();
    // oylamadan sonra gece: asılan kişi meydandaki darağacında görünür
    hanged = (s.phase === 'night' || s.phase === 'over') && was === 'vote' ? s.players.filter(p => justDied.has(p.id)).map(p => p.name) : (s.phase === 'night' ? hanged : []);
    timerTotal = s.timerEnd ? Math.max(1000, s.timerEnd - Date.now()) : (s.paused ? (s.timerRemaining || 0) : 0);
    if (!first) { curtain(s); vib(s.phase === 'vote' || s.phase === 'over' ? [150, 80, 150] : 200); }
    if (s.phase !== 'lobby' && !wakeLock) keepAwake();
    annOpen = (s.phase === 'day' || s.phase === 'over') && (s.announce || []).length > 0;

    // sinematikler: asılan kişi darağacına yürür; vicdan azabından ölen Rahip sabah meydanda diz çöker
    if (!first && has3D) {
      const lyn = was === 'vote' && (s.phase === 'night' || s.phase === 'over') ? s.players.filter(p => justDied.has(p.id)).map(p => p.name) : [];
      if (lyn.length) {
        const hp = s.players.find(p => p.name === lyn[0]);
        playCine({ key: 'hang' + s.round, type: 'hang', name: lyn[0], role: hp && hp.role ? (hp.role === 'sinsi' ? 'vampir' : hp.role) : null, ms: 13000 });
      }
      const pr = (s.phase === 'day' || s.phase === 'over') && !s.tieIds && was === 'night' && (s.announce || []).some(l => l.includes('Rahip') && l.includes('vicdan azabıyla')) && s.players.find(p => justDied.has(p.id) && p.role === 'rahip');
      if (pr) playCine({ key: 'priest' + s.round, type: 'priest', id: pr.id, name: pr.name, ms: 13500 });
    } else if (!first && s.phase === 'day' && (s.announce || []).some(l => l.includes('Rahip') && l.includes('vicdan azabıyla'))) setTimeout(() => window.KHFX && KHFX.priestScene(), 1600);
    if (s.phase === 'day' && s.you && s.you.alive && s.you.sick >= 2) {
      setTimeout(() => {
        document.body.classList.add('sick'); setTimeout(() => document.body.classList.remove('sick'), 3500);
        if (s.you.sick >= 3) { toast('🤧 *öksürük*'); vib([100, 60, 100, 60, 250]); }
      }, 1700);
    }
    prevPhase = was;
  } else if (s.timerEnd && !s.paused) {
    const rem = s.timerEnd - Date.now(); if (rem > timerTotal) timerTotal = rem;
  }
  if (s.phase === 'lobby' && S && s.players.length > S.players.length) sfx('join');
  S = s;
  render();
  refreshSheet();
  packWalks(s);
  if (s.phase === 'lobby') setTimeout(sendLook, 0);
  if (s.phase === 'over') recordGame(s);
  if (window.KHFX) KHFX.handle(s);
}

// kurt adamsan sürü arkadaşlarının av seçimlerini köyde canlandır
let packSeen = new Set(), packKey = '';
function packWalks(s) {
  if (!has3D || s.phase !== 'night' || !s.night || !VAMP_ROLES.includes(s.you.role)) return;
  const k = s.phase + s.round; if (k !== packKey) { packKey = k; packSeen = new Set(); }
  (s.night.vampPicks || []).forEach(v => {
    if (v.by === s.you.name) return;
    const by = s.players.find(p => p.name === v.by), to = s.players.find(p => p.name === v.target);
    const key = v.by + '>' + v.target; if (!by || !to || packSeen.has(key)) return;
    packSeen.add(key); nightActs.set(by.id, { id: by.id, targets: [to.id], role: 'vampir' });
  });
}

// ---------- istatistik ve unvanlar (bu cihazda saklanır) ----------
function loadStats() { try { return JSON.parse(store.get('kh_stats') || '') || null; } catch (e) { return null; } }
function recordGame(s) {
  const key = 'kh_last_over'; if (store.get(key) === s.code + ':' + s.history.length) return; store.set(key, s.code + ':' + s.history.length);
  const me = s.players.find(p => p.id === s.you.id); if (!me || !me.role) return;
  const st = loadStats() || { games: 0, wins: 0, survived: 0, roles: {}, wolfWins: 0, villageWins: 0 };
  const team = VAMP_ROLES.includes(me.role) ? 'vampir' : ['kasap', 'soytari', 'cadi'].includes(me.role) ? me.role : 'koy';
  const won = team === s.winner || (s.extraWinners || []).some(x => x.name === me.name);
  st.games++; if (won) st.wins++; if (me.alive) st.survived++;
  st.roles[me.role] = (st.roles[me.role] || 0) + 1;
  if (won && team === 'vampir') st.wolfWins++; if (won && team === 'koy') st.villageWins++;
  if (won && ['kasap', 'soytari', 'cadi', 'vebali', 'cellat'].includes(me.role) && !(me.role === 'cadi' && s.winner !== 'cadi')) st.neutralWins = (st.neutralWins || 0) + 1;
  const q = questState(), before = questList(q).map(([t, c, n]) => c >= n);
  q.dg++; q.wg++; if (won) { q.dw++; q.ww++; } if (!q.wr.includes(me.role)) q.wr.push(me.role);
  store.set('kh_quest', JSON.stringify(q));
  questList(q).forEach(([t, c, n], i) => { if (!before[i] && c >= n) setTimeout(() => toast('🎯 Görev tamamlandı: ' + t), 1500 + i * 2600); });
  store.set('kh_stats', JSON.stringify(st));
}
const QUICK = ['Bana güvenin 🙏', 'Ben köylüyüm', 'Kâhin benim 🔮', 'Kimse konuşmuyor… 🤔', 'Çok sessiz biri var 👀', 'Oylamaya geçelim', 'Biraz daha konuşalım', 'Şüpheli davranıyorsun', 'Haklısın', 'Katılmıyorum'];
function quickUI() {
  const q = (S.quick || []).slice(-3);
  return `<div class="qfeed">${q.map(x => `<div class="qm"><b>${esc(x.n)}:</b> ${esc(QUICK[x.k] || '')}</div>`).join('')}</div>${S.you.alive ? '<button class="qbtn" id="qOpen" aria-label="Hızlı mesaj">💬</button>' : ''}`;
}
document.addEventListener('click', (e) => {
  if (e.target.closest('#qOpen')) { sfx('tap'); openSheet(`<h3>💬 Hızlı mesaj</h3><div class="chips wrap">${QUICK.map((t, i) => `<button class="chip" data-q="${i}">${t}</button>`).join('')}</div><button class="btn ghost" data-close>Kapat</button>`, 'quick'); return; }
  const b = e.target.closest('[data-q]'); if (!b) return;
  socket.emit('quick', { k: +b.dataset.q }); sfx('tap'); vib(15); closeSheet();
});
const T = (t) => (window.KH_T ? window.KH_T(t) : t);
function recMode(n) { return n <= 5 ? 'easy' : 'adv'; }
function recHtml() {
  const r = recMode(S.players.length), md = MODES.find(m => m[0] === r);
  if (S.settings.roleMode === r) return '';
  return `<div class="hint">💡 ${S.players.length} kişi için önerilen: <b>${md[1]}</b> <button class="chip" id="applyRec">Uygula</button></div>`;
}
function questState() {
  const d = new Date(), day = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), dn = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - dn);
  const wk = t.getUTCFullYear() + 'W' + Math.ceil(((t - new Date(Date.UTC(t.getUTCFullYear(), 0, 1))) / 864e5 + 1) / 7);
  let q; try { q = JSON.parse(store.get('kh_quest') || ''); } catch (e) {} if (!q || typeof q !== 'object') q = {};
  if (q.day !== day) { q.day = day; q.dg = 0; q.dw = 0; }
  if (q.wk !== wk) { q.wk = wk; q.wg = 0; q.ww = 0; q.wr = []; }
  return q;
}
const questList = (q) => [['Bugün 2 oyun oyna', q.dg, 2], ['Bugün 1 oyun kazan', q.dw, 1], ['Bu hafta 6 oyun oyna', q.wg, 6], ['Bu hafta 3 oyun kazan', q.ww, 3], ['Bu hafta 4 farklı rol dene', (q.wr || []).length, 4]];
function questHtml() {
  const q = questState();
  return `<h4>🎯 Görevler</h4><div class="rolelist">${questList(q).map(([t, c, n]) => `<div class="rli" style="opacity:${c >= n ? 1 : .6}"><span class="re">${c >= n ? '✅' : '🎯'}</span><div><b>${t}</b><p>${Math.min(c, n)}/${n}</p></div></div>`).join('')}</div>`;
}
const TAUNT = {
  cadi: ['Zehrim herkese yetti', 'Bir daha elimden bir şey içme'], vampir: ['Hepinizi tek tek yedim.', 'Kurt Adam bendim. Ve fark etmediniz bile.'], kasap: ['Ne köylüyüm ne kurt. Hepinizi doğradım.', 'Han sessiz. Çünkü kazanan benim.'], soytari: ['Beni astınız. Kazanan ben oldum.', 'Soytarı bendim. Hâlâ anlamadınız mı?'], cellat: ['Hedefim asıldı. Kazanan benim.', 'Cellat işini bitirdi.'], vebali: ['Hepinize bulaştırdım.', 'Vebalı bendim. Öksürmeye devam.'] };
function myWin() {
  const me = S.players.find(p => p.id === S.you.id); if (!me || !me.role || S.phase !== 'over') return null;
  const team = VAMP_ROLES.includes(me.role) ? 'vampir' : ['kasap', 'soytari', 'cadi'].includes(me.role) ? me.role : 'koy';
  const ex = (S.extraWinners || []).find(x => x.name === me.name && (x.role !== 'cellat' || x.why === 'Hedefini astırdı'));
  let kind = null;
  if (team === 'vampir' && S.winner === 'vampir') kind = 'vampir';
  else if (team === 'kasap' && S.winner === 'kasap') kind = 'kasap';
  else if (team === 'cadi' && S.winner === 'cadi') kind = 'cadi';
  else if (ex && ['soytari', 'vebali', 'cellat'].includes(ex.role)) kind = ex.role;
  return kind ? { me, kind } : null;
}
function wrapText(x, text, cx, y, maxW, lh) {
  const words = text.split(' '); let line = '', yy = y;
  for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { x.fillText(line, cx, yy); line = w; yy += lh; } else line = t; }
  x.fillText(line, cx, yy); return yy;
}
async function shareCard(force) {
  const w = (force && force.kind) ? force : myWin(); if (!w) return;
  const R = ROLES[w.me.role] || ['🎭', ''], tt = TAUNT[w.kind];
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, '#3a060c'); g.addColorStop(1, '#050203'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
  const rg = x.createRadialGradient(540, 470, 40, 540, 470, 520); rg.addColorStop(0, 'rgba(220,30,45,.55)'); rg.addColorStop(1, 'rgba(220,30,45,0)'); x.fillStyle = rg; x.fillRect(0, 0, 1080, 1100);
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.fillStyle = '#ff4655'; x.font = 'bold 64px Georgia,serif'; x.fillText('KANLI HAN', 540, 120);
  x.fillStyle = '#fff'; x.font = '330px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",serif'; x.fillText(R[0], 540, 610);
  x.fillStyle = '#fff'; x.font = 'bold 92px Georgia,serif'; const ly = wrapText(x, T(tt[0]), 540, 800, 900, 104);
  x.fillStyle = '#e8c9cc'; x.font = 'italic 54px Georgia,serif'; wrapText(x, T(tt[1]), 540, ly + 100, 880, 66);
  x.fillStyle = '#ff9aa4'; x.font = 'bold 50px Georgia,serif'; x.fillText(w.me.name + ' · ' + T(R[1]), 540, 1170);
  x.fillStyle = '#b89a9d'; x.font = '40px Georgia,serif'; x.fillText(T('Hana gel, beni yenebilirsen:'), 540, 1245);
  x.fillStyle = '#fff'; x.font = 'bold 46px Georgia,serif'; x.fillText('msahinweb.store', 540, 1305);
  const url = homeUrl(), text = T(tt[0]) + ' 😈';
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  try {
    const f = new File([blob], 'kanli-han.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text: text + ' ' + url }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  openSheet(`<h3>😈</h3><img src="${c.toDataURL('image/png')}" style="width:100%;border-radius:12px"><p class="mute">Görsele basılı tutup kaydedebilirsin.</p><button class="btn ghost" data-close>Kapat</button>`, 'card');
}
function statsHtml() {
  const st = loadStats();
  if (!st || !st.games) return '<h3>📊 İstatistiklerim</h3><p class="mute">Henüz biten bir oyunun yok. İlk oyundan sonra burada görünür.</p>${questHtml()}<button class="btn ghost" data-close>Kapat</button>';
  const fav = Object.entries(st.roles).sort((x, y) => y[1] - x[1])[0];
  const B = [[st.games >= 1, '🍺', 'Hana ilk adım'], [st.games >= 10, '🏚️', 'Hanın müdavimi (10 oyun)'], [st.wins >= 5, '🏆', '5 zafer'], [st.wolfWins >= 3, '🐺', 'Sürü lideri (3 kurt zaferi)'],
    [st.villageWins >= 3, '🛡️', 'Köyün koruyucusu (3 köy zaferi)'], [st.survived >= 5, '🕯️', 'Hayatta kalan (5 oyun sağ)'], [Object.keys(st.roles).length >= 8, '🎭', 'Bin yüzlü (8 farklı rol)'],
    [st.neutralWins >= 1, '🃏', 'Tarafsız ruh (tarafsız zafer)'], [st.games >= 25, '🏰', 'Han efsanesi (25 oyun)'], [st.wins >= 15, '👑', 'Han hükümdarı (15 zafer)'], [st.wolfWins >= 10, '🌕', 'Dolunay (10 kurt zaferi)']];
  return `<h3>📊 İstatistiklerim</h3>
    <div class="grid"><div class="tok"><span class="av">🎲</span><span class="nm">${st.games}</span><span class="tg">oyun</span></div><div class="tok"><span class="av">🏆</span><span class="nm">%${Math.round(st.wins / st.games * 100)}</span><span class="tg">kazanma</span></div><div class="tok"><span class="av">🕯️</span><span class="nm">${st.survived}</span><span class="tg">sağ kaldı</span></div></div>
    ${fav && ROLES[fav[0]] ? `<p class="mute">En çok oynadığın rol: ${ROLES[fav[0]][0]} ${ROLES[fav[0]][1]} (${fav[1]} kez)</p>` : ''}
    ${questHtml()}<h4>🎖️ Unvanlar</h4><div class="rolelist">${B.map(([ok, e, t]) => `<div class="rli" style="opacity:${ok ? 1 : .35}"><span class="re">${e}</span><div><b>${t}</b><p>${ok ? 'Kazanıldı' : 'Henüz değil'}</p></div></div>`).join('')}</div>
    <button class="btn ghost" data-close>Kapat</button>`;
}

// ---------- 5) oyun sonu tekrarı: oyunda gerçekte ne olduğu, sahne sahne ----------
// geçmiş satırı birden çok duyurudan oluşur; her biri ayrı çevrilir
function histText(l) {
  const t = window.KH_T || ((x) => x), m = /^((?:Gece|Gün) \d+): ([\s\S]*)$/.exec(l);
  if (!m) return t(l);
  return t(m[1]) + ': ' + m[2].split(/\s+(?=\p{Extended_Pictographic})/u).map(t).join(' ');
}
function replayHtml() {
  const h = S.history || [];
  return `<h3>🎬 Oyunun tekrarı</h3><div class="replay">${h.map((l, i) => `<div class="rp ${/Gece|🌙/.test(l) ? 'n' : /Oylar|astı|⚖️/.test(l) ? 'v' : ''}" style="--i:${i}" data-notr>${esc(histText(l))}</div>`).join('')}</div>
    <h4>🃏 Herkesin rolü</h4><div class="grid">${S.players.map(p => { const r = ROLES[p.role] || ['❔', '?']; return `<div class="tok ${VAMP_ROLES.includes(p.role) ? 'v' : ''} ${p.alive ? '' : 'dead'}"><span class="av">${r[0]}</span><span class="nm">${esc(p.name)}</span><span class="tg">${r[1]}</span></div>`; }).join('')}</div>
    <button class="btn ghost" data-close>Kapat</button>`;
}

// ---------- 3) oylar: kim kime oy verdi ----------
function voteLine(l) {
  if (!/^🗳️ Oylar:/.test(l)) return esc(l);
  const parts = l.replace(/^🗳️ Oylar:\s*/, '').split(' · ').map(x => { const k = x.lastIndexOf(': '); return [x.slice(0, k), +x.slice(k + 2) || 0]; });
  return `<b>🗳️ Oylar</b><div class="vbars">${parts.map(([n, c]) => `<div class="vb"><span>${esc(n)}</span><b style="--w:${c}">${c}</b></div>`).join('')}</div>`;
}

// ---------- sinematik ----------
let cineNow = null, cineT = null;
function playCine(c) {
  cineNow = c; document.body.classList.add('cine-on');
  clearTimeout(cineT); cineT = setTimeout(() => { cineNow = null; document.body.classList.remove('cine-on'); render(); }, c.ms);
}
function cineCaption() {
  const c = cineNow, R = c.role && ROLES[c.role];
  if (c.type === 'hang') return `<div class="cine-cap"><b>⚖️ Han hükmünü verdi</b><span>${esc(c.name)} darağacına yürüyor...${R ? `<br><i>Rolü: ${R[0]} ${R[1]}</i>` : ''}</span></div>`;
  if (c.type === 'trailer') return '';
  return `<div class="cine-cap priest"><b>🕯️ Bir Rahip varmış...</b><span>${esc(c.name)} vicdan azabıyla köyün meydanına yürüdü.<br><i>Artık yok.</i></span></div>`;
}

// ---------- aşama perdesi ----------
function curtain(s) {
  let ic, t, sub, cls = s.phase;
  if (s.phase === 'night') { ic = '🌙'; t = `GECE ${s.round}`; sub = 'Han kapandı, köy uykuya dalıyor...'; sfx('night'); }
  else if (s.phase === 'day' && s.tieIds) { ic = '⚖️'; t = 'BERABERLİK'; sub = 'Ek tartışma süresi'; cls = 'vote'; sfx('tie'); }
  else if (s.phase === 'day') { ic = '☀️'; t = `GÜN ${s.round}`; sub = 'Herkes hana toplanıyor. Kim eksik?'; sfx('day'); }
  else if (s.phase === 'vote') { ic = '🗳️'; t = s.tieIds ? 'TEKRAR OYLAMA' : 'OYLAMA'; sub = s.tieIds ? 'Sadece berabere kalanlar' : 'Kim asılsın?'; sfx('vote'); }
  else if (s.phase === 'over') {
    const w = WIN[s.winner] || ['🏁', 'OYUN BİTTİ', '']; ic = w[0]; t = w[1]; sub = w[2];
    const mine = s.players.find(p => p.id === s.you.id);
    const team = mine && mine.role ? (VAMP_ROLES.includes(mine.role) ? 'vampir' : ['kasap', 'soytari', 'cadi'].includes(mine.role) ? mine.role : 'koy') : '';
    sfx(team === s.winner ? 'win' : 'lose');
  } else if (s.phase === 'lobby') { ic = '🍺'; t = 'YENİ OYUN'; sub = 'Herkes masaya'; }
  else if (s.phase === 'intro') { ic = '🃏'; t = 'ROLÜN'; sub = 'Kimseye gösterme'; cls = 'lobby'; sfx('tap'); }
  else return;
  $curtain.className = 'c-' + cls;
  $curtain.innerHTML = `<div class="c-band"><div class="c-ic">${ic}</div><div class="c-t">${esc(t)}</div><div class="c-s">${esc(sub)}</div></div>`;
  void $curtain.offsetWidth;
  $curtain.classList.add('on'); document.body.classList.add('curtain-on');
  clearTimeout(curtain.t);
  curtain.t = setTimeout(() => { $curtain.classList.remove('on'); document.body.classList.remove('curtain-on'); }, 2800);
}

// ---------- rol kartı ----------
function hideRole() { showRole = false; clearTimeout(roleTimer); }
function toggleRole() {
  if (!S || !S.you || !S.you.role) return;
  showRole = !showRole; clearTimeout(roleTimer); sfx('tap');
  if (showRole) roleTimer = setTimeout(() => { hideRole(); render(); }, 12000); // göz ucuyla görülmesin
  if (S.phase === 'night' || !has3D) { if (showRole) openSheet(roleSheet(), 'role'); else closeSheet(); }
  render();
}
function roleExtra() {
  const y = S.you, out = [];
  if (y.uses !== undefined) out.push(y.role === 'pehlivan' ? (y.uses > 0 ? '🛡️ Zırhın duruyor' : '💔 Zırhın kırıldı') : '✋ Kalan hak: ' + y.uses);
  if (y.cellat) {
    const c = y.cellat;
    out.push(c.done ? '🪓 Görev tamamlandı (gizli)' : c.failed ? '🪓 Görev başarısız' : !c.target ? '🪓 Hedef seçilmedi'
      : c.stage === 1 ? `🪓 Hedef: ${c.target} (bir gece değiştirebilirsin)` : `🪓 Hedef: ${c.target} · kalan oylama: ${c.votesLeft}`);
  }
  if (y.vebali) out.push(y.vebali.won ? '🦠 Salgın tamamlandı (gizli)' : `🦠 Tamamlanan: ${y.vebali.progress}/3 · şu an hasta: ${y.vebali.sickCount}`);
  if (y.sick >= 2) out.push(y.sick >= 3 ? (y.sick >= 4 ? '☠️ Bu gece iyileştirilmezsen sabaha ölürsün' : '🤒 Çok hastasın: geceleri yeteneğin çalışmıyor') : '🤒 Başın dönüyor...');
  if (VAMP_ROLES.includes(y.role) && S.partners && S.partners.length) out.push('🐺 Sürün: ' + S.partners.map(p => p.name + (p.alive ? '' : ' 💀')).join(', '));
  if (!y.alive) out.push('👻 Öldün, hayalet olarak izliyorsun');
  return out.join('\n');
}
function roleSheet() { return roleCardBody() + `<button class="btn ghost" data-close>Kapat</button>`; }
function roleCardBody() {
  const r = ROLES[S.you.role]; if (!r) return '';
  return `<div class="flipcard ${VAMP_ROLES.includes(S.you.role) ? 'v' : ''}"><div class="fc-in"><div class="re">${r[0]}</div><div class="rn">${r[1]}</div><small>${teamName(S.you.role)}</small><p>${esc(r[2])}</p>
    ${roleExtra() ? `<div class="pills">${roleExtra().split('\n').map(l => `<span class="pill">${esc(l)}</span>`).join('')}</div>` : ''}</div></div>`;
}

// ---------- 3D sahne modeli ----------
function nightInfo() {
  const y = S.you, r = y.role;
  const cel = y.cellat, celActive = r === 'cellat' && cel && !cel.done && !cel.failed && cel.stage < 2;
  const limited = LIMITED.includes(r);
  const active = y.alive && S.night && !S.night.done && (['vampir', 'sinsi', 'hekim', 'kasap', 'vebali', 'rahip'].includes(r) || celActive || (limited && S.night.uses > 0));
  return { r, cel, limited, active, vamp: VAMP_ROLES.includes(r) };
}
function canPickNight(p, ni) {
  const y = S.you, partnerIds = (S.partners || []).map(q => q.id);
  if (ni.r === 'mezarci' ? p.alive : !p.alive) return false;
  return !(partnerIds.includes(p.id) || (NO_SELF.includes(ni.r) && p.id === y.id) || (ni.r === 'hekim' && p.id === S.night.lastHealed) || (ni.vamp && p.id === y.id));
}
function sceneModel() {
  if (!S) return { space: 'out', shot: 'home', mood: 'dusk', players: [] };
  const y = S.you, ph = S.phase, over = ph === 'over';
  const partnerIds = (S.partners || []).map(q => q.id);
  const ni = ph === 'night' ? nightInfo() : null;
  const packPicks = {};
  if (ni && ni.vamp && S.night) (S.night.vampPicks || []).forEach(v => { (packPicks[v.target] = packPicks[v.target] || []).push(v.by); });
  const players = S.players.map(p => {
    const me = p.id === y.id, role = p.role && (!p.alive || over) && ROLES[p.role];
    let pickable = false, tag = '', mark = false;
    if (ph === 'night' && ni && ni.active) pickable = canPickNight(p, ni);
    if (ph === 'vote' && y.alive) pickable = p.alive && !me && (!S.tieIds || S.tieIds.includes(p.id));
    if (role) tag = `${role[0]} ${role[1]}`;
    if (ph === 'night') {
      if (partnerIds.includes(p.id)) tag = '🗡️ hain';
      if (ni && ni.r === 'hekim' && p.id === S.night.lastHealed) tag = 'dün korundu';
      if (packPicks[p.name]) { tag = '🐺 ' + packPicks[p.name].join(', '); mark = true; }
    }
    if (ph === 'vote' && S.myVote === p.id) { tag = '🗳️ oyun'; mark = true; }
    if (S.tieIds && S.tieIds.includes(p.id) && ph !== 'over') tag = tag || '⚖️ berabere';
    if (S.lastVotes && S.lastVotes[p.id] && (ph === 'night' || (ph === 'day' && S.tieIds))) tag = tag ? tag + ' · 🗳️ ' + S.lastVotes[p.id] : '🗳️ ' + S.lastVotes[p.id];
    const gear = (ph === 'night' && me ? y.role : ph === 'night' && partnerIds.includes(p.id) ? 'vampir' : null) || (p.look ? 'L:' + p.look : null);
    return {
      id: p.id, name: p.name + (me ? ' (sen)' : ''), alive: p.alive, me, host: p.isHost, off: p.connected === false, gear,
      partner: partnerIds.includes(p.id), sel: selected === p.id || picks.includes(p.id), pickable, mark, tag,
      badge: (!p.alive ? '💀 ' : '') + (p.isHost ? '👑 ' : '') + (p.connected === false ? '📴 ' : '')
    };
  });
  const r = ROLES[y.role];
  const card = r && ph !== 'lobby' ? { emoji: r[0], name: r[1], desc: r[2], extra: roleExtra(), vamp: VAMP_ROLES.includes(y.role), open: showRole } : null;
  const hp = hanged[0] && S.players.find(p => p.name === hanged[0]);
  const base = { players, card, hanged, hangedRole: hp && hp.role ? (hp.role === 'sinsi' ? 'vampir' : hp.role) : null };
  if (cineNow) return Object.assign(base, { space: 'out', shot: 'cine', mood: cineNow.type === 'priest' ? 'dawn' : 'night', cine: cineNow, card: null });
  if (ph === 'lobby') return Object.assign(base, { space: 'in', shot: 'lobby', mood: 'lobby', card: null });
  if (ph === 'intro') return Object.assign(base, { space: 'in', shot: 'table', mood: 'lobby', card: null });
  if (ph === 'night') return Object.assign(base, { space: 'out', shot: 'night', mood: 'night' });
  if (ph === 'day') return Object.assign(base, { space: 'in', shot: 'table', mood: S.tieIds ? 'vote' : 'day' });
  if (ph === 'vote') return Object.assign(base, { space: 'in', shot: 'vote', mood: 'vote' });
  return Object.assign(base, { space: 'in', shot: 'over', mood: S.winner === 'koy' ? 'good' : 'bad' });
}

// seçim (3D sahneden ya da listeden)
function pick(id) {
  if (!S) return;
  if (S.phase === 'night' && S.you.role === 'bilge') picks = picks.includes(id) ? picks.filter(x => x !== id) : picks.concat(id).slice(-2);
  else selected = selected === id ? null : id;
  sfx('pick'); vib(15); render();
  if (sheetKind === 'list') refreshSheet();
}

// ---------- çizim ----------
// ---------- rol tanıtımı: sayfa sayfa slayt (ana ekrandan) ----------
let roleSlide = 0;
const roleOrder = () => { return OPEN.slice(); };
function roleSlideHtml() {
  const ks = roleOrder(), k = ks[roleSlide], r = ROLES[k], lv = LEVEL[k] || 3;
  const lab = lv === 1 ? '🌱 Kolay' : '🎭 Gelişmiş';
  return `<div class="rs"><small><span>${roleSlide + 1}/${ks.length}</span> · <span>${lab}</span> · <span>${teamName(k)}</span></small><div class="re">${r[0]}</div><h3>${r[1]}</h3><p>${esc(r[2])}</p>
    <div class="dots-row">${ks.map((_, i) => `<i class="${i === roleSlide ? 'on' : ''}"></i>`).join('')}</div>
    <div class="rs-nav"><button class="btn ghost" id="rsPrev">◀ Önceki</button><button class="btn primary" id="rsNext">Sonraki ▶</button></div>
    <button class="btn ghost" data-close>Kapat</button></div>`;
}
function openRoleSlides() {
  roleSlide = 0; openSheet(roleSlideHtml(), 'rslide');
  const n = roleOrder().length, go = (d) => { roleSlide = (roleSlide + d + n) % n; sfx('tap'); const c = document.querySelector('#sheet .sheet-c'); if (c) { c.innerHTML = roleSlideHtml(); bind(); } };
  const bind = () => { const a = document.getElementById('rsPrev'), b = document.getElementById('rsNext'); if (a) a.onclick = () => go(-1); if (b) b.onclick = () => go(1); };
  bind();
  const sh = document.getElementById('sheet'); let x0 = null;
  sh.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  sh.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }, { passive: true });
}
let tutSlide = -1;
function tutDone() { store.set('kh_tut', '1'); tutSlide = -1; const b = document.getElementById('tutb'); if (b) b.remove(); socket.emit('leave'); }
function tutorialUI() {
  let b = document.getElementById('tutb');
  if (!S || !S.tutorial) { if (b) b.remove(); tutSlide = -1; return; }
  if (!b) { b = document.createElement('div'); b.id = 'tutb'; document.body.appendChild(b); }
  const ph = S.phase, finish = (ph === 'night' && S.round >= 2) || ph === 'over';
  let h;
  if (finish && tutSlide < 0) {
    h = `<div class="tut-full"><div class="tut-card"><div class="re">🎓</div><h3>Öğretici tamamlandı!</h3><p>Bir gece oynadın, sabahı gördün, oylamayı denedin. Gerisi masadaki arkadaşlarınla.</p>
      <button class="btn primary big" id="tutEnd">✅ Öğreticiyi tamamla</button><button class="btn ghost big" id="tutRoles">📖 Temel rolleri öğren</button></div></div>`;
  } else if (finish) {
    const k = BASIC[tutSlide], r = ROLES[k], last = tutSlide === BASIC.length - 1;
    h = `<div class="tut-full"><div class="tut-card"><small>${tutSlide + 1}/${BASIC.length}</small><div class="re">${r[0]}</div><h3>${r[1]}</h3><p>${esc(r[2])}</p>
      <button class="btn primary big" id="tutNext">${last ? '✅ Bitti' : 'Sonraki ▶'}</button></div></div>`;
  } else {
    const acting = ph === 'night' && S.night && S.night.acting;
    const t = acting ? 'Gece hamleleri aynı anda oynuyor. Karakterin seçtiğin eve gider; herkesin işi bitince sabah olur.'
      : ph === 'night' ? '🌙 Gece: Sen Kâhinsin 🔮. Aşağıdan bir eve dokunup onayla. O kişinin Kurt Adam olup olmadığını öğrenirsin. Kurt Adam da aynı anda birini avlıyor!'
      : ph === 'day' ? '☀️ Sabah oldu. Duyuruları oku: gece neler olduğunu han söyler. Gerçek oyunda herkes burada tartışır. Hazır olunca "Oylamaya geçelim" de.'
      : ph === 'vote' ? '🗳️ Oylama: Kurt Adam sandığın kişiye dokunup oy ver ya da pas geç. En çok oy alan asılır. (Bu turda botlar pas geçiyor.)' : '';
    h = t ? `<div class="tut-tip">🎓 ${t}</div>` : '';
  }
  if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; }
  const e = document.getElementById('tutEnd'); if (e) e.onclick = tutDone;
  const r = document.getElementById('tutRoles'); if (r) r.onclick = () => { tutSlide = 0; tutorialUI(); };
  const n = document.getElementById('tutNext'); if (n) n.onclick = () => { if (tutSlide >= BASIC.length - 1) tutDone(); else { tutSlide++; tutorialUI(); } };
}
function render() {
  document.body.dataset.phase = S ? S.phase : 'home';
  document.body.dataset.win = S && S.phase === 'over' ? (S.winner || '') : '';
  if (has3D) Scene3D.update(sceneModel());
  renderUI(); tutorialUI();
}
let notesOpen = false, notesSeen = 0;
function notesPanel() {
  const r = (S && S.you && S.you.seerResults) || []; if (!r.length) return '';
  const fresh = r.length > notesSeen;
  const by = {}; r.forEach(x => { (by[x.round] = by[x.round] || []).push(x.text); });
  const last = r[r.length - 1];
  return `<aside class="notes ${notesOpen ? 'open' : ''} ${fresh ? 'fresh' : ''}" id="notesPanel">
    <button class="notes-h" id="notesToggle">📓 Defter <i>${r.length}</i><span>${notesOpen ? '▾' : '▸'}</span></button>
    ${notesOpen ? `<div class="notes-b">${Object.keys(by).sort((x, y) => y - x).map(k => `<div class="notes-n"><b>Gece ${k}</b>${by[k].map(t => `<p>${esc(t)}</p>`).join('')}</div>`).join('')}</div>`
      : `<div class="notes-last">${esc(last.text)}</div>`}
  </aside>`;
}
function bindNotes() {
  const t = document.getElementById('notesToggle'); if (!t) return;
  t.onclick = () => { notesOpen = !notesOpen; notesSeen = (S.you.seerResults || []).length; sfx('tap'); renderUI(); };
}
// ---------- 7) kozmetik karakter seçimi (rol bilgisi taşımaz) ----------
const LOOKS = [['ch_Worker_Male', '👷 İşçi'], ['ch_Worker_Female', '👩‍🌾 Köylü kız'], ['ch_OldClassy_Male', '🎩 Beyefendi'], ['ch_OldClassy_Female', '👒 Hanımefendi'], ['ch_Viking_Male', '🪓 Kuzeyli'], ['ch_Viking_Female', '🛡️ Kalkan kızı'], ['ch_Chef_Male', '👨‍🍳 Aşçı'], ['ch_Chef_Female', '👩‍🍳 Aşçı kadın'], ['ch_Pirate_Male', '🏴‍☠️ Korsan'], ['ch_Casual_Bald', '🧔 Kel amca'], ['ch_Knight_Male', '⚔️ Şövalye'], ['ch_Witch', '🧙‍♀️ Büyücü kadın'], ['ch_Wizard', '🧙 Büyücü'], ['ch_Cowboy_Hair', '🤠 Gezgin']];
function lookHtml() {
  const cur = store.get('kh_look') || '';
  return `<h3>🎭 Karakterim</h3><p class="mute">Herkes seni handa bu kılıkta görür. Rolünü belli etmez.</p>
    <div class="grid">${[['', '🎲 Rastgele']].concat(LOOKS).map(([k, t]) => `<button class="tok ${k === cur ? 'v' : ''}" data-look="${k}"><span class="nm">${t}</span></button>`).join('')}</div>
    <button class="btn ghost" data-close>Kapat</button>`;
}
function sendLook() { const l = store.get('kh_look') || ''; if (S && S.you && (S.players.find(p => p.id === S.you.id) || {}).look !== (l || null)) socket.emit('look', { look: l }); }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-look]'); if (!b) return; store.set('kh_look', b.dataset.look); sfx('tap'); sendLook(); openSheet(lookHtml(), 'look'); });

function renderUI() {
  $app.classList.toggle('enter', enterNext); enterNext = false;
  if (!S) return renderHome();
  if (S.phase === 'lobby') return renderLobby();
  if (cineNow && $app.dataset.cine === cineNow.key) return; // sinematik sürerken alt yazıyı yeniden çizme (animasyonu bozulmasın)
  $app.dataset.cine = cineNow ? cineNow.key : '';
  if (cineNow) { $app.innerHTML = topBar(S.phase === 'night' ? `🌙 Gece ${S.round}` : `☀️ Gün ${S.round}`, cineNow.type === 'hang' ? 'İnfaz' : 'Şafak') + `<div class="mid">${cineCaption()}</div>`; bindCommon(); return; }
  renderGame();
  if (S.phase !== 'lobby') { $app.insertAdjacentHTML('beforeend', notesPanel()); bindNotes(); }
  $app.insertAdjacentHTML('beforeend', nightLogHtml());
  if ((S.phase === 'day' || S.phase === 'vote') && !S.tutorial) $app.insertAdjacentHTML('beforeend', quickUI());
}

function renderHome() {
  if (document.getElementById('home')) return; // yazarken yeniden çizme
  $app.innerHTML = `
    <section class="home" id="home">
      <div class="logo"><h1 class="title"><span>Kanlı</span><span>Han</span></h1><div class="drips"><i></i><i></i><i></i></div></div>
      <p class="tagline">Handa kurt adamlar gizleniyor. Arkadaşlarını topla, yüz yüze oynayın.</p>
      <div class="glass join-panel">
        <input id="name" placeholder="Takma adın" maxlength="14" autocomplete="nickname" value="${esc(store.get('kh_name') || '')}">
        ${urlCode ? `
          <div class="invite">Davet edildin: <b>${esc(urlCode)}</b></div>
          <button class="btn primary big" id="join">🚪 Hana gir</button>
          <button class="btn link" id="other">Başka bir oda</button>`
        : `
          <button class="btn primary big" id="create">🕯️ Yeni oda kur</button>
          <div class="code-row"><input id="code" class="code-in" placeholder="KOD" maxlength="4" autocapitalize="characters" autocomplete="off"><button class="btn ghost" id="join">Katıl</button></div>`}
      </div>
      <div class="home-foot"><button class="chip-btn" id="tut">🎓 Öğretici</button><button class="chip-btn" id="rolesBtn">🎭 Roller</button><button class="chip-btn" id="howto">📖 Nasıl oynanır?</button><button class="chip-btn" id="snd">${muteLabel()}</button><button class="chip-btn" id="lite">${liteLabel()}</button><a class="chip-btn" href="gizlilik.html">🔒 Gizlilik</a></div>
    </section>`;
  const name = () => { const n = document.getElementById('name').value.trim(); store.set('kh_name', n); return n; };
  const c = document.getElementById('create');
  if (c) c.onclick = () => { const nm = name(); if (!nm) return nudge('name', 'Önce bir isim yaz.'); chooseView(['3d', 'cards', 'local'], () => doCreate(nm), { act: 'create', name: nm }); };
  const tb = document.getElementById('tut'); if (tb) tb.onclick = () => { if (!name()) return nudge('name', 'Önce bir isim yaz.'); socket.emit('tutorial', { name: name() }); };
  const doJoin = () => {
    const code = (urlCode || document.getElementById('code').value.trim()).toUpperCase();
    if (!name()) return nudge('name', 'Önce bir isim yaz.');
    if (code.length !== 4) return nudge('code', 'Oda kodu 4 harf.');
    socket.emit('join', { code, name: name(), token: (code === savedCode ? token : undefined) });
  };
  document.getElementById('join').onclick = () => {
    const code = (urlCode || document.getElementById('code').value.trim()).toUpperCase(), nm = name();
    if (!nm) return nudge('name', 'Önce bir isim yaz.');
    if (code.length !== 4) return nudge('code', 'Oda kodu 4 harf.');
    chooseView(['3d', 'cards'], doJoin, { act: 'join', name: nm, code });
  };
  const ci = document.getElementById('code');
  if (ci) { ci.oninput = () => { ci.value = ci.value.toUpperCase().replace(/[^A-ZÇĞİÖŞÜ]/g, ''); }; ci.onkeydown = (e) => { if (e.key === 'Enter') doJoin(); }; }
  const other = document.getElementById('other');
  if (other) other.onclick = () => { urlCode = ''; history.replaceState(null, '', location.pathname); $app.innerHTML = ''; renderHome(); };
  document.getElementById('howto').onclick = () => openSheet(rulesHtml(), 'rules');
  document.getElementById('rolesBtn').onclick = () => { sfx('tap'); openRoleSlides(); };
  bindToggles();
}
// ---------- oynama biçimi: animasyonlu, kartlı ya da tek telefon ----------
const VIEWS = { '3d': ['🎬 Animasyonlu mod', 'Köyü 3B görürsün, karakterler yürür.', 'index.html'], cards: ['🃏 Kartlı mod', 'Animasyon yok, isim kartlarına dokunursun. Hafif ve hızlı.', 'kart.html'], local: ['📱 Tek telefon', 'Herkes aynı telefonda oynar, telefon elden ele geçer.', 'tek.html'] };
function doCreate(nm) { if (!store.get('kh_tut')) { store.set('kh_tut', '1'); return socket.emit('tutorial', { name: nm }); } // yarıda bırakılsa da bir daha kendiliğinden açılmaz
  socket.emit('create', { name: nm, token: undefined }); }
function chooseView(opts, then, auto) {
  const here = window.KH_CARDS ? 'cards' : '3d', last = store.get('kh_view') || here;
  openSheet(`<h3>Nasıl oynayacaksınız?</h3><div class="vchoice">${opts.map(k => `<button class="btn ${k === last ? 'primary' : 'ghost'}" data-view="${k}"><b>${VIEWS[k][0]}</b><small>${VIEWS[k][1]}</small></button>`).join('')}</div><button class="btn ghost" data-close>Kapat</button>`, 'view');
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
    const k = b.dataset.view; sfx('tap'); if (k !== 'local') store.set('kh_view', k);
    if (k === here) { closeSheet(true); return then(); }
    if (k !== 'local') store.set('kh_auto', JSON.stringify(auto)); // diğer sayfa açılınca aynı işlemi kendisi yapar
    location.href = VIEWS[k][2] + (k !== 'local' && urlCode ? '?oda=' + urlCode : '');
  });
}
function runAuto() { // başka görünümden yönlendirildiysek seçilen işlemi şimdi yap
  const raw = store.get('kh_auto'); if (!raw) return false; store.del('kh_auto');
  let a; try { a = JSON.parse(raw); } catch (e) { return false; }
  if (!a || !a.name) return false;
  if (a.act === 'create') doCreate(a.name);
  else if (a.act === 'join' && a.code) socket.emit('join', { code: a.code, name: a.name, token: (a.code === savedCode ? token : undefined) });
  else return false;
  return true;
}
function nudge(id, msg) {
  const e = document.getElementById(id); toast(msg);
  if (e) { e.classList.remove('nudge'); void e.offsetWidth; e.classList.add('nudge'); e.focus(); }
}
const muteLabel = () => store.get('kh_mute') === '1' ? '🔇 Ses kapalı' : '🔊 Ses açık';
const liteLabel = () => QUAL[quality] || QUAL.high;
function bindToggles() {
  const s = document.getElementById('snd');
  if (s) s.onclick = () => { const m = store.get('kh_mute') === '1'; store.set('kh_mute', m ? '0' : '1'); s.textContent = muteLabel(); if (m) sfx('pick'); };
  const l = document.getElementById('lite');
  if (l) l.onclick = () => {
    const order = ['high', 'mid', 'low'], prev = quality;
    quality = order[(order.indexOf(quality) + 1) % 3]; store.set('kh_q', quality); store.del('kh_lite');
    setQualityClass(); l.textContent = liteLabel();
    if (has3D) Scene3D.setQuality(quality);
    toast(quality === 'low' ? '⚡ Performans modu: gölge, yağmur ve parçacıklar azaltıldı, 30 kare' : quality === 'mid' ? '⚖️ Dengeli grafik' : '✨ Yüksek grafik');
    // kenar yumuşatma ancak sayfa yenilenince değişir
    if ((prev === 'low') !== (quality === 'low') && S === null) setTimeout(() => location.reload(), 700);
  };
}
function rulesHtml() {
  return `<h3>📖 Nasıl oynanır?</h3>
    <ol class="rules">
      <li><b>Toplanın.</b> Herkes aynı masada, kendi telefonuyla hana girer. Kurucu oyunu başlatır.</li>
      <li><b>Gece</b> kamera köye çıkar. Herkes telefonuna bakar ve rolünün gerektirdiğini yapar: bir eve dokun, onayla. Yapacak işi olmayan da “Uyu”ya basar ki kimse belli olmasın.</li>
      <li><b>Gündüz</b> herkes hana döner. Telefonları bırakın, yüz yüze tartışın.</li>
      <li><b>Oylama</b>da masadaki birine dokunup oy ver. En çok oyu alan meydanda asılır. Beraberlikte ek süre ve tekrar oylama olur.</li>
      <li>Köylüler tüm hainleri bulursa kazanır; hainler köylülere sayıca yetişirse onlar kazanır. Tarafsız rollerin kendi yolu var.</li>
    </ol>
    <p class="mute">Rol kartın masada önünde ters durur; görmek için ona dokun. 4-6 kişi: 1 kurt adam · 7-9: 2 · 10-12: 3.</p>
    <button class="btn ghost" data-close>Tamam</button>`;
}

// ---------- üst çubuk ----------
function topBar(title, sub) {
  const timer = S.timerEnd || S.paused;
  const R = 15, C = 2 * Math.PI * R;
  return `<header class="top">
    <button class="tb" id="copyCode" aria-label="Oda kodu">${esc(S.code)}</button>
    <div class="tt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div>
    ${timer ? `<div class="tm ${S.paused ? 'paused' : ''}" id="timer"><svg viewBox="0 0 36 36"><circle class="tr-bg" cx="18" cy="18" r="${R}"/><circle class="tr" id="tring" cx="18" cy="18" r="${R}" stroke-dasharray="${C.toFixed(1)}"/></svg><span id="ttext">${S.paused ? '⏸' : fmt(S.timerEnd - Date.now())}</span></div>` : ''}
    ${(S.you.seerResults || []).length ? `<button class="tb" id="notes" aria-label="Defter">📓<i>${S.you.seerResults.length}</i></button>` : ''}
    <button class="tb" id="menu" aria-label="Menü">☰</button>
  </header>`;
}
function hostRow() {
  if (!S.you.isHost || !['night', 'day', 'vote'].includes(S.phase)) return '';
  const t = S.timerEnd || S.paused;
  return `<div class="hostrow">👑 ${t ? `<button class="chip" id="pause">${S.paused ? '▶️ Devam' : '⏸️ Durdur'}</button><button class="chip" id="extend">➕30 sn</button>` : ''}<button class="chip" id="force">⏭️ Geç</button></div>`;
}
// uygulamada sunucunun kökü, tarayıcıda oyunun açık olduğu klasör
function homeUrl() { return window.KH_SERVER ? window.KH_SERVER + '/' : location.origin + location.pathname.replace(/[^/]*$/, ''); }
function inviteLink() { return (window.KH_SERVER ? homeUrl() : location.origin + location.pathname) + '?oda=' + S.code; }

// ---------- lobi ----------
function renderLobby() {
  const host = S.you.isHost, n = S.players.length, warn = roleWarning();
  const can = n >= S.minPlayers && !warn, need = Math.max(0, S.minPlayers - n);
  $app.innerHTML = topBar('Han salonu', `${n}/${S.maxPlayers} kişi masada`) + `
    <section class="plate">
      <small>Oda kodu</small>
      <div class="tiles">${Array.from(S.code).map(ch => `<span>${esc(ch)}</span>`).join('')}</div>
      <div class="row"><button class="chip" id="copy">🔗 Linki kopyala</button>${navigator.share ? '<button class="chip" id="share">📤 Paylaş</button>' : ''}<button class="chip" id="settings">${host ? '⚙️ Ayarlar' : '📋 Ayarlar'}</button></div>
    </section>
    <footer class="bottom">
      ${host ? `${warn ? `<div class="warn">⚠️ ${esc(warn)}</div>` : need ? `<div class="hint">${need} kişi daha lazım (en az ${S.minPlayers})</div>` : `<div class="hint">${settingsSummary()}</div>`}
        <div class="row" style="display:flex;gap:8px;margin-bottom:8px"><button class="btn ghost" id="addBot" style="flex:1">🤖 Bot ekle</button>${S.players.some(p => p.bot) ? '<button class="btn ghost" id="rmBots">🗑️ Botları çıkar</button>' : ''}</div>
        <button class="btn primary big ${can ? 'glow' : ''}" id="start" ${can ? '' : 'disabled'}>⚔️ Oyunu başlat</button>`
      : `<div class="hint">${settingsSummary()}</div><div class="waiting">Kurucunun başlatması bekleniyor<span class="dots"><i>.</i><i>.</i><i>.</i></span></div>`}
    </footer>`;
  bindCommon();
  on('copy', () => { try { navigator.clipboard.writeText(inviteLink()); } catch (e) {} toast('🔗 Davet linki kopyalandı'); });
  on('share', () => navigator.share({ title: 'Kanlı Han', text: `Kanlı Han odama gel! Kod: ${S.code}`, url: inviteLink() }).catch(() => {}));
  on('settings', () => openSheet(settingsHtml(), 'settings'));
  on('start', () => { sfx('tap'); socket.emit('start'); });
  on('addBot', () => { sfx('tap'); socket.emit('addBot'); });
  on('rmBots', () => { sfx('tap'); socket.emit('removeBots'); });
  on('applyRec', () => { sfx('tap'); socket.emit('settings', { roleMode: recMode(S.players.length) }); });
}
function settingsSummary() {
  const st = S.settings, lbl = (k) => (TIME_OPTS[k].find(o => o[0] === st[k]) || [0, st[k] + ' sn'])[1];
  return `☀️ ${lbl('dayTime')} · 🌙 ${lbl('nightTime')} · ${(MODES.find(m => m[0] === st.roleMode) || MODES[2])[1]}`;
}
function roleWarning() {
  const st = S.settings; if (st.roleMode !== 'custom') return '';
  const c = st.custom, n = S.players.length;
  const total = CUSTOM_ORDER.reduce((a, r) => a + (c[r] || 0), 0);
  const v = (c.vampir || 0) + (c.sinsi || 0);
  if (v < 1) return 'En az 1 kurt adam seçmelisin.';
  if (total > n) return `Seçtiğin roller (${total}) oyuncu sayısından (${n}) fazla.`;
  if (v * 2 >= n) return 'Kurt Adamlar çok fazla, oyun hemen biterdi.';
  if (((c.sarhos || 0) || (c.supheli || 0) || (c.sinsi || 0)) && !(c.kahin || 0)) return 'Sarhoş, Şüpheli ve Sinsi Vampir için Kâhin de seçilmeli.';
  return '';
}
function settingsHtml() {
  if (!S || S.phase !== 'lobby') return '<h3>Ayarlar</h3><p class="mute">Oyun başladı.</p><button class="btn ghost" data-close>Kapat</button>';
  const host = S.you.isHost, st = S.settings, n = S.players.length, custom = st.roleMode === 'custom', md = MODES.find(m => m[0] === st.roleMode) || MODES[2];
  const lbl = (k) => (TIME_OPTS[k].find(o => o[0] === st[k]) || [0, st[k] + ' sn'])[1];
  const times = Object.keys(TIME_LABELS).map(k => `<div class="set"><div class="set-h"><span>${TIME_LABELS[k][0]} ${TIME_LABELS[k][1]}</span>${host ? '' : `<b>${lbl(k) === '∞' ? 'Süresiz' : lbl(k)}</b>`}</div>
    ${host ? `<div class="chips">${TIME_OPTS[k].map(o => `<button class="chip ${o[0] === st[k] ? 'on' : ''}" data-set="${k}" data-v="${o[0]}">${o[1]}</button>`).join('')}</div>` : ''}</div>`).join('');
  const total = CUSTOM_ORDER.reduce((a, r) => a + (st.custom[r] || 0), 0);
  let roles;
  if (host) {
    roles = `<div class="seg">${MODES.map(m => `<button class="${st.roleMode === m[0] ? 'on' : ''}" data-mode="${m[0]}">${m[1]}</button>`).join('')}</div><div class="mute">${md[2]}</div>${recHtml()}`;
    if (custom) {
      roles += `<div class="rgrid">${CUSTOM_ORDER.map(r => {
        const c = st.custom[r] || 0, max = SINGLE_ROLES.includes(r) ? 1 : 4;
        return `<div class="rtile ${c ? 'on' : ''} ${VAMP_ROLES.includes(r) ? 'v' : ''}"><span class="re" data-info="${r}">${ROLES[r][0]}</span><span class="rn" data-info="${r}">${ROLES[r][1]}</span>
          <span class="step"><button data-rc="${r}:-1" ${c ? '' : 'disabled'} aria-label="azalt">−</button><b>${c}</b><button data-rc="${r}:1" ${c >= max ? 'disabled' : ''} aria-label="artır">+</button></span></div>`;
      }).join('')}</div><div class="mute">${n - total > 0 ? `Seçilmeyen ${n - total} kişiye rastgele özel rol verilir.` : 'Tüm roller seçildi.'}</div>`;
      const w = roleWarning(); if (w) roles += `<div class="warn">⚠️ ${esc(w)}</div>`;
    }
  } else if (!custom) roles = `<div class="mute"><b>${md[1]}</b> · ${md[2]}</div>`;
  else roles = `<div class="chips wrap">${CUSTOM_ORDER.filter(r => st.custom[r]).map(r => `<button class="chip ${VAMP_ROLES.includes(r) ? 'v' : ''}" data-info="${r}">${ROLES[r][0]} ${ROLES[r][1]}${st.custom[r] > 1 ? ' ×' + st.custom[r] : ''}</button>`).join('')}</div><div class="mute">Kalanlara rastgele özel rol verilir.</div>`;
  return `<h3>⚙️ Oyun ayarları</h3><h4>⏳ Süreler</h4>${times}<h4>🎭 Roller</h4>${roles}<button class="btn ghost" data-close>Tamam</button>`;
}
function bindSettings(w) {
  if (!S || !S.you.isHost || S.phase !== 'lobby') return;
  w.querySelectorAll('[data-set]').forEach(b => b.onclick = () => { sfx('tap'); socket.emit('settings', { [b.dataset.set]: +b.dataset.v }); });
  const ar = w.querySelector('#applyRec'); if (ar) ar.onclick = () => { sfx('tap'); socket.emit('settings', { roleMode: recMode(S.players.length) }); };
  w.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { sfx('tap'); socket.emit('settings', { roleMode: b.dataset.mode }); });
  w.querySelectorAll('[data-rc]').forEach(b => b.onclick = () => {
    const [role, d] = b.dataset.rc.split(':');
    const c = { ...S.settings.custom };
    c[role] = Math.max(0, Math.min(SINGLE_ROLES.includes(role) ? 1 : 4, (c[role] || 0) + parseInt(d, 10)));
    sfx('tap'); socket.emit('settings', { custom: c });
  });
}

// ---------- oyun ----------
function announceHtml() {
  const a = S.announce || []; if (!a.length) return '';
  if (!annOpen) return `<button class="ann-btn" id="annOpen">📜 Duyurular <i>${a.length}</i></button>`;
  return `<section class="scroll" id="annBox">${a.map((l, i) => `<div class="ann" style="--i:${i}">${voteLine(l)}</div>`).join('')}<small>kapatmak için dokun</small></section>`;
}
function renderGame() {
  const y = S.you; let title = '', sub = '', mid = '', bottom = '';
  const ph = S.phase;
  const listBtn = `<button class="btn ghost sq" id="list" aria-label="Liste">👥</button>`;
  const cardBtn = `<button class="btn ghost sq" id="roleBtn" aria-label="Rol kartı">🃏</button>`;

  if (ph === 'intro') {
    title = 'Han salonu'; sub = 'Rolünü öğren';
    const hintN = NIGHT_HINTS[y.role];
    mid = `<div class="intro-card">${roleCardBody()}${hintN ? `<p class="mute center">🌙 ${hintN}</p>` : ''}</div>`;
    bottom = `<div class="hint center">Rolünü gizli tut. Gece birazdan başlıyor…</div>`;
  } else if (ph === 'night') {
    title = `🌙 Gece ${S.round}`; sub = S.night && S.night.acting ? 'Hamleler sürüyor' : 'Köy uyuyor';
    const ni = nightInfo();
    if (y.alive && S.night && S.night.acting) { const R0 = ROLES[y.role] || ['🌙', '', '']; bottom = `<div class="act"><h2>${R0[0]} ${R0[1]} <span class="pill">🌙 Gece işleri sürüyor</span></h2><div class="hint">${esc(R0[2])}</div></div>`; }
    else if (!y.alive) bottom = `<div class="hint">👻 Hayalet olarak köyü izliyorsun.</div>`;
    else if (S.night.done) bottom = `<div class="sleepbox"><span class="zzz"><i>z</i><i>z</i><i>Z</i></span> Uyudun · ${S.night.doneCount}/${S.night.total} kişi hazır<div class="meter"><b style="width:${S.night.doneCount / S.night.total * 100}%"></b></div></div>`;
    else if (!ni.active) {
      const why = {
        bilge: 'Bilgelik haklarının hepsini kullandın.', muhtar: 'Muhtar gece dinlenir.', soytari: 'Soytarı gece bir şey yapmaz.',
        pehlivan: 'Pehlivan gece dinlenir. Zırhın ilk kurt adam saldırısını karşılar.', supheli: 'Şüpheli gece dinlenir.',
        kahin: 'Bakma haklarının hepsini kullandın.', bekci: 'Gözleme haklarının hepsini kullandın.', cadi: 'Zehrini zaten kullandın.',
        avukat: 'Savunma hakkını kullandın.', gardiyan: 'Hapse atma hakkını kullandın.', muhurcu: 'Mühürleme haklarının hepsini kullandın.',
        mezarci: 'Mezar bakma haklarının hepsini kullandın.', demirci: 'Zırh hakkını kullandın.', tellal: 'Haykırma hakkını kullandın.', yagci: 'Yağ dökme haklarının hepsini kullandın.',
        cellat: ni.cel && ni.cel.done ? 'Görevini tamamladın. Sessizce bekle.' : ni.cel && ni.cel.failed ? 'Görevin başarısız oldu; şimdi köyle birlikte kazanmaya bak.' : 'Hedefin kilitli. Onu astırmaya çalış!'
      }[ni.r] || 'Bu gece yapacak bir şeyin yok.';
      bottom = `<div class="act"><h2>🕯️ Gece sessiz...</h2><div class="hint">${why} Rolün belli olmasın diye herkes bir tuşa basar.</div>
        <div class="row">${cardBtn}<button class="btn primary big" id="sleep">😴 Uyu</button></div></div>`;
    } else {
      const r = ni.r, cel = ni.cel;
      const t = r === 'cellat' ? (cel && cel.stage === 1 ? '🪓 Hedefi değiştirecek misin?' : '🪓 Hedefin kim olsun?') : NIGHT_TITLES[r];
      const hint = r === 'cellat' ? (cel && cel.stage === 1 ? `Hedefin şu an ${esc(cel.target || '')}. Başka birini seçersen değişir; seçmeden uyursan kilitlenir.` : 'Seçtiğin kişiyi köyün astırması lazım.') : (NIGHT_HINTS[r] || '');
      const ready = r === 'bilge' ? picks.length === 2 : r === 'rahip' ? (selected && guess) : selected;
      const sel = r === 'bilge' ? picks.map(id => (S.players.find(p => p.id === id) || {}).name).filter(Boolean).map(esc).join(' & ') : esc((S.players.find(p => p.id === selected) || {}).name || '');
      const sleepBtn = ni.limited ? `<button class="btn ghost" id="sleep">😴 Bu gece kullanma</button>`
        : r === 'rahip' ? `<button class="btn ghost" id="sleep">😴 Tahmin etme</button>`
        : r === 'vebali' ? `<button class="btn ghost" id="sleep">😴 Kimseyi seçme</button>`
        : (r === 'cellat' && cel.stage === 1) ? `<button class="btn ghost" id="sleep">🔒 Hedefi kilitle</button>` : '';
      const empty = r === 'mezarci' && !S.players.some(p => !p.alive) ? ' Henüz ölen yok.' : '';
      const guessSel = r === 'rahip' ? `<div class="chips">${Object.keys(S.roleCounts || {}).filter(k => ROLES[k]).map(k =>
        `<button class="chip ${guess === k ? 'on' : ''}" data-guess="${k}">${ROLES[k][0]} ${ROLES[k][1]}</button>`).join('')}</div>` : '';
      bottom = `<div class="act ${ni.vamp ? 'v' : ''}"><h2>${t}${ni.limited ? ` <span class="pill">✋ ${S.night.uses}</span>` : ''}</h2>
        <div class="hint">${S.round === 1 ? hint + empty + ' ' : ''}<b>${window.KH_CARDS ? 'Bir isme dokun.' : (r === 'mezarci' ? 'Bir mezara' : 'Bir eve') + ' dokun.'}</b></div>${guessSel}
        <div class="row">${cardBtn}${listBtn}<button class="btn primary big ${ready ? 'glow' : ''} ${ni.vamp ? 'blood' : ''}" id="confirmNight" ${ready ? '' : 'disabled'}>${ready ? '✔️ ' + sel + (r === 'rahip' ? ' = ' + ROLES[guess][1] : '') : r === 'bilge' ? `İki ev seç (${picks.length}/2)` : r === 'rahip' ? 'Ev ve rol seç' : r === 'mezarci' ? 'Bir mezara dokun' : (window.KH_CARDS ? 'Birini seç' : 'Bir eve dokun')}</button></div>
        ${sleepBtn}</div>`;
    }
  } else if (ph === 'day') {
    title = S.tieIds ? '⚖️ Beraberlik' : `☀️ Gün ${S.round}`; sub = S.tieIds ? 'Ek tartışma' : 'Tartışma';
    mid = announceHtml() + `<div class="subtitle">“${esc(S.prompt)}”</div>`;
    const need = Math.floor(S.players.filter(p => p.alive).length / 2) + 1;
    bottom = `<div class="hint center">💬 Şüphelendiğin kişiyi söyle, ikna etmeye çalış.</div>` +
      (y.alive ? `<div class="row">${cardBtn}<button class="btn primary big" id="skipDay" ${S.iSkipped ? 'disabled' : ''}><span class="fill" style="width:${Math.min(100, S.skipCount / need * 100)}%"></span><span class="lbl">${S.iSkipped ? '✅ Oylamaya geçmek istedin' : '🗳️ Oylamaya geçelim'} · ${S.skipCount}/${need}</span></button></div>` : `<div class="row">${cardBtn}<div class="hint center grow">👻 Ölüler konuşmaz...</div></div>`);
  } else if (ph === 'vote') {
    title = S.tieIds ? '⚖️ Tekrar oylama' : '🗳️ Oylama'; sub = `${S.voted}/${S.totalVoters} oy verildi`;
    if (!y.alive) bottom = `<div class="hint center">👻 Ölüler oy veremez. (${S.voted}/${S.totalVoters})</div>`;
    else {
      const tgt = selected === 'skip' ? 'Kimse' : (S.players.find(p => p.id === selected) || {}).name;
      bottom = `<div class="act"><h2>⚖️ Kim asılsın? <span class="pill">${S.voted}/${S.totalVoters}</span></h2>
        <div class="hint">${S.tieIds ? 'Sadece berabere kalanlar seçilebilir. Yine beraberlikte kimse asılmaz. ' : ''}Masadaki birine dokun.${S.myVote ? ' Oyun kaydedildi, değiştirebilirsin.' : ''}</div>
        <div class="row">${listBtn}<button class="btn ghost ${selected === 'skip' ? 'on' : ''}" id="skipVote">🤷 Kimse</button>
        <button class="btn primary big ${selected ? 'glow' : ''}" id="castVote" ${selected ? '' : 'disabled'}>${selected ? (S.myVote ? '🔁 ' : '🗳️ ') + esc(tgt) : 'Birini seç'}</button></div></div>`;
    }
  } else if (ph === 'over') {
    const w = WIN[S.winner] || ['🏁', 'OYUN BİTTİ', ''];
    title = 'Oyun bitti'; sub = w[1].toLocaleLowerCase('tr');
    mid = `<section class="winner w-${esc(S.winner)}"><div class="w-ic">${w[0]}</div><h1>${w[1]}</h1><p>${w[2]}</p></section>` + announceHtml();
    bottom = `<div class="row"><button class="btn ghost" id="replay">🎬 Tekrar</button><button class="btn ghost" id="summary">📜 Özet</button>${myWin() ? '<button class="btn primary" id="shareCard">😈 Rakipleri kudurt</button>' : ''}${y.isHost ? `<button class="btn primary big glow" id="again">🔁 Aynı arkadaşlarla yeni tur</button>` : ''}</div>
      ${y.isHost ? '' : `<div class="waiting">Kurucunun yeni oyun başlatması bekleniyor<span class="dots"><i>.</i><i>.</i><i>.</i></span></div>`}`;
  }
  if (window.KH_CARDS && ph !== 'intro') mid += cardsHtml();
  $app.innerHTML = topBar(title, sub) + `<div class="mid">${mid}</div><footer class="bottom">${bottom}</footer>`;
  bindCommon(); bindGame();
  document.querySelectorAll('[data-card]').forEach(b => b.onclick = () => pick(b.dataset.card));
}

// ---------- kartlı mod: 3D yerine isim kartları ----------
function cardsHtml() {
  return `<div class="kgrid">${sceneModel().players.map(p => `<button class="tok kcard ${p.sel ? 'sel' : ''} ${p.alive ? '' : 'dead'} ${p.pickable ? 'can' : ''}" ${p.pickable ? `data-card="${esc(p.id)}"` : 'disabled'}><span class="av" style="--h:${hue(p.name)}">${initial(p.name)}</span><span class="nm">${p.badge}${esc(p.name)}</span>${p.tag ? `<small>${esc(p.tag)}</small>` : ''}</button>`).join('')}</div>`;
}

// ---------- olaylar ----------
function on(id, fn) { const e = document.getElementById(id); if (e) e.onclick = fn; }
function bindCommon() {
  on('menu', openMenu);
  on('notes', () => openSheet(`<h3>📓 Defterin <small>(sadece sen görürsün)</small></h3>${S.you.seerResults.map(x => `<div class="note"><span>Gece ${x.round}</span>${esc(x.text)}</div>`).join('')}<button class="btn ghost" data-close>Kapat</button>`, 'notes'));
  on('copyCode', () => { try { navigator.clipboard.writeText(inviteLink()); } catch (e) {} toast(`🔗 Oda ${S.code} linki kopyalandı`); });
  on('force', () => ask('Bu aşama herkes için hemen bitirilsin mi?', '⏭️ Evet, geç', () => socket.emit('force')));
  on('pause', () => { sfx('tap'); socket.emit('pause'); });
  on('extend', () => { sfx('tap'); socket.emit('extend'); });
}
function bindGame() {
  on('roleBtn', toggleRole);
  on('list', () => openSheet(listHtml(), 'list'));
  on('skipDay', () => { sfx('tap'); socket.emit('skipDay'); });
  on('sleep', () => { sfx('tap'); socket.emit('night', {}); });
  on('confirmNight', () => {
    const r = S.you.role; sfx('pick');
    let targets = null;
    if (r === 'bilge') { if (picks.length === 2) { socket.emit('night', { targets: picks }); targets = picks.slice(); } }
    else if (r === 'rahip') { if (selected && guess) { socket.emit('night', { target: selected, guess }); targets = [selected]; } }
    else if (selected) { socket.emit('night', { target: selected }); targets = [selected]; }
    if (targets) nightActs.set(S.you.id, { id: S.you.id, targets, role: r, follow: true });
    toast(window.KH_CARDS ? '🌙 Hamlen kaydedildi.' : '🌙 Hamlen kaydedildi. Gece biterken köyde göreceksin.');
  });
  on('skipVote', () => { selected = selected === 'skip' ? null : 'skip'; sfx('pick'); render(); });
  on('castVote', () => { if (!selected) return; sfx('vote'); socket.emit('vote', { target: selected }); toast(selected === 'skip' ? '🤷 Çekimser oy verdin' : '🗳️ Oyun kaydedildi'); });
  on('again', () => socket.emit('again'));
  on('shareCard', () => shareCard());
  on('summary', () => openSheet(summaryHtml(), 'summary'));
  on('replay', () => openSheet(replayHtml(), 'replay'));
  on('annOpen', () => { annOpen = true; renderUI(); });
  on('annBox', () => { annOpen = false; renderUI(); });
  document.querySelectorAll('[data-guess]').forEach(b => b.onclick = () => { guess = b.dataset.guess; sfx('tap'); renderUI(); });
}
// 3D'de dokunması zor olanlar için liste
function listHtml() {
  if (!S) return '';
  const m = sceneModel(), list = m.players.filter(p => p.pickable);
  return `<h3>👥 ${S.phase === 'vote' ? 'Kime oy vereceksin?' : 'Kimi seçiyorsun?'}</h3>
    ${list.length ? `<div class="grid">${list.map(p => `<button class="tok ${p.sel ? 'sel' : ''}" data-lpick="${esc(p.id)}"><span class="av" style="--h:${hue(p.name)}">${initial(p.name)}</span><span class="nm">${esc(p.name)}</span>${p.tag ? `<span class="tg">${esc(p.tag)}</span>` : ''}</button>`).join('')}</div>` : '<p class="mute">Seçilebilecek kimse yok.</p>'}
    <button class="btn ghost" data-close>Tamam</button>`;
}
function summaryHtml() {
  const ex = S.extraWinners || [];
  return `<h3>🃏 Roller</h3><div class="grid">${S.players.map(p => { const r = ROLES[p.role] || ['❔', '?']; return `<div class="tok ${VAMP_ROLES.includes(p.role) ? 'v' : ''} ${p.alive ? '' : 'dead'}"><span class="av" style="--h:${hue(p.name)}">${r[0]}</span><span class="nm">${esc(p.name)}</span><span class="tg">${r[1]}${p.alive ? '' : ' · 💀'}</span></div>`; }).join('')}</div>
    ${ex.length ? `<h4>🎖️ Gizli bireysel zaferler</h4>${ex.map(x => `<div class="note">${ROLES[x.role] ? ROLES[x.role][0] + ' ' : ''}<b>${esc(x.name)}</b> (${ROLES[x.role] ? ROLES[x.role][1] : ''}): ${esc(x.why)}</div>`).join('')}` : ''}
    <h4>📜 Oyun özeti</h4>${(S.history || []).map(h => `<div class="note" data-notr>${esc(histText(h))}</div>`).join('')}
    <button class="btn ghost" data-close>Kapat</button>`;
}

// ---------- alt sayfa ----------
let sheetKind = '';
function openSheet(html, kind) {
  closeSheet(true); sheetKind = kind || '';
  const w = document.createElement('div'); w.className = 'sheet-wrap'; w.id = 'sheet';
  w.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div><div class="sheet-c">${html}</div></div>`;
  w.onclick = (e) => {
    if (e.target === w || e.target.closest('[data-close]')) { if (sheetKind === 'role') { hideRole(); render(); } return closeSheet(); }
    const lp = e.target.closest('[data-lpick]'); if (lp) { pick(lp.dataset.lpick); return; }
    const inf = e.target.closest('[data-info]');
    if (inf && ROLES[inf.dataset.info]) { const r = ROLES[inf.dataset.info]; toast(`${r[0]} ${r[1]}: ${r[2]}`.slice(0, 140)); }
  };
  document.body.appendChild(w); requestAnimationFrame(() => w.classList.add('on'));
  if (kind === 'settings') bindSettings(w);
  return w;
}
function refreshSheet() {
  const w = document.getElementById('sheet'); if (!w || !S) return;
  const c = w.querySelector('.sheet-c'), y = c.scrollTop;
  if (sheetKind === 'settings') { c.innerHTML = settingsHtml(); bindSettings(w); }
  else if (sheetKind === 'list') c.innerHTML = listHtml();
  else if (sheetKind === 'role' && S.phase === 'night') c.innerHTML = roleSheet();
  else return;
  c.scrollTop = y;
}
function closeSheet(now) {
  const w = document.getElementById('sheet'); sheetKind = ''; if (!w) return;
  w.id = ''; if (now) return w.remove();
  w.classList.remove('on'); setTimeout(() => w.remove(), 260);
}
function ask(text, ok, fn) {
  const w = openSheet(`<h3>${esc(text)}</h3><div class="row"><button class="btn ghost grow" data-close>Vazgeç</button><button class="btn primary grow" id="askOk">${ok}</button></div>`, 'ask');
  w.querySelector('#askOk').onclick = () => { closeSheet(); fn(); };
}
function hostMenuHtml() {
  if (!S.you.isHost || !['night', 'day', 'vote'].includes(S.phase)) return '';
  const t = S.timerEnd || S.paused;
  return `${t ? `<button class="mi" id="mPause">${S.paused ? '▶️ Devam' : '⏸️ Durdur'}</button><button class="mi" id="mExtend">➕30 sn</button>` : ''}<button class="mi" id="mForce">⏭️ Geç</button>`;
}
function openMenu() {
  const inGame = S && S.phase !== 'lobby';
  const w = openSheet(`<h3>☰ Menü</h3>
    <div class="menu">
      ${hostMenuHtml()}
      <button class="mi" id="mCopy">🔗 Davet linkini kopyala <small>${esc(S.code)}</small></button>
      ${inGame && S.roleCounts ? '<button class="mi" id="mGame">🎭 Bu oyundaki roller</button>' : ''}
      <button class="mi" id="snd">${muteLabel()}</button>
      <button class="mi" id="lite">${liteLabel()}</button>
      <button class="mi" id="mLook">🎭 Karakterim</button>
      <button class="mi" id="mStats">📊 İstatistiklerim</button>
      <button class="mi" id="mRules">📖 Nasıl oynanır?</button>
      <button class="mi" id="mRoles">📚 Tüm roller</button>
      <button class="mi danger" id="mLeave">🚪 Odadan çık</button>
    </div>`, 'menu');
  bindToggles();
  const hb = (id, fn) => { const e = w.querySelector('#' + id); if (e) e.onclick = () => { closeSheet(); fn(); }; };
  hb('mPause', () => { sfx('tap'); socket.emit('pause'); }); hb('mExtend', () => { sfx('tap'); socket.emit('extend'); });
  hb('mForce', () => ask('Bu aşama herkes için hemen bitirilsin mi?', '⏭️ Evet, geç', () => socket.emit('force')));
  w.querySelector('#mCopy').onclick = () => { try { navigator.clipboard.writeText(inviteLink()); } catch (e) {} toast('🔗 Davet linki kopyalandı'); };
  w.querySelector('#mRules').onclick = () => openSheet(rulesHtml(), 'rules');
  w.querySelector('#mLook').onclick = () => openSheet(lookHtml(), 'look');
  w.querySelector('#mStats').onclick = () => openSheet(statsHtml(), 'stats');
  const roleList = (keys, counts) => `<div class="rolelist">${keys.map(k => `<div class="rli ${VAMP_ROLES.includes(k) ? 'v' : ''}"><span class="re">${ROLES[k][0]}</span><div><b>${ROLES[k][1]}${counts && counts[k] > 1 ? ' ×' + counts[k] : ''}</b><p>${ROLES[k][2]}</p></div></div>`).join('')}</div>`;
  w.querySelector('#mRoles').onclick = () => { const ks = OPEN; openSheet(`<h3>📚 Rol rehberi</h3>${['vampir', 'soytari', 'koylu'].map(t => `<h4>${teamName(t)}</h4>${roleList(ks.filter(k => teamName(k) === teamName(t)))}`).join('')}<button class="btn ghost" data-close>Kapat</button>`, 'roles'); };
  const g = w.querySelector('#mGame');
  if (g) g.onclick = () => openSheet(`<h3>🎭 Bu oyundaki roller</h3>${roleList(Object.keys(S.roleCounts).filter(k => ROLES[k]), S.roleCounts)}<p class="mute">Roller her oyun rastgele seçilir.</p><button class="btn ghost" data-close>Kapat</button>`, 'roles');
  w.querySelector('#mLeave').onclick = () => {
    if (inGame) ask('Oyundan çıkarsan geri dönemezsin (bağlantısız sayılırsın). Çıkılsın mı?', '🚪 Çık', () => socket.emit('leave'));
    else { closeSheet(); socket.emit('leave'); }
  };
}

// ---------- zamanlayıcı ----------
setInterval(() => {
  if (!S) return;
  const t = document.getElementById('ttext'), ring = document.getElementById('tring'), box = document.getElementById('timer');
  if (!t || !ring) return;
  const C = 2 * Math.PI * 15;
  let left, frac;
  if (S.paused) { left = S.timerRemaining || 0; frac = timerTotal ? left / timerTotal : 1; }
  else if (S.timerEnd) { left = S.timerEnd - Date.now(); frac = timerTotal ? left / timerTotal : 1; t.textContent = fmt(left); }
  else return;
  frac = Math.max(0, Math.min(1, frac));
  ring.style.strokeDashoffset = (C * (1 - frac)).toFixed(1);
  const low = !S.paused && left <= 10000; box.classList.toggle('low', low);
  const sec = Math.ceil(left / 1000);
  if (low && sec !== lastTick && sec > 0 && sec <= 5) { lastTick = sec; sfx('tick'); }
}, 250);

render();
window.khCard = shareCard;
