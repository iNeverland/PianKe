# Run after :app:assembleRelease. Use -CreateKey only for the first release.
[CmdletBinding()]
param([switch]$CreateKey)
$ErrorActionPreference = 'Stop'
$release = Join-Path $PSScriptRoot 'app\build\outputs\apk\release'
$meta = Get-Content -LiteralPath (Join-Path $release 'output-metadata.json') -Raw | ConvertFrom-Json
if ($meta.applicationId -ne 'com.pianke.app' -or $meta.variantName -ne 'release' -or $meta.elements.Count -ne 1) {
    throw 'Expected a single release APK for com.pianke.app'
}
$version = $meta.elements[0].versionName
if ($version -notmatch '^v[0-9]+\.[0-9]+\.[0-9]+$') { throw 'Invalid release version' }
$inputApk = Get-Item -LiteralPath (Join-Path $release 'app-release-unsigned.apk')
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$tools = Get-ChildItem -Path "$sdk\build-tools\*\apksigner.bat" |
    Where-Object { $_.Directory.Name -match '^\d+\.\d+\.\d+$' } |
    Sort-Object { [version]$_.Directory.Name } -Descending | Select-Object -First 1
if (!$tools) { throw 'Android build tools are missing' }
$align = Join-Path $tools.DirectoryName 'zipalign.exe'
& $align -c -P 16 4 $inputApk.FullName
if ($LASTEXITCODE -ne 0) { throw 'Release APK is not zip-aligned' }

# Never sign an APK containing the test library, its linked images or entry points.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($inputApk.FullName)
try {
    foreach ($entry in $zip.Entries) {
        if ($entry.FullName -match '(^|/)(sample\.json|posters\.png|stills\.png)$') {
            throw "Unexpected test asset in release APK: $($entry.FullName)"
        }
        if ($entry.FullName -match '^classes[0-9]*\.dex$') {
            $reader = [IO.StreamReader]::new($entry.Open(), [Text.Encoding]::UTF8)
            try {
                if ($reader.ReadToEnd() -match '示例片库|返回本机片库\x00|搜索示例|sample\.json') {
                    throw "Unexpected test library in $($entry.FullName)"
                }
            } finally { $reader.Dispose() }
        }
    }
} finally { $zip.Dispose() }

# The private key is deliberately outside the working tree and build caches.
$folder = Join-Path $env:USERPROFILE '.android\pianke-release'
$store = Join-Path $folder 'pianke.p12'
$protected = Join-Path $folder 'password.dpapi'
$out = New-Item -ItemType Directory -Force -Path (Join-Path (Split-Path $PSScriptRoot -Parent) 'output\android-release')
$apk = Join-Path $out.FullName "PianKe-$version.apk"
try {
    if ($CreateKey) {
        if (Test-Path -LiteralPath $folder) { throw 'Key directory already exists. Refusing to replace any signing material.' }
        New-Item -ItemType Directory -Path $folder | Out-Null
        $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
        & icacls.exe $folder /inheritance:r /grant:r ("*" + $sid + ':(OI)(CI)F') | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Cannot restrict access to signing directory' }
        $bytes = New-Object byte[] 36
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
        $env:PIANKE_LOCAL_STORE_PASS = [Convert]::ToBase64String($bytes)
        ConvertTo-SecureString $env:PIANKE_LOCAL_STORE_PASS -AsPlainText -Force |
            ConvertFrom-SecureString | Set-Content -LiteralPath $protected -Encoding ASCII
    }
    $secret = Get-Content -LiteralPath $protected | ConvertTo-SecureString
    $env:PIANKE_LOCAL_STORE_PASS = [Net.NetworkCredential]::new('', $secret).Password
    if ($CreateKey) {
        if (Test-Path -LiteralPath $store) { throw 'Refusing to replace a signing key.' }
        $rsa = [Security.Cryptography.RSA]::Create(4096)
        try {
            $request = [Security.Cryptography.X509Certificates.CertificateRequest]::new(
                'CN=PianKe Android', $rsa, [Security.Cryptography.HashAlgorithmName]::SHA256,
                [Security.Cryptography.RSASignaturePadding]::Pkcs1)
            $cert = $request.CreateSelfSigned([DateTimeOffset]::UtcNow.AddDays(-1),[DateTimeOffset]::UtcNow.AddYears(40))
            $data = $cert.Export([Security.Cryptography.X509Certificates.X509ContentType]::Pkcs12, $env:PIANKE_LOCAL_STORE_PASS)
            $stream = [IO.File]::Open($store,[IO.FileMode]::CreateNew)
            try { $stream.Write($data,0,$data.Length) } finally { $stream.Dispose() }
        } finally {
            if ($cert) { $cert.Dispose() }
            $rsa.Dispose()
        }
    }
    & $tools.FullName sign --ks $store --ks-pass env:PIANKE_LOCAL_STORE_PASS --v4-signing-enabled false --out $apk $inputApk.FullName
    if ($LASTEXITCODE -ne 0) { throw 'APK signing failed' }
} finally {
    $env:PIANKE_LOCAL_STORE_PASS = $null
}
& $tools.FullName verify --verbose --print-certs $apk
if ($LASTEXITCODE -ne 0) { throw 'Signature verification failed' }
Get-FileHash -Algorithm SHA256 -LiteralPath $apk | Format-List Path,Hash
