# Vada PATH 恢复脚本（v1.0 · 2026-07-22）
#
# 作用：修复被改坏的 PATH，恢复 Windows 默认环境变量
# 适用：v2.10.0 安装后 PATH 异常的机器
#
# 使用方法：
#   1. 以管理员身份打开 PowerShell
#   2. Set-ExecutionPolicy -Scope Process Bypass  （绕过执行策略）
#   3. .\fix-path.ps1 -Backup                    （先备份）
#   4. .\fix-path.ps1 -RestoreDefault           （恢复 Windows 11 默认 + 可选 Vada cli）
#
# ⚠️ 此脚本会写注册表（HKLM\SYSTEM\...\Environment\Path），请以管理员身份运行！

param(
    [switch]$Backup,             # 仅备份当前 PATH
    [switch]$RestoreDefault,     # 恢复 Windows 11 默认 PATH
    [switch]$AddVadaCli,         # 追加 Vada CLI 路径到默认 PATH
    [string]$VadaCliPath = "F:\Program Files\Vada\cli",  # Vada CLI 目录
    [string]$BackupDir = "$env:USERPROFILE\Desktop\vada-path-backup"
)

$ErrorActionPreference = "Stop"

# 检查管理员权限
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "❌ 此脚本需要管理员权限！请右键 PowerShell → 以管理员身份运行" -ForegroundColor Red
    exit 1
}

function Backup-Path {
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  备份当前 PATH" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    if (-not (Test-Path $BackupDir)) {
        New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
    }

    $timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
    $machineBackup = Join-Path $BackupDir "path-machine-$timestamp.reg"
    $userBackup = Join-Path $BackupDir "path-user-$timestamp.reg"

    # 备份注册表
    reg export "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment" $machineBackup /y | Out-Null
    reg export "HKCU\Environment" $userBackup /y | Out-Null

    Write-Host "✓ 已备份机器级 PATH 到: $machineBackup" -ForegroundColor Green
    Write-Host "✓ 已备份用户级 PATH 到: $userBackup" -ForegroundColor Green
    Write-Host ""
    Write-Host "  备份文件包含完整的 HKLM\...\Environment 和 HKCU\Environment 注册表项" -ForegroundColor Gray
    Write-Host "  如需还原，双击 .reg 文件即可（导入前请检查内容）" -ForegroundColor Gray
}

function Show-CurrentPath {
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  当前 PATH 状态" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    $mp = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $up = [Environment]::GetEnvironmentVariable("Path", "User")
    Write-Host "[机器级 Path] 长度 $($mp.Length) 字符" -ForegroundColor Yellow
    Write-Host "  前 800 字符: $(if ($mp.Length -gt 800) { $mp.Substring(0, 800) + '...' } else { $mp })" -ForegroundColor Gray
    Write-Host ""
    Write-Host "[用户级 Path] 长度 $($up.Length) 字符" -ForegroundColor Yellow
    if ($up.Length -gt 0) {
        Write-Host "  前 200 字符: $(if ($up.Length -gt 200) { $up.Substring(0, 200) + '...' } else { $up })" -ForegroundColor Gray
    } else {
        Write-Host "  (空)" -ForegroundColor Gray
    }
    Write-Host ""
}

function Get-Windows11DefaultPath {
    <#
    Windows 11 22H2 默认机器级 PATH
    来源：全新安装 Windows 11 Pro 22H2 后的注册表值
    #>
    return @(
        "C:\Windows\system32"
        "C:\Windows"
        "C:\Windows\System32\Wbem"
        "C:\Windows\System32\WindowsPowerShell\v1.0\"
        "C:\Windows\System32\OpenSSH\"
    ) -join ";"
}

function Restore-DefaultPath {
    param(
        [bool]$includeVadaCli
    )

    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  恢复 PATH" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    $default = Get-Windows11DefaultPath
    if ($includeVadaCli) {
        if (Test-Path $VadaCliPath) {
            $default = "$default;$VadaCliPath"
            Write-Host "✓ 将追加 Vada CLI: $VadaCliPath" -ForegroundColor Green
        } else {
            Write-Host "⚠️ Vada CLI 路径不存在: $VadaCliPath，跳过追加" -ForegroundColor Yellow
        }
    } else {
        Write-Host "ℹ️ 不追加 Vada CLI（用户可稍后用 -AddVadaCli 单独追加）" -ForegroundColor Gray
    }

    # 询问确认
    Write-Host ""
    Write-Host "将要设置的机器级 PATH:" -ForegroundColor Yellow
    Write-Host "  $default" -ForegroundColor Gray
    Write-Host ""
    $confirm = Read-Host "确认执行？(yes/no)"
    if ($confirm -ne "yes") {
        Write-Host "已取消" -ForegroundColor Yellow
        return
    }

    # 写入机器级 PATH
    [Environment]::SetEnvironmentVariable("Path", $default, "Machine")
    Write-Host "✓ 已恢复机器级 PATH" -ForegroundColor Green

    # 广播环境变量变更
    Add-Type -Namespace Win32 -Name NativeMethods -MemberDefinition @"
[System.Runtime.InteropServices.DllImport("user32.dll", SetLastError = true)]
public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, IntPtr wParam, string lParam, uint fuFlags, uint uTimeout, IntPtr lpdwResult);
"@
    [Win32.NativeMethods]::SendMessageTimeout([IntPtr]0xffff, 0x001A, [IntPtr]::Zero, "Environment", 0x0002, 5000, [IntPtr]::Zero) | Out-Null
    Write-Host "✓ 已广播环境变量变更" -ForegroundColor Green
    Write-Host ""
    Write-Host "⚠️ 重要：打开新的终端/应用才能感知新 PATH" -ForegroundColor Yellow
}

