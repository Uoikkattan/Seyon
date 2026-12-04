# Saves the SEYON *staging* Supabase settings into .env.development.local.
#   Reads  : D:\Seyon\.env.local               (comparison only, never written)
#   Writes : D:\Seyon\.env.development.local   (only the four lines below; all others are kept)
# Keys are typed hidden. No value is printed or logged, and nothing is sent over the network.
$ErrorActionPreference = 'Stop'

$ProductionFile = 'D:\Seyon\.env.local'
$StagingFile    = 'D:\Seyon\.env.development.local'
$ProductionRef  = 'krlvrbzhsqrncroagbrs'
$StagingRef     = 'wzyocvuhjmreuomxajhe'
$StagingUrl     = "https://$StagingRef.supabase.co"

function Stop-Helper([string]$Reason) {
    Write-Host "Nothing was changed. $Reason" -ForegroundColor Yellow
    exit 1
}

function Get-Setting([string[]]$Lines, [string]$Name) {
    $found = ''
    foreach ($line in $Lines) {
        if ($line -match "^\s*$Name\s*=(.*)$") { $found = $Matches[1].Trim().Trim('"').Trim("'") }
    }
    return $found
}

function Read-Hidden([string]$Label) {
    $secure = Read-Host $Label -AsSecureString
    return (New-Object System.Net.NetworkCredential('', $secure)).Password.Trim()
}

# Returns the claims of an old-style (JWT) key, or $null for anything else.
function Get-Claims([string]$Key) {
    if (-not $Key.StartsWith('eyJ')) { return $null }
    try {
        $part = $Key.Split('.')[1].Replace('-', '+').Replace('_', '/')
        while ($part.Length % 4) { $part += '=' }
        return [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($part)) | ConvertFrom-Json
    } catch {
        Stop-Helper 'A key could not be read. Copy it again.'
    }
}

function Test-KeyKind([string]$Key, [string]$Prefix, [string]$Role) {
    if ($Key.StartsWith($Prefix)) { return $Key.Length -ge 30 }
    $claims = Get-Claims $Key
    return ($null -ne $claims) -and ($claims.role -eq $Role) -and ($claims.ref -eq $StagingRef)
}

if (-not (Test-Path -LiteralPath $ProductionFile)) { Stop-Helper "Not found: $ProductionFile" }
if (-not (Test-Path -LiteralPath $StagingFile))    { Stop-Helper "Not found: $StagingFile" }

# The production key can only be recognised if .env.local really holds the production settings.
$production = [string[]](Get-Content -LiteralPath $ProductionFile)
$productionUrl = (Get-Setting $production 'NEXT_PUBLIC_SUPABASE_URL').TrimEnd('/')
$productionKey = Get-Setting $production 'NEXT_PUBLIC_SUPABASE_ANON_KEY'
if ($productionUrl -cne "https://$ProductionRef.supabase.co") {
    Stop-Helper '.env.local does not hold the production URL. Restore .env.local first.'
}
if (-not ($productionKey.StartsWith('sb_publishable_') -or $productionKey.StartsWith('eyJ'))) {
    Stop-Helper '.env.local does not hold a publishable key. Restore .env.local first.'
}

Write-Host "Settings for the STAGING project $StagingRef. Paste keys from that project only."
$publishable = Read-Hidden 'Staging PUBLISHABLE key (right-click to paste, then Enter)'
if ($publishable -ceq $productionKey) { Stop-Helper 'That is the PRODUCTION publishable key.' }
if (-not (Test-KeyKind $publishable 'sb_publishable_' 'anon')) { Stop-Helper 'That is not a staging publishable key.' }

$secret = Read-Hidden 'Staging SECRET key (right-click to paste, then Enter)'
if ($secret -ceq $productionKey) { Stop-Helper 'That is the PRODUCTION publishable key.' }
if (-not (Test-KeyKind $secret 'sb_secret_' 'service_role')) { Stop-Helper 'That is not a staging secret key.' }

$values = [ordered]@{
    NEXT_PUBLIC_SITE_URL          = 'http://localhost:3000'
    NEXT_PUBLIC_SUPABASE_URL      = $StagingUrl
    NEXT_PUBLIC_SUPABASE_ANON_KEY = $publishable
    SUPABASE_SERVICE_ROLE_KEY     = $secret
}

$text = [System.IO.File]::ReadAllText($StagingFile)
$newline = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
$lines = New-Object System.Collections.Generic.List[string]
$lines.AddRange([string[]]($text.TrimEnd("`r", "`n") -split "`r?`n"))

foreach ($name in $values.Keys) {
    $written = $false
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match "^\s*$name\s*=") {
            $lines[$i] = "$name=$($values[$name])"
            $written = $true
        }
    }
    if (-not $written) { $lines.Add("$name=$($values[$name])") }
}

$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($StagingFile, (($lines -join $newline) + $newline), $utf8)

# Read the file back and confirm, without showing anything.
$saved = [string[]](Get-Content -LiteralPath $StagingFile)
foreach ($name in $values.Keys) {
    if ((Get-Setting $saved $name) -cne $values[$name]) {
        Write-Host "The file was written but $name did not verify. Check $StagingFile." -ForegroundColor Red
        exit 1
    }
}
Write-Host "Saved and verified 4 settings in $StagingFile" -ForegroundColor Green
