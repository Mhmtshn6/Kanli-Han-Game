using System.Text.Json;
using Microsoft.AspNetCore.SignalR;

namespace MehmetSahinStore.KanliHan;

/// <summary>Tek giriş noktası: istemci Emit("olay", veri) çağırır, durum "state" olayıyla geri gelir.</summary>
public class KanliHanHub : Hub
{
    private readonly KanliHanService _svc;
    public KanliHanHub(KanliHanService svc) { _svc = svc; }

    public Task Emit(string ev, JsonElement data)
    {
        // Eski sunucu adresinde guncelle.txt varsa, hâlâ buraya bağlanan iOS uygulaması (1.0) yeni oyun açamaz.
        // Yeni sürüm başka adrese bağlanır; orada bu dosya yoktur.
        if (ev is "create" or "join" or "local" or "tutorial"
            && Context.GetHttpContext()?.Request.Headers.Origin.ToString() == "capacitor://localhost"
            && File.Exists(Path.Combine(AppContext.BaseDirectory, "guncelle.txt")))
            return Clients.Caller.SendAsync("err", "Güncelleme geldi, App Store'dan güncelle. / Please update the app.");
        _svc.Handle(Context.ConnectionId, ev, data);
        return Task.CompletedTask;
    }

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        _svc.Disconnect(Context.ConnectionId);
        return base.OnDisconnectedAsync(exception);
    }
}
