using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.SignalR;

namespace MehmetSahinStore.KanliHan;

/// <summary>Kanlı Han oyun motoru (server.js'in C# karşılığı). Tüm durum bellekte, tek kilit altında.</summary>
public class KanliHanService
{
    private readonly IHubContext<KanliHanHub> _hub;
    private readonly object _gate = new();
    private readonly Dictionary<string, Room> _rooms = new();
    private readonly Dictionary<string, Conn> _conns = new();

    public KanliHanService(IHubContext<KanliHanHub> hub) { _hub = hub; }

    // ---------- sabitler ----------
    static readonly Dictionary<string, string> RoleNames = new()
    {
        ["koylu"] = "Köylü", ["vampir"] = "Kurt Adam", ["hekim"] = "Hekim", ["kahin"] = "Kâhin", ["bilge"] = "Bilge",
        ["kasap"] = "Kasap", ["sarhos"] = "Sarhoş", ["bekci"] = "Bekçi", ["cadi"] = "Cadı", ["muhtar"] = "Muhtar",
        ["sinsi"] = "Sinsi Vampir", ["soytari"] = "Soytarı", ["supheli"] = "Şüpheli", ["pehlivan"] = "Pehlivan",
        ["rahip"] = "Rahip", ["avukat"] = "Avukat", ["gardiyan"] = "Gardiyan", ["muhurcu"] = "Mühürcü",
        ["mezarci"] = "Mezarcı", ["demirci"] = "Demirci", ["tellal"] = "Tellal", ["cellat"] = "Cellat",
        ["vebali"] = "Vebalı", ["yagci"] = "Yağcı"
    };
    static readonly Dictionary<string, int> Uses = new()
    {
        ["kahin"] = 2, ["sarhos"] = 2, ["bekci"] = 2, ["bilge"] = 2, ["cadi"] = 1, ["avukat"] = 1, ["pehlivan"] = 1,
        ["gardiyan"] = 1, ["muhurcu"] = 2, ["mezarci"] = 2, ["demirci"] = 1, ["tellal"] = 1, ["yagci"] = 2
    };
    static readonly string[] Limited = { "kahin", "sarhos", "bekci", "cadi", "avukat", "gardiyan", "muhurcu", "demirci", "tellal", "yagci" };
    static bool IsVamp(Player p) => p.Role == "vampir" || p.Role == "sinsi";
    static readonly string[] Prompts =
    {
        "Dün gece kim fazla sessizdi?",
        "Kim kendini fazla savundu, kim hiç savunmadı?",
        "Sizce kurt adamlar şu an kendi aralarında göz göze geliyor mu?",
        "Kimin hikâyesi tutarsız? Sesli söyleyin.",
        "Herkes sırayla: \"Bu masada en çok güvendiğim kişi...\"",
        "Kimin dün oy verdiği kişi garipti?",
        "Kâhin olduğunu iddia eden varsa şimdi söylesin, kim inanıyor?",
        "Kim çok hızlı birine suç attı?",
        "Herkes sırayla bir kişiye \"Sana güveniyorum\" ya da \"Güvenmiyorum\" desin.",
        "Hanın en şüpheli ikilisi kim? Neden?",
        "Gözünüz kimin üstünde? Gerekçesiyle söyleyin.",
        "Kim oylamada çekimser kalmak istiyor ve neden?"
    };

    // takma adlar herkese görünür: açık küfür içeren ad yerine "Oyuncu" yazılır
    static readonly string[] BadWords = { "amk", "aq", "orospu", "piç", "pic", "sik", "yarrak", "yarak", "amcık", "amcik", "göt", "ibne", "kahpe", "pezevenk", "fuck", "shit", "bitch", "cunt", "dick", "nigger", "nigga", "faggot", "whore", "porn", "nazi" };
    static readonly string[] BadParts = { "orospu", "yarrak", "amcık", "amcik", "pezevenk", "siktir", "sikik", "fuck", "bitch", "nigger", "nigga", "faggot" };
    static string CleanName(string? raw)
    {
        var name = (raw ?? "").Trim(); if (name.Length > 14) name = name[..14];
        var low = name.ToLowerInvariant();
        var words = low.Split(new[] { ' ', '.', '_', '-', '*' }, StringSplitOptions.RemoveEmptyEntries);
        var joined = string.Concat(words);
        return words.Any(w => BadWords.Contains(w)) || BadParts.Any(joined.Contains) ? "Oyuncu" : name;
    }

    static readonly HashSet<string> EasySet = new() { "hekim", "kahin", "bekci" };
    // erken erişimde açık roller (köylü ve kurt adam dışında); diğerleri kodda durur, güncellemeyle açılır
    static readonly HashSet<string> OpenSet = new() { "hekim", "kahin", "bekci", "muhtar", "pehlivan", "cadi", "soytari", "sarhos", "sinsi", "kasap" };
    static HashSet<string>? Allowed(string mode) => mode == "easy" ? EasySet : OpenSet;
    record Special(string R, int Min, double W, string? Needs = null);
    static readonly Special[] Specials =
    {
        new("hekim", 4, 2.5), new("kahin", 4, 2.5), new("bekci", 4, 2), new("bilge", 5, 2), new("kasap", 8, 1.2),
        new("muhtar", 6, 2), new("supheli", 6, 1.5, "kahin"), new("cadi", 7, 2), new("sarhos", 7, 1.5, "kahin"),
        new("soytari", 8, 1.5), new("pehlivan", 4, 2), new("rahip", 5, 1.5), new("avukat", 5, 1.5),
        new("gardiyan", 6, 1.5), new("muhurcu", 6, 1.5), new("mezarci", 5, 1.5), new("demirci", 5, 1.5),
        new("tellal", 6, 1.5), new("yagci", 5, 1.5), new("cellat", 7, 1.2), new("vebali", 8, 1.0)
    };
    static readonly string[] CustomRoles = new[]
    {
        "vampir", "sinsi", "hekim", "kahin", "bilge", "bekci", "cadi", "muhtar", "sarhos", "supheli", "soytari", "pehlivan",
        "rahip", "avukat", "gardiyan", "muhurcu", "mezarci", "demirci", "tellal", "yagci", "kasap", "cellat", "vebali"
    }.Where(r => r == "vampir" || OpenSet.Contains(r)).ToArray();
    static readonly string[] SingleRoles = { "kasap", "cellat", "vebali" };

    // Herkese açık rol adı: gizli varyantlar asıllarıyla aynı görünür
    static string PubRole(string r) => r == "sinsi" ? "vampir" : r == "sarhos" ? "kahin" : r == "supheli" ? "koylu" : r;
    static string TeamOf(Player p) => IsVamp(p) ? "vampir" : p.Role is "kasap" or "cadi" ? p.Role : "koy";

    // ---------- yardımcılar ----------
    static string Rid(int n = 6) => Convert.ToHexString(RandomNumberGenerator.GetBytes(n)).ToLowerInvariant();
    static T Pick<T>(IList<T> a) => a[Random.Shared.Next(a.Count)];
    static List<T> Shuffle<T>(IEnumerable<T> src)
    {
        var a = src.ToList();
        for (int i = a.Count - 1; i > 0; i--) { int j = Random.Shared.Next(i + 1); (a[i], a[j]) = (a[j], a[i]); }
        return a;
    }
    static Player? ByToken(Room r, string? t) => t == null ? null : r.Players.FirstOrDefault(p => p.Token == t);
    static Player? ById(Room r, string? id) => id == null ? null : r.Players.FirstOrDefault(p => p.Id == id);
    static List<Player> Alive(Room r) => r.Players.Where(p => p.Alive).ToList();
    static long Now() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    static void AddUnique(List<string> l, string s) { if (!l.Contains(s)) l.Add(s); }
    static void Res(Player p, int round, string text) => p.SeerResults.Add(new SeerResult { Round = round, Text = text });
    static string Rn(string? r) => r != null && RoleNames.TryGetValue(r, out var n) ? n : (r ?? "");

    static string? Str(JsonElement d, string k) =>
        d.ValueKind == JsonValueKind.Object && d.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    static bool Has(JsonElement d, string k) => d.ValueKind == JsonValueKind.Object && d.TryGetProperty(k, out _);
    // JS parseInt benzeri: sayı ya da baştaki rakamlar; olmazsa null
    static int? ParseInt(JsonElement v)
    {
        if (v.ValueKind == JsonValueKind.Number) return v.TryGetDouble(out var dd) ? (int)Math.Truncate(dd) : null;
        if (v.ValueKind == JsonValueKind.String)
        {
            var s = (v.GetString() ?? "").Trim(); int i = 0;
            if (i < s.Length && (s[i] == '-' || s[i] == '+')) i++;
            int st = i; while (i < s.Length && char.IsDigit(s[i])) i++;
            if (i > st && int.TryParse(s[..i], out var r)) return r;
        }
        return null;
    }

