using System.Collections.Concurrent;
using System.Net;
using System.Net.Mail;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace MehmetSahinStore.Gorus;

// Uygulamalardaki "Görüş ve öneri" formu (Kuşluk, Bi Bak).
//
// Kullanıcının mail uygulaması açılmaz: form buraya gönderir, sunucu görüşü önce
// App_Data/gorusler/<yıl-ay>.jsonl dosyasına yedekler, sonra site sahibinin kendi posta
// kutusundan kendisine e-posta olarak iletir.
//
// SMTP ayarları kodda ya da repoda DEĞİL, sunucudaki appsettings.Production.json'da durur:
//   { "Gorus": { "SmtpSunucu": "mail.ornek.com", "Port": 587, "Kullanici": "bildirim@ornek.com",
//                "Sifre": "...", "Alici": "support@ornek.com,kisisel@gmail.com" } }  (alıcılar virgülle)
// Ayar yoksa görüşler yine dosyaya kaydedilir, yalnızca e-posta gitmez.

public record GorusIstek(string? Uygulama, string? Metin, string[]? Konular, string? Eposta,
    string? Platform, string? Surum, string? Web);

public sealed class GorusAyarlari
{
    public string? SmtpSunucu { get; set; }
    public int Port { get; set; } = 587;
    public string? Kullanici { get; set; }
    public string? Sifre { get; set; }
    public string? Alici { get; set; }
    public bool Hazir => !string.IsNullOrWhiteSpace(SmtpSunucu) && !string.IsNullOrWhiteSpace(Kullanici)
                         && !string.IsNullOrWhiteSpace(Sifre) && !string.IsNullOrWhiteSpace(Alici);
}

public static class GorusApi
{
    static readonly string[] Uygulamalar = ["Kuşluk", "Bi Bak"];
    static readonly SemaphoreSlim DosyaKilidi = new(1, 1);
    // Türkçe harfler dosyada okunur kalsın (ş yerine ş)
    static readonly JsonSerializerOptions JsonAyar = new()
    {
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };
    // IP başına son gönderimler (kötüye kullanıma karşı: dakikada 3, günde 30).
    // Mobil operatörlerde birçok kişi aynı IP'yi paylaşabildiği için sınır gevşek tutuldu.
    static readonly ConcurrentDictionary<string, List<DateTime>> Gecmis = new();

    static string Temizle(string? s, int azami)
    {
        var t = Regex.Replace(s ?? "", @"[\p{C}-[\r\n]]", "").Trim();
        return t.Length > azami ? t[..azami] : t;
    }

    static bool SinirAsildi(string ip)
    {
        var simdi = DateTime.UtcNow;
        var l = Gecmis.GetOrAdd(ip, _ => new());
        lock (l)
        {
            l.RemoveAll(t => simdi - t > TimeSpan.FromDays(1));
            if (l.Count >= 30 || l.Count(t => simdi - t < TimeSpan.FromMinutes(1)) >= 3) return true;
            l.Add(simdi);
            return false;
        }
    }

