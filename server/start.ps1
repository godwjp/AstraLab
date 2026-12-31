param([switch]$Check,[switch]$Archive,[switch]$Room)
$ErrorActionPreference='Stop'
$locations=@((Join-Path $PSScriptRoot '../runtime/node.exe'))
$found=Get-Command node.exe -ErrorAction SilentlyContinue
if($found){$locations+=$found.Source}
if(Get-Command Get-AppxPackage -ErrorAction SilentlyContinue){
 $locations+=@(Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' -ErrorAction SilentlyContinue|ForEach-Object {Join-Path $_.InstallLocation 'dependencies\node\bin\node.exe'})
}
$locations+=@(Get-ChildItem -LiteralPath "$env:ProgramFiles\WindowsApps" -Filter 'OpenAI.CodexPrimaryRuntime*' -Directory -ErrorAction SilentlyContinue|ForEach-Object {Join-Path $_.FullName 'dependencies\node\bin\node.exe'})
$runtime=$null
foreach($item in $locations){
 if(Test-Path -LiteralPath $item){
  $major=& $item -p "process.versions.node.split('.')[0]"
  if([int]$major -ge 22){$runtime=$item;break}
 }
}
if(!$runtime){throw 'Please install Node.js 22.23.4 or newer.'}
if($Check){& $runtime -v;exit 0}
if($Room){& $runtime (Join-Path $PSScriptRoot 'main.cjs') --lan --browser;exit $LASTEXITCODE}
if($Archive){& $runtime (Join-Path $PSScriptRoot 'archive.cjs');exit $LASTEXITCODE}
$alreadyRunning=$false
try {
 $status=Invoke-RestMethod -Uri 'http://127.0.0.1:38134/status' -TimeoutSec 2
 $alreadyRunning=($status.local -eq $true -and $status.initialized -is [bool])
} catch {}
if($alreadyRunning){
 $landing=if($status.initialized){'http://127.0.0.1:38134/student'}else{'http://127.0.0.1:38134/admin#register'}
 Start-Process -FilePath $landing
 exit 0
}
& $runtime (Join-Path $PSScriptRoot 'main.cjs') --browser
exit $LASTEXITCODE