    // ---------- kişiye özel efektler ----------
    static void Fx(Room room, Player? p, string type, string? text = null, string ph = "day") => p?.Fx.Add(new FxEvent { Id = ++room.FxSeq, Type = type, Text = text, Ph = ph });
    static void ClearFx(Room room) { foreach (var p in room.Players) p.Fx = new(); }

    // ---------- gönderim ----------
    void Send(string? connId, string ev, object? payload)
    {
        if (connId == null) return;
        try { _ = _hub.Clients.Client(connId).SendAsync(ev, payload); } catch { /* bağlantı kopmuş olabilir */ }
    }
    void PushRoom(Room room)
    {
        foreach (var p in room.Players) if (p.ConnId != null) Send(p.ConnId, "state", ViewFor(room, p));
        BotTick(room);
    }

    // ---------- deneme botları: her evrede rastgele hamle yapar ----------
    static readonly string[] BotNames = { "Bot Ayşe", "Bot Cem", "Bot Hasan", "Bot Elif", "Bot Rıza", "Bot Zeynep", "Bot Kemal", "Bot Nur", "Bot Osman", "Bot Sema", "Bot Veli" };
    void BotTick(Room room)
    {
        if (!room.Players.Any(q => q.IsBot)) return;
        var key = room.Phase + room.Round + ":" + (room.TieBreak?.Count ?? 0);
        if (key == room.BotKey || room.Phase is "lobby" or "over") return;
        room.BotKey = key;
        _ = Task.Run(async () =>
        {
            await Task.Delay(Random.Shared.Next(2500, 6000));
            lock (_gate)
            {
                if (!_rooms.ContainsKey(room.Code) || room.BotKey != key) return;
                BotAct(room);
                PushRoom(room);
            }
        });
    }
    void BotAct(Room room)
    {
        var bots = room.Players.Where(q => q.IsBot && q.Alive).ToList();
        if (room.Phase == "day")
        {
            if (room.Tutorial) return;
            foreach (var b in bots) room.SkipVotes.Add(b.Token);
            if (room.SkipVotes.Count * 2 > Alive(room).Count) StartVote(room);
        }
        else if (room.Phase == "vote")
        {
            foreach (var b in bots)
            {
                if (room.Phase != "vote") break;
                if (room.Tutorial) { CastVote(room, b, "skip"); continue; }
                var opts = room.TieBreak != null ? room.Players.Where(q => room.TieBreak.Contains(q.Id) && q.Id != b.Id).ToList() : Alive(room).Where(q => q.Id != b.Id).ToList();
                if (opts.Count > 0) CastVote(room, b, Pick(opts).Id);
            }
        }
        else if (room.Phase == "night")
        {
            foreach (var b in bots)
            {
                if (room.Tutorial && IsVamp(b) && !room.Night!.Done.Contains(b.Token))
                {
                    var vic = Alive(room).FirstOrDefault(q => q.IsBot && !IsVamp(q) && q.Role == "koylu");
                    if (vic != null) NightAction(room, b, vic.Id, null, null);
                }
                for (int i = 0; i < 8 && room.Phase == "night" && !room.Night!.Done.Contains(b.Token); i++)
                {
                    var all = Shuffle(room.Players);
                    NightAction(room, b, all[0].Id, all.Take(2).Select(q => q.Id).ToList(), null);
                }
                if (room.Phase == "night" && !room.Night!.Done.Contains(b.Token)) NightAction(room, b, null, null, null);
                if (room.Phase == "night" && !room.Night!.Done.Contains(b.Token))
                {
                    room.Night.Done.Add(b.Token);
                    if (Alive(room).All(a => room.Night.Done.Contains(a.Token))) BeginActing(room);
                }
            }
        }
    }

    // ---------- zamanlayıcı ----------
    void ClearTimer(Room room)
    {
        room.TimerGen++;
        room.Timer?.Dispose();
        room.Timer = null; room.TimerEnd = null; room.TimerCb = null; room.Paused = false; room.TimerRemaining = null;
    }
    void Schedule(Room room, long ms)
    {
        room.TimerEnd = Now() + ms;
        int gen = ++room.TimerGen;
        room.Timer?.Dispose();
        room.Timer = new Timer(_ =>
        {
            lock (_gate)
            {
                if (room.TimerGen != gen) return;
                var cb = room.TimerCb;
                room.Timer?.Dispose(); room.Timer = null; room.TimerEnd = null; room.TimerCb = null;
                try { cb?.Invoke(); } catch { }
                PushRoom(room);
            }
        }, null, ms, Timeout.Infinite);
    }
    void StartTimer(Room room, int secs, Action cb)
    {
        ClearTimer(room);
        if (secs == 0) return; // 0 = süresiz
        room.TimerCb = cb;
        Schedule(room, secs * 1000L);
    }
    void TogglePause(Room room)
    {
        if (room.Paused)
        {
            var rem = room.TimerRemaining ?? 1000; room.Paused = false; room.TimerRemaining = null;
            Schedule(room, rem);
        }
        else if (room.Timer != null)
        {
            var rem = Math.Max(1000, (room.TimerEnd ?? Now()) - Now());
            room.TimerGen++; room.Timer.Dispose(); room.Timer = null; room.TimerEnd = null;
            room.TimerRemaining = rem; room.Paused = true;
        }
    }
    void ExtendTimer(Room room, int secs)
    {
        if (room.Paused) room.TimerRemaining = (room.TimerRemaining ?? 0) + secs * 1000L;
        else if (room.Timer != null)
        {
            var rem = (room.TimerEnd ?? Now()) - Now() + secs * 1000L;
            room.TimerGen++; room.Timer.Dispose(); room.Timer = null;
            Schedule(room, rem);
        }
    }

    // ---------- rol dağıtımı ----------
    static List<string> FillRandom(List<string> roles, int target, int n, HashSet<string>? allow = null)
    {
        while (roles.Count < target)
        {
            var el = Specials.Where(s => (allow == null || allow.Contains(s.R)) && n >= s.Min && !roles.Contains(s.R) && (s.Needs == null || roles.Contains(s.Needs))).ToList();
            if (el.Count == 0) { roles.Add("koylu"); continue; }
            double x = Random.Shared.NextDouble() * el.Sum(s => s.W); var pk = el[^1];
            foreach (var s in el) { x -= s.W; if (x <= 0) { pk = s; break; } }
            roles.Add(pk.R);
        }
        return roles;
    }
    // Vebalı oyundaysa Hekim de olmalı
    static bool EnsureHekim(List<string> roles, int from)
    {
        if (!roles.Contains("vebali") || roles.Contains("hekim")) return true;
        var ban = new[] { "vebali", "kasap", "cellat", "vampir", "sinsi" };
        var idx = Enumerable.Range(0, roles.Count).Where(i => i >= from && !ban.Contains(roles[i])).ToList();
        if (idx.Count == 0) return false;
        roles[Pick(idx)] = "hekim";
        return true;
    }
    static List<string> ComposeRoles(int n, string mode = "adv")
    {
        int vamps = n <= 6 ? 1 : n <= 9 ? 2 : 3;
        var village = FillRandom(new List<string>(), n - vamps, n, Allowed(mode));
        EnsureHekim(village, 0);
        var roles = Enumerable.Repeat("vampir", vamps).ToList();
        if (mode == "adv" && vamps >= 2 && village.Contains("kahin") && Random.Shared.NextDouble() < 0.5) roles[0] = "sinsi";
        roles.AddRange(village);
        return roles;
    }
    static int C(Dictionary<string, int> c, string k) => c.TryGetValue(k, out var v) ? v : 0;
    static (List<string>? roles, string? error) BuildCustom(Room room, int n)
    {
        var c = room.Settings.Custom;
        var roles = new List<string>();
        foreach (var r in CustomRoles) for (int i = 0; i < C(c, r); i++) roles.Add(r);
        int v = C(c, "vampir") + C(c, "sinsi");
        if (v < 1) return (null, "En az 1 kurt adam seçmelisin.");
        if (C(c, "kasap") > 0 && n < 6) return (null, "Kasap için en az 6 oyuncu gerekli.");
        if ((C(c, "cellat") > 0 || C(c, "vebali") > 0) && n < 6) return (null, "Cellat ve Vebalı için en az 6 oyuncu gerekli.");
        if (roles.Count > n) return (null, $"Seçtiğin roller ({roles.Count}) oyuncu sayısından ({n}) fazla.");
        if (v * 2 >= n) return (null, "Kurt Adamlar çok fazla, oyun hemen biterdi. Kurt adam sayısını azalt.");
        if ((C(c, "sarhos") > 0 || C(c, "supheli") > 0 || C(c, "sinsi") > 0) && C(c, "kahin") == 0) return (null, "Sarhoş, Şüpheli ve Sinsi Vampir için Kâhin de seçilmeli.");
        int explicitCount = roles.Count;
        FillRandom(roles, n, n);
        if (!EnsureHekim(roles, explicitCount)) return (null, "Vebalı için Hekim de seçilmeli.");
        return (roles, null);
    }