    public static void MapGorus(this WebApplication app)
    {
        var ayar = app.Configuration.GetSection("Gorus").Get<GorusAyarlari>() ?? new();
        var klasor = Path.Combine(app.Environment.ContentRootPath, "App_Data", "gorusler");
        // Klasör burada (site açılırken) oluşturulmaz: yazma izni yoksa bütün site çöker (503).
        var log = app.Logger;

        app.MapPost("/api/gorus", async (GorusIstek r, HttpContext http) =>
        {
            // Botlar gizli "web" alanını doldurur; insanlar görmez. Bota başarılı gibi görün.
            if (!string.IsNullOrEmpty(r.Web)) return Results.Ok(new { tamam = true });

            var metin = Temizle(r.Metin, 3000);
            // Konular e-posta konusuna girer: satır sonu içeremez (başlık enjeksiyonu).
            var konular = (r.Konular ?? []).Select(k => Regex.Replace(Temizle(k, 30), @"[\r\n]+", " ")).Where(k => k.Length > 0).Take(10).ToArray();
            if (metin.Length == 0 && konular.Length == 0)
                return Results.BadRequest(new { hata = "Bir konu seç ya da birkaç kelime yaz." });

            var ip = http.Connection.RemoteIpAddress?.ToString() ?? "?";
            if (SinirAsildi(ip))
                return Results.Json(new { hata = "Biraz bekleyip yeniden dene." }, statusCode: 429);

            var uygulama = Uygulamalar.Contains(r.Uygulama) ? r.Uygulama! : "Bilinmeyen";
            var eposta = Temizle(r.Eposta, 120);
            if (!MailAddress.TryCreate(eposta, out _)) eposta = "";
            var kayit = new
            {
                zaman = DateTime.UtcNow,
                uygulama,
                metin,
                konular,
                eposta,
                platform = Temizle(r.Platform, 20),
                surum = Temizle(r.Surum, 20),
            };

            // 1) Yedek: e-posta gitmese de görüş kaybolmaz. Yazılamazsa (izin yok) e-postayla devam.
            await DosyaKilidi.WaitAsync();
            try
            {
                Directory.CreateDirectory(klasor);
                var dosya = Path.Combine(klasor, $"{DateTime.UtcNow:yyyy-MM}.jsonl");
                // Disk dolmasın: ayda en fazla 25 MB görüş yedeği (e-posta yine gider).
                if (!File.Exists(dosya) || new FileInfo(dosya).Length < 25 * 1024 * 1024)
                    await File.AppendAllTextAsync(dosya, JsonSerializer.Serialize(kayit, JsonAyar) + "\n", new UTF8Encoding(false));
            }
            catch (Exception e)
            {
                log.LogWarning(e, "Görüş dosyaya yazılamadı (App_Data yazma izni?)");
            }
            finally { DosyaKilidi.Release(); }

            // 2) E-posta: site sahibinin kendi kutusundan kendisine.
            if (ayar.Hazir)
            {
                try
                {
                    var govde = new StringBuilder()
                        .AppendLine(metin.Length > 0 ? metin : "(metin yok)")
                        .AppendLine()
                        .AppendLine("---")
                        .AppendLine($"Konu: {(konular.Length > 0 ? string.Join(", ", konular) : "-")}")
                        .AppendLine($"Uygulama: {uygulama} {kayit.surum} · {kayit.platform}")
                        .AppendLine($"Yanıt adresi: {(eposta.Length > 0 ? eposta : "verilmedi")}")
                        .AppendLine($"Zaman (UTC): {kayit.zaman:yyyy-MM-dd HH:mm}");
                    using var mail = new MailMessage
                    {
                        From = new MailAddress(ayar.Kullanici!, $"{uygulama} görüş"),
                        Subject = $"{uygulama} görüşü · {(konular.Length > 0 ? string.Join(", ", konular) : "Genel")}",
                        Body = govde.ToString(),
                        BodyEncoding = Encoding.UTF8,
                        SubjectEncoding = Encoding.UTF8,
                    };
                    // Birden fazla alıcı virgülle yazılabilir: "support@...,kisisel@gmail.com"
                    foreach (var a in ayar.Alici!.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
                        mail.To.Add(new MailAddress(a));
                    if (eposta.Length > 0) mail.ReplyToList.Add(new MailAddress(eposta));
                    using var smtp = new SmtpClient(ayar.SmtpSunucu, ayar.Port)
                    {
                        EnableSsl = true, // 587: STARTTLS
                        Credentials = new NetworkCredential(ayar.Kullanici, ayar.Sifre),
                        Timeout = 15000,
                    };
                    await smtp.SendMailAsync(mail);
                }
                catch (Exception e)
                {
                    log.LogWarning(e, "Görüş e-postası gönderilemedi (dosyaya kaydedildi)");
                }
            }
            return Results.Ok(new { tamam = true });
        });
    }
}
