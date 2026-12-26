using MehmetSahinStore.KanliHan;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSignalR();
// Mobil uygulama (Capacitor) kendi yerel adresinden bağlanır
builder.Services.AddCors(o => o.AddPolicy("app", p => p.WithOrigins("https://localhost", "capacitor://localhost", "http://localhost").AllowAnyHeader().AllowAnyMethod().AllowCredentials()));
builder.Services.AddResponseCompression(o => o.EnableForHttps = true);
builder.Services.AddSingleton<KanliHanService>();
var app = builder.Build();

if (!app.Environment.IsDevelopment()) { app.UseHsts(); app.UseHttpsRedirection(); }
app.UseResponseCompression();
app.Use(async (ctx, next) =>
{
    var h = ctx.Response.Headers;
    h["X-Content-Type-Options"] = "nosniff";
    h["Referrer-Policy"] = "strict-origin-when-cross-origin";
    h["X-Frame-Options"] = "SAMEORIGIN";
    await next();
});
app.UseCors("app");
// alt adresin kökü doğrudan oyuna gider (davet kodu korunur)
app.MapGet("/", (HttpContext ctx) => Results.Redirect("/oyunlar/kanli-han-v3/" + ctx.Request.QueryString));
app.UseDefaultFiles();
var types = new Microsoft.AspNetCore.StaticFiles.FileExtensionContentTypeProvider();
types.Mappings[".glb"] = "model/gltf-binary";
app.UseStaticFiles(new StaticFileOptions { ContentTypeProvider = types });
app.MapHub<KanliHanHub>("/kanli-han-hub");
app.Run();
