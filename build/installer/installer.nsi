; =====================================================================
;  AniPlayer — مثبت مخصص (NSIS / Modern UI 2) بواجهة عربية RTL
;  يُبنى بواسطة scripts/build-installer.mjs بعد electron-builder --dir
; =====================================================================

Unicode true

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"

; ===== إعدادات عامة (يمكن تجاوزها من سطر أوامر makensis) =====
!ifndef VERSION
  !define VERSION "0.6.0"
!endif
!ifndef ESTIMATED_SIZE_KB
  !define ESTIMATED_SIZE_KB 500000
!endif
!ifndef APP_SOURCE_DIR
  !define APP_SOURCE_DIR "..\..\dist\win-unpacked"
!endif
!ifndef OUTFILE
  !define OUTFILE "..\..\dist\AniPlayer-Setup-${VERSION}.exe"
!endif

!define APP_NAME "AniPlayer"
!define APP_EXE "AniPlayer.exe"
!define UNINSTALLER_EXE "Uninstall AniPlayer.exe"
!define COMPANY "Tronex"
!define REG_KEY "Software\AniPlayer"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\AniPlayer"
!define APP_PATHS_KEY "Software\Microsoft\Windows\CurrentVersion\App Paths\AniPlayer.exe"
!define MENU_FOLDER "AniPlayer"
!define APP_COMMENT "AniPlayer — مكتبتك المحلية للأنمي والمانجا"

Name "${APP_NAME}"
BrandingText "AniPlayer Setup ${VERSION}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\AniPlayer"
InstallDirRegKey HKCU "${REG_KEY}" "InstallLocation"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
SetDatablockOptimize on
CRCCheck on
ShowInstDetails hide
ShowUninstDetails hide
AutoCloseWindow false
AllowRootDirInstall false

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "AniPlayer"
VIAddVersionKey "FileDescription" "AniPlayer Setup"
VIAddVersionKey "CompanyName" "Tronex"
VIAddVersionKey "LegalCopyright" "Copyright © 2026 AniPlayer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

; ===== المتغيرات =====
Var OptDesktopShortcut
Var OptStartMenuShortcut
Var OptDeleteData
Var OptionsDialog
Var OptDesktopCheck
Var OptStartMenuCheck
Var UnOptionsDialog
Var UnDeleteCheck
Var InstallDate

; ===== إعدادات الواجهة =====
!define MUI_ICON "..\icon.ico"
!define MUI_UNICON "..\icon.ico"
!define MUI_ABORTWARNING
!define MUI_ABORTWARNING_TEXT "هل أنت متأكد من إغلاق المثبت؟$\r$\nلن يتم تثبيت AniPlayer."
!define MUI_UNABORTWARNING_TEXT "هل أنت متأكد من إغلاق نافذة الإزالة؟$\r$\nلم تتم إزالة AniPlayer."
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "header.bmp"
!define MUI_HEADERIMAGE_BITMAP_RTL "header.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "wizard.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "wizard-un.bmp"

; ===== صفحات المثبت =====

; 1) الترحيب
!define MUI_WELCOMEPAGE_TITLE "مرحباً بك في AniPlayer"
!define MUI_WELCOMEPAGE_TEXT "مكتبتك المحلية للأنمي والمانجا — الإصدار ${VERSION}.$\r$\n$\r$\n• ينظّم مكتبتك تلقائياً من مجلداتك دون تعديل ملفاتك$\r$\n• مشغّل فيديو مدمج مع استئناف المشاهدة$\r$\n• قارئ مانجا (CBZ / ZIP) بوضع صفحتين واتجاه قراءة مرن$\r$\n• يعمل بدون إنترنت — بياناتك تبقى على جهازك$\r$\n$\r$\nاضغط «التالي» للمتابعة."
!insertmacro MUI_PAGE_WELCOME

; 2) خيارات التثبيت (صفحة مخصصة)
Page custom OptionsPageCreate OptionsPageLeave

