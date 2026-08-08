[CmdletBinding()]
param(
    [string]$Config = "",
    [string]$TaskName = "FolderMark Local"
)

$ErrorActionPreference = "Stop"

$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
if ([string]::IsNullOrWhiteSpace($Config)) {
    $Config = Join-Path $ProjectRoot "foldermark-local.json"
}
$ConfigPath = (Resolve-Path $Config).Path
$NodePath = (Get-Command node -ErrorAction Stop).Source
$CliPath = Join-Path $ProjectRoot "src\cli.mjs"
$CurrentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name

$ActionArguments = ('"{0}" start --config "{1}"' -f $CliPath, $ConfigPath)
$Action = New-ScheduledTaskAction `
    -Execute $NodePath `
    -Argument $ActionArguments `
    -WorkingDirectory $ProjectRoot
$Trigger = New-ScheduledTaskTrigger -AtLogOn -User $CurrentUser
$Principal = New-ScheduledTaskPrincipal `
    -UserId $CurrentUser `
    -LogonType Interactive `
    -RunLevel Limited
$Settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $Action `
    -Trigger $Trigger `
    -Settings $Settings `
    -Principal $Principal `
    -Description "FolderMark Local watcher and HTTP server" `
    -Force | Out-Null

Start-ScheduledTask -TaskName $TaskName

Write-Host "Installed and started scheduled task: $TaskName"
Write-Host "Node:   $NodePath"
Write-Host "Config: $ConfigPath"
