Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public static class ViaWin {
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr hWnd, ref POINT point);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetCursorInfo(ref CURSORINFO info);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr SetFocus(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern void SwitchToThisWindow(IntPtr hWnd, bool fAltTab);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc proc, IntPtr param);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);

  public delegate bool EnumProc(IntPtr hWnd, IntPtr param);

  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)]
  public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)]
  public struct CURSORINFO { public int cbSize; public int flags; public IntPtr hCursor; public POINT ptScreenPos; }

  public static bool RShiftDown() { return (GetAsyncKeyState(0xA1) & 0x8000) != 0; }

  public static IntPtr FindGameWindow(uint pid) {
    IntPtr best = IntPtr.Zero;
    int bestArea = -1;
    EnumWindows((h, param) => {
      uint owner;
      GetWindowThreadProcessId(h, out owner);
      if (owner != pid || !IsWindowVisible(h)) return true;
      StringBuilder title = new StringBuilder(256);
      GetWindowText(h, title, 256);
      string t = title.ToString();
      if (t.IndexOf("via dlc", StringComparison.OrdinalIgnoreCase) < 0) return true;
      RECT r;
      GetWindowRect(h, out r);
      int area = Math.Max(0, r.Right - r.Left) * Math.Max(0, r.Bottom - r.Top);
      if (area > bestArea) { bestArea = area; best = h; }
      return true;
    }, IntPtr.Zero);
    return best;
  }

  public static bool IsForeground(IntPtr hWnd) {
    return hWnd != IntPtr.Zero && GetForegroundWindow() == hWnd;
  }

  public static string Query(long value) {
    IntPtr h = new IntPtr(value);
    RECT c, w;
    POINT p = new POINT();
    bool ok = GetClientRect(h, out c) && ClientToScreen(h, ref p);
    GetWindowRect(h, out w);
    int cw = ok ? c.Right - c.Left : 0;
    int ch = ok ? c.Bottom - c.Top : 0;
    CURSORINFO ci = new CURSORINFO();
    ci.cbSize = Marshal.SizeOf(typeof(CURSORINFO));
    bool showing = true;
    if (GetCursorInfo(ref ci)) showing = (ci.flags & 1) != 0;
    return string.Format("W|{0}|{1}|{2}|{3}|{4}|{5}|{6}|{7}|{8}|{9}|{10}|{11}|{12}",
      value, p.X, p.Y, cw, ch,
      w.Left, w.Top, w.Right - w.Left, w.Bottom - w.Top,
      IsIconic(h) ? 1 : 0, IsWindowVisible(h) ? 1 : 0, showing ? 1 : 0,
      IsForeground(h) ? 1 : 0);
  }

  public static void ActivateWindow(long hwndValue) {
    IntPtr h = new IntPtr(hwndValue);
    if (!IsWindow(h) || IsIconic(h) || !IsWindowVisible(h)) return;
    if (GetForegroundWindow() == h) return;
    uint pid;
    IntPtr fg = GetForegroundWindow();
    uint fgThread = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out pid) : 0;
    uint targetThread = GetWindowThreadProcessId(h, out pid);
    uint curThread = GetCurrentThreadId();
    if (fgThread != 0 && fgThread != curThread) AttachThreadInput(curThread, fgThread, true);
    if (targetThread != 0 && targetThread != curThread) AttachThreadInput(curThread, targetThread, true);
    BringWindowToTop(h);
    SetForegroundWindow(h);
    SetFocus(h);
    if (GetForegroundWindow() != h) SwitchToThisWindow(h, true);
    if (targetThread != 0 && targetThread != curThread) AttachThreadInput(curThread, targetThread, false);
    if (fgThread != 0 && fgThread != curThread) AttachThreadInput(curThread, fgThread, false);
  }

  public static void ActivateGame(long gameHwndValue, bool centerCursor) {
    IntPtr h = new IntPtr(gameHwndValue);
    if (!IsWindow(h) || IsIconic(h) || !IsWindowVisible(h)) return;
    int cx = 0, cy = 0;
    bool haveCenter = false;
    if (centerCursor) {
      RECT c; POINT p = new POINT();
      if (GetClientRect(h, out c) && ClientToScreen(h, ref p)) {
        int w = c.Right - c.Left;
        int hh = c.Bottom - c.Top;
        cx = p.X + w / 2;
        cy = p.Y + hh / 2;
        SetCursorPos(cx, cy);
        haveCenter = true;
      }
    }
    if (GetForegroundWindow() != h) {
      ShowWindow(h, 9);
      uint pid;
      IntPtr fg = GetForegroundWindow();
      uint fgThread = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out pid) : 0;
      uint targetThread = GetWindowThreadProcessId(h, out pid);
      uint curThread = GetCurrentThreadId();
      if (fgThread != 0 && fgThread != curThread) AttachThreadInput(curThread, fgThread, true);
      if (targetThread != 0 && targetThread != curThread) AttachThreadInput(curThread, targetThread, true);
      BringWindowToTop(h);
      SetForegroundWindow(h);
      SetFocus(h);
      if (GetForegroundWindow() != h) SwitchToThisWindow(h, true);
      if (targetThread != 0 && targetThread != curThread) AttachThreadInput(curThread, targetThread, false);
      if (fgThread != 0 && fgThread != curThread) AttachThreadInput(curThread, fgThread, false);
    }
    if (haveCenter) {
      Thread.Sleep(35);
      SetCursorPos(cx, cy);
    }
  }
}
"@

