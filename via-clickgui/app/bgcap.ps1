Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class ViaLiveBg {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr param);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc proc, IntPtr param);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr hWnd, IntPtr hdc, uint flags);
  [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint period);

  [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left, Top, Right, Bottom; }

  static IntPtr FindGameWindow(uint pid) {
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

  static IntPtr FindGameHandle() {
    try {
      Process[] procs = Process.GetProcessesByName("horizon-client");
      for (int i = 0; i < procs.Length; i++) {
        try {
          IntPtr h = FindGameWindow((uint)procs[i].Id);
          if (h != IntPtr.Zero) return h;
        } finally {
          procs[i].Dispose();
        }
      }
    } catch {}
    return IntPtr.Zero;
  }

  static ImageCodecInfo GetJpegEncoder() {
    foreach (ImageCodecInfo c in ImageCodecInfo.GetImageEncoders()) {
      if (c.FormatID == ImageFormat.Jpeg.Guid) return c;
    }
    return null;
  }

  static byte[] Capture(IntPtr h, int maxWidth, long quality) {
    try {
      if (h == IntPtr.Zero || !IsWindow(h) || IsIconic(h) || !IsWindowVisible(h)) return null;
      RECT c;
      if (!GetClientRect(h, out c)) return null;
      int w = c.Right - c.Left, hh = c.Bottom - c.Top;
      if (w <= 0 || hh <= 0) return null;
      int outW = w > maxWidth ? maxWidth : w;
      int outH = (int)Math.Round(hh * (double)outW / w);
      if (outH < 1) outH = 1;
      ImageCodecInfo jpeg = GetJpegEncoder();
      if (jpeg == null) return null;
      using (Bitmap full = new Bitmap(w, hh, PixelFormat.Format32bppRgb)) {
        bool ok;
        using (Graphics g = Graphics.FromImage(full)) {
          IntPtr hdc = g.GetHdc();
          try { ok = PrintWindow(h, hdc, 2); } finally { g.ReleaseHdc(hdc); }
        }
        if (!ok) return null;
        using (Bitmap scaled = new Bitmap(outW, outH, PixelFormat.Format24bppRgb))
        using (Graphics g2 = Graphics.FromImage(scaled))
        using (MemoryStream ms = new MemoryStream(16384)) {
          g2.InterpolationMode = InterpolationMode.HighQualityBilinear;
          g2.PixelOffsetMode = PixelOffsetMode.Half;
          g2.DrawImage(full, new Rectangle(0, 0, outW, outH), 0, 0, w, hh, GraphicsUnit.Pixel);
          using (EncoderParameters ep = new EncoderParameters(1)) {
            ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, quality);
            scaled.Save(ms, jpeg, ep);
          }
          return ms.ToArray();
        }
      }
    } catch { return null; }
  }

  public static void Run(string stateFile) {
    timeBeginPeriod(1);
    Stream stdout = Console.OpenStandardOutput();
    IntPtr hwnd = IntPtr.Zero;
    int frame = 0;
    long nextFrame = 0;
    Stopwatch clock = Stopwatch.StartNew();
    while (true) {
      bool open = false;
      try { open = File.ReadAllText(stateFile).Trim() == "1"; } catch {}
      if (!open) {
        hwnd = IntPtr.Zero;
        frame = 0;
        nextFrame = 0;
        Thread.Sleep(15);
        continue;
      }
      if (hwnd == IntPtr.Zero || (frame % 120) == 0) {
        IntPtr found = FindGameHandle();
        if (found != IntPtr.Zero) hwnd = found;
      }
      if (hwnd == IntPtr.Zero) {
        Thread.Sleep(10);
        frame++;
        continue;
      }
      long now = clock.ElapsedMilliseconds;
      if (nextFrame == 0 || now - nextFrame > 200) nextFrame = now;
      if (now < nextFrame) {
        long wait = nextFrame - now;
        if (wait > 1) Thread.Sleep((int)(wait - 1));
        while (clock.ElapsedMilliseconds < nextFrame) Thread.SpinWait(200);
      }
      byte[] jpeg = Capture(hwnd, 360, 66);
      if (jpeg != null && jpeg.Length > 0) {
        byte[] header = BitConverter.GetBytes(jpeg.Length);
        stdout.Write(header, 0, 4);
        stdout.Write(jpeg, 0, jpeg.Length);
        stdout.Flush();
      } else if (!IsWindow(hwnd) || IsIconic(hwnd) || !IsWindowVisible(hwnd)) {
        hwnd = IntPtr.Zero;
      }
      nextFrame += 33;
      long lag = clock.ElapsedMilliseconds - nextFrame;
      if (lag > 33) nextFrame = clock.ElapsedMilliseconds;
      frame++;
    }
  }
}
"@

$stateFile = Join-Path $env:TEMP 'via-clickgui-state.txt'
[ViaLiveBg]::Run($stateFile)
