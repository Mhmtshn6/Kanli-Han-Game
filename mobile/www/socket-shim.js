// socket.io benzeri ince katman: Kanlı Han istemcisi (app.js) değişmeden SignalR ile konuşur.
// io() -> { on(olay, fn), emit(olay, veri) }; sunucudaki tek hub metodu Emit(olay, veri).
window.io = function () {
  const handlers = {};
  const fire = (ev, a) => (handlers[ev] || []).forEach(f => f(a));
  const conn = new signalR.HubConnectionBuilder()
    .withUrl((window.KH_SERVER || '') + '/kanli-han-hub', window.KH_SERVER ? { skipNegotiation: true, transport: signalR.HttpTransportType.WebSockets } : {}) // uygulamada doğrudan WebSocket: sunucunun OPTIONS ön kontrolüne gerek kalmaz
    .withAutomaticReconnect([0, 1000, 2000, 5000, 10000, 10000, 15000, 30000])
    .build();
  const sock = {
    on(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); return sock; },
    emit(ev, data) { conn.invoke('Emit', ev, data || {}).catch(() => {}); }
  };
  ['state', 'joined', 'err', 'left', 'local'].forEach(ev => conn.on(ev, p => fire(ev, p)));
  conn.onreconnected(() => fire('connect'));
  async function start() {
    try { await conn.start(); fire('connect'); } catch (e) { setTimeout(start, 3000); }
  }
  conn.onclose(() => setTimeout(start, 3000)); // yeniden bağlanma hakları bittiyse tekrar dene
  start();
  return sock;
};
