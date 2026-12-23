# Crew Office's tray icon on Windows: the white Hub in the notification area, with Open and Quit.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File bin\crew-tray.ps1 -Icon assets\tray.ico
#
# Started by bin/crew-app.cjs, which reads what it prints, one word a line: "ready" once the icon
# is up, "open" when Open is chosen or the icon double-clicked, "quit" when Quit is chosen. Exiting
# without "ready" means no tray, and the office goes on stopping when its window closes.
# Windows Forms ships with Windows, so this needs nothing installed.
param([string]$Icon)
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
} catch { [Console]::Out.WriteLine('no-tray'); exit 3 }

function Say($word) { [Console]::Out.WriteLine($word); [Console]::Out.Flush() }

$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = New-Object System.Drawing.Icon $Icon
$tray.Text = 'Crew Office'
$menu = New-Object System.Windows.Forms.ContextMenuStrip
$open = $menu.Items.Add('Open Crew Office')
$open.add_Click({ Say 'open' })
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$quit = $menu.Items.Add('Quit Crew Office')
$quit.add_Click({ Say 'quit'; $tray.Visible = $false; [System.Windows.Forms.Application]::Exit() })
$tray.ContextMenuStrip = $menu
$tray.add_DoubleClick({ Say 'open' })
$tray.Visible = $true

# The office going away closes this program's input; a timer notices and takes the icon with it.
$watch = New-Object System.Windows.Forms.Timer
$watch.Interval = 2000
$parent = [int]$env:CREW_TRAY_PARENT
$watch.add_Tick({ if ($parent -and -not (Get-Process -Id $parent -ErrorAction SilentlyContinue)) { $tray.Visible = $false; [System.Windows.Forms.Application]::Exit() } })
$watch.Start()

Say 'ready'
[System.Windows.Forms.Application]::Run()
$tray.Dispose()
