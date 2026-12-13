; Smart Dry Live Studio installer: lets the shop choose where its data (orders, customers,
; payments, settings) is stored. If the chosen folder already holds laundry-desk.sqlite it is used
; as it is; otherwise the app creates a new database there on first start.
;
; The choice is written to %APPDATA%\Laundry Desk\data-location.txt (first line: folder,
; second line: "installer"), which electron/services/data-location.ts reads.

!include MUI2.nsh
!include nsDialogs.nsh
!include LogicLib.nsh

!ifndef BUILD_UNINSTALLER

Var SdlsDataDir
Var SdlsDirInput
Var SdlsStatusLabel

!macro customPageAfterChangeDir
  Page custom SdlsDataPageCreate SdlsDataPageLeave
!macroend

; Folder chosen last time (when reinstalling or updating), otherwise the app's default folder.
Function SdlsDefaultDataDir
  ReadEnvStr $1 APPDATA
  StrCpy $SdlsDataDir "$1\Laundry Desk\data"
  IfFileExists "$1\Laundry Desk\data-location.txt" 0 done
    ClearErrors
    FileOpen $0 "$1\Laundry Desk\data-location.txt" r
    IfErrors done
    FileRead $0 $2
    FileClose $0
    trim:
      StrCpy $3 $2 1 -1
      StrCmp $3 "$\n" cut
      StrCmp $3 "$\r" cut
      StrCmp $3 " " cut
      Goto trimmed
    cut:
      StrCpy $2 $2 -1
      Goto trim
    trimmed:
    StrCmp $2 "" done
    StrCpy $SdlsDataDir $2
  done:
FunctionEnd

Function SdlsUpdateStatus
  ${NSD_GetText} $SdlsDirInput $0
  ${If} ${FileExists} "$0\laundry-desk.sqlite"
    ${NSD_SetText} $SdlsStatusLabel "Shop data was found in this folder. Your existing orders, customers and payments will be used."
  ${Else}
    ${NSD_SetText} $SdlsStatusLabel "There is no shop data in this folder yet. A new, empty database will be created here when the app first opens."
  ${EndIf}
FunctionEnd

Function SdlsDirChanged
  Pop $0
  Call SdlsUpdateStatus
FunctionEnd

Function SdlsBrowse
  Pop $0
  ${NSD_GetText} $SdlsDirInput $0
  nsDialogs::SelectFolderDialog "Choose the folder for the shop data" "$0"
  Pop $0
  ${If} $0 != "error"
  ${AndIf} $0 != ""
    ${NSD_SetText} $SdlsDirInput "$0"
    Call SdlsUpdateStatus
  ${EndIf}
FunctionEnd

Function SdlsDataPageCreate
  ${If} $SdlsDataDir == ""
    Call SdlsDefaultDataDir
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "Shop data folder" "Choose where orders, customers and payments are kept."
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == "error"
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 34u "Smart Dry Live Studio keeps all shop data (orders, customers, payments and settings) in this folder.$\r$\nTo keep using existing data, choose the folder that already has it. Otherwise choose any folder, for example D:\SmartDryData."
  Pop $0
  ${NSD_CreateDirRequest} 0 42u 76% 13u "$SdlsDataDir"
  Pop $SdlsDirInput
  ${NSD_OnChange} $SdlsDirInput SdlsDirChanged
  ${NSD_CreateBrowseButton} 78% 41u 22% 15u "Browse..."
  Pop $0
  ${NSD_OnClick} $0 SdlsBrowse
  ${NSD_CreateLabel} 0 64u 100% 30u ""
  Pop $SdlsStatusLabel
  ${NSD_CreateLabel} 0 100u 100% 24u "You can see or change this folder later in the app: Settings > Data folder."
  Pop $0
  Call SdlsUpdateStatus
  nsDialogs::Show
FunctionEnd

Function SdlsDataPageLeave
  ${NSD_GetText} $SdlsDirInput $0
  ; Drop a trailing backslash (but keep "D:\" as it is).
  StrLen $2 $0
  StrCpy $1 $0 1 -1
  ${If} $1 == "\"
  ${AndIf} $2 > 3
    StrCpy $0 $0 -1
  ${EndIf}
  ${If} $0 == ""
    MessageBox MB_ICONEXCLAMATION|MB_OK "Choose a folder for the shop data."
    Abort
  ${EndIf}
  ; Must be a full path: "D:\..." or a network path "\\server\share".
  StrCpy $1 $0 1 1
  StrCpy $2 $0 2
  ${If} $1 != ":"
  ${AndIf} $2 != "\\"
    MessageBox MB_ICONEXCLAMATION|MB_OK "Enter a full folder path, for example D:\SmartDryData."
    Abort
  ${EndIf}
  ClearErrors
  CreateDirectory "$0"
  ${IfNot} ${FileExists} "$0\*.*"
    MessageBox MB_ICONEXCLAMATION|MB_OK "The folder $0 could not be created. Check the drive is connected, or choose another folder."
    Abort
  ${EndIf}
  ClearErrors
  FileOpen $3 "$0\.sdls-write-test" w
  ${If} ${Errors}
    MessageBox MB_ICONEXCLAMATION|MB_OK "Smart Dry Live Studio cannot save files in $0. Choose another folder (for example on drive D: or in Documents)."
    Abort
  ${EndIf}
  FileClose $3
  Delete "$0\.sdls-write-test"
  StrCpy $SdlsDataDir $0
FunctionEnd

!macro customInstall
  ${If} $SdlsDataDir != ""
    ReadEnvStr $1 APPDATA
    CreateDirectory "$1\Laundry Desk"
    ClearErrors
    FileOpen $0 "$1\Laundry Desk\data-location.txt" w
    ${IfNot} ${Errors}
      FileWrite $0 "$SdlsDataDir$\r$\ninstaller$\r$\n"
      FileClose $0
    ${Else}
      MessageBox MB_ICONEXCLAMATION|MB_OK "The data folder choice could not be saved. The app will use its default folder; you can change it later in Settings > Data folder."
    ${EndIf}
  ${EndIf}
!macroend

!endif
