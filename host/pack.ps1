$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$Out = "$root\publish"
if (Test-Path $Out) { Remove-Item $Out -Recurse -Force }
Push-Location $root
node tools/made-shades.ts
if ($LASTEXITCODE) { Pop-Location; throw 'making the vehicle shades failed' }
npx vite build --logLevel error
$built = $LASTEXITCODE
Pop-Location
if ($built) { throw 'building the game failed' }
dotnet publish "$PSScriptRoot\DPoint.csproj" -c Release -o $Out --nologo -v quiet
if ($LASTEXITCODE) { throw 'publish failed' }
New-Item -ItemType Directory "$Out\node", "$Out\game\node_modules" | Out-Null
Copy-Item (Get-Command node.exe).Source "$Out\node\"
Copy-Item "$PSScriptRoot\start.mjs", "$root\package.json" "$Out\game\"
Push-Location $root
npx esbuild server/index.ts server/roomWorker.ts server/stats/reader.ts --bundle --splitting --platform=node --format=esm --target=node22 --external:ws --entry-names=[name] --outdir="$Out\game\server" --log-level=error
$bundled = $LASTEXITCODE
Pop-Location
if ($bundled) { throw 'bundling the server failed' }
New-Item -ItemType Directory "$Out\game\server\stats" | Out-Null
Set-Content "$Out\game\server\index.ts" "export * from './index.js';"
Set-Content "$Out\game\server\roomWorker.ts" "import './roomWorker.js';"
Set-Content "$Out\game\server\stats\reader.ts" "import '../reader.js';"
foreach ($part in 'dist', 'server\stats\page', 'node_modules\ws') {
  robocopy "$root\$part" "$Out\game\$part" /E /MT:8 /R:2 /W:1 /NFL /NDL /NP /NJH /NJS | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "copying $part failed" }
}
Remove-Item "$PSScriptRoot\bin", "$PSScriptRoot\obj" -Recurse -Force
$global:LASTEXITCODE = 0
