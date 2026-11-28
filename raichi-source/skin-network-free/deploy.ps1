$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$statusFile = $env:RAICHI_SKIN_SETUP_STATUS
if (-not $statusFile) { $statusFile = Join-Path $env:APPDATA 'RaichiOpenSource\skin-network-setup-status.json' }
function Set-SkinSetupStatus([string]$state, [string]$step, [string]$message, [string]$origin = '') {
  try {
    $parent = Split-Path -Parent $statusFile
    New-Item -ItemType Directory -Path $parent -Force | Out-Null
    $row = [ordered]@{ state = $state; step = $step; message = $message; updatedAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
    if ($origin) { $row.origin = $origin }
    $json = $row | ConvertTo-Json -Depth 3 -Compress
    $utf8 = [System.Text.UTF8Encoding]::new($false)
    $temporary = "$statusFile.pending"
    $backup = "$temporary.previous"
    [System.IO.File]::WriteAllText($temporary, $json, $utf8)
    $written = $false
    for ($attempt = 0; $attempt -lt 5 -and -not $written; $attempt++) {
      try {
        if ([System.IO.File]::Exists($statusFile)) { [System.IO.File]::Replace($temporary, $statusFile, $backup) }
        else { [System.IO.File]::Move($temporary, $statusFile) }
        $written = $true
      } catch { Start-Sleep -Milliseconds 100 }
    }
    if (-not $written) {
      # The launcher may briefly have the status file open. Keep setup visible
      # to its poller even if an atomic replace cannot be completed.
      [System.IO.File]::WriteAllText($statusFile, $json, $utf8)
      if ([System.IO.File]::Exists($temporary)) { [System.IO.File]::Delete($temporary) }
    }
    if ([System.IO.File]::Exists($backup)) { [System.IO.File]::Delete($backup) }
  } catch { Write-Host "Could not update the launcher status: $($_.Exception.Message)" -ForegroundColor Yellow }
  Write-Host "[$step] $message" -ForegroundColor Cyan
}

function Invoke-Wrangler([string[]]$arguments) {
  # Windows PowerShell reports redirected native stderr as ErrorRecord objects.
  # Wrangler and npm use stderr for routine notices, so use the exit code.
  $ErrorActionPreference = 'Continue'
  $PSNativeCommandUseErrorActionPreference = $false
  $output = @(& $wrangler --yes wrangler@4 @arguments 2>&1)
  $code = $LASTEXITCODE
  return [pscustomobject]@{
    code = $code
    text = $output -join "`n"
    stdout = @($output | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] }) -join "`n"
  }
}
Set-SkinSetupStatus 'running' 'Preparing' 'Checking Node.js and copying the free skin service files…'
trap {
  $failure = $_.Exception.Message
  Set-SkinSetupStatus 'error' 'Setup failed' $failure
  Write-Host 'Fix the message above, then use Set up free network again.' -ForegroundColor Red
  exit 1
}

$sourceRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$workerRoot = Join-Path $env:LOCALAPPDATA 'RaichiOpenSource\skin-network-deploy'
New-Item -ItemType Directory -Path $workerRoot -Force | Out-Null
$localStateRoot = Join-Path $env:LOCALAPPDATA 'RaichiOpenSource'
$env:npm_config_cache = Join-Path $localStateRoot 'npm-cache'
$env:XDG_CONFIG_HOME = Join-Path $localStateRoot 'xdg-config'
$env:XDG_CACHE_HOME = Join-Path $localStateRoot 'xdg-cache'
$env:XDG_DATA_HOME = Join-Path $localStateRoot 'xdg-data'
New-Item -ItemType Directory -Path $env:npm_config_cache,$env:XDG_CONFIG_HOME,$env:XDG_CACHE_HOME,$env:XDG_DATA_HOME -Force | Out-Null
foreach ($name in @('worker.mjs', 'schema.sql', 'generate-signing-key.mjs')) {
  $source = Join-Path $sourceRoot $name
  if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw "The packaged skin-network file is missing: $name" }
  Copy-Item -LiteralPath $source -Destination (Join-Path $workerRoot $name) -Force
}
$configFile = Join-Path $workerRoot 'wrangler.toml'
$templateConfig = Join-Path $sourceRoot 'wrangler.toml'
if (-not (Test-Path -LiteralPath $configFile) -and (Test-Path -LiteralPath $templateConfig -PathType Leaf)) {
  Copy-Item -LiteralPath $templateConfig -Destination $configFile
}
$databaseName = 'raichi-skin-network'
$workerName = 'raichi-skin-network'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js was not found. Install Node.js, then run this setup again.' }
if (-not (Get-Command npx.cmd -ErrorAction SilentlyContinue)) { throw 'npm/npx was not found. Repair the Node.js installation, then run this setup again.' }

