param([Parameter(Mandatory)][string]$Gradle,[Parameter(Mandatory)][string]$GradleCache,[Parameter(Mandatory)][string]$JavaHome)
$ErrorActionPreference='Stop'
$project=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$verify=(Resolve-Path (Join-Path $project '..\verification')).Path
$live=Join-Path $verify 'profile-switch-live.json'
$previousId=if(Test-Path -LiteralPath $live){(Get-Content -LiteralPath $live -Raw|ConvertFrom-Json).runId}else{''}
if(!(Test-Path -LiteralPath (Join-Path $verify 'game\RAICHI_DISPOSABLE_VERIFICATION'))){throw 'The marked disposable source game is required.'}
foreach($path in @($Gradle,$GradleCache,$JavaHome)){if(!(Test-Path -LiteralPath $path)){throw "Missing required build tool: $path"}}
$log=Join-Path $verify ('handoff-coordinator-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $log|Out-Null
$node=(Get-Command node.exe -ErrorAction Stop).Source
$bridge=Start-Process -FilePath $node -ArgumentList @('scripts/check-profile-switch-native.mjs') -WorkingDirectory $project -RedirectStandardOutput (Join-Path $log 'bridge.log') -RedirectStandardError (Join-Path $log 'bridge-error.log') -WindowStyle Hidden -PassThru
try{
    $deadline=(Get-Date).AddSeconds(75)
    $context=$null
    while((Get-Date) -lt $deadline){
        $bridge.Refresh()
        if($bridge.HasExited){throw ('Bridge exited before becoming ready. See '+$log)}
        if(Test-Path -LiteralPath $live){try{$candidate=Get-Content -LiteralPath $live -Raw|ConvertFrom-Json;if($candidate.runId -ne $previousId -and $candidate.status -eq 'READY_FOR_OWNED_NATIVE_GAME'){$context=$candidate;break}}catch{}}
        Start-Sleep -Milliseconds 300
    }
    if(!$context){throw 'The native handoff coordinator did not become ready.'}
    $env:JAVA_HOME=$JavaHome
    $env:RAICHI_PROFILE_VERIFY_CONTEXT=$context.context
    Write-Output ('Starting the disposable native game. Evidence: '+$context.root)
    Push-Location (Join-Path $project '..\native-client')
    try{
        & $Gradle --offline --no-daemon --console=plain -g $GradleCache -I $context.init runClient 2>&1 | Tee-Object -FilePath (Join-Path $log 'native.log')
        if($LASTEXITCODE -ne 0){throw ('Native game failed; see '+$log)}
    }finally{Pop-Location}
    $bridge.WaitForExit(240000)|Out-Null
    $bridge.Refresh()
    if(!$bridge.HasExited){throw 'The handoff target did not finish its verification.'}
    Get-Content -LiteralPath (Join-Path $log 'bridge.log') -Tail 60
    if($bridge.ExitCode -ne 0){Get-Content -LiteralPath (Join-Path $log 'bridge-error.log') -Tail 30;throw 'Native handoff verification failed.'}
}finally{
    # The coordinator cancels only its owned launch fixture on its own exit.
    # Do not kill any Minecraft process or launcher selected by the player.
    Remove-Item Env:\RAICHI_PROFILE_VERIFY_CONTEXT -ErrorAction SilentlyContinue
}
