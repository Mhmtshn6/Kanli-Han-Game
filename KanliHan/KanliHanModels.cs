using System.Text.Json;

namespace MehmetSahinStore.KanliHan;

public class Visit { public string By = ""; public string Target = ""; }
public class Sage { public string By = ""; public string A = ""; public string B = ""; }
public class Exorcism { public string By = ""; public string Target = ""; public string Guess = ""; }
public class SeerResult { public int Round { get; set; } public string Text { get; set; } = ""; }
public class FxEvent { public int Id { get; set; } public string Type { get; set; } = ""; public string? Text { get; set; } public string Ph { get; set; } = "day"; }
public class Sick { public int Stage; public string By = ""; }
public class Cel { public int Stage; public string? Target; public int VotesLeft = 2; public bool Done; public bool Failed; }
public class Plague { public HashSet<string> Done = new(); public bool Won; }

public class Player
{
    public string Id = "";
    public string Token = "";
    public string Name = "";
    public bool IsBot; // deneme botu: sunucu kendi oynatır
    public string? Look; // oyuncunun seçtiği kozmetik karakter (rol bilgisi taşımaz)
    public string? ConnId;
    public bool Connected = true;
    public bool Alive = true;
    public string? Role;
    public List<SeerResult> SeerResults = new();
    public int Uses;
    public Sick? Sick;
    public string? DeathBy;
    public Cel? Cel;
    public Plague? Plague;
    public bool SoyWon;
    public long LastQuick;
    public bool Cards; // kartlı (animasyonsuz) görünüm
    public List<FxEvent> Fx = new(); // sadece bu oyuncunun göreceği ekran efektleri
}

public class Night
{
    public Dictionary<string, string> Vamp = new();
    public string? Heal, HealBy;
    public Dictionary<string, string> Seer = new();
    public string? Poison, Poisoner;
    public Exorcism? Exorcist;
    public string? Lawyer, LawyerBy;
    public Dictionary<string, string> Kasap = new();
    public Visit? Jail, Seal, Smith, Tellal, Oil, Grave, Plague, Cellat;
    public Sage? Sage;
    public HashSet<string> Spent = new(), Acted = new(), Done = new();
    public bool Acting; // seçim bitti: hamleler sırayla oynatılıyor
    public bool Report; // herkes eve döndü: başına gelen sahneler hâlâ gece iken gösterilir
}

public class RoomSettings
{
    public int DayTime = 180, NightTime = 60, ExtraTime = 60;
    public string RoleMode = "easy";
    public Dictionary<string, int> Custom = new() { ["vampir"] = 1, ["hekim"] = 1, ["kahin"] = 1 };
}

public class Room
{
    public string? LocalKey; // tek telefon modu: bütün oyuncular aynı cihazdan oynar (null = normal oda)
    public string Code = "";
    public string HostToken = "";
    public List<Player> Players = new();
    public string Phase = "lobby";
    public int Round;
    public RoomSettings Settings = new();
    public List<string>? TieBreak;
    public Night? Night;
    public string? LastHealed;
    public Dictionary<string, string> Votes = new();
    public HashSet<string> SkipVotes = new();
    public string BotKey = ""; // sadece ölülerin gördüğü sohbet
    public long? TimerEnd;
    public Timer? Timer;
    public int TimerGen;
    public Action? TimerCb;
    public bool Paused;
    public long? TimerRemaining;
    public List<string> Announce = new();
    public string Prompt = "";
    public string? Winner;
    public List<string> History = new();
    public List<string> Composition = new();
    public string? Shield;
    public string? Marked;
    public int FxSeq;
    public bool Tutorial;
    public Action? PendingDay; // hamleler oynarken sonuç hesaplanmış ama sabaha geçiş bekliyor
    public HashSet<string>? AliveSnap; // hamle aşamasında oyunculara gösterilen (sonuçtan önceki) canlı listesi
    public List<(string Id, string Name, int K)> Quick = new();
    public Dictionary<string, int>? LastVotes;
}

public class Conn { public Room? Room; public string? Token; }