    // ---------- oyun akışı ----------
    void StartGame(Room room, List<string> roles, bool shuffle = true)
    {
        room.Composition = roles.ToList();
        var shuffled = shuffle ? Shuffle(roles) : roles;
        for (int i = 0; i < room.Players.Count; i++)
        {
            var p = room.Players[i];
            p.Role = shuffled[i]; p.Alive = true; p.SeerResults = new(); p.Uses = Uses.TryGetValue(p.Role, out var u) ? u : 0;
            p.Sick = null; p.DeathBy = null; p.SoyWon = false; p.Fx = new();
            p.Cel = p.Role == "cellat" ? new Cel() : null;
            p.Plague = p.Role == "vebali" ? new Plague() : null;
        }
        room.Shield = null; room.Marked = null;
        room.Round = 1; room.Winner = null; room.LastHealed = null; room.History = new();
        room.Announce = new() { "Han kapıları kapandı. İlk gece başlıyor..." };
        room.Phase = "intro"; room.Night = null; ClearTimer(room);
        if (room.LocalKey != null) return; // tek telefonda herkes rolünü görene kadar beklenir
        StartTimer(room, room.Tutorial ? 6 : IntroSec, () => { if (room.Phase == "intro") StartNight(room); });
    }

    // Gece iki parçadır: (1) seçim süresi, (2) hamle aşaması. Hamle aşaması sabit sürede 3 dilimdir
    // (saldıranlar, gözlemciler, koruyucular); kimin ne yaptığı süreden anlaşılmasın diye süre hep aynıdır.
    // Sunucu herkesin seçimini bildiği için kimseyi beklemez: istemciler kendi dilimlerini bu saate göre oynar.
    const int IntroSec = 12, ActSlots = 1;
    // odadaki bütün gerçek oyuncular kartlıysa oynayacak animasyon yok: hamle aşaması kısa
    static bool AllCards(Room r) { var h = r.Players.Where(p => !p.IsBot && p.Connected).ToList(); return h.Count > 0 && h.All(p => p.Cards); }
    static int SlotSec(Room r) => AllCards(r) ? 5 : r.Tutorial ? 22 : 28;
    void BeginActing(Room room)
    {
        if (room.Phase != "night" || room.Night == null || room.Night.Acting) return;
        room.Night.Acting = true;
        foreach (var a in Alive(room)) room.Night.Done.Add(a.Token);
        room.AliveSnap = Alive(room).Select(a => a.Id).ToHashSet();
        ClearTimer(room);
        ResolveNightCore(room, true); // sonuç hesaplanır; oyunculara sabaha kadar gösterilmez
        StartTimer(room, ActSlots * SlotSec(room), () => NightReport(room));
    }
    // karakterler eve döndü; sahneler için gece biraz daha sürer (kimin başına bir şey geldiği süreden anlaşılmasın diye hep aynı)
    void NightReport(Room room)
    {
        if (room.Phase != "night" || room.Night == null) return;
        room.Night.Report = true;
        StartTimer(room, AllCards(room) ? 6 : 10, () => FinishNight(room));
    }
    void FinishNight(Room room)
    {
        if (room.Phase != "night") return;
        var pd = room.PendingDay; room.PendingDay = null; room.AliveSnap = null;
        if (pd != null) pd(); else ResolveNightCore(room, false);
    }
    bool Pending(Room room) => room.PendingDay != null && room.AliveSnap != null;
    bool AliveV(Room room, Player q) => Pending(room) ? room.AliveSnap!.Contains(q.Id) : q.Alive; // hamle aşamasında ölüm gizli

    void StartNight(Room room)
    {
        ClearTimer(room);
        room.Phase = "night";
        room.Quick = new();
        room.Night = new Night();
        room.Shield = null; room.Marked = null;
        foreach (var q in room.Players)
            if (q.Cel != null && q.Cel.Stage == 1)
            {
                var t = ById(room, q.Cel.Target);
                if (t == null || !t.Alive) { q.Cel.Stage = 0; q.Cel.Target = null; }
            }
        StartTimer(room, room.Settings.NightTime, () =>
        {
            if (room.Phase != "night") return;
            BeginActing(room);
        });
    }

    void NightAction(Room room, Player p, string? targetId, List<string>? targets, string? guess)
    {
        if (room.Phase != "night" || !p.Alive || room.Night!.Done.Contains(p.Token)) return;
        var n = room.Night!; var r = p.Role!;
        var target = targetId != null ? ById(room, targetId) : null;
        if (r is "vampir" or "sinsi" or "hekim" or "kasap")
        {
            if (target == null || !target.Alive) return;
            if (IsVamp(p) && IsVamp(target)) return;
            if (r == "kasap" && target.Id == p.Id) return;
            if (r == "hekim" && target.Id == room.LastHealed) return;
            if (IsVamp(p)) n.Vamp[p.Token] = target.Id;
            else if (r == "kasap") n.Kasap[p.Token] = target.Id;
            else { n.Heal = target.Id; n.HealBy = p.Token; }
        }
        else if (r == "bilge" && targets != null)
        {
            var x = targets.Count > 0 ? ById(room, targets[0]) : null;
            var y = targets.Count > 1 ? ById(room, targets[1]) : null;
            if (p.Uses <= 0 || x == null || y == null || x == y || !x.Alive || !y.Alive) return;
            p.Uses--; n.Spent.Add(p.Token);
            n.Sage = new Sage { By = p.Token, A = x.Id, B = y.Id };
        }
        else if (r == "mezarci" && target != null)
        {
            if (p.Uses <= 0 || target.Alive) return;
            p.Uses--; n.Spent.Add(p.Token);
            n.Grave = new Visit { By = p.Token, Target = target.Id };
        }
        else if (r == "rahip" && target != null)
        {
            if (!target.Alive || target.Id == p.Id || guess == null || !RoleNames.ContainsKey(guess)) return;
            n.Exorcist = new Exorcism { By = p.Token, Target = target.Id, Guess = PubRole(guess) };
        }
        else if (r == "cellat")
        {
            var c = p.Cel!;
            if (c.Stage == 2 || c.Failed) { /* hedef kilitli: sadece uyur */ }
            else if (target != null)
            {
                if (!target.Alive || target.Id == p.Id) return;
                n.Cellat = new Visit { By = p.Token, Target = target.Id };
            }
            else if (c.Stage == 0) return; // ilk hedef zorunlu
        }
        else if (r == "vebali" && target != null)
        {
            if (!target.Alive || target.Id == p.Id) return;
            n.Plague = new Visit { By = p.Token, Target = target.Id };
        }
        else if (Limited.Contains(r) && target != null)
        {
            if (p.Uses <= 0 || !target.Alive) return;
            if (r != "avukat" && target.Id == p.Id) return;
            p.Uses--; n.Spent.Add(p.Token);
            var v = new Visit { By = p.Token, Target = target.Id };
            switch (r)
            {
                case "cadi": n.Poison = target.Id; n.Poisoner = p.Token; break;
                case "avukat": n.Lawyer = target.Id; n.LawyerBy = p.Token; break;
                case "gardiyan": n.Jail = v; break;
                case "muhurcu": n.Seal = v; break;
                case "demirci": n.Smith = v; break;
                case "tellal": n.Tellal = v; break;
                case "yagci": n.Oil = v; break;
                default: n.Seer[p.Token] = target.Id; break;
            }
        }
        if (target != null || targets != null) n.Acted.Add(p.Token);
        n.Done.Add(p.Token);
        if (Alive(room).All(a => n.Done.Contains(a.Token))) BeginActing(room);
    }

