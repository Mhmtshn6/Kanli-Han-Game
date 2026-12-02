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
        _svc.Handle(Context.ConnectionId, ev, data);
        return Task.CompletedTask;
    }

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        _svc.Disconnect(Context.ConnectionId);
        return base.OnDisconnectedAsync(exception);
    }
}