function Add-VadaCliToPath {
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  追加 Vada CLI 到 PATH" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    if (-not (Test-Path $VadaCliPath)) {
        Write-Host "❌ Vada CLI 路径不存在: $VadaCliPath" -ForegroundColor Red
        Write-Host "   请检查 vada.exe 是否在该目录下" -ForegroundColor Red
        return
    }

    $mp = [Environment]::GetEnvironmentVariable("Path", "Machine")

    if ($mp -like "*$VadaCliPath*") {
        Write-Host "✓ Vada CLI 已在 PATH 中" -ForegroundColor Green
        return
    }

    if ($mp.Length -eq 0) {
        $mp = $VadaCliPath
    } else {
        $mp = "$mp;$VadaCliPath"
    }

    $confirm = Read-Host "确认追加 Vada CLI 到机器级 PATH？(yes/no)"
    if ($confirm -ne "yes") {
        Write-Host "已取消" -ForegroundColor Yellow
        return
    }

    [Environment]::SetEnvironmentVariable("Path", $mp, "Machine")
    Add-Type -Namespace Win32 -Name NativeMethods -MemberDefinition @"
[System.Runtime.InteropServices.DllImport("user32.dll", SetLastError = true)]
public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, IntPtr wParam, string lParam, uint fuFlags, uint uTimeout, IntPtr lpdwResult);
"@
    [Win32.NativeMethods]::SendMessageTimeout([IntPtr]0xffff, 0x001A, [IntPtr]::Zero, "Environment", 0x0002, 5000, [IntPtr]::Zero) | Out-Null

    Write-Host "✓ 已追加 Vada CLI 到机器级 PATH" -ForegroundColor Green
    Write-Host "✓ 已广播环境变量变更" -ForegroundColor Green
}

# 主流程
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Vada PATH 恢复脚本 v1.0" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

if ($Backup) {
    Backup-Path
    Show-CurrentPath
    Write-Host "下一步：" -ForegroundColor Yellow
    Write-Host "  .\fix-path.ps1 -RestoreDefault           # 仅恢复 Windows 11 默认 PATH" -ForegroundColor White
    Write-Host "  .\fix-path.ps1 -RestoreDefault -AddVadaCli   # 恢复 + 追加 Vada CLI" -ForegroundColor White
    exit 0
}

if ($RestoreDefault) {
    Backup-Path
    Show-CurrentPath
    Restore-DefaultPath -includeVadaCli $AddVadaCli
    Show-CurrentPath
    exit 0
}

if ($AddVadaCli) {
    Add-VadaCliToPath
    exit 0
}

# 默认显示帮助
Write-Host "用法：" -ForegroundColor Yellow
Write-Host "  .\fix-path.ps1 -Backup                    # 仅备份当前 PATH" -ForegroundColor White
Write-Host "  .\fix-path.ps1 -RestoreDefault           # 恢复 Windows 11 默认 PATH" -ForegroundColor White
Write-Host "  .\fix-path.ps1 -RestoreDefault -AddVadaCli   # 恢复 + 追加 Vada CLI" -ForegroundColor White
Write-Host "  .\fix-path.ps1 -AddVadaCli               # 仅追加 Vada CLI 到当前 PATH" -ForegroundColor White
Write-Host ""
Write-Host "参数：" -ForegroundColor Yellow
Write-Host "  -VadaCliPath <path>   # 自定义 Vada CLI 路径（默认: $VadaCliPath）" -ForegroundColor White
Write-Host "  -BackupDir <path>     # 自定义备份目录" -ForegroundColor White
Write-Host ""
Write-Host "建议流程：" -ForegroundColor Yellow
Write-Host "  1. .\fix-path.ps1 -Backup                # 备份当前状态" -ForegroundColor White
Write-Host "  2. .\fix-path.ps1 -RestoreDefault       # 恢复 Windows 11 默认" -ForegroundColor White
Write-Host "  3. （如需 CLI）.\fix-path.ps1 -AddVadaCli   # 单独追加 Vada CLI" -ForegroundColor White
