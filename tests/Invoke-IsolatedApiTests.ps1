#requires -Version 7.2
<#
Run on Windows with PowerShell 7, Node 22+, .NET 10 and PostgreSQL tools:
  pwsh -File .\tests\Invoke-IsolatedApiTests.ps1
Override -PgBin or -NuGetCache to match your local installation.
No Docker, database service, HTTP target, SMTP credentials or migrations on your database are required.
#>
param(
    [string]$PgBin = "$env:ProgramFiles\PostgreSQL\19\bin",
    [string]$NuGetCache = "$HOME\.nuget\packages"
)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'This test launcher currently supports Windows only.' }
$dotnet = (Get-Command dotnet.exe -CommandType Application | Select-Object -First 1).Source
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$PgBin = (Resolve-Path -LiteralPath $PgBin).Path
foreach ($exe in 'initdb.exe', 'pg_ctl.exe', 'postgres.exe', 'psql.exe', 'pg_dump.exe', 'pg_restore.exe') {
    if (!(Test-Path -LiteralPath (Join-Path $PgBin $exe))) { throw "Cannot find $exe in $PgBin." }
}
$NuGetCache = (Resolve-Path -LiteralPath $NuGetCache).Path
$solution = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\PCSTORE.slnx')).Path
$temp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
$name = 'PCStore-api-tests-' + [guid]::NewGuid().ToString('N')
$fixture = (New-Item -ItemType Directory -Path (Join-Path $temp $name)).FullName
try {
    # An artifact folder outside the checkout keeps obj/bin and the user's running instance untouched.
    & $dotnet build $solution --artifacts-path (Join-Path $fixture 'artifacts') --source $NuGetCache -p:NuGetAudit=false -p:UseSharedCompilation=false --disable-build-servers --verbosity:minimal
    if ($LASTEXITCODE) { throw 'Offline build failed. Ensure dependencies are cached locally.' }

    # The hosted API expects TLS for its database. Keep the temporary key and certificate out of the Windows certificate store.
    $rsa = [Security.Cryptography.RSA]::Create(2048)
    try {
        $request = [Security.Cryptography.X509Certificates.CertificateRequest]::new(
            'CN=localhost', $rsa, [Security.Cryptography.HashAlgorithmName]::SHA256,
            [Security.Cryptography.RSASignaturePadding]::Pkcs1)
        $cert = $request.CreateSelfSigned([DateTimeOffset]::Now.AddHours(-1), [DateTimeOffset]::Now.AddDays(1))
        [IO.File]::WriteAllText((Join-Path $fixture 'server.crt'), $cert.ExportCertificatePem())
        [IO.File]::WriteAllText((Join-Path $fixture 'server.key'), $rsa.ExportPkcs8PrivateKeyPem())
    } finally {
        if ($cert) { $cert.Dispose() }
        $rsa.Dispose()
    }
    & $node (Join-Path $PSScriptRoot 'isolated-api.mjs') $fixture $PgBin $dotnet
    if ($LASTEXITCODE) { throw 'Isolated PCStore API regressions failed.' }
} finally {
    $actual = Get-Item -LiteralPath $fixture -Force
    if ($actual.Parent.FullName -ne $temp -or $actual.Name -ne $name -or $actual.LinkType) {
        throw 'Unexpected fixture directory. Refusing cleanup.'
    }
    if (Test-Path -LiteralPath (Join-Path $fixture 'db\postmaster.pid')) {
        Write-Warning "Isolated PostgreSQL has not exited. The fixture was retained at $fixture."
    } else {
        Remove-Item -LiteralPath $actual.FullName -Recurse -Force
    }
}
