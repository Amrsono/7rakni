; 7rakni Native NSIS Installer Custom Script
; Sets up isolated local model directories and registers environment settings

!macro customInstall
  DetailPrint "Configuring 7rakni 100% Offline AI environment..."
  
  ; Create default local model storage directory in AppData\Local\7rakni\models
  CreateDirectory "$LOCALAPPDATA\7rakni\models"
  CreateDirectory "$LOCALAPPDATA\7rakni\outputs"
  
  ; Create Desktop Shortcut with custom icon
  CreateShortCut "$DESKTOP\7rakni AI Studio.lnk" "$INSTDIR\7rakni AI Studio.exe" "" "$INSTDIR\7rakni AI Studio.exe" 0
  
  ; Register Start Menu Shortcut
  CreateDirectory "$SMPROGRAMS\7rakni AI Studio"
  CreateShortCut "$SMPROGRAMS\7rakni AI Studio\7rakni AI Studio.lnk" "$INSTDIR\7rakni AI Studio.exe" "" "$INSTDIR\7rakni AI Studio.exe" 0
  CreateShortCut "$SMPROGRAMS\7rakni AI Studio\Uninstall 7rakni.lnk" "$INSTDIR\uninstall.exe" "" "$INSTDIR\uninstall.exe" 0
  
  DetailPrint "7rakni Offline Environment Configured."
!macroend

!macro customUnInstall
  ; Remove shortcuts
  Delete "$DESKTOP\7rakni AI Studio.lnk"
  RMDir /r "$SMPROGRAMS\7rakni AI Studio"
!macroend
