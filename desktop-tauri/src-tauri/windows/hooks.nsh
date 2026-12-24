!macro NSIS_HOOK_PREINSTALL
  ; Hentikan proses ENCO Desktop jika masih berjalan
  nsExec::ExecToLog 'taskkill /F /IM enco-desktop.exe'
  Sleep 500

  ; Cari & uninstall versi lama secara otomatis sebelum install versi baru
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ENCO Desktop" "UninstallString"
  ${If} $R0 != ""
    ExecWait '$R0 /S _?=$INSTDIR'
    Sleep 800
  ${Else}
    ReadRegStr $R0 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\ENCO Desktop" "UninstallString"
    ${If} $R0 != ""
      ExecWait '$R0 /S _?=$INSTDIR'
      Sleep 800
    ${EndIf}
  ${EndIf}

  ; Fallback: hapus file exe lama jika masih tertinggal di folder instalasi
  IfFileExists "$INSTDIR\enco-desktop.exe" 0 +2
    Delete "$INSTDIR\enco-desktop.exe"
!macroend
