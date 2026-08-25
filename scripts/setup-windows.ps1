[CmdletBinding()]
param(
    [string]$ProjectRoot,
    [string]$SecretDirectory
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# Windows PowerShell may evaluate parameter defaults before $PSScriptRoot is populated when npm
# launches a script with `powershell -File`. Resolve both defaults from the invocation only after
# the param block has completed.
if ([string]::IsNullOrWhiteSpace($ProjectRoot)) {
    $scriptPath = $MyInvocation.MyCommand.Path
    if ([string]::IsNullOrWhiteSpace($scriptPath)) {
        throw "Kurulum betiginin yolu belirlenemedi; -ProjectRoot ile proje klasorunu verin."
    }
    $ProjectRoot = Split-Path -Parent (Split-Path -Parent $scriptPath)
}
if ([string]::IsNullOrWhiteSpace($SecretDirectory)) {
    if ([string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
        throw "LOCALAPPDATA bulunamadi; -SecretDirectory ile guvenli bir klasor verin."
    }
    $SecretDirectory = Join-Path $env:LOCALAPPDATA "TechnocoreMemory"
}

function ConvertFrom-LocalSecureString {
    param([Parameter(Mandatory)][Security.SecureString]$Value)

    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
    try {
        return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
}

function Protect-LocalSecretFile {
    param([Parameter(Mandatory)][string]$LiteralPath)

    $identity = [Security.Principal.WindowsIdentity]::GetCurrent().User
    $security = [Security.AccessControl.FileSecurity]::new()
    $security.SetOwner($identity)
    $security.SetAccessRuleProtection($true, $false)
    $rule = [Security.AccessControl.FileSystemAccessRule]::new(
        $identity,
        [Security.AccessControl.FileSystemRights]::FullControl,
        [Security.AccessControl.AccessControlType]::Allow
    )
    $security.AddAccessRule($rule)
    Set-Acl -LiteralPath $LiteralPath -AclObject $security
}

$node = Get-Command node -ErrorAction Stop
$cli = Join-Path $ProjectRoot "src\cli.mjs"
$vaultPath = Join-Path $SecretDirectory "technocore-memory.vault.json"
$passphrasePath = Join-Path $SecretDirectory "passphrase.txt"

if (-not (Test-Path -LiteralPath $cli -PathType Leaf)) {
    throw "Technocore Memory CLI bulunamadi: $cli"
}
if ((Test-Path -LiteralPath $vaultPath) -or (Test-Path -LiteralPath $passphrasePath)) {
    throw "Guvenlik icin mevcut dosyalarin uzerine yazilmadi. Kontrol edin: $SecretDirectory"
}

Write-Host "Technocore DID icin yeni ve benzersiz bir parola belirleyin."
Write-Host "Parola ekranda gorunmez ve bu oturumda ag uzerinden gonderilmez."
$firstSecure = Read-Host "Parola (en az 12 bayt)" -AsSecureString
$secondSecure = Read-Host "Parolayi tekrar girin" -AsSecureString

$first = $null
$second = $null
try {
    $first = ConvertFrom-LocalSecureString -Value $firstSecure
    $second = ConvertFrom-LocalSecureString -Value $secondSecure
    if ($first -cne $second) {
        throw "Parolalar ayni degil; hicbir dosya olusturulmadi."
    }
    $utf8 = [Text.UTF8Encoding]::new($false)
    if ($utf8.GetByteCount($first) -lt 12) {
        throw "Parola UTF-8 olarak en az 12 bayt olmali; hicbir dosya olusturulmadi."
    }

    New-Item -ItemType Directory -Path $SecretDirectory -Force | Out-Null
    [IO.File]::WriteAllText($passphrasePath, $first, $utf8)
    Protect-LocalSecretFile -LiteralPath $passphrasePath

    & $node.Source $cli init --vault $vaultPath --passphrase-file $passphrasePath
    if ($LASTEXITCODE -ne 0) {
        throw "Vault olusturulamadi. Parola dosyasi yerelde kaldi: $passphrasePath"
    }
    Protect-LocalSecretFile -LiteralPath $vaultPath
}
finally {
    $first = $null
    $second = $null
    $firstSecure.Dispose()
    $secondSecure.Dispose()
}

Write-Host ""
Write-Host "DID ve sifreli vault yerelde hazir."
Write-Host "Vault: $vaultPath"
Write-Host "Parola dosyasi: $passphrasePath"
Write-Host "Bu iki dosyayi ayri yerlerde yedekleyin; sohbet veya GitHub'a yuklemeyin."

$provision = Read-Host "Technocore'da DID-imzali ozel hafiza odasini simdi olusturayim mi? [e/H]"
if ($provision -match '^[eEyY]$') {
    & $node.Source $cli provision --vault $vaultPath --passphrase-file $passphrasePath
    if ($LASTEXITCODE -ne 0) {
        throw "DID olustu ancak Technocore odasi provision edilemedi. Daha sonra provision komutunu yeniden calistirin."
    }
    Write-Host "Technocore sahiplik kaydi dogrulandi."
}
else {
    Write-Host "DID olustu; ag yazimi yapilmadi. Hazir oldugunuzda provision komutunu calistirin."
}
