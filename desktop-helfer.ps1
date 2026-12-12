# DesktopDogs – Helfer: meldet sichtbare Fenster, Vollbild, Tonpegel und Mitteilungen als Textzeilen.
# Liest nichts aus den Fenstern außer Lage, Klasse und (nur für die Mitteilungserkennung) den Titel der Windows-Mitteilungsfläche;
# vom Desktop nur die Namen der Symbole, um die Lage des Papierkorbs zu finden.
param([uint32]$Eigen = 0)
$quelle = @'
using System; using System.Text; using System.Threading; using System.Runtime.InteropServices;
public static class DH {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO i);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int n);
  [DllImport("dwmapi.dll", EntryPoint = "DwmGetWindowAttribute")] static extern int DwmGetInt(IntPtr h, int a, out int v, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr p, IntPtr c, string k, string t);
  [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint ms, out IntPtr erg);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref PT p);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint r, bool e, uint pid);
  [DllImport("kernel32.dll")] static extern IntPtr VirtualAllocEx(IntPtr p, IntPtr a, IntPtr n, uint t, uint s);
  [DllImport("kernel32.dll")] static extern bool VirtualFreeEx(IntPtr p, IntPtr a, IntPtr n, uint t);
  [DllImport("kernel32.dll")] static extern bool ReadProcessMemory(IntPtr p, IntPtr a, byte[] b, IntPtr n, out IntPtr g);
  [DllImport("kernel32.dll")] static extern bool WriteProcessMemory(IntPtr p, IntPtr a, byte[] b, IntPtr n, out IntPtr g);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHQueryRecycleBin(string wurzel, ref RBINFO i);
  [StructLayout(LayoutKind.Sequential)] struct PT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct RBINFO { public int cb; public long groesse; public long zahl; }
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int cb; public RECT m; public RECT w; public uint f; }

  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator { }
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator { int Unbenutzt(); [PreserveSig] int GetDefaultAudioEndpoint(int fluss, int rolle, out IMMDevice geraet); }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice { [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
  [Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioMeterInformation { [PreserveSig] int GetPeakValue(out float pegel); }

  static uint eigen; static StringBuilder zeile; static bool mitteilung; static IntPtr vorn;
  static string Klasse(IntPtr h) { var s = new StringBuilder(160); GetClassName(h, s, 160); return s.ToString(); }

  static bool Jedes(IntPtr h, IntPtr l) {
    if (!IsWindowVisible(h) || IsIconic(h)) return true;
    int verborgen; if (DwmGetInt(h, 14, out verborgen, 4) == 0 && verborgen != 0) return true;
    uint pid; GetWindowThreadProcessId(h, out pid); if (pid == eigen) return true;
    string k = Klasse(h);
    if (k == "Windows.UI.Core.CoreWindow") { // Mitteilungsfläche von Windows
      var t = new StringBuilder(120); GetWindowText(h, t, 120); string titel = t.ToString();
      if (titel.IndexOf("enachrichtigung", StringComparison.OrdinalIgnoreCase) >= 0 || titel.IndexOf("notification", StringComparison.OrdinalIgnoreCase) >= 0) mitteilung = true;
      return true;
    }
    if (k == "Progman" || k == "WorkerW" || k == "Shell_TrayWnd" || k == "Shell_SecondaryTrayWnd") return true;
    if ((GetWindowLong(h, -20) & 0x80) != 0) return true; // Werkzeugfenster
    RECT r; if (DwmGetWindowAttribute(h, 9, out r, 16) != 0 && !GetWindowRect(h, out r)) return true;
    if (r.R - r.L < 120 || r.B - r.T < 60) return true;
    zeile.Append(h.ToInt64()).Append(',').Append(r.L).Append(',').Append(r.T).Append(',').Append(r.R - r.L).Append(',').Append(r.B - r.T).Append(',').Append(IsZoomed(h) ? 1 : 0).Append(h == vorn ? ",1" : ",0").Append(';');
    return true;
  }

  static float Pegel() {
    try {
      var e = (IMMDeviceEnumerator)(new MMDeviceEnumerator()); IMMDevice g;
      if (e.GetDefaultAudioEndpoint(0, 1, out g) != 0) return 0;
      Guid iid = typeof(IAudioMeterInformation).GUID; object o;
      if (g.Activate(ref iid, 23, IntPtr.Zero, out o) != 0) return 0;
      float p; ((IAudioMeterInformation)o).GetPeakValue(out p);
      Marshal.ReleaseComObject(o); Marshal.ReleaseComObject(g); Marshal.ReleaseComObject(e);
      return p;
    } catch { return 0; }
  }

  // Lage des Papierkorb-Symbols auf dem Desktop (Bildschirmpunkte) und ob etwas darin liegt: "x,y,1"
  static string Papierkorb() {
    if (IntPtr.Size != 8) return "";
    IntPtr proz = IntPtr.Zero, fern = IntPtr.Zero;
    try {
      IntPtr def = FindWindowEx(FindWindowEx(IntPtr.Zero, IntPtr.Zero, "Progman", null), IntPtr.Zero, "SHELLDLL_DefView", null), w = IntPtr.Zero;
      for (int i = 0; def == IntPtr.Zero && i < 40; i++) { w = FindWindowEx(IntPtr.Zero, w, "WorkerW", null); if (w == IntPtr.Zero) break; def = FindWindowEx(w, IntPtr.Zero, "SHELLDLL_DefView", null); }
      IntPtr lv = FindWindowEx(def, IntPtr.Zero, "SysListView32", null); if (lv == IntPtr.Zero) return "";
      uint pid; GetWindowThreadProcessId(lv, out pid);
      proz = OpenProcess(0x0038, false, pid); if (proz == IntPtr.Zero) return "";
      fern = VirtualAllocEx(proz, IntPtr.Zero, new IntPtr(1024), 0x3000, 0x04); if (fern == IntPtr.Zero) return "";
      IntPtr erg, n;
      if (SendMessageTimeout(lv, 0x1004, IntPtr.Zero, IntPtr.Zero, 2, 300, out erg) == IntPtr.Zero) return "";
      int zahl = Math.Min(erg.ToInt32(), 400);
      for (int i = 0; i < zahl; i++) {
        var eintrag = new byte[88];
        BitConverter.GetBytes(fern.ToInt64() + 128).CopyTo(eintrag, 24); BitConverter.GetBytes(200).CopyTo(eintrag, 32);
        WriteProcessMemory(proz, fern, eintrag, new IntPtr(88), out n);
        if (SendMessageTimeout(lv, 0x1073, new IntPtr(i), fern, 2, 300, out erg) == IntPtr.Zero) return "";
        var text = new byte[400]; ReadProcessMemory(proz, new IntPtr(fern.ToInt64() + 128), text, new IntPtr(400), out n);
        string name = Encoding.Unicode.GetString(text); int ende = name.IndexOf('\0'); if (ende >= 0) name = name.Substring(0, ende);
        if (name != "Papierkorb" && name != "Recycle Bin") continue;
        if (SendMessageTimeout(lv, 0x1010, new IntPtr(i), new IntPtr(fern.ToInt64() + 600), 2, 300, out erg) == IntPtr.Zero) return "";
        var ort = new byte[8]; ReadProcessMemory(proz, new IntPtr(fern.ToInt64() + 600), ort, new IntPtr(8), out n);
        var p = new PT(); p.X = BitConverter.ToInt32(ort, 0); p.Y = BitConverter.ToInt32(ort, 4); ClientToScreen(lv, ref p);
        var rb = new RBINFO(); rb.cb = Marshal.SizeOf(typeof(RBINFO)); bool voll = SHQueryRecycleBin(null, ref rb) == 0 && rb.zahl > 0;
        return p.X + "," + p.Y + "," + (voll ? 1 : 0);
      }
      return "";
    } catch { return ""; }
    finally { if (fern != IntPtr.Zero) VirtualFreeEx(proz, fern, IntPtr.Zero, 0x8000); if (proz != IntPtr.Zero) CloseHandle(proz); }
  }

  static bool Vollbild() {
    if (vorn == IntPtr.Zero) return false;
    uint pid; GetWindowThreadProcessId(vorn, out pid); if (pid == eigen) return false;
    string k = Klasse(vorn); if (k == "Progman" || k == "WorkerW" || k == "Shell_TrayWnd") return false;
    RECT r; if (!GetWindowRect(vorn, out r)) return false;
    var mi = new MONITORINFO(); mi.cb = Marshal.SizeOf(typeof(MONITORINFO));
    if (!GetMonitorInfo(MonitorFromWindow(vorn, 2), ref mi)) return false;
    return r.L <= mi.m.L && r.T <= mi.m.T && r.R >= mi.m.R && r.B >= mi.m.B;
  }

  // Befehle vom Hauptprogramm: „schieb <Fenster> <dx> <dy>“ rückt ein Fenster um ein paar Bildpunkte.
  static void Befehle() {
    string z;
    while ((z = Console.In.ReadLine()) != null) {
      try {
        var t = z.Split(' ');
        if (t.Length == 4 && t[0] == "schieb") {
          var h = new IntPtr(long.Parse(t[1])); RECT r;
          if (IsWindow(h) && !IsZoomed(h) && !IsIconic(h) && GetWindowRect(h, out r))
            SetWindowPos(h, IntPtr.Zero, r.L + int.Parse(t[2]), r.T + int.Parse(t[3]), 0, 0, 0x0001 | 0x0004 | 0x0010); // ohne Größe, Reihenfolge, Aktivierung
        }
      } catch { }
    }
    Environment.Exit(0); // Hauptprogramm ist weg
  }

  public static void Lauf(uint pid) {
    eigen = pid; SetProcessDPIAware();
    var b = new Thread(Befehle); b.IsBackground = true; b.Start();
    EnumProc f = Jedes; int n = 0; float pegel = 0; string korb = "";
    while (true) {
      zeile = new StringBuilder(2048); mitteilung = false; vorn = GetForegroundWindow();
      EnumWindows(f, IntPtr.Zero);
      pegel = Math.Max(pegel * 0.6f, Pegel());
      if (n % 90 == 4) korb = Papierkorb();
      if (++n % 2 == 0) { Console.Out.WriteLine("p=" + korb + "|v=" + (Vollbild() ? 1 : 0) + "|a=" + pegel.ToString("0.000", System.Globalization.CultureInfo.InvariantCulture) + "|n=" + (mitteilung ? 1 : 0) + "|w=" + zeile); Console.Out.Flush(); }
      Thread.Sleep(170);
    }
  }
}
'@
Add-Type -TypeDefinition $quelle
[DH]::Lauf($Eigen)
