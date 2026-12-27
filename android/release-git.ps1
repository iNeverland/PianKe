# Dot-sourced only by -Publish. Keep all native commands relative to this checkout.
function Invoke-ReleaseGit {
    $result = & git -C (Split-Path $PSScriptRoot -Parent) @args
    if ($LASTEXITCODE) { throw "git $($args[0]) failed (exit $LASTEXITCODE)" }
    $result
}

function Get-AndroidPushUrl {
    $urls = @(Invoke-ReleaseGit remote get-url --push --all origin)
    if ($urls.Count -ne 1 -or $urls[0] -notmatch '^(https://github\.com/|git@github\.com:|ssh://git@github\.com/)iNeverland/PianKe(\.git)?$') {
        throw 'Expected a single GitHub push destination for iNeverland/PianKe.'
    }
    $urls[0]
}

function Get-AndroidRemoteHead {
    $ref = Invoke-ReleaseGit ls-remote --exit-code (Get-AndroidPushUrl) refs/heads/main
    if ($ref -notmatch '^([0-9a-f]{40})\s+refs/heads/main$') { throw 'Cannot verify GitHub main.' }
    $Matches[1]
}

function Get-AndroidPushRuns([string]$Commit) {
    $count = & gh api --hostname github.com "repos/iNeverland/PianKe/actions/runs?event=push&head_sha=$Commit&per_page=1" --jq .total_count
    if ($LASTEXITCODE -or "$count" -notmatch '^\d+$') { throw 'Cannot read GitHub Actions. Check gh authentication and Actions read access.' }
    [int]$count
}

function New-AndroidReleaseCommit([string]$Version, [int]$Code) {
    if ((Invoke-ReleaseGit branch --show-current) -cne 'main') { throw 'Publish Android releases from main.' }
    $config = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'app/build.gradle')
    if ($config -notmatch "(?m)^\s*versionCode\s+$Code\s*$" -or
        $config -notmatch "(?m)^\s*versionName\s+'$([regex]::Escape($Version))'\s*$") {
        throw 'Android source version does not match the signed APK.'
    }
    $remoteHead = Get-AndroidRemoteHead
    Invoke-ReleaseGit merge-base --is-ancestor $remoteHead HEAD
    # Reviewed workflows: check.yml accepts [skip ci], installers run only on tags.
    # Re-evaluate the triggers before accepting any new workflow tree.
    if ((Invoke-ReleaseGit rev-parse 'HEAD:.github/workflows') -ne '6dff446176537554922484c003affbfde25b1251') {
        throw 'GitHub workflows changed. Review the triggers before updating the approved workflow tree.'
    }
    $range = "$remoteHead..HEAD"
    if ((Invoke-ReleaseGit rev-list -1 --merges $range) -or
        (Invoke-ReleaseGit rev-list -1 $range -- . ':(exclude)android')) {
        throw 'Unpushed history includes a merge or non-Android files. Resolve it before publishing.'
    }
    $null = Get-AndroidPushRuns $remoteHead
    $message = "feat(android): release $Version [skip ci]"
    if (Invoke-ReleaseGit status --porcelain --untracked-files=normal -- android) {
        Invoke-ReleaseGit add --all -- android
        # --only leaves unrelated staged files out of the release.
        Invoke-ReleaseGit commit --only -m $message -- android | Out-Host
    } elseif ((Invoke-ReleaseGit rev-parse HEAD) -ne $remoteHead -and
              (Invoke-ReleaseGit log -1 --format=%s) -cnotmatch '\[skip ci\]') {
        # A precommitted release needs a skip marker too. Never rewrite user commits.
        Invoke-ReleaseGit commit --only --allow-empty -m $message | Out-Host
    }
    $commit = Invoke-ReleaseGit rev-parse HEAD
    if ($commit -ne $remoteHead -and (Invoke-ReleaseGit log -1 --format=%s $commit) -cnotmatch '\[skip ci\]') {
        throw 'Missing [skip ci] on the release commit.'
    }
    $commit
}

function Send-AndroidReleaseCommit([string]$Commit) {
    if ((Get-AndroidRemoteHead) -ne $Commit) {
        # Pin the exact preflighted SHA even if the working branch moved during upload.
        Invoke-ReleaseGit push --no-follow-tags --recurse-submodules=no origin "${Commit}:refs/heads/main" | Out-Host
        if ((Get-AndroidRemoteHead) -ne $Commit) { throw 'GitHub main does not match the release commit.' }
    }
    # Give Actions time to register a run. Re-check on retries without another push.
    foreach ($delay in 2, 5) {
        Start-Sleep -Seconds $delay
        if ((Get-AndroidPushRuns $Commit) -gt 0) { throw "Unexpected GitHub Actions run for $Commit." }
    }
    Write-Output "Verified GitHub main at $Commit. No push workflow runs found."
}