    void ResolveNight(Room room) => ResolveNightCore(room, false);
    void ResolveNightCore(Room room, bool defer)
    {
        var n = room.Night!;
        ClearFx(room);
        var lines = new List<string>();
        var blocked = new HashSet<string>(); var why = new Dictionary<string, string>();
        void Block(string tok, string w) { blocked.Add(tok); why.TryAdd(tok, w); }
        var jailed = new HashSet<string>();
        foreach (var q in Alive(room)) if (q.Sick != null && q.Sick.Stage >= 3 && q.Role != "rahip") Block(q.Token, "🤒 Hastalık yüzünden yeteneğini kullanamadın.");
        if (n.Jail != null && !blocked.Contains(n.Jail.By))
        {
            var t = ById(room, n.Jail.Target);
            if (t != null && t.Alive && t.Role != "sinsi" && t.Role != "rahip") { jailed.Add(t.Id); Block(t.Token, "⛓️ Bu gece hapse atıldın, yeteneğin kullanılamadı."); }
            if (t != null && t.Alive) Fx(room, ByToken(room, n.Jail.By), "keys", t.Name); // Sinsi/Rahip kaçtıysa Gardiyan fark etmez
        }
        if (n.Seal != null && !blocked.Contains(n.Seal.By))
        {
            var t = ById(room, n.Seal.Target);
            if (t != null && t.Alive && t.Role != "sinsi") Block(t.Token, "🔒 Yeteneğin bu gece mühürlendi, kullanılamadı.");
        }
        foreach (var tok in blocked)
        {
            var q = ByToken(room, tok); if (q == null) continue;
            if (n.Spent.Contains(tok)) q.Uses++;
            if (why[tok].StartsWith("⛓️") || n.Acted.Contains(tok))
            {
                Res(q, room.Round, why[tok]);
                Fx(room, q, why[tok].StartsWith("⛓️") ? "jail" : why[tok].StartsWith("🔒") ? "seal" : "fever");
            }
        }
        string? heal = n.Heal != null && !(n.HealBy != null && blocked.Contains(n.HealBy)) ? n.Heal : null;
        bool smithUsed = false;
        bool Smithed(Player k)
        {
            if (smithUsed || n.Smith == null || blocked.Contains(n.Smith.By) || n.Smith.Target != k.Id) return false;
            return smithUsed = true;
        }
        var dead = new List<Player>();
        void Die(Player k, string cause) { k.Alive = false; k.DeathBy = cause; dead.Add(k); }
        void Healed(Player k)
        {
            var doc = ByToken(room, n.HealBy);
            Fx(room, k, "claw", null, "act");
            Fx(room, k, "healed", doc == k ? "Kendini ölümden kurtardın!" : "Ölümün eşiğinden döndün!", "act");
            if (doc != null && doc != k) Fx(room, doc, "healed", $"{k.Name} senin sayende yaşıyor!");
        }
        void Shielded(Player k)
        {
            var sm = n.Smith != null ? ByToken(room, n.Smith.By) : null;
            Fx(room, k, "claw", null, "act");
            Fx(room, k, "shield", "Bir zırh seni korudu!", "act");
            if (sm != null && sm != k) Fx(room, sm, "shield", $"Zırhın {k.Name} kişisini korudu!");
        }

        // Yağcı
        if (n.Oil != null && !blocked.Contains(n.Oil.By))
        {
            var yg = ByToken(room, n.Oil.By); var t = ById(room, n.Oil.Target);
            if (yg != null && t != null)
            {
                var tok = t.Token; var names = new List<string>();
                void Add(string? id) { var q = ById(room, id); if (q != null) AddUnique(names, q.Name); }
                if (!jailed.Contains(t.Id))
                {
                    if (n.Vamp.TryGetValue(tok, out var a1)) Add(a1);
                    if (n.HealBy == tok && n.Heal != null) Add(n.Heal);
                    if (n.Seer.TryGetValue(tok, out var a2)) Add(a2);
                    if (n.Kasap.TryGetValue(tok, out var a3)) Add(a3);
                    if (n.Poisoner == tok && n.Poison != null) Add(n.Poison);
                    if (n.Exorcist != null && n.Exorcist.By == tok) Add(n.Exorcist.Target);
                    if (n.LawyerBy == tok && n.Lawyer != null) Add(n.Lawyer);
                    if (n.Sage != null && n.Sage.By == tok) { Add(n.Sage.A); Add(n.Sage.B); }
                    foreach (var v in new[] { n.Jail, n.Seal, n.Smith, n.Tellal, n.Plague, n.Grave, n.Cellat, n.Oil })
                        if (v != null && v.By == tok) Add(v.Target);
                }
                var oilText = $"{t.Name} bu gece {(names.Count > 0 ? string.Join(" ve ", names) + " tarafına gitti" : "evinden hiç çıkmadı")}.";
                Res(yg, room.Round, "🛢️ " + oilText);
                Fx(room, yg, "oil", oilText);
            }
        }
        // kurt adam hedefi
        var tally = new Dictionary<string, int>();
        foreach (var (tok, id) in n.Vamp) if (!blocked.Contains(tok)) tally[id] = tally.GetValueOrDefault(id) + 1;
        string? targetId = null;
        int max = tally.Values.DefaultIfEmpty(0).Max();
        if (max > 0) targetId = Pick(tally.Where(kv => kv.Value == max).Select(kv => kv.Key).ToList());
        room.LastHealed = n.Heal;
        // Kâhin / Sarhoş / Bekçi
        foreach (var (tok, tid) in n.Seer.ToList())
        {
            var seer = ByToken(room, tok); var t = ById(room, tid);
            if (seer == null || t == null || blocked.Contains(tok)) continue;
            if (seer.Role == "bekci")
            {
                var vis = new List<string>();
                foreach (var (vt, id) in n.Vamp) if (id == t.Id) AddUnique(vis, ByToken(room, vt)!.Name);
                if (n.Heal == t.Id) foreach (var q in room.Players.Where(q => q.Role == "hekim" && q.Alive)) AddUnique(vis, q.Name);
                foreach (var (st, id) in n.Seer) if (id == t.Id && st != tok) AddUnique(vis, ByToken(room, st)!.Name);
                if (n.Poison == t.Id && n.Poisoner != null) AddUnique(vis, ByToken(room, n.Poisoner)!.Name);
                if (n.Exorcist != null && n.Exorcist.Target == t.Id) AddUnique(vis, ByToken(room, n.Exorcist.By)!.Name);
                foreach (var (kt, kid) in n.Kasap) if (kid == t.Id) AddUnique(vis, ByToken(room, kt)!.Name);
                if (n.Sage != null && (n.Sage.A == t.Id || n.Sage.B == t.Id)) AddUnique(vis, ByToken(room, n.Sage.By)!.Name);
                if (n.Lawyer == t.Id) foreach (var q in room.Players.Where(q => q.Role == "avukat" && q.Alive)) AddUnique(vis, q.Name);
                foreach (var v in new[] { n.Jail, n.Seal, n.Smith, n.Plague, n.Tellal, n.Oil })
                    if (v != null && v.Target == t.Id) AddUnique(vis, ByToken(room, v.By)!.Name);
                var seen = $"{t.Name} evine gelenler: {(vis.Count > 0 ? string.Join(", ", vis) : "kimse")}";
                Res(seer, room.Round, seen);
                Fx(room, seer, "lantern", seen);
            }
            else
            {
                bool isV = seer.Role == "sarhos" ? Random.Shared.NextDouble() < 0.5
                    : t.Role == "sinsi" ? false : t.Role == "supheli" ? true : IsVamp(t);
                var vision = $"{t.Name} → {(isV ? "🧛 Kurt Adam" : "🧑 Kurt adam değil")}";
                Res(seer, room.Round, vision);
                Fx(room, seer, "vision", vision);
            }
        }
        // Bilge
        if (n.Sage != null && !blocked.Contains(n.Sage.By))
        {
            var sg = ByToken(room, n.Sage.By); var a = ById(room, n.Sage.A); var b = ById(room, n.Sage.B);
            if (sg != null && a != null && b != null)
            {
                var weigh = $"{a.Name} ve {b.Name}: {(TeamOf(a) == TeamOf(b) ? "🤝 aynı takımda" : "⚔️ farklı takımda")}";
                Res(sg, room.Round, weigh);
                Fx(room, sg, "scales", weigh);
            }
        }
        if (targetId != null)
        {
            var k = ById(room, targetId)!;
            bool sinsiHit = n.Vamp.Any(kv => kv.Value == targetId && !blocked.Contains(kv.Key) && ByToken(room, kv.Key)!.Role == "sinsi");
            bool byHeal = targetId == heal;
            bool immune = k.Role == "kasap" || (jailed.Contains(targetId) && !sinsiHit);
            bool bySmith = !byHeal && !immune && Smithed(k);
            if (byHeal || immune || bySmith)
            {
                lines.Add("🛡️ Kurt Adamlar saldırdı ama kurban hayatta kaldı.");
                if (byHeal) Healed(k); else if (bySmith) Shielded(k);
            }
            else if (k.Role == "pehlivan" && k.Uses > 0)
            {
                k.Uses--;
                lines.Add("🛡️ Kurt Adamlar saldırdı ama kurban hayatta kaldı.");
                Fx(room, k, "claw", null, "act");
                Fx(room, k, "armor", null, "act");
            }
            else
            {
                Die(k, "Kurt adam saldırısı");
                Fx(room, k, "claw", null, "act");
                foreach (var w in room.Players.Where(q => q.Alive && IsVamp(q) && !blocked.Contains(q.Token))) Fx(room, w, "feast", k.Name);
                lines.Add($"🩸 Sabah olduğunda {k.Name} ölü bulundu. Rolü: {Rn(k.Role)}.");
            }
        }
        if (n.Poison != null && !(n.Poisoner != null && blocked.Contains(n.Poisoner)))
        {
            var z = ById(room, n.Poison);
            bool zSmith = z != null && z.Alive && !jailed.Contains(z.Id) && Smithed(z);
            if (zSmith) Shielded(z!);
            if (z != null && z.Alive && !jailed.Contains(z.Id) && !zSmith)
            {
                Die(z, "Zehir");
                Fx(room, z, "poison", null, "act");
                Fx(room, ByToken(room, n.Poisoner), "brew", z.Name);
                lines.Add($"🧪 {z.Name} zehirlenerek ölü bulundu. Rolü: {Rn(z.Role)}.");
            }
        }
        // Rahip
        if (n.Exorcist != null && !blocked.Contains(n.Exorcist.By))
        {
            var pr = ByToken(room, n.Exorcist.By); var t = ById(room, n.Exorcist.Target);
            if (pr != null && pr.Alive && t != null && t.Alive)
            {
                if (PubRole(t.Role!) == n.Exorcist.Guess)
                {
                    Die(t, "Arındırma");
                    Fx(room, t, "purify", null, "act");
                    Fx(room, pr, "holy", t.Name);
                    lines.Add($"🕯️ Rahip bir rolü doğru bildi! {t.Name} ölü bulundu. Rolü: {Rn(t.Role)}.");
                }
                else
                {
                    Die(pr, "Vicdan azabı");
                    Fx(room, pr, "sorrow");
                    lines.Add($"🕯️ Rahip {pr.Name} vicdan azabıyla öldü.");
                }
            }
        }
        // Kasap
        foreach (var (tok, vid) in n.Kasap.ToList())
        {
            var ks = ByToken(room, tok); var v = ById(room, vid);
            if (ks == null || !ks.Alive || v == null || !v.Alive || blocked.Contains(tok)) continue;
            bool saved = vid == heal || jailed.Contains(vid);
            if (vid == heal) Healed(v);
            if (!saved && Smithed(v)) { saved = true; Shielded(v); }
            if (!saved && v.Role == "pehlivan" && v.Uses > 0) { v.Uses--; saved = true; Fx(room, v, "armor"); }
            if (saved) lines.Add("🔪 Bir bıçak saldırısı püskürtüldü, kurban hayatta kaldı.");
            else
            {
                Die(v, "Bıçak");
                Fx(room, v, "stab", null, "act");
                var letter = ks.Name.Length > 0 ? ks.Name[..(StringInfo.GetNextTextElementLength(ks.Name))].ToUpper(new CultureInfo("tr-TR")) : "?";
                lines.Add($"🔪 {v.Name} bıçaklanarak ölü bulundu. Rolü: {Rn(v.Role)}. Olay yerinde kanla yazılmış bir harf var: \"{letter}\".");
            }
        }
        if (n.Lawyer != null && !(n.LawyerBy != null && blocked.Contains(n.LawyerBy))) room.Shield = n.Lawyer;
        // Tellal
        if (n.Tellal != null && !blocked.Contains(n.Tellal.By))
        {
            var t = ById(room, n.Tellal.Target);
            if (t != null && t.Alive) { room.Marked = t.Id; Fx(room, ByToken(room, n.Tellal.By), "horn", t.Name); lines.Add($"📣 Tellal meydanda bir isim haykırdı: {t.Name}! Bugün {t.Name} için verilen oylar iki kat sayılacak."); }
        }
        // Mezarcı
        if (n.Grave != null && !blocked.Contains(n.Grave.By))
        {
            var gr = ByToken(room, n.Grave.By); var t = ById(room, n.Grave.Target);
            if (gr != null && gr.Alive && t != null && !t.Alive)
            {
                var cause = $"{t.Name} — ölüm sebebi: {(string.IsNullOrEmpty(t.DeathBy) ? "bilinmiyor" : t.DeathBy)}.";
                Res(gr, room.Round, "🪦 " + cause);
                Fx(room, gr, "grave", cause);
            }
        }
        // Cellat
        foreach (var q in room.Players)
        {
            var c = q.Cel;
            if (c == null || !q.Alive) continue;
            string? pk = n.Cellat != null && n.Cellat.By == q.Token && !blocked.Contains(q.Token) ? n.Cellat.Target : null;
            if (c.Stage == 1)
            {
                if (pk != null) c.Target = pk; c.Stage = 2; c.VotesLeft = 2;
                Res(q, room.Round, $"🪓 Hedefin kilitlendi: {ById(room, c.Target)!.Name}. 2 oylama içinde asılmalı.");
                Fx(room, q, "target", ById(room, c.Target)!.Name);
            }
            else if (c.Stage == 0 && pk != null)
            {
                c.Target = pk; c.Stage = 1;
                Res(q, room.Round, $"🪓 Hedefin: {ById(room, pk)!.Name}. Bir sonraki gece değiştirebilirsin, yoksa kilitlenir.");
            }
        }
        CellatUpdate(room, null, false);
        // Veba
        foreach (var q in room.Players) if (q.Sick != null && !q.Alive) q.Sick = null;
        if (heal != null)
        {
            var h = ById(room, heal);
            if (h != null && h.Sick != null)
            {
                h.Sick = null; Res(h, room.Round, "🌿 Hastalığın iyileşti.");
                if (!h.Fx.Any(f => f.Type == "healed")) Fx(room, h, "healed", "Hastalığın iyileşti!");
                var doc = ByToken(room, n.HealBy);
                if (doc != null && doc != h && !doc.Fx.Any(f => f.Type == "healed")) Fx(room, doc, "healed", $"{h.Name} kişisini hastalıktan kurtardın!");
            }
        }
        foreach (var q in Alive(room))
        {
            if (q.Sick == null) continue;
            var vb = ByToken(room, q.Sick.By);
            if (vb == null) { q.Sick = null; continue; }
            if (q.Sick.Stage + 1 >= 5)
            {
                Die(q, "Veba"); q.Sick = null;
                Fx(room, q, "plaguedeath", null, "act");
                lines.Add($"🦠 {q.Name} veba yüzünden ölü bulundu. Rolü: {Rn(q.Role)}.");
                continue;
            }
            if (++q.Sick.Stage == 3 && vb.Plague != null)
            {
                vb.Plague.Done.Add(q.Id);
                Res(vb, room.Round, $"🦠 {q.Name} hastalığı tamamladı ({vb.Plague.Done.Count}/3).");
                Fx(room, vb, "plague", $"{q.Name} · {vb.Plague.Done.Count}/3");
                if (vb.Plague.Done.Count >= 3) vb.Plague.Won = true;
            }
        }
        if (n.Plague != null && !blocked.Contains(n.Plague.By))
        {
            var t = ById(room, n.Plague.Target);
            if (t != null && t.Alive && !jailed.Contains(t.Id) && t.Id != heal) t.Sick = new Sick { Stage = 1, By = n.Plague.By };
        }
        if (dead.Count == 0) lines.Add(targetId != null ? "Kimse ölmedi." : "🌙 Sessiz bir gece geçti. Kimse ölmedi.");
        room.History.Add($"Gece {room.Round}: {string.Join(" ", lines)}");
        if (defer)
        {
            room.PendingDay = () => { room.Announce = lines; if (CheckWin(room)) return; StartDay(room); };
            return;
        }
        room.Announce = lines;
        if (CheckWin(room)) return;
        StartDay(room);
    }

