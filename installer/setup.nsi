; trace-a Windows Installer (NSIS)
; Requiere: apt install nsis  o  https://nsis.sourceforge.io
; Uso: makensis installer/setup.nsi

!include "MUI2.nsh"
!include "FileFunc.nsh"

; ----- Configuracion general -----
Name              "trace-a"
OutFile           "../dist/trace-a-setup.exe"
InstallDir        "$PROGRAMFILES64\trace-a"
InstallDirRegKey  HKLM "Software\trace-a" "Install_Dir"
RequestExecutionLevel admin
Unicode True

; ----- Iconos y pages -----
!define MUI_ICON              "..\web\public\icon.ico"   ; necesita .ico
!define MUI_UNICON            "..\web\public\icon.ico"
!define MUI_WELCOMEPAGE_TITLE "Instalar trace-a"
!define MUI_WELCOMEPAGE_TEXT  "trace-a es un visor local de trazas OpenTelemetry.$\n$\nArranca como servicio en segundo plano y se abre como PWA en tu navegador."
!define MUI_FINISHPAGE_RUN    "$INSTDIR\trace-a.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Iniciar trace-a"
!define MUI_FINISHPAGE_SHOWREADME      ""
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Ver README"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION ShowReadme

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Spanish"

; ----- Instalacion -----
Section "trace-a (requerido)" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"

  File "..\trace-a.exe"
  File /nonfatal "..\projects.yaml"

  ; Registro
  WriteRegStr HKLM "Software\trace-a" "Install_Dir" "$INSTDIR"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\trace-a" \
    "DisplayName" "trace-a"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\trace-a" \
    "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\trace-a" \
    "NoModify" 1
  WriteRegDWORD HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\trace-a" \
    "NoRepair" 1

  ; Inicio automatico (usuario actual)
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" \
    "trace-a" '"$INSTDIR\trace-a.exe"'

  ; Accesos directos
  CreateDirectory "$SMPROGRAMS\trace-a"
  CreateShortCut  "$SMPROGRAMS\trace-a\trace-a.lnk"    "$INSTDIR\trace-a.exe"
  CreateShortCut  "$SMPROGRAMS\trace-a\Desinstalar.lnk" "$INSTDIR\uninstall.exe"
  CreateShortCut  "$DESKTOP\trace-a.lnk"                "$INSTDIR\trace-a.exe"

  WriteUninstaller "$INSTDIR\uninstall.exe"
SectionEnd

; ----- Desinstalacion -----
Section "Uninstall"
  ; Detener proceso
  ExecWait 'taskkill /F /IM trace-a.exe'

  ; Eliminar archivos
  Delete "$INSTDIR\trace-a.exe"
  Delete "$INSTDIR\uninstall.exe"
  RMDir  "$INSTDIR"

  ; Limpiar registro
  DeleteRegKey HKLM "Software\trace-a"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\trace-a"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "trace-a"

  ; Accesos directos
  Delete "$SMPROGRAMS\trace-a\trace-a.lnk"
  Delete "$SMPROGRAMS\trace-a\Desinstalar.lnk"
  RMDir  "$SMPROGRAMS\trace-a"
  Delete "$DESKTOP\trace-a.lnk"

  SetAutoClose true
SectionEnd

Function ShowReadme
  ExecShell "open" "https://github.com/edupa/trace-a#readme"
FunctionEnd
