!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Установка Majestic Helper"
  !define MUI_WELCOMEPAGE_TEXT "Помощник по правилам и законам проекта Majestic RP.$\r$\n$\r$\nНажмите «Далее», чтобы установить приложение."
  !define MUI_BGCOLOR "1A090B"
  !define MUI_TEXTCOLOR "FBEFEF"
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customInstall
  ReadRegStr $R8 HKLM "SOFTWARE\Microsoft\Cryptography" "MachineGuid"
  ${If} $R8 != ""
    FileOpen $R9 "$INSTDIR\installed.marker" w
    FileWrite $R9 "$R8"
    FileClose $R9
  ${EndIf}
!macroend

!macro customUnInstall
  Delete "$INSTDIR\installed.marker"
!macroend
