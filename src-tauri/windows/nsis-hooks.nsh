; ============================================================================
; Vada NSIS 安装钩子脚本（v2.10.0+）
; ============================================================================
; 作用：
;   安装时（NSIS_HOOK_POSTINSTALL）：
;     1. 在 $INSTDIR\cli\ 下创建 vada.exe（从外部 sidecar 复制并改名）
;     2. 将 $INSTDIR\cli 添加到 PATH 环境变量
;        - perMachine 安装：写入 HKLM\SYSTEM\...\Environment\Path（机器级）
;        - currentUser 安装：写入 HKCU\Environment\Path（当前用户级）
;     3. 删除安装根目录下的 sidecar 原始文件（避免冗余）
;     4. 广播 WM_SETTINGCHANGE 让所有进程感知环境变量变化
;
;   卸载时（NSIS_HOOK_PREUNINSTALL）：
;     1. 从对应注册表 hive 的 PATH 中移除 $INSTDIR\cli
;     2. 广播 WM_SETTINGCHANGE 通知进程环境变更
;
;   卸载后（NSIS_HOOK_POSTUNINSTALL）：
;     1. 删除 $INSTDIR\cli\vada.exe 与 $INSTDIR\cli\ 目录
;
; 设计说明：
;   - 用 WordFunc.nsh 的 ${WordReplace} 实现字符串替换
;   - ${WordReplace} 内部用 Push/Pop 传参（输出变量），
;     在 install / uninstall 段都能正常工作，避开 NSIS un. 前缀坑
;   - 通过 ${INSTALLMODE} 条件判断选择 HKLM/HKCU
;   - 写入 HKLM 时调用 SetRegView 64 访问 64 位注册表
;
; 调用约定：
;   - 此文件由 tauri.conf.json 的 bundle.windows.nsis.installerHooks 引用
;   - Tauri 2.x NSIS 模板会在安装/卸载的指定阶段自动调用同名宏
; ============================================================================

!include "WordFunc.nsh"
!include "LogicLib.nsh"

; ----------------------------------------------------------------------------
; 用 WordReplace 替换子串（Push/Pop 风格，避免参数解析坑）
;   $0 = 输入字符串
;   替换参数：Search, Replace, Delimiters
;   输出到 $1
; ----------------------------------------------------------------------------
!macro StrReplace VAR_OUT INPUT SEARCH REPLACE DELIMS
    Push "${INPUT}"
    Push "${SEARCH}"
    Push "${REPLACE}"
    Push "${DELIMS}"
    ${WordReplace} "$$0" "$$1" "$$2" "$$3" "${VAR_OUT}"
!macroend

; ----------------------------------------------------------------------------
; 读取 PATH 环境变量
;   - perMachine: HKLM\SYSTEM\...\Session Manager\Environment
;   - currentUser: HKCU\Environment
;   输出到 ${OUTVAR}
; ----------------------------------------------------------------------------
!macro ReadPath OUTVAR
    ${If} ${INSTALLMODE} == "perMachine"
        SetRegView 64
        ReadRegStr ${OUTVAR} HKLM "SYSTEM\CurrentControlSet\Control\Session Manager\Environment" "Path"
    ${Else}
        ReadRegStr ${OUTVAR} HKCU "Environment" "Path"
    ${EndIf}
!macroend

; ----------------------------------------------------------------------------
; 写入 PATH 环境变量
;   - perMachine: HKLM\SYSTEM\...\Session Manager\Environment
;   - currentUser: HKCU\Environment
;   输入为 ${INPVAR}
; ----------------------------------------------------------------------------
!macro WritePath INPVAR
    ${If} ${INSTALLMODE} == "perMachine"
        SetRegView 64
        WriteRegStr HKLM "SYSTEM\CurrentControlSet\Control\Session Manager\Environment" "Path" ${INPVAR}
    ${Else}
        WriteRegStr HKCU "Environment" "Path" ${INPVAR}
    ${EndIf}
!macroend

; ============================================================================
; 安装完成后钩子
; ============================================================================
!macro NSIS_HOOK_POSTINSTALL
    DetailPrint "Vada: 配置 CLI 快捷命令..."

    ; 1. 创建 $INSTDIR\cli\ 目录
    CreateDirectory "$INSTDIR\cli"

    ; 2. 复制外部 sidecar 二进制到 cli\vada.exe
    ;    Tauri 安装后 sidecar 文件名 = vada-cli.exe（无 target triple 后缀）
    CopyFiles /SILENT "$INSTDIR\vada-cli.exe" "$INSTDIR\cli\vada.exe"

    ; 3. 删除安装根目录下的原始 sidecar（避免冗余暴露）
    Delete /REBOOTOK "$INSTDIR\vada-cli.exe"

    ; 4. 把 $INSTDIR\cli 写入 PATH（perMachine/HKLM or currentUser/HKCU）
    !insertmacro ReadPath $0

    ; 4.1 移除可能存在的旧版本（避免重复）
    !insertmacro StrReplace $1 "$0" ";$INSTDIR\cli" "" "+"
    !insertmacro StrReplace $1 "$1" "$INSTDIR\cli;" "" "+"
    !insertmacro StrReplace $1 "$1" "$INSTDIR\cli" "" "+"

    ; 4.2 追加新路径
    ${If} $1 == ""
        StrCpy $1 "$INSTDIR\cli"
    ${Else}
        StrCpy $1 "$1;$INSTDIR\cli"
    ${EndIf}
    !insertmacro WritePath $1

    ; 5. 广播 WM_SETTINGCHANGE，让所有进程感知新的 PATH
    System::Call 'user32::SendMessageTimeoutW(i ${HWND_BROADCAST}, i ${WM_SETTINGCHANGE}, i 0, t "Environment", i ${SMTO_ABORTIFHUNG}, i 5000, i 0)'

    DetailPrint "Vada: CLI 已就绪。打开新终端，输入 'vada health' 验证。"
!macroend

; ============================================================================
; 卸载前钩子
; ============================================================================
!macro NSIS_HOOK_PREUNINSTALL
    ; 从对应 hive 的 PATH 移除 $INSTDIR\cli
    !insertmacro ReadPath $0
    ${If} $0 != ""
        !insertmacro StrReplace $1 "$0" ";$INSTDIR\cli" "" "+"
        !insertmacro StrReplace $1 "$1" "$INSTDIR\cli;" "" "+"
        !insertmacro StrReplace $1 "$1" "$INSTDIR\cli" "" "+"
        !insertmacro WritePath $1
    ${EndIf}

    ; 广播环境变更
    System::Call 'user32::SendMessageTimeoutW(i ${HWND_BROADCAST}, i ${WM_SETTINGCHANGE}, i 0, t "Environment", i ${SMTO_ABORTIFHUNG}, i 5000, i 0)'
!macroend

; ============================================================================
; 卸载后钩子
; ============================================================================
!macro NSIS_HOOK_POSTUNINSTALL
    ; 清理 cli\ 目录与残留 vada.exe（这些是 POSTINSTALL 创建的，Tauri 不感知）
    Delete "$INSTDIR\cli\vada.exe"
    RMDir "$INSTDIR\cli"
!macroend