; 3) مجلد التثبيت
!define MUI_PAGE_HEADER_TEXT "مجلد التثبيت"
!define MUI_PAGE_HEADER_SUBTEXT "اختر المجلد الذي سيتم تثبيت AniPlayer فيه"
!define MUI_DIRECTORYPAGE_TEXT_TOP "سيتم تثبيت AniPlayer في المجلد التالي. لاختيار مجلد آخر اضغط «تغيير»، ثم اضغط «التالي» لبدء التثبيت."
!define MUI_DIRECTORYPAGE_TEXT_DESTINATION "مجلد التثبيت:"
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE DirLeave
!insertmacro MUI_PAGE_DIRECTORY

; 4) نسخ الملفات
!insertmacro MUI_PAGE_INSTFILES

; 5) الانتهاء
!define MUI_FINISHPAGE_TITLE "تم تثبيت AniPlayer بنجاح"
!define MUI_FINISHPAGE_TEXT "أصبح AniPlayer جاهزاً للاستخدام الآن.$\r$\n$\r$\nيمكنك تشغيله من سطح المكتب أو قائمة ابدأ في أي وقت.$\r$\nنتمنى لك مشاهدة وقراءة ممتعتين!"
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION LaunchApp
!define MUI_FINISHPAGE_RUN_TEXT "تشغيل AniPlayer الآن"
!define MUI_FINISHPAGE_NOREBOOTSUPPORT
!define MUI_FINISHPAGE_BUTTON "إنهاء"
!insertmacro MUI_PAGE_FINISH

; ===== صفحات مزيل التثبيت =====
!define MUI_UNCONFIRMPAGE_TEXT_TOP "سيتم إزالة AniPlayer من جهازك.$\r$\nملفات الأنمي والمانجا الخاصة بك لن تُلمس."
!define MUI_UNCONFIRMPAGE_TEXT_LOCATION "مجلد التثبيت:"
!insertmacro MUI_UNPAGE_CONFIRM

UninstPage custom un.OptionsPageCreate un.OptionsPageLeave

!insertmacro MUI_UNPAGE_INSTFILES

!define MUI_FINISHPAGE_TITLE "تمت إزالة AniPlayer"
!define MUI_FINISHPAGE_TEXT "تمت إزالة AniPlayer من جهازك بنجاح.$\r$\n$\r$\nشكراً لاستخدامك AniPlayer، ونأمل رؤيتك مجدداً!"
!define MUI_FINISHPAGE_NOREBOOTSUPPORT
!define MUI_FINISHPAGE_BUTTON "إنهاء"
!insertmacro MUI_UNPAGE_FINISH

; =====================================================================
;  دوال المثبت
; =====================================================================

Function .onInit
  StrCpy $OptDesktopShortcut "1"
  StrCpy $OptStartMenuShortcut "1"
  StrCpy $OptDeleteData "0"
  StrCpy $InstallDate ""

  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "يتطلب AniPlayer نسخة 64-بت من Windows."
    Quit
  ${EndIf}

  Call NormalizeInstDir

  ${If} ${Silent}
    Call CheckTargetRunning
    ${If} $R0 == "1"
      Call SilenceTargetApp
    ${EndIf}
  ${EndIf}
FunctionEnd

; يجعل مسار التثبيت ينتهي دائماً بمجلد فرعي باسم AniPlayer
Function NormalizeInstDir
  Push $0
  trimLoop:
    StrCpy $0 $INSTDIR 1 -1
    ${If} $0 == "\"
      StrCpy $INSTDIR $INSTDIR -1
      Goto trimLoop
    ${EndIf}
  ${If} $INSTDIR == ""
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\AniPlayer"
  ${EndIf}
  StrCpy $0 $INSTDIR 10 -10
  ${If} $0 != "\AniPlayer"
    StrCpy $INSTDIR "$INSTDIR\AniPlayer"
  ${EndIf}
  Pop $0
FunctionEnd