    void StartDay(Room room, bool tie = false)
    {
        ClearTimer(room);
        room.Phase = "day";
        if (!tie) room.TieBreak = null;
        room.Prompt = tie ? "Beraberlik! Eşit oy alanlar kendini savunsun, sonra tekrar oylanacak." : Pick(Prompts);
        room.SkipVotes = new();
        StartTimer(room, tie ? room.Settings.ExtraTime : room.Settings.DayTime, () => { if (room.Phase == "day") StartVote(room); });
    }

    void StartVote(Room room)
    {
        ClearTimer(room);
        room.Phase = "vote";
        room.Votes = new(); room.LastVotes = null;
    }

    void CastVote(Room room, Player p, string? targetId)
    {
        if (room.Phase != "vote" || !p.Alive || targetId == null) return;
        if (targetId != "skip")
        {
            var t = ById(room, targetId);
            if (t == null || !t.Alive || t.Id == p.Id) return;
            if (room.TieBreak != null && !room.TieBreak.Contains(t.Id)) return;
        }
        room.Votes[p.Token] = targetId;
        if (Alive(room).All(a => room.Votes.ContainsKey(a.Token))) ResolveVote(room);
    }

    void ResolveVote(Room room)
    {
        var tally = new Dictionary<string, int>();
        var lines = new List<string>(); var detail = new List<string>();
        foreach (var a in Alive(room))
        {
            var v = room.Votes.TryGetValue(a.Token, out var vv) ? vv : "skip";
            int w = a.Role == "muhtar" ? 2 : 1;
            tally[v] = tally.GetValueOrDefault(v) + w;
        }
        if (room.Marked != null && tally.ContainsKey(room.Marked) && tally[room.Marked] > 0)
        {
            tally[room.Marked] *= 2;
        }
        room.LastVotes = tally.Where(kv => kv.Key != "skip").ToDictionary(kv => kv.Key, kv => kv.Value);
        foreach (var kv in tally.OrderByDescending(kv => kv.Value))
            detail.Add($"{(kv.Key == "skip" ? "Kimse" : ById(room, kv.Key)!.Name)}: {kv.Value}");
        var entries = tally.OrderByDescending(kv => kv.Value).ToList();
        var top = entries.Count > 0 ? entries[0] : default;
        bool tie = entries.Count > 1 && entries[1].Value == top.Value;
        Player? lynched = null;
        if (entries.Count > 0 && top.Key != "skip" && !tie) lynched = ById(room, top.Key);
        lines.Add("🗳️ Oylar: " + string.Join(" · ", detail));
        if (tie && room.TieBreak == null)
        {
            var cands = entries.Where(e => e.Value == top.Value && e.Key != "skip").Select(e => e.Key).ToList();
            var names = string.Join(" ve ", cands.Select(id => ById(room, id)!.Name));
            lines.Add($"⚖️ BERABERLİK! {names} eşit oy aldı. Ek tartışma süresi veriliyor, ardından tekrar oylanacak.");
            room.History.Add($"Gün {room.Round}: Beraberlik ({names}), tekrar oylama.");
            room.Announce = lines;
            room.TieBreak = cands;
            StartDay(room, true);
            return;
        }
        room.TieBreak = null;
        ClearFx(room);
        bool saved = lynched != null && room.Shield != null && room.Shield == lynched.Id;
        if (saved)
        {
            lines.Add($"⚖️ Han {lynched!.Name} kişisini asacaktı ama bir avukat araya girdi. Kimse asılmadı.");
            Fx(room, lynched, "gavel", "İpten döndün!");
            var law = ByToken(room, room.Night?.LawyerBy);
            if (law != null && law != lynched) Fx(room, law, "gavel", $"{lynched.Name} kişisini ipten aldın!");
            lynched = null;
        }
        else if (lynched != null)
        {
            lynched.Alive = false; lynched.DeathBy = "Asıldı";
            Fx(room, lynched, lynched.Role == "soytari" ? "jester" : "rope");
            lines.Add($"⚖️ Han {lynched.Name} kişisini astı. Rolü: {Rn(lynched.Role)}.");
        }
        else lines.Add(tie ? "⚖️ Tekrar beraberlik! Han karar veremedi, kimse asılmadı." : "⚖️ Han bir karara varamadı. Kimse asılmadı.");
        room.History.Add($"Gün {room.Round}: {lines[1]}");
        room.Announce = lines;
        room.Marked = null;
        CellatUpdate(room, lynched, true);
        if (lynched != null && lynched.Role == "soytari")
        {
            lynched.SoyWon = true;
            var voters = Alive(room).Where(a => room.Votes.TryGetValue(a.Token, out var x) && x == lynched.Id).ToList();
            lines.Add($"🤡 {lynched.Name} Soytarı'ydı! Han'ı kandırdı.");
            if (voters.Count > 0)
            {
                var v = Pick(voters);
                v.Alive = false; v.DeathBy = "Soytarı'nın laneti";
                Fx(room, v, "curse");
                lines.Add($"🃏 Soytarı'nın lanetiyle ona oy verenlerden biri de öldü: {v.Name}. Rolü: {Rn(v.Role)}.");
            }
        }
        if (CheckWin(room)) return;
        room.Round++;
        StartNight(room);
    }