Set-Location $workerRoot
$wrangler = 'npx.cmd'
$keyFile = Join-Path $workerRoot 'skin-signing-key.json'
if (-not (Test-Path -LiteralPath $keyFile -PathType Leaf)) {
  Set-SkinSetupStatus 'running' 'Creating signing key' 'Preparing the key that verifies shared skin profiles…'
  Write-Host 'Creating the skin-signing key used to verify Raichi texture profiles…' -ForegroundColor Cyan
  & node (Join-Path $workerRoot 'generate-signing-key.mjs') $keyFile
  if ($LASTEXITCODE -ne 0) { throw 'Could not create the Raichi skin-signing key.' }
}
$keys = Get-Content -LiteralPath $keyFile -Raw | ConvertFrom-Json
if ($keys.publicKeyDer -notmatch '^[A-Za-z0-9+/]+={0,2}$' -or $keys.privateKeyPkcs8 -notmatch '^[A-Za-z0-9+/]+={0,2}$') { throw 'The saved skin-signing key is invalid.' }

Set-SkinSetupStatus 'running' 'Checking Cloudflare sign-in' 'Checking whether this PC is signed in to Cloudflare…'
$auth = Invoke-Wrangler @('whoami')
# Wrangler can print “You are not authenticated” and still exit with code 0.
# Check the actual response as well as the exit code so the app never skips OAuth.
if ($auth.code -ne 0 -or $auth.text -match '(?i)not authenticated|please run .?wrangler login') {
  Set-SkinSetupStatus 'running' 'Waiting for Cloudflare sign-in' 'A browser sign-in is needed once. Finish it there; this setup uses the free tier.'
  & $wrangler --yes wrangler@4 login
  if ($LASTEXITCODE -ne 0) { throw 'Cloudflare sign-in did not complete.' }
  $auth = Invoke-Wrangler @('whoami')
  if ($auth.code -ne 0 -or $auth.text -match '(?i)not authenticated|please run .?wrangler login') { throw 'Cloudflare sign-in could not be verified.' }
}

$databaseId = ''
$databaseIdPattern = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}'
if (Test-Path -LiteralPath $configFile) {
  $existingToml = Get-Content -LiteralPath $configFile -Raw
  $existingId = [regex]::Match($existingToml, ('(?im)^database_id\s*=\s*"(' + $databaseIdPattern + ')"')).Groups[1].Value
  if ($existingId -and $existingId -ne '00000000-0000-0000-0000-000000000000') { $databaseId = $existingId }
}
if (-not $databaseId) {
  # A previous attempt may have created the database before saving its ID.
  $listed = Invoke-Wrangler @('d1','list','--json')
  if ($listed.code -eq 0) {
    try {
      $database = @($listed.stdout | ConvertFrom-Json) | Where-Object { $_.name -eq $databaseName } | Select-Object -First 1
      if ($database -and $database.uuid -match ('^' + $databaseIdPattern + '$')) { $databaseId = $database.uuid }
    } catch { Write-Warning 'The existing skin database list could not be read.' }
  }
}
if (-not $databaseId) {
  Set-SkinSetupStatus 'running' 'Creating skin database' 'Creating the free D1 database for player skin profiles…'
  Write-Host 'Creating the free D1 skin database…' -ForegroundColor Cyan
  $created = Invoke-Wrangler @('d1','create',$databaseName)
  if ($created.code -ne 0) { throw "Cloudflare could not create the D1 database:`n$($created.text)" }
  $databaseId = [regex]::Match($created.text, ('(?im)database_id\s*[=:]\s*["'']?(' + $databaseIdPattern + ')')).Groups[1].Value
  if (-not $databaseId) {
    throw "Could not read the new database ID from Cloudflare's response. Output:`n$($created.text)"
  }
}

$toml = @"
name = "$workerName"
main = "worker.mjs"
compatibility_date = "2026-10-16"
workers_dev = true

[vars]
PUBLIC_KEY_DER = "$($keys.publicKeyDer)"

[[d1_databases]]
binding = "DB"
database_name = "$databaseName"
database_id = "$databaseId"
"@
[System.IO.File]::WriteAllText($configFile, $toml, [System.Text.UTF8Encoding]::new($false))

