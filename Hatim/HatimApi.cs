using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace MehmetSahinStore.Hatim;

// Kuşluk uygulamasının "Hatim halkası": arkadaşlar 30 cüzü ya da 114 sureyi paylaşıp ortak hatim yapar.
//
// Hesap yok: her cihaz rastgele gizli bir kimlik (kisiId) üretir; adı kullanıcının
// yazdığı takma addır. Başkalarının kisiId'leri hiçbir yanıtta gönderilmez; herkese
// yalnızca sıra numarası (no) ve adı görünür. Böylece kimse başkasının adına işlem yapamaz.
//
// Veri: her halka App_Data/hatim/<KOD>.json dosyasıdır (IIS App_Data'yı dışarıya sunmaz).
// Sunucuda bu klasöre yazma izni gerekir (Plesk: Dosya izinleri / uygulama havuzu kullanıcısı).

public sealed class Kisi
{
    public string Id { get; set; } = "";   // gizli, yalnızca cihazda ve sunucuda
    public int No { get; set; }
    public string Ad { get; set; } = "";
    public bool Ayrildi { get; set; }      // halkadan ayrıldı; bitirdiği cüzlerde adı görünmeye devam eder
}

public sealed class Cuz
{
    public int No { get; set; }
    public int? KisiNo { get; set; }
    public string Durum { get; set; } = "bos"; // bos | okunuyor | bitti
    public DateTime? Guncelleme { get; set; }
    public bool Atandi { get; set; }        // halkayı açan kişi bu parçayı birine verdi
}

public sealed class Halka
{
    public string Kod { get; set; } = "";
    public string Ad { get; set; } = "";
    public string OlusturanId { get; set; } = "";
    /// Halkada paylaşılan parça: "cuz" (30) ya da "sure" (114). Eski halkalarda boş → cüz.
    public string Tur { get; set; } = "cuz";
    public DateTime Olusturma { get; set; }
    public DateTime SonGuncelleme { get; set; }
    public int TamamlananHatim { get; set; }
    public List<Kisi> Kisiler { get; set; } = new();
    public List<Cuz> Cuzler { get; set; } = new();
}

public record OlusturIstek(string? Ad, string? KisiId, string? KisiAd, string? Tur);
public record KatilIstek(string? KisiId, string? KisiAd);
/// islem: al | birak | bitir | geriAl | ata (yalnızca halkayı açan; hedefNo kime) | atamaKaldir
public record IslemIstek(string? KisiId, string? Islem, int? HedefNo);

public sealed class HatimDepo
{
    readonly string _klasor;
    readonly SemaphoreSlim _kilit = new(1, 1);
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = false };
    // Karışan harfler yok (0/O, 1/I/L)
    const string Alfabe = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    public const int AzamiHalka = 20000;

    public HatimDepo(IWebHostEnvironment env)
    {
        _klasor = Path.Combine(env.ContentRootPath, "App_Data", "hatim");
        // Yazma izni yoksa burada çökmesin; halka açarken hata döner, okuma çalışır.
        try { Directory.CreateDirectory(_klasor); } catch { }
    }

    string Yol(string kod) => Path.Combine(_klasor, kod + ".json");

    public static bool KodGecerli(string kod) => Regex.IsMatch(kod, "^[A-Z2-9]{6}$");
    public static bool KimlikGecerli(string? id) => id is not null && Regex.IsMatch(id, "^[A-Za-z0-9_-]{16,64}$");

    public async Task<Halka?> Oku(string kod)
    {
        if (!KodGecerli(kod) || !File.Exists(Yol(kod))) return null;
        await using var f = File.OpenRead(Yol(kod));
        return await JsonSerializer.DeserializeAsync<Halka>(f, Json);
    }

    async Task Yaz(Halka h)
    {
        h.SonGuncelleme = DateTime.UtcNow;
        var gecici = Yol(h.Kod) + ".tmp";
        await File.WriteAllTextAsync(gecici, JsonSerializer.Serialize(h, Json));
        File.Move(gecici, Yol(h.Kod), overwrite: true);
    }

    public static int ParcaSayisi(string tur) => tur == "sure" ? 114 : 30;

    public async Task<Halka?> Olustur(string ad, Kisi kisi, string tur)
    {
        await _kilit.WaitAsync();
        try
        {
            if (Directory.EnumerateFiles(_klasor, "*.json").Take(AzamiHalka + 1).Count() > AzamiHalka) return null;
            string kod;
            do kod = new string(Enumerable.Range(0, 6).Select(_ => Alfabe[RandomNumberGenerator.GetInt32(Alfabe.Length)]).ToArray());
            while (File.Exists(Yol(kod)));
            kisi.No = 1;
            var h = new Halka
            {
                Kod = kod,
                Ad = ad,
                OlusturanId = kisi.Id,
                Olusturma = DateTime.UtcNow,
                Kisiler = { kisi },
                Tur = tur,
                Cuzler = Enumerable.Range(1, ParcaSayisi(tur)).Select(n => new Cuz { No = n }).ToList(),
            };
            await Yaz(h);
            return h;
        }
        finally { _kilit.Release(); }
    }

    /// Oku-değiştir-yaz (tek kilit: küçük ölçek için yeterli ve güvenli).
    public async Task<(Halka? halka, string? hata)> Degistir(string kod, Func<Halka, string?> islem)
    {
        await _kilit.WaitAsync();
        try
        {
            var h = await Oku(kod);
            if (h is null) return (null, "Halka bulunamadı.");
            var hata = islem(h);
            if (hata is not null) return (h, hata);
            await Yaz(h);
            return (h, null);
        }
        finally { _kilit.Release(); }
    }
}