    void CellatUpdate(Room room, Player? lynched, bool isVote)
    {
        foreach (var q in room.Players)
        {
            var c = q.Cel;
            if (c == null || c.Stage != 2 || c.Done || c.Failed) continue;
            var t = ById(room, c.Target);
            if (!q.Alive) { c.Failed = true; continue; }
            if (lynched != null && t != null && lynched.Id == t.Id) { c.Done = true; Fx(room, q, "axe", t.Name); Res(q, room.Round, "🪓 Hedefin asıldı! Görevi tamamladın (sonuç oyun sonunda açıklanacak)."); continue; }
            if (t == null || !t.Alive) { c.Failed = true; Res(q, room.Round, "🪓 Hedefin başka şekilde öldü, görevin başarısız."); continue; }
            if (isVote && --c.VotesLeft <= 0) { c.Failed = true; Res(q, room.Round, "🪓 Süre doldu, hedefin asılmadı. Görev başarısız."); }
        }
    }

    List<object> ExtraWinners(Room room)
    {
        var o = new List<object>();
        foreach (var p in room.Players)
        {
            if (p.Cel != null && (p.Cel.Done || room.Winner == "koy")) o.Add(new { name = p.Name, role = "cellat", why = p.Cel.Done ? "Hedefini astırdı" : "Köylülerle kazandı" });
            if (p.SoyWon) o.Add(new { name = p.Name, role = "soytari", why = "Asılarak Han'ı kandırdı" });
            if (p.Plague != null && p.Plague.Won) o.Add(new { name = p.Name, role = "vebali", why = "3 kişiyi hastalık sürecinden geçirdi" });
        }
        return o;
    }

    bool CheckWin(Room room)
    {
        var a = Alive(room);
        int v = a.Count(IsVamp); int o = a.Count - v;
        bool kasap = a.Any(p => p.Role == "kasap");
        bool cadi = a.Any(p => p.Role == "cadi"); // tarafsız: kasap gibi sona kalırsa tek başına kazanır
        string? w = null;
        if (kasap && a.Count <= 2) w = "kasap";
        else if (cadi && a.Count <= 2) w = "cadi";
        else if (v == 0 && !kasap && !cadi) w = "koy";
        else if (v > 0 && v >= o) w = "vampir";
        if (w == null) return false;
        ClearTimer(room);
        room.Phase = "over"; room.Winner = w;
        return true;
    }

    // ---------- istemciye giden görünüm ----------
    Dictionary<string, object?> ViewFor(Room room, Player p)
    {
        bool over = room.Phase == "over";
        string? myRole = p.Role == "sarhos" ? "kahin" : p.Role;
        var me = new Dictionary<string, object?>
        {
            ["id"] = p.Id, ["name"] = p.Name, ["role"] = myRole, ["alive"] = AliveV(room, p),
            ["sick"] = p.Sick?.Stage ?? 0,
            ["isHost"] = p.Token == room.HostToken, ["seerResults"] = p.SeerResults,
            // karakterler yoldayken kimse başına geleni görmez; eve dönünce, hâlâ gece iken oynar
            ["fx"] = room.Phase == "night" && room.Night?.Acting == true && !room.Night.Report ? p.Fx.Where(f => f.Ph != "act").ToList() : p.Fx
        };
        if (p.Role != null && Uses.ContainsKey(p.Role)) me["uses"] = p.Uses;
        if (p.Cel != null) me["cellat"] = new Dictionary<string, object?>
        {
            ["target"] = p.Cel.Target != null ? ById(room, p.Cel.Target)?.Name : null, ["stage"] = p.Cel.Stage,
            ["votesLeft"] = p.Cel.VotesLeft, ["done"] = p.Cel.Done, ["failed"] = p.Cel.Failed
        };
        if (p.Plague != null) me["vebali"] = new Dictionary<string, object?>
        {
            ["progress"] = p.Plague.Done.Count, ["won"] = p.Plague.Won,
            ["sickCount"] = room.Players.Count(q => q.Sick != null && q.Sick.By == p.Token)
        };
        var st = room.Settings;
        var view = new Dictionary<string, object?>
        {
            ["code"] = room.Code, ["phase"] = room.Phase, ["round"] = room.Round,
            ["settings"] = new Dictionary<string, object?>
            {
                ["dayTime"] = st.DayTime, ["nightTime"] = st.NightTime, ["extraTime"] = st.ExtraTime,
                ["roleMode"] = st.RoleMode, ["custom"] = st.Custom
            },
            ["timerEnd"] = room.TimerEnd, ["paused"] = room.Paused, ["timerRemaining"] = room.TimerRemaining,
            ["tieIds"] = room.TieBreak, ["announce"] = room.Announce, ["prompt"] = room.Prompt, ["winner"] = room.Winner,
            ["you"] = me, ["history"] = room.History, ["tutorial"] = room.Tutorial, ["quick"] = room.Quick.TakeLast(5).Select(q => new { id = q.Id, n = q.Name, k = q.K }).ToList(), ["lastVotes"] = room.LastVotes, ["extraWinners"] = over ? ExtraWinners(room) : new List<object>(),
            ["players"] = room.Players.Select(q => new Dictionary<string, object?>
            {
                ["id"] = q.Id, ["name"] = q.Name, ["look"] = q.Look, ["bot"] = q.IsBot, ["alive"] = AliveV(room, q), ["connected"] = q.Connected,
                ["isHost"] = q.Token == room.HostToken,
                ["role"] = (!AliveV(room, q) || over) ? q.Role : (q.Id == p.Id ? (q.Role == "sarhos" ? "kahin" : q.Role) : null)
            }).ToList(),
            ["minPlayers"] = 4, ["maxPlayers"] = 12
        };
        if (room.Phase != "lobby")
        {
            var rc = new Dictionary<string, int>();
            foreach (var r0 in room.Composition) { var r = PubRole(r0); rc[r] = rc.GetValueOrDefault(r) + 1; }
            view["roleCounts"] = rc;
            if (IsVamp(p))
                view["partners"] = room.Players.Where(q => IsVamp(q) && q.Id != p.Id).Select(q => new { id = q.Id, name = q.Name, alive = AliveV(room, q) }).ToList();
            if (room.Phase == "night" && AliveV(room, p) && room.Night != null)
            {
                view["night"] = new Dictionary<string, object?>
                {
                    ["done"] = room.Night.Done.Contains(p.Token),
                    ["lastHealed"] = room.LastHealed,
                    ["uses"] = p.Uses,
                    ["vampPicks"] = IsVamp(p)
                        ? room.Night.Vamp.Select(kv => new { by = ByToken(room, kv.Key)!.Name, target = ById(room, kv.Value)!.Name }).ToList<object>()
                        : new List<object>(),
                    ["doneCount"] = room.Night.Done.Count, ["total"] = Alive(room).Count,
                    ["acting"] = room.Night.Acting, ["slotSec"] = SlotSec(room), ["slots"] = ActSlots
                };
            }
            if (room.Phase == "day") { view["skipCount"] = room.SkipVotes.Count; view["iSkipped"] = room.SkipVotes.Contains(p.Token); }
            if (room.Phase == "vote")
            {
                view["voted"] = room.Votes.Count;
                view["myVote"] = room.Votes.TryGetValue(p.Token, out var mv) ? mv : null;
                view["totalVoters"] = Alive(room).Count;
            }
        }
        return view;
    }

