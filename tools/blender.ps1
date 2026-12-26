# tools\blender.ps1 -Do ' <blender arguments, one string, starts with a space>' [-Seconds 1800] [-Log file] [-MinFreeGB 3]
# Queue for Blender bakes and Cycles renders: first come first served, five at a time on this PC (three while the file `player` exists), four threads each, low priority, killed on timeout, refuses when the disk is nearly full.
param([Parameter(Mandatory)][string]$Do, [int]$Seconds = 1800, [string]$Log = "$env:TEMP\dp_blender_$PID.log", [int]$MinFreeGB = 3)
$exe = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
if ((Get-PSDrive C).Free / 1GB -lt 25) { 'less than 25 GB of disk left: clean your scratch folder first'; exit 4 }
$root = "$env:TEMP\dpoint-slots"; $line = "$root\blender-line"
$null = New-Item -ItemType Directory -Force $line
$mine = '{0:d20}-{1}' -f (Get-Date).Ticks, $PID
$null = New-Item -ItemType File "$line\$mine"
$slot = $null
try {
  while (-not $slot) {
    $n = (Test-Path "$root\player") ? 3 : 5
    $ahead = 0
    foreach ($f in Get-ChildItem $line -File) {
      if ($f.Name -ge $mine) { continue }
      if (Get-Process -Id ($f.Name -split '-')[1] -ErrorAction Ignore) { $ahead++ } else { Remove-Item $f.FullName -ErrorAction Ignore }
    }
    for ($i = $n; $i -ge 1 -and $ahead -lt $n; $i--) {
      $m = [Threading.Mutex]::new($false, "Local\HulldownBlender$i")
      try { $got = $m.WaitOne(0) } catch [Threading.AbandonedMutexException] { $got = $true }
      if ($got) { $slot = $m; break }
      $m.Dispose()
    }
    if (-not $slot) { Start-Sleep 2 }
  }
} finally { Remove-Item "$line\$mine" -ErrorAction Ignore }
try {
  $asked = Get-Date
  while ((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB -lt $MinFreeGB) {
    if (((Get-Date) - $asked).TotalMinutes -gt 120) { "gave up: less than $MinFreeGB GB of memory free for 2 hours"; exit 3 }
    Start-Sleep 4
  }
  $p = Start-Process $exe -ArgumentList "-t 4 $Do" -PassThru -WindowStyle Hidden -RedirectStandardOutput $Log -RedirectStandardError "$Log.err"
  $null = $p.Handle
  try { $p.PriorityClass = (Test-Path "$root\player") ? 'Idle' : 'BelowNormal' } catch {}
  if (-not $p.WaitForExit($Seconds * 1000)) { taskkill /pid $p.Id /t /f | Out-Null; "timed out after $Seconds s, log $Log"; exit 2 }
  "exit $($p.ExitCode), log $Log"
  exit $p.ExitCode
} finally { $slot.ReleaseMutex(); $slot.Dispose() }