public static class HatimApi
{
    /// Boşlukları sadeleştirir, kontrol karakterlerini atar, uzunluğu sınırlar.
    static string Temizle(string? s, int azami)
    {
        var t = Regex.Replace(Regex.Replace(s ?? "", @"\p{C}", ""), @"\s+", " ").Trim();
        return t.Length > azami ? t[..azami] : t;
    }

    /// İstemciye giden görünüm: gizli kimlikler yok; "benimNo" ve "yonetici" isteyen kişiye göre.
    static object Gorunum(Halka h, string? kisiId)
    {
        var ben = h.Kisiler.FirstOrDefault(k => k.Id == kisiId && !k.Ayrildi);
        return new
        {
            h.Kod,
            h.Ad,
            Tur = string.IsNullOrEmpty(h.Tur) ? "cuz" : h.Tur,
            h.TamamlananHatim,
            h.SonGuncelleme,
            BenimNo = ben?.No,
            Yonetici = ben is not null && ben.Id == h.OlusturanId,
            Kisiler = h.Kisiler.Select(k => new { k.No, k.Ad, k.Ayrildi }),
            Cuzler = h.Cuzler.Select(c => new { c.No, c.KisiNo, c.Durum, c.Guncelleme, c.Atandi }),
        };
    }

    static string Html(string s) => System.Net.WebUtility.HtmlEncode(s);

    /// WhatsApp'ta paylaşılan davet sayfası: önizleme (başlık/açıklama), uygulamada aç, tarayıcıdan katıl.
    static string DavetSayfasi(Halka? h, string kod)
    {
        var biten = h?.Cuzler.Count(c => c.Durum == "bitti") ?? 0;
        var toplam = h?.Cuzler.Count ?? 30;
        var birim = h?.Tur == "sure" ? "sure" : "cüz";
        var bos = h?.Cuzler.Count(c => c.Durum == "bos") ?? 0;
        var kisi = h?.Kisiler.Count(k => !k.Ayrildi) ?? 0;
        var baslik = h is null ? "Hatim halkası bulunamadı" : $"{h.Ad} · Hatim halkası";
        var aciklama = h is null ? "Bu bağlantıdaki halka artık yok."
            : $"{kisi} kişi okuyor · {biten}/{toplam} {birim} bitti · {bos} {birim} boşta. Bir {birim} al, hatmi birlikte tamamlayalım.";
        var uygulama = $"kusluk://hatim/{kod}";
        var web = $"/oyunlar/kusluk/?hatim={kod}";
        var android = $"intent://hatim/{kod}#Intent;scheme=kusluk;package=com.mehmetsahin.kusluk;S.browser_fallback_url={Uri.EscapeDataString("https://msahinweb.store" + web)};end";
        var kodHtml = h is null ? "" : $"<div class='kod'>{kod}</div>";
        var dugmeler = h is null ? "" :
            $"<a class='b b1' id='ac' href='{uygulama}'>Kuşluk'ta aç</a><a class='b b2' href='{web}'>Uygulamam yok, tarayıcıdan katıl</a>";
        return $$$"""
<!doctype html>
<html lang="tr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{{{Html(baslik)}}}</title>
<meta name="description" content="{{{Html(aciklama)}}}">
<meta property="og:title" content="{{{Html(baslik)}}}">
<meta property="og:description" content="{{{Html(aciklama)}}}">
<meta property="og:image" content="https://msahinweb.store/oyunlar/kusluk/icons/Icon-512.png">
<meta property="og:type" content="website">
<meta name="robots" content="noindex">
<style>
:root{color-scheme:light dark;--a:#B8862F;--z:#FBF7EF;--k:#fff;--m:#1F2A2E;--i:#6B7478}
@media(prefers-color-scheme:dark){:root{--z:#10181B;--k:#18232A;--m:#EEE8DC;--i:#9AA3A6;--a:#D9A94E}}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--z);color:var(--m);display:flex;min-height:100vh;align-items:center;justify-content:center}
main{max-width:420px;width:100%;padding:28px 22px;box-sizing:border-box;text-align:center}
img{width:84px;height:84px;border-radius:22px}
h1{font-size:26px;margin:18px 0 6px}
p{color:var(--i);line-height:1.5;margin:0 0 22px}
.kod{display:inline-block;background:var(--k);border:1px solid color-mix(in srgb,var(--a) 40%,transparent);color:var(--a);font-weight:800;letter-spacing:3px;padding:8px 16px;border-radius:12px;margin-bottom:24px}
a.b{display:block;padding:16px;border-radius:16px;text-decoration:none;font-weight:700;margin:10px 0}
.b1{background:var(--a);color:#fff}.b2{background:var(--k);color:var(--m);border:1px solid color-mix(in srgb,var(--m) 15%,transparent)}
small{color:var(--i);display:block;margin-top:18px;line-height:1.5}
</style></head><body><main>
<img src="/oyunlar/kusluk/icons/Icon-192.png" alt="">
<h1>{{{Html(baslik)}}}</h1>
<p>{{{Html(aciklama)}}}</p>
{{{kodHtml}}}
{{{dugmeler}}}
<small>Kuşluk: namaz vakitleri, Kur'an ve hatim halkası.<br>Uygulamayı yüklediysen "Kuşluk'ta aç"a dokun; yoksa tarayıcıdan da katılabilirsin.</small>
</main>
<script>
if(/Android/i.test(navigator.userAgent)){var a=document.getElementById('ac');if(a)a.href={{{System.Text.Json.JsonSerializer.Serialize(android)}}};}
</script>
</body></html>
""";
    }