; $R0 = "1" إذا كان AniPlayer.exe داخل $INSTDIR قيد التشغيل (الملف مقفل)
Function CheckTargetRunning
  Push $0
  StrCpy $R0 "0"
  IfFileExists "$INSTDIR\${APP_EXE}" 0 +5
  FileOpen $0 "$INSTDIR\${APP_EXE}" a
  IfErrors 0 +2
    StrCpy $R0 "1"
  FileClose $0
  Pop $0
FunctionEnd

; إغلاق نسخة AniPlayer التي تعمل من $INSTDIR فقط (قسراً) عبر PowerShell
Function KillTargetApp
  Push $0
  System::Call 'kernel32::SetEnvironmentVariable(t "ANI_TARGET", t "$INSTDIR")i'
  nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "Get-CimInstance Win32_Process | Where-Object { $$_.Name -eq '${APP_EXE}' -and $$_.ExecutablePath -and $$_.ExecutablePath.StartsWith($$env:ANI_TARGET + '\', [System.StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }"`
  Pop $0
  System::Call 'kernel32::SetEnvironmentVariable(t "ANI_TARGET", t "")i'
  Pop $0
FunctionEnd

Function SilenceTargetApp
  Call KillTargetApp
  Sleep 900
  Call CheckTargetRunning
  ${If} $R0 == "1"
    Call KillTargetApp
    Sleep 900
  ${EndIf}
FunctionEnd

; يسأل المستخدم ثم يغلق النسخة العاملة من مجلد التثبيت. النتيجة في $R1: ok / cancel
Function AskCloseTargetApp
  StrCpy $R1 "cancel"
  MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "AniPlayer قيد التشغيل حالياً من مجلد التثبيت هذا.$\r$\n$\r$\nاضغط «موافق» لإغلاقه ومتابعة التثبيت، أو «إلغاء» للعودة." /SD IDCANCEL IDOK askCloseOk
  Return
  askCloseOk:
  DetailPrint "إغلاق AniPlayer..."
  Call KillTargetApp
  Sleep 900
  Call CheckTargetRunning
  ${If} $R0 == "1"
    nsExec::Exec 'taskkill /IM ${APP_EXE} /F /T'
    Pop $0
    Sleep 700
    Call CheckTargetRunning
    ${If} $R0 == "1"
      MessageBox MB_OK|MB_ICONSTOP "تعذّر إغلاق AniPlayer.$\r$\nأغلقه يدوياً ثم أعد المحاولة."
      Return
    ${EndIf}
  ${EndIf}
  StrCpy $R1 "ok"
FunctionEnd

; يضبط تاريخ التثبيت بصيغة YYYYMMDD
Function GetInstallDate
  System::Call '*(&i2,&i2,&i2,&i2,&i2,&i2,&i2,&i2) p .r0'
  System::Call 'kernel32::GetLocalTime(p)i(r0)'
  System::Call '*$0(&i2,&i2,&i2,&i2,&i2,&i2,&i2,&i2) p (.r1,.r2,.r3,.r4,.r5,.r6,.r7,)'
  System::Free $0
  IntCmp $2 9 0 0 +2
    StrCpy $2 "0$2"
  IntCmp $4 9 0 0 +2
    StrCpy $4 "0$4"
  StrCpy $InstallDate "$1$2$4"
FunctionEnd

Function LaunchApp
  ExecShell "open" "$INSTDIR\${APP_EXE}"
FunctionEnd

; ===== صفحة خيارات التثبيت =====
Function OptionsPageCreate
  !insertmacro MUI_HEADER_TEXT "خيارات التثبيت" "اختر الاختصارات التي تريد إنشاءها مع AniPlayer"
  nsDialogs::Create 1018
  Pop $OptionsDialog
  ${If} $OptionsDialog == error
    Abort
  ${EndIf}
  nsDialogs::SetRTL $(^RTL)

  CreateFont $R8 "$(^Font)" "10" "700"
  CreateFont $R9 "$(^Font)" "9" "400"

  ${NSD_CreateLabel} 0u 6u 300u 18u "اختر ما تريد إنشاءه:"
  Pop $0
  SendMessage $0 ${WM_SETFONT} $R8 1
  SetCtlColors $0 "1F1633" "FFFFFF"

  ${NSD_CreateCheckBox} 0u 36u 300u 16u "اختصار على سطح المكتب (Desktop)"
  Pop $OptDesktopCheck
  SendMessage $OptDesktopCheck ${WM_SETFONT} $R9 1
  ${If} $OptDesktopShortcut == "1"
    ${NSD_Check} $OptDesktopCheck
  ${EndIf}

  ${NSD_CreateCheckBox} 0u 60u 300u 16u "اختصار في قائمة ابدأ (Start Menu)"
  Pop $OptStartMenuCheck
  SendMessage $OptStartMenuCheck ${WM_SETFONT} $R9 1
  ${If} $OptStartMenuShortcut == "1"
    ${NSD_Check} $OptStartMenuCheck
  ${EndIf}

  ${NSD_CreateLabel} 0u 102u 300u 62u "• يتم التثبيت في مجلد خاص بحسابك دون الحاجة إلى صلاحيات المدير.$\r$\n• يمكنك اختيار مجلد التثبيت في الخطوة التالية.$\r$\n• ملفات الأنمي والمانجا الخاصة بك لن تُلمس أبداً."
  Pop $0
  SendMessage $0 ${WM_SETFONT} $R9 1
  SetCtlColors $0 "6B647F" "FFFFFF"

  nsDialogs::Show
FunctionEnd

Function OptionsPageLeave
  ${NSD_GetState} $OptDesktopCheck $OptDesktopShortcut
  ${NSD_GetState} $OptStartMenuCheck $OptStartMenuShortcut
FunctionEnd

; ===== التحقق قبل بدء التثبيت (صفحة المجلد) =====
Function DirLeave
  Call NormalizeInstDir

  ClearErrors
  CreateDirectory "$INSTDIR"
  IfErrors dirFail
  FileOpen $0 "$INSTDIR\.aniplayer-write-test" w
  IfErrors dirFail
  FileClose $0
  Delete "$INSTDIR\.aniplayer-write-test"
  Goto dirOk
  dirFail:
    MessageBox MB_OK|MB_ICONSTOP "تعذّر إنشاء مجلد التثبيت أو الكتابة فيه:$\r$\n$INSTDIR$\r$\n$\r$\nاختر مجلداً آخر."
    Abort
  dirOk:

  Call CheckTargetRunning
  ${If} $R0 == "1"
    Call AskCloseTargetApp
    ${If} $R1 != "ok"
      Abort
    ${EndIf}
  ${EndIf}
FunctionEnd

; =====================================================================
;  قسم التثبيت
; =====================================================================

Section "AniPlayer" SEC_APP
  SectionIn RO

  SetShellVarContext current
  Call NormalizeInstDir
  ${If} ${Silent}
    Call CheckTargetRunning
    ${If} $R0 == "1"
      Call SilenceTargetApp
    ${EndIf}
  ${EndIf}

  ClearErrors
  CreateDirectory "$INSTDIR"
  FileOpen $0 "$INSTDIR\.aniplayer-write-test" w
  IfErrors writeFail
  FileClose $0
  Delete "$INSTDIR\.aniplayer-write-test"
  Goto writeOk
  writeFail:
    MessageBox MB_OK|MB_ICONSTOP "تعذّر إنشاء مجلد التثبيت أو الكتابة فيه:$\r$\n$INSTDIR" /SD IDOK
    Abort
  writeOk:

  DetailPrint "نسخ ملفات AniPlayer..."
  SetOutPath "$INSTDIR"
  File /r "${APP_SOURCE_DIR}\*.*"

  DetailPrint "إنشاء برنامج إلغاء التثبيت..."
  WriteUninstaller "$INSTDIR\${UNINSTALLER_EXE}"

  ; ===== الاختصارات =====
  DetailPrint "إنشاء الاختصارات..."
  ${If} $OptDesktopShortcut == "1"
    CreateShortCut "$DESKTOP\AniPlayer.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0 SW_SHOWNORMAL "" "${APP_COMMENT}"
  ${Else}
    Delete "$DESKTOP\AniPlayer.lnk"
  ${EndIf}

  ${If} $OptStartMenuShortcut == "1"
    CreateDirectory "$SMPROGRAMS\${MENU_FOLDER}"
    CreateShortCut "$SMPROGRAMS\${MENU_FOLDER}\AniPlayer.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0 SW_SHOWNORMAL "" "${APP_COMMENT}"
    CreateShortCut "$SMPROGRAMS\${MENU_FOLDER}\إلغاء تثبيت AniPlayer.lnk" "$INSTDIR\${UNINSTALLER_EXE}" "" "$INSTDIR\${APP_EXE}" 0 SW_SHOWNORMAL "" "إزالة AniPlayer من جهازك"
  ${Else}
    RMDir /r "$SMPROGRAMS\${MENU_FOLDER}"
  ${EndIf}

  ; ===== سجل النظام =====
  DetailPrint "تسجيل البرنامج في النظام..."
  Call GetInstallDate

  WriteRegStr HKCU "${REG_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${REG_KEY}" "Version" "${VERSION}"
  WriteRegDWORD HKCU "${REG_KEY}" "DesktopShortcut" $OptDesktopShortcut
  WriteRegDWORD HKCU "${REG_KEY}" "StartMenuShortcut" $OptStartMenuShortcut

  WriteRegStr HKCU "${APP_PATHS_KEY}" "" "$INSTDIR\${APP_EXE}"
  WriteRegStr HKCU "${APP_PATHS_KEY}" "Path" "$INSTDIR"

  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "${COMPANY}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\${APP_EXE},0"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\${UNINSTALLER_EXE}"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\${UNINSTALLER_EXE}" /S'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "EstimatedSize" ${ESTIMATED_SIZE_KB}
  ${If} $InstallDate != ""
    WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallDate" "$InstallDate"
  ${EndIf}

  System::Call 'shell32::SHChangeNotify(i, i, i, i) v (0x08000000, 0, 0, 0)'
SectionEnd

; =====================================================================
;  دوال مزيل التثبيت
; =====================================================================

Function un.onInit
  StrCpy $OptDeleteData "0"

  ${GetParameters} $R9
  ${GetOptions} $R9 "/S" $R8
  ${IfNot} ${Errors}
    SetSilent silent
  ${EndIf}

  Call un.NormalizeInstDir

  ${If} ${Silent}
    Call un.CheckTargetRunning
    ${If} $R0 == "1"
      Call un.SilenceTargetApp
    ${EndIf}
  ${Else}
    Call un.CheckTargetRunning
    ${If} $R0 == "1"
      Call un.AskCloseTargetApp
      ${If} $R1 != "ok"
        Quit
      ${EndIf}
    ${EndIf}
  ${EndIf}
FunctionEnd

Function un.NormalizeInstDir
  Push $0
  unTrimLoop:
    StrCpy $0 $INSTDIR 1 -1
    ${If} $0 == "\"
      StrCpy $INSTDIR $INSTDIR -1
      Goto unTrimLoop
    ${EndIf}
  Pop $0
FunctionEnd

Function un.CheckTargetRunning
  Push $0
  StrCpy $R0 "0"
  IfFileExists "$INSTDIR\${APP_EXE}" 0 +5
  FileOpen $0 "$INSTDIR\${APP_EXE}" a
  IfErrors 0 +2
    StrCpy $R0 "1"
  FileClose $0
  Pop $0
FunctionEnd

Function un.KillTargetApp
  Push $0
  System::Call 'kernel32::SetEnvironmentVariable(t "ANI_TARGET", t "$INSTDIR")i'
  nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "Get-CimInstance Win32_Process | Where-Object { $$_.Name -eq '${APP_EXE}' -and $$_.ExecutablePath -and $$_.ExecutablePath.StartsWith($$env:ANI_TARGET + '\', [System.StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }"`
  Pop $0
  System::Call 'kernel32::SetEnvironmentVariable(t "ANI_TARGET", t "")i'
  Pop $0
