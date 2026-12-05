using MehmetSahinStore.KanliHan;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSignalR();
// Mobil uygulama (Capacitor) kendi yerel adresinden bağlanır
builder.Services.AddCors(o => o.AddPolicy("app", p => p.WithOrigins("https://localhost", "capacitor://localhost", "http://localhost").AllowAnyHeader().AllowAnyMethod().AllowCredentials()));
builder.Services.AddResponseCompression(o => o.EnableForHttps = true);
builder.Services.AddSingleton<KanliHanService>();
// Kuşluk uygulaması: hatim halkası (App_Data/hatim altında JSON dosyaları)
builder.Services.AddSingleton<MehmetSahinStore.Hatim.HatimDepo>();
var app = builder.Build();

if (!app.Environment.IsDevelopment()) { app.UseHsts(); app.UseHttpsRedirection(); }
app.UseResponseCompression();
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
