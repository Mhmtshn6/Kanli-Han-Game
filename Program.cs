using MehmetSahinStore.KanliHan;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSignalR();
builder.Services.AddResponseCompression(o => o.EnableForHttps = true);
builder.Services.AddSingleton<KanliHanService>();
var app = builder.Build();

if (!app.Environment.IsDevelopment()) { app.UseHsts(); app.UseHttpsRedirection(); }
app.UseResponseCompression();
app.UseDefaultFiles();
// 3D modeller (.glb) varsayılan listede yok; tanıtılmazsa 404 döner
var types = new Microsoft.AspNetCore.StaticFiles.FileExtensionContentTypeProvider();
types.Mappings[".glb"] = "model/gltf-binary";
app.UseStaticFiles(new StaticFileOptions { ContentTypeProvider = types });
app.MapHub<KanliHanHub>("/kanli-han-hub");
app.Run();