FunctionEnd

Function un.SilenceTargetApp
  Call un.KillTargetApp
  Sleep 900
  Call un.CheckTargetRunning
  ${If} $R0 == "1"
    Call un.KillTargetApp
    Sleep 900
  ${EndIf}
FunctionEnd

Function un.AskCloseTargetApp
  StrCpy $R1 "cancel"
  MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "AniPlayer قيد التشغيل حالياً من مجلد التثبيت هذا.$\r$\n$\r$\nاضغط «موافق» لإغلاقه ومتابعة الإزالة، أو «إلغاء» للعودة." /SD IDCANCEL IDOK unAskCloseOk
  Return
  unAskCloseOk:
  Call un.KillTargetApp
  Sleep 900
  Call un.CheckTargetRunning
  ${If} $R0 == "1"
    nsExec::Exec 'taskkill /IM ${APP_EXE} /F /T'
    Pop $0
    Sleep 700
    Call un.CheckTargetRunning
    ${If} $R0 == "1"
      MessageBox MB_OK|MB_ICONSTOP "تعذّر إغلاق AniPlayer.$\r$\nأغلقه يدوياً ثم أعد المحاولة."
      Return
    ${EndIf}
  ${EndIf}
  StrCpy $R1 "ok"
FunctionEnd

Function un.OptionsPageCreate
  !insertmacro MUI_HEADER_TEXT "خيارات الإزالة" "اختر ما تريد حذفه قبل إزالة AniPlayer"
  nsDialogs::Create 1018
  Pop $UnOptionsDialog
  ${If} $UnOptionsDialog == error
    Abort
  ${EndIf}
  nsDialogs::SetRTL $(^RTL)

  ${NSD_CreateLabel} 0u 8u 300u 18u "سيتم حذف ملفات البرنامج واختصاراته من جهازك."
  Pop $0

  ${NSD_CreateCheckBox} 0u 38u 300u 16u "حذف بيانات المكتبة والإعدادات أيضاً"
  Pop $UnDeleteCheck
  ${If} $OptDeleteData == "1"
    ${NSD_Check} $UnDeleteCheck
  ${EndIf}

  ${NSD_CreateLabel} 10u 62u 290u 46u "يشمل ذلك قائمة الأعمال والمصادر وسجل المشاهدة والتفضيلات والإعدادات.$\r$\nاترك الخيار غير محدد للاحتفاظ ببياناتك إذا كنت تنوي إعادة التثبيت لاحقاً."
  Pop $0
  SetCtlColors $0 "6B647F" "FFFFFF"

  ${NSD_CreateLabel} 0u 122u 300u 30u "ملفات الأنمي والمانجا الفعلية على القرص لن تُلمس أبداً."
  Pop $0
  SetCtlColors $0 "1F1633" "FFFFFF"

  nsDialogs::Show