Set-SkinSetupStatus 'running' 'Deploying skin service' 'Creating the skin tables and publishing the Raichi skin resolver…'
$schema = Invoke-Wrangler @('d1','execute',$databaseName,'--remote','--file=./schema.sql')
if ($schema.code -ne 0) { throw "The free skin database setup failed:`n$($schema.text)" }
$deployment = Invoke-Wrangler @('deploy')
$deploymentText = $deployment.text
if ($deployment.code -ne 0) {
  if ($deploymentText -match '(?i)register.*workers\.dev subdomain|workers\.dev subdomain.*register') {
    throw 'Cloudflare sign-in succeeded, but this account has not set its workers.dev subdomain. In Cloudflare Dashboard, open Workers & Pages and return to the account Overview (not an individual Worker). Choose Change next to Your subdomain, save an available workers.dev name, then retry Set up free network in Raichi. This is a one-time owner setup; players do not need Cloudflare accounts.'
  }
  throw "The free skin service did not deploy:`n$deploymentText"
}
$origin = [regex]::Match($deploymentText, ('https://' + [regex]::Escape($workerName) + '\.[a-z0-9-]+\.workers\.dev\b'), 'IgnoreCase').Value.TrimEnd('/')
if (-not $origin) { throw "Deployment finished but its workers.dev address was not detected. Copy the https://…workers.dev address from this output:`n$deploymentText" }

Set-SkinSetupStatus 'running' 'Securing signing key' 'Saving the private signing key as a protected Cloudflare secret…'
$keys.privateKeyPkcs8 | & $wrangler --yes wrangler@4 secret put PRIVATE_KEY_PKCS8
$secretExit = $LASTEXITCODE
$keys.privateKeyPkcs8 = $null
if ($secretExit -ne 0) { throw 'Cloudflare did not save the private texture-signing key.' }

Set-SkinSetupStatus 'running' 'Checking shared network' 'Waiting for the deployed skin resolver to respond…'
$ready = $false
for ($attempt = 0; $attempt -lt 6 -and -not $ready; $attempt++) {
  try {
    $health = Invoke-RestMethod -Uri "$origin/health" -UseBasicParsing -TimeoutSec 8
    $metadata = Invoke-RestMethod -Uri "$origin/" -UseBasicParsing -TimeoutSec 8
    $ready = $health.ok -eq $true -and $health.protocol -eq 2 -and $health.vanillaResolver -eq $true -and
      $metadata.skinDomains -contains ([Uri]$origin).Host -and $metadata.signaturePublickey -match 'BEGIN PUBLIC KEY'
  } catch { if ($attempt -lt 5) { Start-Sleep -Seconds 2 } }
}
if (-not $ready) { throw "The Worker at $origin did not pass its skin resolver health check. Retry setup after checking the Worker and its D1 database." }

$appData = Split-Path -Parent $statusFile
$localSetup = Join-Path $appData 'online-setup-v1.json'
New-Item -ItemType Directory -Path $appData -Force | Out-Null
$values = [ordered]@{ schema = 1; microsoftClientId = ''; skinNetworkOrigin = $origin }
if (Test-Path -LiteralPath $localSetup) {
  try {
    $old = Get-Content -LiteralPath $localSetup -Raw | ConvertFrom-Json
    $previousId = $old.PSObject.Properties['microsoftClientId']
    if ($previousId -and $previousId.Value) { $values.microsoftClientId = [string]$previousId.Value }
  } catch { throw "The previous Raichi setup file could not be read. Its contents were preserved. The verified skin network address is $origin." }
}
$setupTemp = Join-Path $appData ('online-setup-' + [Guid]::NewGuid().ToString() + '.tmp')
$setupBackup = "$setupTemp.previous"
try {
  [System.IO.File]::WriteAllText($setupTemp, ($values | ConvertTo-Json -Depth 3), [System.Text.UTF8Encoding]::new($false))
  if ([System.IO.File]::Exists($localSetup)) { [System.IO.File]::Replace($setupTemp, $localSetup, $setupBackup) }
  else { [System.IO.File]::Move($setupTemp, $localSetup) }
} finally {
  if ([System.IO.File]::Exists($setupTemp)) { [System.IO.File]::Delete($setupTemp) }
  if ([System.IO.File]::Exists($setupBackup)) { [System.IO.File]::Delete($setupBackup) }
}

Set-SkinSetupStatus 'complete' 'Network ready' 'The shared skin network is deployed and its address has been saved on this PC.' $origin

Write-Host ''
Write-Host 'Raichi Skin Network is deployed on Cloudflare Free.' -ForegroundColor Green
Write-Host "Address: $origin"
Write-Host 'The address is saved for this Raichi installation. Restart the launcher, apply your skin globally, and then launch the profile.'
Write-Host 'For Raichi players on other computers, copy this same address into Settings > Online setup. A different Worker address creates a separate skin library.'
Write-Host 'For other launchers, install CustomSkinLoader and add this file to CustomSkinLoader/ExtraList:'
Write-Host "$origin/extra-list.json"
