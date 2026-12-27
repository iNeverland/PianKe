# PowerShell 7. Exercise real commits and pushes using only a disposable local remote.
$ErrorActionPreference = 'Stop'
$testRoot = [IO.Directory]::CreateTempSubdirectory('pianke-release-').FullName
$work = Join-Path $testRoot 'work'
$bare = Join-Path $testRoot 'remote.git'
$source = Split-Path $PSScriptRoot -Parent

function Assert-ReleaseCheck($Condition, $Description) {
    if (!$Condition) { throw "Failed: $Description" }
    Write-Host "PASS $Description"
}
function Assert-ReleaseFailure([scriptblock]$Action, $Expected) {
    try { & $Action } catch {
        if ($_.Exception.Message -notmatch $Expected) { throw }
        Write-Host "PASS rejected $Expected"
        return
    }
    throw "Expected failure: $Expected"
}

try {
    git init -q -b main $work
    git init -q --bare -b main $bare
    if ($LASTEXITCODE) { throw 'Cannot initialize Git fixture.' }
    $androidDir = New-Item -ItemType Directory -Path "$work/android/app" -Force
    Copy-Item "$PSScriptRoot/release-git.ps1" "$work/android/"
    Copy-Item "$source/.github" $work -Recurse
    Set-Content "$androidDir/build.gradle" "versionCode 17`nversionName 'v0.1.8'"
    . "$work/android/release-git.ps1"
    Invoke-ReleaseGit config user.email test@example.invalid
    Invoke-ReleaseGit config user.name Test
    Invoke-ReleaseGit config commit.gpgsign false
    Invoke-ReleaseGit config core.autocrlf true
    Invoke-ReleaseGit config push.followTags true
    Invoke-ReleaseGit remote add origin $bare
    Invoke-ReleaseGit add .
    Invoke-ReleaseGit commit -qm base
    Invoke-ReleaseGit push -q origin main
    Assert-ReleaseFailure { Get-AndroidPushUrl } 'GitHub push destination'

    # Only the URL policy and GitHub API are mocked. Git still uses the local bare origin.
    function Get-AndroidPushUrl { $bare }
    function Get-AndroidPushRuns([string]$Commit) { $script:runCount }
    $script:runCount = 0
    Set-Content "$work/unrelated.txt" 'keep staged'
    Invoke-ReleaseGit add unrelated.txt
    Set-Content "$work/android/new.kt" 'new'
    Assert-ReleaseFailure { New-AndroidReleaseCommit v0.1.8 18 } 'source version'
    $first = New-AndroidReleaseCommit v0.1.8 17
    Assert-ReleaseCheck ((Invoke-ReleaseGit log -1 --format=%s) -ceq 'feat(android): release v0.1.8 [skip ci]') 'skip marker'
    Assert-ReleaseCheck ((Invoke-ReleaseGit diff --cached --name-only) -eq 'unrelated.txt') 'unrelated staged file preserved'
    Assert-ReleaseCheck ((Invoke-ReleaseGit diff HEAD~1 HEAD --name-only) -eq 'android/new.kt') 'only Android files committed'
    Invoke-ReleaseGit tag -a test-tag -m test
    Assert-ReleaseCheck ((New-AndroidReleaseCommit v0.1.8 17) -eq $first) 'retry before push uses same commit'
    Send-AndroidReleaseCommit $first
    Assert-ReleaseCheck ((Get-AndroidRemoteHead) -eq $first -and !(Invoke-ReleaseGit ls-remote --tags origin)) 'push main without tags'
    Assert-ReleaseCheck ((New-AndroidReleaseCommit v0.1.8 17) -eq $first) 'retry after push creates no commit'
    $script:runCount = 1
    Assert-ReleaseFailure { Send-AndroidReleaseCommit $first } 'Unexpected GitHub Actions'
    $script:runCount = 0
    Set-Content "$work/android/new.kt" 'precommitted'
    Invoke-ReleaseGit commit -qm manual --only -- android
    $manual = Invoke-ReleaseGit rev-parse HEAD
    $marked = New-AndroidReleaseCommit v0.1.8 17
    Assert-ReleaseCheck ((Invoke-ReleaseGit rev-parse HEAD^) -eq $manual -and
        !(Invoke-ReleaseGit diff --name-only $manual $marked)) 'precommitted source unchanged'
    Invoke-ReleaseGit commit -qm unrelated
    Assert-ReleaseFailure { New-AndroidReleaseCommit v0.1.8 17 } 'non-Android'
    Set-Content "$work/.github/workflows/new.yml" 'on: push'
    Invoke-ReleaseGit add .github
    Invoke-ReleaseGit commit -qm workflow
    Assert-ReleaseFailure { New-AndroidReleaseCommit v0.1.8 17 } 'workflows changed'
} finally {
    $resolved = (Resolve-Path -LiteralPath $testRoot).Path
    if ($resolved -eq $testRoot -and (Split-Path $resolved -Leaf) -like 'pianke-release-*' -and
        (Split-Path $resolved -Parent) -eq [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetTempPath())) {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