    public static void MapHatim(this WebApplication app)
    {
        app.MapGet("/hatim/{kod}", async (string kod, HatimDepo depo) =>
        {
            kod = kod.ToUpperInvariant();
            var h = HatimDepo.KodGecerli(kod) ? await depo.Oku(kod) : null;
            return Results.Content(DavetSayfasi(h, kod), "text/html; charset=utf-8", statusCode: h is null ? 404 : 200);
        });

        var g = app.MapGroup("/api/hatim");

        g.MapPost("/", async (OlusturIstek r, HatimDepo depo) =>
        {
            var ad = Temizle(r.Ad, 40);
            var kisiAd = Temizle(r.KisiAd, 30);
            if (ad.Length < 2 || kisiAd.Length < 1 || !HatimDepo.KimlikGecerli(r.KisiId))
                return Results.BadRequest(new { hata = "Halka adı ve adın gerekli." });
            var tur = r.Tur == "sure" ? "sure" : "cuz";
            var h = await depo.Olustur(ad, new Kisi { Id = r.KisiId!, Ad = kisiAd }, tur);
            return h is null
                ? Results.Problem("Şu an yeni halka açılamıyor.", statusCode: 503)
                : Results.Ok(Gorunum(h, r.KisiId));
        });

        // Gizli kimlik tercihen "X-Kisi" başlığıyla gelir (adres satırındaki değerler günlüklere yazılır);
        // eski uygulama sürümleri için ?kisiId= de kabul edilir.
        g.MapGet("/{kod}", async (string kod, string? kisiId, HttpRequest istek, HatimDepo depo) =>
        {
            var kimlik = istek.Headers["X-Kisi"].FirstOrDefault() ?? kisiId;
            var h = await depo.Oku(kod.ToUpperInvariant());
            return h is null ? Results.NotFound(new { hata = "Bu kodla bir halka yok." }) : Results.Ok(Gorunum(h, kimlik));
        });

        g.MapPost("/{kod}/katil", async (string kod, KatilIstek r, HatimDepo depo) =>
        {
            var ad = Temizle(r.KisiAd, 30);
            if (ad.Length < 1 || !HatimDepo.KimlikGecerli(r.KisiId))
                return Results.BadRequest(new { hata = "Adın gerekli." });
            var (h, hata) = await depo.Degistir(kod.ToUpperInvariant(), h =>
            {
                var ben = h.Kisiler.FirstOrDefault(k => k.Id == r.KisiId);
                if (ben is not null) { ben.Ad = ad; ben.Ayrildi = false; return null; } // zaten üye ya da geri dönüyor
                if (h.Kisiler.Count(k => !k.Ayrildi) >= 100) return "Halka dolu (100 kişi).";
                h.Kisiler.Add(new Kisi { Id = r.KisiId!, Ad = ad, No = h.Kisiler.Max(k => k.No) + 1 });
                return null;
            });
            return h is null ? Results.NotFound(new { hata })
                : hata is not null ? Results.BadRequest(new { hata }) : Results.Ok(Gorunum(h, r.KisiId));
        });

        g.MapPost("/{kod}/cuz/{no:int}", async (string kod, int no, IslemIstek r, HatimDepo depo) =>
        {
            var (h, hata) = await depo.Degistir(kod.ToUpperInvariant(), h =>
            {
                var ben = h.Kisiler.FirstOrDefault(k => k.Id == r.KisiId && !k.Ayrildi);
                if (ben is null) return "Önce halkaya katılmalısın.";
                var c = h.Cuzler.FirstOrDefault(x => x.No == no);
                if (c is null) return "Böyle bir parça yok.";
                var benim = c.KisiNo == ben.No;
                var yonetici = h.OlusturanId == ben.Id;
                switch (r.Islem)
                {
                    // Halkayı açan kişi boş ya da okunan bir parçayı halkadaki birine verir.
                    case "ata" when yonetici && c.Durum != "bitti":
                        var hedef = h.Kisiler.FirstOrDefault(k => k.No == r.HedefNo && !k.Ayrildi);
                        if (hedef is null) return "Bu kişi halkada değil.";
                        c.KisiNo = hedef.No; c.Durum = "okunuyor"; c.Atandi = hedef.No != ben.No; break;
                    case "atamaKaldir" when yonetici && c.Durum == "okunuyor":
                        c.KisiNo = null; c.Durum = "bos"; c.Atandi = false; break;
                    case "al" when c.Durum == "bos":
                        c.KisiNo = ben.No; c.Durum = "okunuyor"; c.Atandi = false; break;
                    case "birak" when benim && c.Durum == "okunuyor":
                        c.KisiNo = null; c.Durum = "bos"; c.Atandi = false; break;
                    case "bitir" when c.Durum == "bos" || (benim && c.Durum == "okunuyor"):
                        c.KisiNo = ben.No; c.Durum = "bitti"; break;
                    case "geriAl" when benim && c.Durum == "bitti":
                        c.Durum = "okunuyor"; break;
                    default:
                        return c.KisiNo is not null && !benim ? "Bu cüz başkasında." : "Bu işlem şu an yapılamaz.";
                }
                c.Guncelleme = DateTime.UtcNow;
                if (h.Cuzler.All(x => x.Durum == "bitti")) h.TamamlananHatim++;
                return null;
            });
            return h is null ? Results.NotFound(new { hata })
                : hata is not null ? Results.Conflict(new { hata, halka = Gorunum(h, r.KisiId) })
                : Results.Ok(Gorunum(h, r.KisiId));
        });

        // Halkadan ayrıl: okumakta olduğu cüzler boşa çıkar, bitirdikleri kalır.
        g.MapPost("/{kod}/ayril", async (string kod, KatilIstek r, HatimDepo depo) =>
        {
            var (h, hata) = await depo.Degistir(kod.ToUpperInvariant(), h =>
            {
                var ben = h.Kisiler.FirstOrDefault(k => k.Id == r.KisiId && !k.Ayrildi);
                if (ben is null) return null; // zaten üye değil
                ben.Ayrildi = true;
                foreach (var c in h.Cuzler.Where(c => c.KisiNo == ben.No && c.Durum == "okunuyor"))
                { c.KisiNo = null; c.Durum = "bos"; c.Guncelleme = DateTime.UtcNow; c.Atandi = false; }
                return null;
            });
            return h is null ? Results.NotFound(new { hata }) : Results.Ok(Gorunum(h, null));
        });

        // Hatim bitince yeni hatime başla (yalnızca halkayı açan kişi).
        g.MapPost("/{kod}/yeni", async (string kod, KatilIstek r, HatimDepo depo) =>
        {
            var (h, hata) = await depo.Degistir(kod.ToUpperInvariant(), h =>
            {
                if (h.OlusturanId != r.KisiId) return "Yeni hatmi yalnızca halkayı açan başlatabilir.";
                foreach (var c in h.Cuzler) { c.KisiNo = null; c.Durum = "bos"; c.Guncelleme = null; c.Atandi = false; }
                return null;
            });
            return h is null ? Results.NotFound(new { hata })
                : hata is not null ? Results.BadRequest(new { hata }) : Results.Ok(Gorunum(h, r.KisiId));
        });
    }
}
