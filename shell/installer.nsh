!macro customInstall
  ; Persist the language selected in the NSIS language dialog.
  StrCpy $2 "en"
  StrCmp $LANGUAGE 1049 0 +2
    StrCpy $2 "ru"
  StrCmp $LANGUAGE 1036 0 +2
    StrCpy $2 "fr"
  StrCmp $LANGUAGE 1031 0 +2
    StrCpy $2 "de"
  StrCmp $LANGUAGE 2052 0 +2
    StrCpy $2 "zh"
  StrCmp $LANGUAGE 1040 0 +2
    StrCpy $2 "it"
  StrCmp $LANGUAGE 1104 0 +2
    StrCpy $2 "mn"
  StrCmp $LANGUAGE 3082 0 +2
    StrCpy $2 "es"
  StrCmp $LANGUAGE 1055 0 +2
    StrCpy $2 "tr"
  CreateDirectory "$LOCALAPPDATA\GalaxyShell"
  FileOpen $3 "$LOCALAPPDATA\GalaxyShell\ui-language.txt" w
  FileWrite $3 "$2"
  FileClose $3
  CreateShortCut "$SMPROGRAMS\Galaxy Shell - Android.lnk" "$INSTDIR\GalaxyShell.exe" "--choose"
  CreateShortCut "$SMPROGRAMS\Galaxy Shell - выбор при входе.lnk" "$INSTDIR\GalaxyShell.exe" "--enable"
  CreateShortCut "$SMPROGRAMS\Galaxy Shell - вернуть Windows.lnk" "$INSTDIR\GalaxyShell.exe" "--restore"
!macroend

!macro customUnInit
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Policies\System" "Shell"
  StrCmp $0 "$INSTDIR\GalaxyShell.exe" 0 galaxy_restore_done
  ExecWait '"$INSTDIR\GalaxyShell.exe" --restore-quiet' $1
  StrCmp $1 "0" galaxy_restore_done
  MessageBox MB_OK|MB_ICONEXCLAMATION "$(GalaxyRestoreFailed)"
  Abort
  galaxy_restore_done:
!macroend

!macro customUnInstall
  Delete "$SMPROGRAMS\Galaxy Shell - Android.lnk"
  Delete "$SMPROGRAMS\Galaxy Shell - выбор при входе.lnk"
  Delete "$SMPROGRAMS\Galaxy Shell - вернуть Windows.lnk"
!macroend
LangString GalaxyRestoreFailed 1033 "Windows shell restoration failed. Uninstallation was cancelled."
LangString GalaxyRestoreFailed 1049 "Не удалось восстановить оболочку Windows. Удаление отменено."
LangString GalaxyRestoreFailed 1036 "La restauration de la barre des tâches Windows a échoué. La désinstallation a été annulée."
LangString GalaxyRestoreFailed 1031 "Die Windows-Shell konnte nicht wiederhergestellt werden. Die Deinstallation wurde abgebrochen."
LangString GalaxyRestoreFailed 2052 "无法恢复 Windows 外壳。卸载已取消。"
LangString GalaxyRestoreFailed 1040 "Impossibile ripristinare la shell di Windows. Disinstallazione annullata."
LangString GalaxyRestoreFailed 1104 "Windows бүрхүүлийг сэргээж чадсангүй. Устгал цуцлагдлаа."
LangString GalaxyRestoreFailed 3082 "No se pudo restaurar la interfaz de Windows. Se canceló la desinstalación."
LangString GalaxyRestoreFailed 1055 "Windows kabuğu geri yüklenemedi. Kaldırma işlemi iptal edildi."

