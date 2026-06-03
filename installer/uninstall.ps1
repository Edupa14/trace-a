#Requires -RunAsAdministrator
$AppName    = "trace-a"
$InstallDir = "$env:ProgramFiles\$AppName"

Write-Host "Desinstalando $AppName ..." -ForegroundColor Yellow

# Detener proceso si esta corriendo
Get-Process -Name "trace-a" -ErrorAction SilentlyContinue | Stop-Process -Force

# Quitar del inicio
$regPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
Remove-ItemProperty -Path $regPath -Name $AppName -ErrorAction SilentlyContinue

# Quitar accesos directos
$desktop   = [Environment]::GetFolderPath("Desktop")
$startMenu = [Environment]::GetFolderPath("StartMenu")
Remove-Item "$desktop\trace-a.lnk"                       -ErrorAction SilentlyContinue
Remove-Item "$startMenu\Programs\trace-a" -Recurse -Force -ErrorAction SilentlyContinue

# Eliminar directorio (conserva datos del usuario si estan en otro lado)
Remove-Item $InstallDir -Recurse -Force -ErrorAction SilentlyContinue

Write-Host "trace-a desinstalado." -ForegroundColor Green
