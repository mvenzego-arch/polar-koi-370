Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Threading;
public static class ViaWin {
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr hWnd, ref POINT point);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetCursorInfo(ref CURSORINFO info);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT point);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);

  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)]
  public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)]
  public struct CURSORINFO { public int cbSize; public int flags; public IntPtr hCursor; public POINT ptScreenPos; }

  public static bool RShiftDown() { return (GetAsyncKeyState(0xA1) & 0x8000) != 0; }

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
    return string.Format("W|{0}|{1}|{2}|{3}|{4}|{5}|{6}|{7}|{8}|{9}|{10}|{11}",
      value, p.X, p.Y, cw, ch,
      w.Left, w.Top, w.Right - w.Left, w.Bottom - w.Top,
      IsIconic(h) ? 1 : 0, IsWindowVisible(h) ? 1 : 0, showing ? 1 : 0);
  }

  private static void ClickAt(int x, int y) {
    SetCursorPos(x, y);
    Thread.Sleep(25);
    mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero);
    Thread.Sleep(35);
    mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero);
  }

  public static void ActivateOverlay(long gameHwndValue) {
    IntPtr h = new IntPtr(gameHwndValue);
    if (!IsWindow(h)) return;
    RECT c; POINT p = new POINT();
    if (!GetClientRect(h, out c) || !ClientToScreen(h, ref p)) return;
    int x = p.X + Math.Min(6, Math.Max(0, c.Right - c.Left - 1));
    int y = p.Y + Math.Min(6, Math.Max(0, c.Bottom - c.Top - 1));
    POINT old = new POINT();
    GetCursorPos(out old);
    ClickAt(x, y);
    SetCursorPos(old.X, old.Y);
  }

  public static void ActivateGame(long gameHwndValue, bool clickCenter) {
    IntPtr h = new IntPtr(gameHwndValue);
    if (!IsWindow(h)) return;
    RECT c; POINT p = new POINT();
    if (!GetClientRect(h, out c) || !ClientToScreen(h, ref p)) return;
    int w = c.Right - c.Left;
    int hh = c.Bottom - c.Top;
    int x, y;
    if (clickCenter) {
      x = p.X + w / 2;
      y = p.Y + hh / 2;
    } else {
      x = p.X + Math.Min(12, Math.Max(0, w - 1));
      y = p.Y + Math.Min(12, Math.Max(0, hh - 1));
    }
    ClickAt(x, y);
    SetForegroundWindow(h);
  }
}
"@
$prev = $false
$i = 0
$gameHwnd = [long]0
$cmdFile = Join-Path $env:TEMP 'via-clickgui-cmd.txt'
while ($true) {
  $down = [ViaWin]::RShiftDown()
  if ($down -and -not $prev) { [Console]::Out.WriteLine('K'); [Console]::Out.Flush() }
  $prev = $down
  if (($i % 8) -eq 0) {
    $p = $null
    try { $p = Get-Process -Name 'horizon-client' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1 } catch {}
    if ($p) {
      $gameHwnd = [long]$p.MainWindowHandle
      [Console]::Out.WriteLine([ViaWin]::Query($gameHwnd))
    } else {
      $gameHwnd = [long]0
      [Console]::Out.WriteLine('N')
    }
    [Console]::Out.Flush()
  }
  if (($i % 2) -eq 0) {
    if (Test-Path -LiteralPath $cmdFile) {
      $cmd = ''
      try {
        $cmd = [IO.File]::ReadAllText($cmdFile).Trim()
        Remove-Item -LiteralPath $cmdFile -Force -ErrorAction SilentlyContinue
      } catch { $cmd = '' }
      if ($gameHwnd -ne 0) {
        if ($cmd -eq 'A') { [ViaWin]::ActivateOverlay($gameHwnd) }
        elseif ($cmd -eq 'F|1') { [ViaWin]::ActivateGame($gameHwnd, $true) }
        elseif ($cmd -eq 'F|0') { [ViaWin]::ActivateGame($gameHwnd, $false) }
      }
    }
  }
  $i++
  Start-Sleep -Milliseconds 15
}
