ManifestDPIAware true
SetFont "Segoe UI" 9

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Install Raichi"
  !define MUI_WELCOMEPAGE_TEXT "Set up Raichi Launcher with its Java client and local companion.$\r$\n$\r$\nSetup adds a desktop shortcut and keeps the profiles, worlds and controls in your Raichi data folder.$\r$\n$\r$\nChoose Next to review the location."
  !insertmacro MUI_PAGE_WELCOME
!macroend

!ifndef BUILD_UNINSTALLER
  !include "getProcessInfo.nsh"
  Var pid

  !macro customCheckAppRunning
    ; Check silent and interactive upgrades before invoking an old uninstaller.
    Call raichiCheckUpgrade
    !insertmacro IS_POWERSHELL_AVAILABLE
    !insertmacro _CHECK_APP_RUNNING
  !macroend

  !macro customHeader
    Function raichiCheckUpgrade
      ReadRegStr $R3 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
      ${If} $R3 != ""
        IfFileExists "$R3\profiles\*" raichiDataInProgram
        IfFileExists "$R3\saves\*" raichiDataInProgram
        IfFileExists "$R3\.minecraft\*" raichiDataInProgram
        IfFileExists "$R3\workspace-v1.json" raichiDataInProgram
      ${EndIf}

      ${GetRoot} "$INSTDIR" $4
      ${GetRoot} "$TEMP" $8
      StrCpy $9 "2147483648"
      ${If} $4 == $8
        StrCpy $9 "2952790016"
      ${EndIf}
      System::Call 'kernel32::GetDiskFreeSpaceExW(w "$4\", *l .r5, p 0, p 0)i.r6'
      ${If} $6 != 0
        System::Int64Op $5 < $9
        Pop $7
        ${If} $7 != 0
          MessageBox MB_OK|MB_ICONSTOP "There is not enough space to install Raichi. Free 2 GB on the installation drive, or 2.75 GB if Windows temporary files use the same drive." /SD IDOK
          SetErrorLevel 8
          Quit
        ${EndIf}
      ${EndIf}
      System::Call 'kernel32::GetDiskFreeSpaceExW(w "$TEMP", *l .r5, p 0, p 0)i.r6'
      ${If} $6 != 0
        System::Int64Op $5 < 805306368
        Pop $7
        ${If} $7 != 0
          MessageBox MB_OK|MB_ICONSTOP "Raichi needs at least 768 MB free on your Windows temporary files drive. Free space there, then run setup again." /SD IDOK
          SetErrorLevel 8
          Quit
        ${EndIf}
      ${EndIf}
      Return

      raichiDataInProgram:
      MessageBox MB_OK|MB_ICONSTOP "The old program folder contains Minecraft data. Move that data outside the program folder before upgrading. Raichi has left the old installation in place." /SD IDOK
      SetErrorLevel 9
      Quit
    FunctionEnd
  !macroend

  !macro customUnInstallCheck
    ; An old entry can point to a directory where the old application has
    ; already been removed. The successful new install replaces that entry.
    ${If} ${Errors}
      ReadRegStr $R3 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
      ${If} $R3 != ""
      ${AndIf} ${FileExists} "$R3\${APP_EXECUTABLE_FILENAME}"
        MessageBox MB_OK|MB_ICONSTOP "Windows could not start the previous Raichi uninstaller. The existing launcher was left in place." /SD IDOK
        SetErrorLevel 2
        Quit
      ${EndIf}
      ClearErrors
    ${ElseIf} $R0 != 0
      MessageBox MB_OK|MB_ICONSTOP "The previous Raichi installation could not be closed or removed. Close it and run setup again." /SD IDOK
      SetErrorLevel 2
      Quit
    ${EndIf}
  !macroend
!endif
