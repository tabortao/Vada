; ============================================================================
; Vada NSIS 安装钩子脚本（v2.10.1+ · 简化版）
; ============================================================================
; 作用：
;   安装时（NSIS_HOOK_POSTINSTALL）：
;     1. 在 $INSTDIR\cli\ 下创建 vada.exe（从外部 sidecar 复制并改名）
;     2. 删除安装根目录下的 sidecar 原始文件（避免冗余）
;
;   卸载时（NSIS_HOOK_POSTUNINSTALL）：
;     1. 删除 $INSTDIR\cli\vada.exe 与 $INSTDIR\cli\ 目录
;
; v2.10.1 重大变更：取消自动修改 PATH 环境变量！
;   - 历史原因：v2.10.0 尝试自动把 $INSTDIR\cli 写入 HKLM\...Environment\Path
;     但 NSIS 的 StrReplace 宏参数有 bug（DELIM 参数缺失），把 Path 字符串改坏了
;   - 用户反馈："环境变量path就剩$0和F:\Program Files\Vada\cli了"
;   - 新策略：安装时不碰 PATH，让用户自己在 Vada 主程序的设置里看 cli 路径，
;     手动加到系统 PATH（详见 docs/CLI.md 第 X 章"如何手动启用 CLI"）
;   - 优势：零风险、零冲突、用户完全可控
;
; 设计说明：
;   - 此文件由 tauri.conf.json 的 bundle.windows.nsis.installerHooks 引用
;   - Tauri 2.x NSIS 模板会在安装/卸载的指定阶段自动调用同名宏
; ============================================================================

; ============================================================================
; 安装完成后钩子
; ============================================================================
!macro NSIS_HOOK_POSTINSTALL
    DetailPrint "Vada: 准备 CLI 二进制..."

    ; 1. 创建 $INSTDIR\cli\ 目录
    CreateDirectory "$INSTDIR\cli"

    ; 2. 复制外部 sidecar 二进制到 cli\vada.exe
    ;    Tauri 安装后 sidecar 文件名 = vada-cli.exe（无 target triple 后缀）
    CopyFiles /SILENT "$INSTDIR\vada-cli.exe" "$INSTDIR\cli\vada.exe"

    ; 3. 删除安装根目录下的原始 sidecar（避免冗余暴露）
    Delete /REBOOTOK "$INSTDIR\vada-cli.exe"

    ; 4. 提示用户如何手动启用 CLI
    DetailPrint "Vada: CLI 二进制已就绪于 $INSTDIR\cli\vada.exe"
    DetailPrint "Vada: 如需在任意目录使用 vada 命令，请手动将 $\"$INSTDIR\cli$\" 添加到 PATH"
    DetailPrint "Vada: 详细步骤见 docs/CLI.md 或 Vada 主程序设置页"
!macroend

; ============================================================================
; 卸载后钩子
; ============================================================================
!macro NSIS_HOOK_POSTUNINSTALL
    ; 清理 cli\ 目录与残留 vada.exe（这些是 POSTINSTALL 创建的，Tauri 不感知）
    Delete "$INSTDIR\cli\vada.exe"
    RMDir "$INSTDIR\cli"
!macroend
