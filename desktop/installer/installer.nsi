; SoftDeck Windows installer script (NSIS 3).
; Builds release/SoftDeck-Setup-<version>.exe from release/SoftDeck-win-x64.
; Run from this folder: makensis installer.nsi

Unicode true

!define APP_NAME "SoftDeck"
!define APP_PUBLISHER "SoftDeck"
!define APP_EXE "SoftDeck.exe"
!define APP_VERSION "0.2.0"
!ifndef APP_DIR
!define APP_DIR "..\..\release\SoftDeck-win-x64"
!endif
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\SoftDeck"

!define MUI_ICON "..\resources\icon.ico"
!define MUI_UNICON "..\resources\icon.ico"
!define MUI_WELCOMEPAGE_TITLE "Install SoftDeck ${APP_VERSION}"
!define MUI_WELCOMEPAGE_TEXT "This installs SoftDeck on your Windows account. It adds a Desktop shortcut and a Start Menu entry. No administrator rights are needed.$\r$\n$\r$\nClick Next to continue."
!define MUI_FINISHPAGE_TITLE "SoftDeck is installed"
!define MUI_FINISHPAGE_TEXT "SoftDeck is ready. Click Finish to start it now.$\r$\n$\r$\nOpen the 'Apps' tab to add your Windows programs as phone buttons."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Run SoftDeck"
!define MUI_FINISHPAGE_NOREBOOTSUPPORT
!define MUI_ABORTWARNING

!include "MUI2.nsh"

Name "${APP_NAME} ${APP_VERSION}"
Caption "${APP_NAME} Setup"
OutFile "..\..\release\SoftDeck-Setup-${APP_VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\SoftDeck"
InstallDirRegKey HKCU "${UNINSTALL_KEY}" "InstallLocation"
RequestExecutionLevel user
ShowInstDetails show
ShowUnInstDetails show
SetCompressor /SOLID lzma
BrandingText "${APP_NAME} ${APP_VERSION}"

VIProductVersion "0.2.0.0"
VIAddVersionKey "ProductName" "${APP_NAME}"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "FileDescription" "${APP_NAME} Setup"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey "LegalCopyright" "${APP_PUBLISHER}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Section "SoftDeck" SecMain
  SectionIn RO
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "${APP_DIR}\*.*"

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  CreateShortcut "$DESKTOP\SoftDeck.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
  CreateDirectory "$SMPROGRAMS\SoftDeck"
  CreateShortcut "$SMPROGRAMS\SoftDeck\SoftDeck.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
  CreateShortcut "$SMPROGRAMS\SoftDeck\Uninstall SoftDeck.lnk" "$INSTDIR\Uninstall.exe"

  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\${APP_EXE}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" "$\"$INSTDIR\Uninstall.exe$\""
  WriteRegStr HKCU "${UNINSTALL_KEY}" "QuietUninstallString" "$\"$INSTDIR\Uninstall.exe$\" /S"
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "EstimatedSize" 147000
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$DESKTOP\SoftDeck.lnk"
  Delete "$SMPROGRAMS\SoftDeck\SoftDeck.lnk"
  Delete "$SMPROGRAMS\SoftDeck\Uninstall SoftDeck.lnk"
  RMDir "$SMPROGRAMS\SoftDeck"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
SectionEnd
