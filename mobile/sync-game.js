// Oyun ekranlarını uygulamanın içine kopyalar; sunucu adresini ekler.
const fs = require('fs'), path = require('path');
const SERVER = 'https://msahinweb.store';
const src = path.join(__dirname, '..', 'wwwroot', 'oyunlar', 'kanli-han-v3');
const dst = path.join(__dirname, 'www');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
const f = path.join(dst, 'index.html');
let h = fs.readFileSync(f, 'utf8');
h = h.replace('<script src="i18n.js">', `<script>window.KH_SERVER='${SERVER}'</script>\n<script src="i18n.js">`);
fs.writeFileSync(f, h);
console.log('www hazır');
