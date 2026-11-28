param(
  [Parameter(Mandatory)][string]$Installer,
  [Parameter(Mandatory)][string]$OutputDirectory
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class RaichiWizardWindow {
    [StructLayout(LayoutKind.Sequential)]
    public struct Bounds { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr window, out Bounds bounds);
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr window, IntPtr dc, uint flags);
    [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern IntPtr GetWindowDpiAwarenessContext(IntPtr window);
    [DllImport("user32.dll")] private static extern int GetAwarenessFromDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] private static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    public static bool GetPhysicalBounds(IntPtr window, out Bounds bounds) {
        var previous = SetThreadDpiAwarenessContext(new IntPtr(-4));
        try { return GetWindowRect(window, out bounds); }
        finally { if (previous != IntPtr.Zero) SetThreadDpiAwarenessContext(previous); }
    }
    public static int DpiAwareness(IntPtr window) {
        return GetAwarenessFromDpiAwarenessContext(GetWindowDpiAwarenessContext(window));
    }
}
'@

$installerPath = (Resolve-Path -LiteralPath $Installer).Path
$output = (Resolve-Path -LiteralPath $OutputDirectory).Path
$process = Start-Process -FilePath $installerPath -PassThru
try {
  $deadline = (Get-Date).AddSeconds(55)
  do {
    $process.Refresh()
    if ($process.HasExited) { throw "Setup closed before its welcome page. Exit $($process.ExitCode)." }
    if ($process.MainWindowHandle -ne [IntPtr]::Zero -and $process.MainWindowTitle -match 'Raichi.*Setup') { break }
    Start-Sleep -Milliseconds 250
  } while ((Get-Date) -lt $deadline)

  $window = $process.MainWindowHandle
  $dpi = [RaichiWizardWindow]::GetDpiForWindow($window)
  $awareness = [RaichiWizardWindow]::DpiAwareness($window)
  $bounds = New-Object RaichiWizardWindow+Bounds
  if ($window -eq [IntPtr]::Zero -or $awareness -lt 1 -or $dpi -lt 96 -or
      ![RaichiWizardWindow]::GetPhysicalBounds($window, [ref]$bounds)) {
    throw 'The Windows setup window did not report DPI awareness.'
  }
  $bitmap = [Drawing.Bitmap]::new(($bounds.Right - $bounds.Left), ($bounds.Bottom - $bounds.Top))
  $graphics = [Drawing.Graphics]::FromImage($bitmap)
  try {
    $dc = $graphics.GetHdc()
    try {
      if (![RaichiWizardWindow]::PrintWindow($window, $dc, 2)) { throw 'Windows could not capture the setup window.' }
    } finally { $graphics.ReleaseHdc($dc) }
    $preview = Join-Path $output 'INSTALLER_WELCOME.png'
    $bitmap.Save($preview, [Drawing.Imaging.ImageFormat]::Png)
    [ordered]@{
      status='PASS'; title=$process.MainWindowTitle; dpi=$dpi; awareness=$awareness
      width=$bitmap.Width; height=$bitmap.Height; preview=$preview
    } | ConvertTo-Json | Tee-Object -FilePath (Join-Path $output 'INSTALLER_WIZARD_CHECK.json')
  } finally { $graphics.Dispose(); $bitmap.Dispose() }
} finally {
  $process.Refresh()
  if (!$process.HasExited) {
    # Only this test-owned installer is closed. Installation was never initiated.
    Stop-Process -Id $process.Id
    $process.WaitForExit()
  }
}
