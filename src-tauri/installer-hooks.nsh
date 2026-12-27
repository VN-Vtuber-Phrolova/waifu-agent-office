; Closes a running office before its files are replaced or removed.
; Windows' Restart Manager, which the default script uses, fails at times when the app is in the
; tray. The app closes itself instead: a second launch with --quit reaches the running copy.
!macro CloseOffice
  Push $0
  Push $1
  StrCpy $1 0
  ${Do}
    ${IfNot} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
      ${Break}
    ${EndIf}
    ; Windows allows writing to the program only when no copy of it runs.
    ClearErrors
    FileOpen $0 "$INSTDIR\${MAINBINARYNAME}.exe" a
    ${IfNot} ${Errors}
      FileClose $0
      ${Break}
    ${EndIf}
    ${If} $1 = 0
      Exec '"$INSTDIR\${MAINBINARYNAME}.exe" --quit'
    ${EndIf}
    IntOp $1 $1 + 1
    Sleep 200
  ${LoopUntil} $1 > 50
  ClearErrors
  Pop $1
  Pop $0
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro CloseOffice
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro CloseOffice
!macroend