$prev = $false
$i = 0
$gameHwnd = [long]0
$cmdFile = Join-Path $env:TEMP 'via-clickgui-cmd.txt'

while ($true) {
  $down = [ViaWin]::RShiftDown()
  if ($down -and -not $prev) {
    $fgOk = $false
    if ($gameHwnd -ne 0) { $fgOk = [ViaWin]::IsForeground([IntPtr]$gameHwnd) }
    if (-not $fgOk) {
      $pp = $null
      try { $pp = Get-Process -Name 'horizon-client' -ErrorAction SilentlyContinue | Select-Object -First 1 } catch {}
      if ($pp) {
        $fh = [ViaWin]::FindGameWindow([uint32]$pp.Id).ToInt64()
        if ($fh -ne 0) {
          $gameHwnd = $fh
          $fgOk = [ViaWin]::IsForeground([IntPtr]$fh)
        }
      }
    }
    if ($fgOk) {
      [Console]::Out.WriteLine([ViaWin]::Query($gameHwnd))
      [Console]::Out.WriteLine('K')
      [Console]::Out.Flush()
    }
  }
  $prev = $down

  if (($i % 4) -eq 0) {
    $p = $null
    try { $p = Get-Process -Name 'horizon-client' -ErrorAction SilentlyContinue | Select-Object -First 1 } catch {}
    $found = [long]0
    if ($p) { $found = [ViaWin]::FindGameWindow([uint32]$p.Id).ToInt64() }
    if ($found -ne 0) {
      $gameHwnd = $found
      [Console]::Out.WriteLine([ViaWin]::Query($gameHwnd))
    } else {
      $gameHwnd = [long]0
      [Console]::Out.WriteLine('N')
    }
    [Console]::Out.Flush()
  }

  if (Test-Path -LiteralPath $cmdFile) {
    $cmd = ''
    try {
      $cmd = [IO.File]::ReadAllText($cmdFile).Trim()
      Remove-Item -LiteralPath $cmdFile -Force -ErrorAction SilentlyContinue
    } catch { $cmd = '' }
    if ($cmd.StartsWith('A|')) {
      $targetHwnd = [long]0
      try { $targetHwnd = [long]$cmd.Substring(2) } catch { $targetHwnd = [long]0 }
      if ($targetHwnd -ne 0) { [ViaWin]::ActivateWindow($targetHwnd) }
    } elseif ($gameHwnd -ne 0) {
      if ($cmd -eq 'F|1') { [ViaWin]::ActivateGame($gameHwnd, $true) }
      elseif ($cmd -eq 'F|0') { [ViaWin]::ActivateGame($gameHwnd, $false) }
    }
  }

  $i++
  Start-Sleep -Milliseconds 5
}
