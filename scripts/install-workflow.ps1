[CmdletBinding()]
param(
  [string]$Profile,
  [string]$PackagePath,
  [switch]$FromRegistry,
  [string]$RegistrySpec = 'dsh-workflow-tracker@latest',
  [string]$DshCommand
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Resolve-DshExecutable {
  if ($DshCommand) {
    if (-not (Test-Path -LiteralPath $DshCommand -PathType Leaf)) {
      throw "The specified DSH command does not exist: $DshCommand"
    }
    return (Resolve-Path -LiteralPath $DshCommand).Path
  }

  $onPath = Get-Command dsh -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($null -ne $onPath -and $onPath.Source) {
    return $onPath.Source
  }

  $roots = @()
  if ($env:DSH_NODE_EXECUTABLE) {
    $roots += (Split-Path -Parent $env:DSH_NODE_EXECUTABLE)
  }
  if ($env:LOCALAPPDATA) {
    $roots += (Join-Path $env:LOCALAPPDATA 'Programs\DeepSeek Harness')
  }
  if ($env:ProgramFiles) {
    $roots += (Join-Path $env:ProgramFiles 'DeepSeek Harness')
  }
  foreach ($root in $roots) {
    $candidate = Join-Path $root 'resources\runtime\cli\bin\dsh.cmd'
    if (Test-Path -LiteralPath $candidate -PathType Leaf) {
      return $candidate
    }
  }

  throw 'Cannot find the dsh command. Add DSH to PATH or pass -DshCommand "C:\path\to\dsh.cmd".'
}

function Resolve-ProfileName([string]$DshPath) {
  if ($Profile) { return $Profile }
  if ($env:DSH_PROFILE) { return $env:DSH_PROFILE }

  $homeDir = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $env:USERPROFILE '.dsh' }
  $profilesDir = Join-Path $homeDir 'profiles'
  $names = @()
  if (Test-Path -LiteralPath $profilesDir -PathType Container) {
    $names = @(Get-ChildItem -LiteralPath $profilesDir -Directory | Where-Object { $_.Name -notlike '.*' } | ForEach-Object { $_.Name })
  }
  if ($names -contains 'desktop') { return 'desktop' }
  if ($names -contains 'web') { return 'web' }
  if ($DshPath -match '[\\/]resources[\\/]runtime[\\/]cli[\\/]bin[\\/]dsh\.cmd$') { return 'desktop' }
  return 'web'
}

function Resolve-OfflinePackage {
  if ($PackagePath) {
    if (-not (Test-Path -LiteralPath $PackagePath -PathType Leaf)) {
      throw "Package file does not exist: $PackagePath"
    }
    return (Resolve-Path -LiteralPath $PackagePath).Path
  }
  $searchDirs = @($PSScriptRoot, (Join-Path (Split-Path -Parent $PSScriptRoot) 'dist'))
  foreach ($dir in $searchDirs) {
    if (-not (Test-Path -LiteralPath $dir -PathType Container)) { continue }
    $match = Get-ChildItem -LiteralPath $dir -Filter 'dsh-workflow-tracker-*.tgz' -File |
      Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
    if ($null -ne $match) { return $match.FullName }
  }
  throw 'Cannot find dsh-workflow-tracker-*.tgz. Put the installer beside the tarball or pass -PackagePath.'
}

$dshPath = Resolve-DshExecutable
$selectedProfile = Resolve-ProfileName $dshPath
if ($FromRegistry) {
  $spec = $RegistrySpec
  $sourceLabel = 'registry'
} else {
  $packageFile = Resolve-OfflinePackage
  $spec = 'file:' + ($packageFile -replace '\\', '/')
  $sourceLabel = $packageFile
}

Write-Host "[workflow] DSH: $dshPath"
Write-Host "[workflow] profile: $selectedProfile"
Write-Host "[workflow] source: $sourceLabel"
Write-Host '[workflow] Installing or updating (first use may initialize the profile)...'

& $dshPath plugin --profile $selectedProfile add $spec
if ($LASTEXITCODE -ne 0) {
  throw "DSH plugin installation failed with exit code $LASTEXITCODE. Try dsh --version and dsh plugin --help."
}

Write-Host "[workflow] Installed into the $selectedProfile profile."
Write-Host '[workflow] Reload the DSH window (or restart DSH), then open + -> Workflow Panel in the right sidebar.'
Write-Host '[workflow] The plugin is installed in DSH; each project keeps its own WORKFLOW.md.'
