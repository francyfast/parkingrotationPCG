<#
.SYNOPSIS
    Avvia in locale l'applicazione "GiroPosti Condominio" (React + Vite).

.DESCRIPTION
    - Verifica che Node.js sia disponibile.
    - Installa le dipendenze con npm se node_modules manca (o se lo richiedi con -Install).
    - Avvia il dev server Vite sulla porta 3000 e, se richiesto, apre il browser.

.PARAMETER Install
    Forza la reinstallazione delle dipendenze prima di avviare.

.PARAMETER Build
    Esegue la build di produzione (npm run build) invece del dev server.

.PARAMETER Preview
    Esegue la preview della build di produzione (npm run preview).

.PARAMETER NoBrowser
    Non apre automaticamente il browser.

.EXAMPLE
    .\run.ps1
    Installa le dipendenze (se necessario) e avvia il server su http://localhost:3000.

.EXAMPLE
    .\run.ps1 -Install
    Reinstalla le dipendenze e avvia il server.

.EXAMPLE
    .\run.ps1 -Build -Preview
    Crea la build di produzione e la serve in anteprima.
#>
[CmdletBinding()]
param(
    [switch]$Install,
    [switch]$Build,
    [switch]$Preview,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = $PSScriptRoot
Set-Location -LiteralPath $ProjectRoot

$DevUrl = 'http://localhost:3000'
$PreviewUrl = 'http://localhost:4173'

function Write-Step([string]$Message) {
    Write-Host "==> $Message" -ForegroundColor Cyan
}

# --- 1. Verifica Node.js / npm --------------------------------------------
Write-Step 'Verifica di Node.js e npm...'
$node = Get-Command node -ErrorAction SilentlyContinue
$npm = Get-Command npm -ErrorAction SilentlyContinue

if (-not $node -or -not $npm) {
    Write-Error 'Node.js/npm non trovati nel PATH. Installa Node.js (https://nodejs.org) e riprova.'
    exit 1
}
Write-Host "    Node $(& node -v), npm $(& npm -v)" -ForegroundColor DarkGray

# --- 2. Installa le dipendenze se necessario ------------------------------
$nodeModules = Join-Path $ProjectRoot 'node_modules'
$needInstall = $Install -or -not (Test-Path -LiteralPath $nodeModules)

if ($needInstall) {
    Write-Step 'Installazione dipendenze (npm install --legacy-peer-deps)...'
    # --legacy-peer-deps e' necessario: esbuild ^0.25 in devDependencies
    # confligge con il peer esbuild ^0.27||^0.28 richiesto da Vite 8.
    & npm install --legacy-peer-deps
    if ($LASTEXITCODE -ne 0) {
        Write-Error "npm install e' fallito (exit code $LASTEXITCODE)."
        exit $LASTEXITCODE
    }
}
else {
    Write-Host '    node_modules gia'' presente, salto l''installazione (usa -Install per forzarla).' -ForegroundColor DarkGray
}

# --- 3. Build (opzionale) -------------------------------------------------
if ($Build) {
    Write-Step 'Build di produzione (npm run build)...'
    & npm run build
    if ($LASTEXITCODE -ne 0) {
        Write-Error "npm run build e' fallito (exit code $LASTEXITCODE)."
        exit $LASTEXITCODE
    }
}

# --- 4. Avvio del server --------------------------------------------------
if ($Preview) {
    $Url = $PreviewUrl
    Write-Step "Avvio anteprima build su $Url ..."
    $npmArgs = @('run', 'preview', '--', '--port=4173', '--host=0.0.0.0')
}
elseif ($Build) {
    Write-Host 'Build completata in dist/. Per servirla usa -Preview.' -ForegroundColor Green
    exit 0
}
else {
    $Url = $DevUrl
    Write-Step "Avvio dev server su $Url ..."
    $npmArgs = @('run', 'dev')
}

# Apre il browser quando il server risponde (in un processo separato).
if (-not $NoBrowser) {
    $openScript = @"
        `$deadline = (Get-Date).AddSeconds(30)
        while ((Get-Date) -lt `$deadline) {
            try {
                `$r = Invoke-WebRequest -Uri '$Url' -UseBasicParsing -TimeoutSec 1
                if (`$r.StatusCode -ge 200 -and `$r.StatusCode -lt 500) {
                    Start-Process '$Url'
                    break
                }
            } catch { Start-Sleep -Milliseconds 300 }
        }
"@
    Start-Process -FilePath 'powershell.exe' `
        -ArgumentList @('-NoProfile', '-Command', $openScript) `
        -WindowStyle Hidden | Out-Null
}

Write-Host 'Premi Ctrl+C per fermare il server.' -ForegroundColor DarkGray
& npm @npmArgs
exit $LASTEXITCODE