    void ReassignHost(Room room)
    {
        var h = ByToken(room, room.HostToken);
        if (h != null && h.Connected) return;
        var c = room.Players.FirstOrDefault(q => q.Connected && !q.IsBot);
        if (c != null) room.HostToken = c.Token;
    }

    // ---------- bağlantı olayları ----------
    public void Handle(string connId, string ev, JsonElement data)
    {
        lock (_gate)
        {
            if (!_conns.TryGetValue(connId, out var cn)) _conns[connId] = cn = new Conn();
            void Err(string m) => Send(connId, "err", m);
            Player? Me() => cn.Room != null ? ByToken(cn.Room, cn.Token) : null;
            var room = cn.Room;

            switch (ev)
            {
                case "create":
                {
                    var name = CleanName(Str(data, "name"));
                    if (name == "") { Err("Bir isim yaz."); return; }
                    var token = Str(data, "token");
                    if (string.IsNullOrEmpty(token)) token = Rid();
                    var nr = NewRoom(token);
                    cn.Room = nr; cn.Token = token;
                    nr.Players.Add(new Player { Id = Rid(3), Token = token, Name = name, ConnId = connId });
                    Send(connId, "joined", new { token, code = nr.Code });
                    PushRoom(nr);
                    return;
                }
                case "local": // tek telefon: isimler oturma sırasıyla gelir
                {
                    if (data.ValueKind != JsonValueKind.Object || !data.TryGetProperty("names", out var ns) || ns.ValueKind != JsonValueKind.Array) return;
                    var names = ns.EnumerateArray().Select(x => CleanName(x.GetString())).Where(x => x != "").ToList();
                    if (names.Count < 4 || names.Count > 12) { Err("4-12 oyuncu gerekli."); return; }
                    if (names.Distinct(StringComparer.CurrentCultureIgnoreCase).Count() != names.Count) { Err("Aynı isim iki kez yazılmış."); return; }
                    var hostToken = Rid();
                    var nr = NewRoom(hostToken); var key = Rid(12);
                    nr.LocalKey = key; nr.Settings.DayTime = 0; nr.Settings.NightTime = 0; nr.Settings.ExtraTime = 0;
                    var mode = Str(data, "roleMode"); nr.Settings.RoleMode = mode == "adv" || mode == "custom" ? mode : "easy";
                    if (data.TryGetProperty("custom", out var lc) && lc.ValueKind == JsonValueKind.Object)
                        nr.Settings.Custom = CustomRoles.ToDictionary(r => r, r => Math.Max(0, Math.Min(SingleRoles.Contains(r) ? 1 : 4, lc.TryGetProperty(r, out var x) ? ParseInt(x) ?? 0 : 0)));
                    foreach (var nm in names) nr.Players.Add(new Player { Id = Rid(3), Token = nr.Players.Count == 0 ? hostToken : Rid(), Name = nm, Cards = true });
                    List<string>? roles; string? error = null;
                    if (nr.Settings.RoleMode == "custom") (roles, error) = BuildCustom(nr, names.Count); else roles = ComposeRoles(names.Count, nr.Settings.RoleMode);
                    if (error != null) { _rooms.Remove(nr.Code); Err(error); return; }
                    cn.Room = nr; cn.Token = null;
                    StartGame(nr, roles!);
                    Send(connId, "local", new { code = nr.Code, key, ids = nr.Players.Select(p => p.Id) });
                    return;
                }
                case "seat": // tek telefon: cihaz şu an hangi oyuncunun elinde
                {
                    var sr = room;
                    if (sr == null && _rooms.TryGetValue(Str(data, "code") ?? "", out var found)) sr = found; // kopan bağlantı geri geldi
                    if (sr?.LocalKey == null || Str(data, "key") != sr.LocalKey) { Err("Böyle bir oda yok."); return; }
                    var who = sr.Players.FirstOrDefault(p => p.Id == Str(data, "id"));
                    if (who == null) return;
                    foreach (var p in sr.Players) { p.ConnId = null; p.Connected = true; }
                    who.ConnId = connId; cn.Room = sr; cn.Token = who.Token;
                    PushRoom(sr);
                    return;
                }
                case "tutorial":
                {
                    var name = CleanName(Str(data, "name"));
                    if (name == "") name = "Misafir";
                    var token = Str(data, "token");
                    if (string.IsNullOrEmpty(token)) token = Rid();
                    var nr = NewRoom(token);
                    nr.Tutorial = true; nr.Settings.DayTime = 180; nr.Settings.NightTime = 120;
                    cn.Room = nr; cn.Token = token;
                    nr.Players.Add(new Player { Id = Rid(3), Token = token, Name = name, ConnId = connId });
                    foreach (var bn in new[] { "Bot Ayşe", "Bot Cem", "Bot Elif" }) nr.Players.Add(new Player { Id = Rid(3), Token = Rid(), Name = bn, IsBot = true });
                    Send(connId, "joined", new { token, code = nr.Code });
                    StartGame(nr, new List<string> { "kahin", "vampir", "hekim", "koylu" }, false);
                    PushRoom(nr);
                    return;
                }
                case "join":
                {
                    var code = (Str(data, "code") ?? "").ToUpperInvariant().Trim();
                    if (!_rooms.TryGetValue(code, out var r)) { Err("Böyle bir oda yok."); return; }
                    var t = Str(data, "token");
                    var existing = !string.IsNullOrEmpty(t) ? ByToken(r, t) : null;
                    if (existing != null)
                    {
                        cn.Room = r; cn.Token = t; existing.ConnId = connId; existing.Connected = true;
                        Send(connId, "joined", new { token = t, code });
                        PushRoom(r);
                        return;
                    }
                    var name = CleanName(Str(data, "name"));
                    if (name == "") { Err("Bir isim yaz."); return; }
                    if (r.Phase != "lobby") { Err("Oyun çoktan başladı."); return; }
                    if (r.Players.Count >= 12) { Err("Oda dolu (12 kişi)."); return; }
                    if (r.Players.Any(p => string.Equals(p.Name, name, StringComparison.OrdinalIgnoreCase))) { Err("Bu isim alınmış."); return; }
                    var token = Rid();
                    cn.Room = r; cn.Token = token;
                    r.Players.Add(new Player { Id = Rid(3), Token = token, Name = name, ConnId = connId });
                    Send(connId, "joined", new { token, code });
                    PushRoom(r);
                    return;
                }
            }

            var p0 = Me(); if (p0 == null || room == null) return;
            bool isHost = cn.Token == room.HostToken;

            switch (ev)
            {
                case "settings":
                {
                    if (!isHost || room.Phase != "lobby" || data.ValueKind != JsonValueKind.Object) return;
                    var s = room.Settings;
                    int Secs(JsonElement v, int min, int max, int cur)
                    {
                        var i = ParseInt(v); if (i == null) return cur;
                        return i == 0 ? 0 : Math.Max(min, Math.Min(max, i.Value));
                    }
                    if (data.TryGetProperty("dayTime", out var a1)) s.DayTime = Secs(a1, 30, 900, s.DayTime);
                    if (data.TryGetProperty("nightTime", out var a2)) s.NightTime = Secs(a2, 15, 300, s.NightTime);
                    if (data.TryGetProperty("extraTime", out var a3)) s.ExtraTime = Secs(a3, 15, 300, s.ExtraTime);
                    var rm = Str(data, "roleMode");
                    if (rm == "easy" || rm == "adv" || rm == "custom") s.RoleMode = rm;
                    if (data.TryGetProperty("custom", out var cu) && cu.ValueKind == JsonValueKind.Object)
                    {
                        var c = new Dictionary<string, int>();
                        foreach (var r in CustomRoles)
                        {
                            int val = cu.TryGetProperty(r, out var x) ? (ParseInt(x) ?? 0) : 0;
                            c[r] = Math.Max(0, Math.Min(SingleRoles.Contains(r) ? 1 : 4, val));
                        }
                        s.Custom = c;
                    }
                    PushRoom(room);
                    return;
                }
                case "start":
                {
                    if (!isHost || room.Phase != "lobby") return;
                    if (room.Players.Count < 4) { Err("En az 4 oyuncu gerekli."); return; }
                    var n = room.Players.Count;
                    List<string>? roles; string? error = null;
                    if (room.Settings.RoleMode == "custom") (roles, error) = BuildCustom(room, n); else roles = ComposeRoles(n, room.Settings.RoleMode);
                    if (error != null) { Err(error); return; }
                    StartGame(room, roles!); PushRoom(room);
                    return;
                }
                case "pause": if (isHost) { TogglePause(room); PushRoom(room); } return;
                case "extend": if (isHost) { ExtendTimer(room, 30); PushRoom(room); } return;
                case "night":
                {
                    List<string>? targets = null;
                    if (data.ValueKind == JsonValueKind.Object && data.TryGetProperty("targets", out var tg) && tg.ValueKind == JsonValueKind.Array)
                        targets = tg.EnumerateArray().Where(e => e.ValueKind == JsonValueKind.String).Select(e => e.GetString()!).ToList();
                    NightAction(room, p0, Str(data, "target"), targets, Str(data, "guess"));
                    PushRoom(room);
                    return;
                }
                case "skipDay":
                {
                    if (room.Phase != "day" || !p0.Alive) return;
                    room.SkipVotes.Add(p0.Token);
                    if (room.Tutorial) foreach (var b in Alive(room).Where(q => q.IsBot)) room.SkipVotes.Add(b.Token);
                    if (room.SkipVotes.Count * 2 > Alive(room).Count) StartVote(room);
                    PushRoom(room);
                    return;
                }
                case "quick":
                {
                    if (!p0.Alive || room.Tutorial || (room.Phase != "day" && room.Phase != "vote")) return;
                    var k = ParseInt(data.ValueKind == JsonValueKind.Object && data.TryGetProperty("k", out var kk) ? kk : default);
                    if (k == null || k < 0 || k > 9) return;
                    var now = Now(); if (now - p0.LastQuick < 1500) return; p0.LastQuick = now;
                    room.Quick.Add((p0.Id, p0.Name, k.Value)); if (room.Quick.Count > 30) room.Quick.RemoveAt(0);
                    PushRoom(room); return;
                }
                case "cards": p0.Cards = data.ValueKind == System.Text.Json.JsonValueKind.Object && data.TryGetProperty("on", out var on) && on.ValueKind == System.Text.Json.JsonValueKind.True; return;
                case "look":
                {
                    var lk = Str(data, "look");
                    p0.Look = string.IsNullOrEmpty(lk) || lk.Length > 24 || !lk.All(ch => char.IsLetterOrDigit(ch) || ch == '_') ? null : lk;
                    PushRoom(room); return;
                }
                case "addBot":
                {
                    if (!isHost || room.Phase != "lobby" || room.Players.Count >= 12) return;
                    var nm = BotNames.FirstOrDefault(n => room.Players.All(q => q.Name != n)) ?? "Bot " + Rid(1);
                    room.Players.Add(new Player { Id = Rid(3), Token = Rid(), Name = nm, IsBot = true });
                    PushRoom(room); return;
                }
                case "removeBots":
                    if (isHost && room.Phase == "lobby") { room.Players = room.Players.Where(q => !q.IsBot).ToList(); PushRoom(room); }
                    return;
                case "vote":
                    CastVote(room, p0, Str(data, "target")); PushRoom(room); return;
                case "force":
                {
                    if (!isHost) return;
                    if (room.Phase == "day") StartVote(room);
                    else if (room.Phase == "intro") StartNight(room);
                    else if (room.Phase == "night")
                    {
                        if (room.Night!.Acting) FinishNight(room); else BeginActing(room);
                    }
                    else if (room.Phase == "vote") ResolveVote(room);
                    PushRoom(room);
                    return;
                }
                case "leave":
                {
                    var rr = room;
                    if (rr.Phase == "lobby") rr.Players = rr.Players.Where(q => q != p0).ToList();
                    else { p0.Connected = false; p0.ConnId = null; }
                    cn.Room = null; cn.Token = null;
                    Send(connId, "left", new { });
                    ReassignHost(rr);
                    if (rr.Players.All(q => !q.Connected || q.IsBot)) { ClearTimer(rr); _rooms.Remove(rr.Code); } else PushRoom(rr);
                    return;
                }
                case "again":
                {
                    if (!isHost || room.Phase != "over") return;
                    ClearTimer(room);
                    room.Phase = "lobby"; room.Winner = null; room.Announce = new(); room.TieBreak = null;
                    room.Players = room.Players.Where(q => q.Connected).ToList();
                    foreach (var q in room.Players) { q.Role = null; q.Alive = true; }
                    PushRoom(room);
                    return;
                }
            }
        }
    }

