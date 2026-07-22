# Vada 环境变量诊断脚本（v1.0 · 2026-07-22）
# 作用：检查当前环境变量状态，定位"是不是真的全删了"
#
# 使用方法：
#   1. 以管理员身份打开 PowerShell
#   2. cd 到这个脚本所在目录
#   3. 运行：.\diag-env.ps1

$ErrorActionPreference = "Stop"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Vada 环境变量诊断脚本 v1.0" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# 1. 检查机器级 Path（HKLM）
Write-Host "[1] 机器级 Path（HKLM\SYSTEM\...\Session Manager\Environment\Path）" -ForegroundColor Yellow
$machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
Write-Host "    长度: $($machinePath.Length) 字符" -ForegroundColor $(if ($machinePath.Length -lt 100) { "Red" } else { "Green" })
Write-Host "    内容（前 500 字符）:" -ForegroundColor Gray
if ($machinePath.Length -gt 0) {
    $preview = if ($machinePath.Length -gt 500) { $machinePath.Substring(0, 500) + "..." } else { $machinePath }
    Write-Host "    $preview" -ForegroundColor Gray
} else {
    Write-Host "    (空)" -ForegroundColor Red
}
Write-Host "    是否包含 F:\Program Files\Vada\cli: $(if ($machinePath -like '*F:\Program Files\Vada\cli*') { '是' } else { '否' })" -ForegroundColor Gray
Write-Host ""

# 2. 检查用户级 Path（HKCU）
Write-Host "[2] 用户级 Path（HKCU\Environment\Path）" -ForegroundColor Yellow
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
Write-Host "    长度: $($userPath.Length) 字符" -ForegroundColor $(if ($userPath.Length -lt 100) { "Red" } else { "Green" })
if ($userPath.Length -gt 0) {
    $preview = if ($userPath.Length -gt 500) { $userPath.Substring(0, 500) + "..." } else { $userPath }
    Write-Host "    内容（前 500 字符）:" -ForegroundColor Gray
    Write-Host "    $preview" -ForegroundColor Gray
} else {
    Write-Host "    (空)" -ForegroundColor Gray
}
Write-Host ""

# 3. 检查常见系统环境变量
Write-Host "[3] 常见机器级环境变量检查" -ForegroundColor Yellow
$commonVars = @(
    "Path", "PATHEXT", "OS", "PROCESSOR_ARCHITECTURE", "PROCESSOR_IDENTIFIER",
    "SystemRoot", "SystemDrive", "TEMP", "TMP", "NUMBER_OF_PROCESSORS",
    "ComSpec", "windir", "ProgramFiles", "ProgramFiles(x86)", "ProgramData",
    "CommonProgramFiles", "CommonProgramW6432", "DriverData"
)
$missing = @()
foreach ($v in $commonVars) {
    $val = [Environment]::GetEnvironmentVariable($v, "Machine")
    $status = if ([string]::IsNullOrEmpty($val)) { "❌ 缺失" } else { "✓ 存在" }
    if ([string]::IsNullOrEmpty($val)) { $missing += $v }
    Write-Host ("    {0,-30} {1}" -f $v, $status)
}
Write-Host ""

# 4. 检查用户级常见环境变量
Write-Host "[4] 常见用户级环境变量检查" -ForegroundColor Yellow
$userVars = @("TEMP", "TMP", "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "APPDATA", "LOCALAPPDATA", "Path")
$userMissing = @()
foreach ($v in $userVars) {
    $val = [Environment]::GetEnvironmentVariable($v, "User")
    $status = if ([string]::IsNullOrEmpty($val)) { "❌ 缺失" } else { "✓ 存在" }
    if ([string]::IsNullOrEmpty($val)) { $userMissing += $v }
    Write-Host ("    {0,-30} {1}" -f $v, $status)
}
Write-Host ""

# 5. 总结
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  诊断总结" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
if ($machinePath.Length -lt 100) {
    Write-Host "❗ 机器级 Path 异常短（$($machinePath.Length) 字符）" -ForegroundColor Red
    Write-Host "   正常 Windows 11 应有 1500+ 字符" -ForegroundColor Red
    Write-Host "   可能原因：被某个脚本/操作覆盖" -ForegroundColor Red
} else {
    Write-Host "✓ 机器级 Path 长度正常（$($machinePath.Length) 字符）" -ForegroundColor Green
}
if ($missing.Count -gt 0) {
    Write-Host "❗ 以下机器级变量缺失: $($missing -join ', ')" -ForegroundColor Red
} else {
    Write-Host "✓ 常见机器级变量都在" -ForegroundColor Green
}
if ($userMissing.Count -gt 0) {
    Write-Host "❗ 以下用户级变量缺失: $($userMissing -join ', ')" -ForegroundColor Red
} else {
    Write-Host "✓ 常见用户级变量都在" -ForegroundColor Green
}

Write-Host ""
Write-Host "下一步建议：" -ForegroundColor Yellow
Write-Host "1. 把上面的输出截图或复制贴给我" -ForegroundColor White
Write-Host "2. 如果 Path 确实被覆盖，我可以帮你重建" -ForegroundColor White
Write-Host "3. 如果其他变量确实缺失，可以用 dism 或 SFC 修复（不一定有效）" -ForegroundColor White
Write-Host "4. 最稳的方案：系统还原点（如果你之前开过的话）" -ForegroundColor White
