#Requires -RunAsAdministrator
<#
.SYNOPSIS
    Instala trace-a en Windows y lo registra como aplicacion de inicio.
.DESCRIPTION
    - Copia trace-a.exe a C:\Program Files\trace-a\
    - Crea projects.yaml inicial si no existe
    - Registra en el inicio de Windows (HKCU\...\Run)
    - Crea acceso directo en el escritorio y menu inicio
    - Abre el navegador en http://localhost:8081
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File install.ps1
#>

$ErrorActionPreference = "Stop"

$AppName    = "trace-a"
$InstallDir = "$env:ProgramFiles\$AppName"
$Binary     = "trace-a.exe"
$StartUrl   = "http://localhost:8081"
$ScriptDir  = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host ""
Write-Host "  trace-a — instalador" -ForegroundColor Cyan
Write-Host "  Version: $(Get-Date -Format 'yyyy-MM-dd')" -ForegroundColor Gray
Write-Host ""

# 1. Crear directorio de instalacion
Write-Host "[1/5] Creando directorio $InstallDir ..." -ForegroundColor Yellow
New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null

# 2. Copiar binario
Write-Host "[2/5] Copiando $Binary ..." -ForegroundColor Yellow
$src = Join-Path $ScriptDir $Binary
if (-not (Test-Path $src)) {
    Write-Error "No se encontro $Binary en $ScriptDir"
    exit 1
}
Copy-Item $src $InstallDir -Force

# 3. Copiar projects.yaml (si no existe en destino)
$yamlDest = Join-Path $InstallDir "projects.yaml"
$yamlSrc  = Join-Path $ScriptDir "projects.yaml"
if (-not (Test-Path $yamlDest) -and (Test-Path $yamlSrc)) {
    Write-Host "[3/5] Copiando projects.yaml ..." -ForegroundColor Yellow
    Copy-Item $yamlSrc $InstallDir -Force
} else {
    Write-Host "[3/5] projects.yaml ya existe, no se sobreescribe." -ForegroundColor Gray
}

# 4. Registrar en inicio de sesion (solo usuario actual, no requiere admin)
Write-Host "[4/5] Registrando en inicio de Windows ..." -ForegroundColor Yellow
$exePath = Join-Path $InstallDir $Binary
$regPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
Set-ItemProperty -Path $regPath -Name $AppName -Value "`"$exePath`""

# 5. Accesos directos
Write-Host "[5/5] Creando accesos directos ..." -ForegroundColor Yellow

function New-Shortcut($path, $target, $desc) {
    $wsh  = New-Object -ComObject WScript.Shell
    $link = $wsh.CreateShortcut($path)
    $link.TargetPath       = $target
    $link.WorkingDirectory = $InstallDir
    $link.Description      = $desc
    $link.IconLocation     = "$target,0"
    $link.Save()
}

# Escritorio
$desktop = [Environment]::GetFolderPath("Desktop")
New-Shortcut "$desktop\trace-a.lnk" $exePath "trace-a — OTel trace viewer"

# Menu inicio
$startMenu = [Environment]::GetFolderPath("StartMenu")
$startDir  = "$startMenu\Programs\trace-a"
New-Item -ItemType Directory -Path $startDir -Force | Out-Null
New-Shortcut "$startDir\trace-a.lnk"       $exePath "trace-a"
New-Shortcut "$startDir\Desinstalar.lnk"   "$InstallDir\uninstall.ps1" "Desinstalar trace-a"

# Copiar desinstalador
$uninstSrc = Join-Path $ScriptDir "uninstall.ps1"
if (Test-Path $uninstSrc) {
    Copy-Item $uninstSrc $InstallDir -Force
}

# Iniciar trace-a en segundo plano
Write-Host ""
Write-Host "Iniciando trace-a ..." -ForegroundColor Cyan
Start-Process $exePath -WorkingDirectory $InstallDir -WindowStyle Hidden

# Esperar a que levante y abrir navegador
Start-Sleep -Seconds 2
Write-Host "Abriendo navegador en $StartUrl ..." -ForegroundColor Cyan
Start-Process $StartUrl

Write-Host ""
Write-Host "  Instalacion completada!" -ForegroundColor Green
Write-Host "  Directorio : $InstallDir"
Write-Host "  UI         : $StartUrl"
Write-Host "  OTLP gRPC  : localhost:4317"
Write-Host ""
Write-Host "  Instala la PWA desde el navegador:" -ForegroundColor Cyan
Write-Host "  Chrome/Edge → icono de instalacion en la barra de URL"
Write-Host ""