FunctionEnd

Function un.OptionsPageLeave
  ${NSD_GetState} $UnDeleteCheck $OptDeleteData
FunctionEnd

; =====================================================================
;  قسم الإزالة
; =====================================================================

Section "Uninstall"
  Call un.NormalizeInstDir

  ${If} ${Silent}
    Call un.CheckTargetRunning
    ${If} $R0 == "1"
      Call un.SilenceTargetApp
    ${EndIf}
  ${EndIf}

  DetailPrint "حذف الاختصارات..."
  SetShellVarContext current
  Delete "$DESKTOP\AniPlayer.lnk"
  Delete "$SMPROGRAMS\AniPlayer.lnk"
  RMDir /r "$SMPROGRAMS\${MENU_FOLDER}"

  DetailPrint "إزالة تسجيل البرنامج..."
  DeleteRegKey HKCU "${APP_PATHS_KEY}"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  DeleteRegKey HKCU "${REG_KEY}"

  ${If} $OptDeleteData == "1"
    DetailPrint "حذف بيانات المكتبة والإعدادات..."
    RMDir /r "$APPDATA\AniPlayer"
    RMDir /r "$LOCALAPPDATA\AniPlayer"
    RMDir /r "$LOCALAPPDATA\aniplayer-updater"
  ${EndIf}

  DetailPrint "حذف ملفات البرنامج..."
  SetOutPath $TEMP
  RMDir /r "$INSTDIR"

  System::Call 'shell32::SHChangeNotify(i, i, i, i) v (0x08000000, 0, 0, 0)'
