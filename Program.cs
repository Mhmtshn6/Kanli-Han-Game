using System.Threading.RateLimiting;
using MehmetSahinStore.KanliHan;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSignalR();
// Mobil uygulama (Capacitor) kendi yerel adresinden bağlanır
builder.Services.AddCors(o => o.AddPolicy("app", p => p.WithOrigins("https://localhost", "capacitor://localhost", "http://localhost").AllowAnyHeader().AllowAnyMethod().AllowCredentials()));
builder.Services.AddResponseCompression(o => o.EnableForHttps = true);
// Hatim halkası ve davet sayfası için IP başına sınır: halka doldurma, kod tarama ve yoğunluk saldırılarına karşı.
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
    {
        var yol = ctx.Request.Path;
        var hatim = yol.StartsWithSegments("/api/hatim") || yol.StartsWithSegments("/hatim");
        if (!hatim) return RateLimitPartition.GetNoLimiter("diger");
        var ip = ctx.Connection.RemoteIpAddress?.ToString() ?? "?";
        var yaz = HttpMethods.IsPost(ctx.Request.Method);
        if (yaz && (yol.Value ?? "").TrimEnd('/') == "/api/hatim")
            return RateLimitPartition.GetFixedWindowLimiter("olustur-" + ip,
                _ => new FixedWindowRateLimiterOptions { PermitLimit = 15, Window = TimeSpan.FromHours(1) });
        return RateLimitPartition.GetFixedWindowLimiter((yaz ? "yaz-" : "oku-") + ip,
            _ => new FixedWindowRateLimiterOptions { PermitLimit = yaz ? 90 : 300, Window = TimeSpan.FromMinutes(1) });
    });
});
builder.Services.AddSingleton<KanliHanService>();
// Kuşluk uygulaması: hatim halkası (App_Data/hatim altında JSON dosyaları)
builder.Services.AddSingleton<MehmetSahinStore.Hatim.HatimDepo>();
var app = builder.Build();

if (!app.Environment.IsDevelopment()) { app.UseHsts(); app.UseHttpsRedirection(); }
app.UseResponseCompression();
// Güvenlik başlıkları
app.Use(async (ctx, next) =>
{
    var h = ctx.Response.Headers;
    h["X-Content-Type-Options"] = "nosniff";
    h["Referrer-Policy"] = "strict-origin-when-cross-origin";
    h["X-Frame-Options"] = "SAMEORIGIN";
    h["Permissions-Policy"] = "geolocation=(self), camera=(), microphone=(), payment=()";
    // API gövdeleri küçüktür: büyük istekleri baştan reddet.
    if (ctx.Request.Path.StartsWithSegments("/api"))
    {
        var f = ctx.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>();
        if (f is { IsReadOnly: false }) f.MaxRequestBodySize = 32 * 1024;
    }
    await next();
});
app.UseRateLimiter();
app.UseCors("app");
app.UseDefaultFiles();
// 3D modeller (.glb) varsayılan listede yok; tanıtılmazsa 404 döner
var types = new Microsoft.AspNetCore.StaticFiles.FileExtensionContentTypeProvider();
types.Mappings[".glb"] = "model/gltf-binary";
app.UseStaticFiles(new StaticFileOptions { ContentTypeProvider = types });
app.MapHub<KanliHanHub>("/kanli-han-hub");
MehmetSahinStore.Hatim.HatimApi.MapHatim(app);
// Uygulamalardaki görüş formu: dosyaya yedek + site sahibine e-posta (SMTP ayarı sunucuda)
MehmetSahinStore.Gorus.GorusApi.MapGorus(app);
app.Run();
