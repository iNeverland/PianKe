# PowerShell 7. -Build alone never commits or pushes.
# -Publish requires Git on main and gh with Actions read access. It snapshots
# android/ locally, then pushes only after the live feed matches the signed APK.
# Retry -Publish with the same artifacts to resume an interrupted sync.
[CmdletBinding()]
param(
    [switch]$Build,
    [switch]$Publish,
    [switch]$ForceUpdate,
    [string]$Server = $env:PIANKE_UPDATE_SERVER,
    [int]$Port = 22022
)
$ErrorActionPreference = 'Stop'
if ($Build) {
    Push-Location $PSScriptRoot
    try {
        & .\gradlew.bat :app:testDebugUnitTest :app:assembleRelease
        if ($LASTEXITCODE) { throw 'Gradle build failed' }
        & .\sign-release.ps1
    } finally { Pop-Location }
}
$out = Join-Path (Split-Path $PSScriptRoot -Parent) 'output\android-release'
$meta = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'app\build\outputs\apk\release\output-metadata.json') | ConvertFrom-Json
$version = $meta.elements[0].versionName
$code = [int]$meta.elements[0].versionCode
if ($meta.applicationId -ne 'com.pianke.app' -or $meta.variantName -ne 'release' -or $code -lt 1 -or $version -notmatch '^v[0-9]+\.[0-9]+\.[0-9]+$') {
    throw 'Invalid release metadata'
}
$apk = Get-Item -LiteralPath (Join-Path $out "PianKe-$version.apk")
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$tools = Get-ChildItem "$sdk\build-tools\*\apksigner.bat" |
    Where-Object { $_.Directory.Name -match '^\d+\.\d+\.\d+$' } |
    Sort-Object { [version]$_.Directory.Name } -Descending | Select-Object -First 1
$cert = & $tools.FullName verify --print-certs $apk.FullName
if ($LASTEXITCODE -or !($cert -match 'certificate SHA-256 digest: 4332fd56af53e3e3b9d4c9b3653bd983e0ab8d1f941794c52d95c1052ac9bb6c$')) {
    throw 'Signature verification failed or unexpected PianKe signer'
}
$badging = & (Join-Path $tools.DirectoryName 'aapt.exe') dump badging $apk.FullName
if ($LASTEXITCODE -or !$badging[0].StartsWith("package: name='com.pianke.app' versionCode='$code' versionName='$version'")) {
    throw 'Package id or version does not match the release build'
}
$changelog = Get-Content -Encoding utf8 -Raw -LiteralPath (Join-Path $PSScriptRoot 'changes.json') | ConvertFrom-Json
$notes = @($changelog | ForEach-Object { $_ })
if (!$notes.Count -or $notes.Count -gt 20 -or ($notes | Where-Object { $_ -isnot [string] -or $_.Length -gt 200 })) { throw 'Invalid changelog' }
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $apk.FullName).Hash.ToLowerInvariant()
$base = 'https://updates.astara.space/android'
$feed = Join-Path $out 'latest.json'
$manifest = [ordered]@{
    versionCode = $code
    versionName = $version
    url = "$base/$($apk.Name)"
    size = $apk.Length
    sha256 = $hash
    forceUpdate = [bool]$ForceUpdate
    changelog = $notes
} | ConvertTo-Json
[IO.File]::WriteAllText($feed,$manifest,(New-Object System.Text.UTF8Encoding($false)))
"$hash  $($apk.Name)" | Set-Content -LiteralPath "$($apk.FullName).sha256" -Encoding ascii
Write-Output "Prepared $feed"
if (!$Publish) { return }
if ($Server -notmatch '^[a-z_][a-z0-9_-]*@[a-zA-Z0-9.-]+$' -or $Port -lt 1 -or $Port -gt 65535) { throw 'Use -Server user@host and a valid SSH port' }
. (Join-Path $PSScriptRoot 'release-git.ps1')
$releaseCommit = New-AndroidReleaseCommit -Version $version -Code $code
$sshOptions = @('-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=15')
$remote = '/var/www/pianke/updates/android'
$stage = ".upload-$([guid]::NewGuid().ToString('N'))"
& ssh.exe -p $Port @sshOptions $Server "mkdir -p '$remote' && mkdir -m 700 '$remote/$stage'"
if ($LASTEXITCODE) { throw 'Unable to prepare Android directory' }
& scp.exe -P $Port @sshOptions $apk.FullName $feed "$($Server):$remote/$stage/"
if ($LASTEXITCODE) { throw 'Transfer failed. The previous feed is unchanged.' }
$feedHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $feed).Hash.ToLowerInvariant()
# Serialize releases. Both renames are local to the same filesystem.
@'
from pathlib import Path
import sys, json, hashlib, fcntl, os
root, stage, name, expected = sys.argv[1:]
os.chdir(root)
stage = Path(stage)
with open('.publish.lock','a') as lock:
    fcntl.flock(lock, fcntl.LOCK_EX)
    manifest = stage / 'latest.json'
    digest = lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
    if digest(manifest) != expected: sys.exit('Manifest hash mismatch')
    data = json.loads(manifest.read_bytes())
    apk = stage / name
    if apk.stat().st_size != data['size'] or digest(apk) != data['sha256']: sys.exit('APK hash mismatch')
    current = Path('latest.json')
    if current.exists():
        old = json.loads(current.read_bytes())
        if old['versionCode'] > data['versionCode'] or (old['versionCode'] == data['versionCode'] and old['sha256'] != data['sha256']):
            sys.exit('Refusing to downgrade or reuse a version code')
    if Path(name).exists() and digest(Path(name)) != data['sha256']: sys.exit('Immutable APK already exists')
    apk.chmod(0o644)
    manifest.chmod(0o644)
    apk.replace(name)
    manifest.replace(current)
    stage.rmdir()
'@ | ssh.exe -p $Port @sshOptions $Server "python3 - '$remote' '$stage' '$($apk.Name)' '$feedHash'"
if ($LASTEXITCODE) { throw 'Release validation failed' }
$live = Invoke-RestMethod -Uri "$base/latest.json?t=$([guid]::NewGuid())" -TimeoutSec 30
if ($live.sha256 -ne $hash -or $live.versionCode -ne $code) { throw 'Published feed not yet visible' }
Write-Output "Published $($live.url)"
try {
    Send-AndroidReleaseCommit -Commit $releaseCommit
} catch {
    throw "Android $version is live. GitHub sync or verification failed for $releaseCommit. Retry -Publish with the same APK. $_"
}