SectionEnd

; =====================================================================
;  اللغة والنصوص
; =====================================================================

!insertmacro MUI_LANGUAGE "Arabic"

; نصوص الأزرار والعنوان (تتجاوز الترجمة الافتراضية في Arabic.nlf)
LangString ^SetupCaption ${LANG_ARABIC} "تثبيت $(^Name)"
LangString ^UninstallCaption ${LANG_ARABIC} "إزالة $(^Name)"
LangString ^InstallBtn ${LANG_ARABIC} "&تثبيت"
LangString ^UninstallBtn ${LANG_ARABIC} "&إزالة"
LangString ^ShowDetailsBtn ${LANG_ARABIC} "&التفاصيل"
LangString ^HideDetailsBtn ${LANG_ARABIC} "&إخفاء التفاصيل"

; نصوص صفحات النسخ/الإزالة (تتجاوز ترجمة MUI القديمة)
LangString MUI_TEXT_INSTALLING_TITLE ${LANG_ARABIC} "جارٍ التثبيت"
LangString MUI_TEXT_INSTALLING_SUBTITLE ${LANG_ARABIC} "يتم الآن نسخ ملفات AniPlayer إلى جهازك، يرجى الانتظار..."
LangString MUI_TEXT_FINISH_TITLE ${LANG_ARABIC} "اكتمل نسخ الملفات"
LangString MUI_TEXT_FINISH_SUBTITLE ${LANG_ARABIC} "يتم الآن إنشاء الاختصارات وإكمال الإعداد..."
LangString MUI_TEXT_ABORT_TITLE ${LANG_ARABIC} "تم إلغاء التثبيت"
LangString MUI_TEXT_ABORT_SUBTITLE ${LANG_ARABIC} "لم يكتمل تثبيت AniPlayer."
LangString MUI_UNTEXT_UNINSTALLING_TITLE ${LANG_ARABIC} "جارٍ إزالة AniPlayer"
LangString MUI_UNTEXT_UNINSTALLING_SUBTITLE ${LANG_ARABIC} "يتم الآن حذف ملفات البرنامج واختصاراته..."
LangString MUI_UNTEXT_FINISH_TITLE ${LANG_ARABIC} "اكتملت الإزالة"
LangString MUI_UNTEXT_FINISH_SUBTITLE ${LANG_ARABIC} "تمت إزالة AniPlayer من جهازك."
LangString MUI_UNTEXT_ABORT_TITLE ${LANG_ARABIC} "تم إلغاء الإزالة"
LangString MUI_UNTEXT_ABORT_SUBTITLE ${LANG_ARABIC} "لم تكتمل إزالة AniPlayer."
LangString MUI_TEXT_DIRECTORY_TITLE ${LANG_ARABIC} "مجلد التثبيت"
LangString MUI_TEXT_DIRECTORY_SUBTITLE ${LANG_ARABIC} "اختر المجلد الذي سيتم تثبيت AniPlayer فيه."
LangString MUI_UNTEXT_CONFIRM_TITLE ${LANG_ARABIC} "إزالة AniPlayer"
LangString MUI_UNTEXT_CONFIRM_SUBTITLE ${LANG_ARABIC} "تأكيد إزالة البرنامج من جهازك."
