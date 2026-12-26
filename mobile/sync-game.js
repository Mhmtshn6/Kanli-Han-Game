// Oyun ekranlarını uygulamanın içine kopyalar; sunucu adresini ekler.
const fs = require('fs'), path = require('path');
const SERVER = process.env.KH_SERVER || 'https://kanlihan.msahinweb.store'; // KH_SERVER: yalnızca yerel deneme için
const APPVER = fs.readFileSync(path.join(__dirname, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj'), 'utf8').match(/MARKETING_VERSION = ([\d.]+);/)[1];
const src = path.join(__dirname, '..', 'wwwroot', 'oyunlar', 'kanli-han-v3');
const dst = path.join(__dirname, 'www');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
// sunucuya bağlanan her sayfa (animasyonlu, kartlı, tek telefon) adresi almalı
for (const page of ['index.html', 'kart.html', 'tek.html']) {
  const f = path.join(dst, page);
  let h = fs.readFileSync(f, 'utf8');
  h = h.replace(/<script src="i18n\.js[^"]*">/, (m) => `<script>window.KH_SERVER='${SERVER}';window.KH_APPVER='${APPVER}'</script>\n${m}`);
  if (!h.includes('window.KH_SERVER')) throw new Error('KH_SERVER eklenemedi: ' + page);
  fs.writeFileSync(f, h);
}
console.log('www hazır');