    Room NewRoom(string hostToken)
    {
        string code;
        const string letters = "ABCDEFGHJKLMNPRSTUVYZ";
        do { code = new string(Enumerable.Range(0, 4).Select(_ => letters[Random.Shared.Next(letters.Length)]).ToArray()); } while (_rooms.ContainsKey(code));
        var room = new Room { Code = code, HostToken = hostToken };
        _rooms[code] = room;
        return room;
    }

    public void Disconnect(string connId)
    {
        Room? r; Player? p;
        lock (_gate)
        {
            if (!_conns.Remove(connId, out var cn)) return;
            r = cn.Room; p = r != null ? ByToken(r, cn.Token) : null;
            // Eski bağlantı, aynı oyuncunun yeni bağlantısından sonra kapanırsa yeni bağlantıyı bozmasın
            if (r == null || p == null || p.ConnId != connId) return;
            if (r.LocalKey != null) // tek telefon: ekran kapanabilir; kimseyi düşürme, uzun süre dönülmezse odayı sil
            {
                p.ConnId = null; var lr = r;
                _ = Task.Run(async () => { await Task.Delay(TimeSpan.FromHours(2)); lock (_gate) { if (_rooms.ContainsKey(lr.Code) && lr.Players.All(q => q.ConnId == null)) { ClearTimer(lr); _rooms.Remove(lr.Code); } } });
                return;
            }
            p.Connected = false; p.ConnId = null;
            PushRoom(r);
            // Kurucu düştüyse kısa süre (yenileme payı) sonra yetki bağlı ilk oyuncuya geçer
            _ = Task.Run(async () =>
            {
                await Task.Delay(8000);
                lock (_gate) { if (!p.Connected && _rooms.ContainsKey(r.Code)) { ReassignHost(r); PushRoom(r); } }
            });
            int delay = r.Phase == "lobby" ? 45000 : 20000;
            _ = Task.Run(async () =>
            {
                await Task.Delay(delay);
                lock (_gate)
                {
                    if (p.Connected || !_rooms.ContainsKey(r.Code)) return;
                    if (r.Phase == "lobby") r.Players = r.Players.Where(q => q != p).ToList();
                    ReassignHost(r);
                    PushRoom(r);
                }
            });
            if (r.Players.All(q => !q.Connected || q.IsBot))
            {
                _ = Task.Run(async () =>
                {
                    await Task.Delay(TimeSpan.FromMinutes(30));
                    lock (_gate)
                    {
                        if (r.Players.All(q => !q.Connected || q.IsBot)) { ClearTimer(r); _rooms.Remove(r.Code); }
                    }
                });
            }
        }
    }
}
