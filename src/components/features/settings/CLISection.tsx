/**
 * CLI 工具设置卡片（v2.10.1 新增）
 *
 * 背景：
 * - v2.10.0 尝试在 NSIS 安装时自动把 `cli/` 加入系统 PATH，但 NSIS 宏参数有 bug
 *   导致部分用户 PATH 被改坏（仅剩 `$0` 和 Vada cli 路径）。
 * - v2.10.1 取消自动修改 PATH，改为：**用户在设置页手动复制路径 + 自行添加到 PATH**。
 *
 * 本卡片职责：
 * 1. 显示当前 CLI 二进制的真实安装路径（从后端 `cli_get_info` 命令获取）
 * 2. 一键复制 CLI 目录路径（用于加 PATH）
 * 3. 一步到位：打开安装目录（`util_open`）
 * 4. 给出 3 种手动启用方式（用户级 PATH / 机器级 PATH / 用绝对路径调用）
 *   → 由 [CliEnableMethods](file:///d:/Code/Rust/Vada/src/components/features/settings/CliEnableMethods.tsx) 抽离
 *
 * 设计原则：
 * - 展示真实的二进制路径，不展示虚拟示例，避免误导用户
 * - 不尝试自动修改任何系统配置（避免再出 bug）
 * - 提供复制按钮，依赖系统剪贴板 API（navigator.clipboard.writeText）
 */
import { useQuery } from "@tanstack/react-query";
import { Terminal, Copy, FolderOpen, CheckCircle2, AlertCircle } from "lucide-react";
import { errorMessage } from "@/lib/errors";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { call } from "@/lib/tauri";
import { toast } from "sonner";
import { CliEnableMethods } from "./CliEnableMethods";

/** 后端 `cli_get_info` 返回结构（与 src-tauri/src/commands/util.rs 对齐） */
interface CliInfo {
  cli_dir: string;
  cli_path: string;
  exists: boolean;
  main_path: string;
}

/** 拉取 CLI 信息（5 秒内复用缓存，避免重复 IPC） */
function useCliInfo() {
  return useQuery<CliInfo>({
    queryKey: ["cli-get-info"],
    queryFn: () => call<CliInfo>("cli_get_info"),
    staleTime: 5_000,
    retry: 1,
  });
}

/** 复制到剪贴板（带降级到 execCommand）
 *
 * 导出为模块函数而非内嵌匿名函数，方便单测：
 * - 单测通过 [vi.stubGlobal("navigator", ...)](https://vitest.dev/api/vi.html#vi-stubglobal) 注入 stub navigator
 * - jsdom 26+ 原生 Clipboard 类的 `writeText` 是 non-configurable native 函数，
 *   vi.spyOn / Object.defineProperty 都无法覆盖，stubGlobal 替换整个 navigator 是最稳妥方式
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // SSR / 旧浏览器 / Clipboard API 不可用 → 降级到 execCommand
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  }
}

/** 路径展示 + 复制按钮 */
function PathRow({
  label,
  value,
  testId,
}: {
  label: string;
  value: string;
  testId: string;
}) {
  async function handleCopy() {
    const ok = await copyToClipboard(value);
    toast[ok ? "success" : "error"](ok ? "已复制到剪贴板" : "复制失败，请手动选取");
  }

  return (
    <div className="space-y-1">
      <div className="text-[11px] font-medium text-muted-foreground">{label}</div>
      <div className="flex items-center gap-2">
        <code
          className="flex-1 truncate rounded-md border border-border bg-secondary/40 px-2 py-1.5 font-mono text-[11px]"
          data-testid={testId}
          title={value}
        >
          {value || "（未知）"}
        </code>
        <Button
          size="sm"
          variant="outline"
          onClick={handleCopy}
          disabled={!value}
          data-testid={`${testId}-copy`}
        >
          <Copy className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function CLISection() {
  const { data, isLoading, isError } = useCliInfo();
  const cliDir = data?.cli_dir ?? "";
  const cliPath = data?.cli_path ?? "";
  const exists = data?.exists ?? false;

  /** 在文件管理器中打开 CLI 目录 */
  async function handleOpenDir() {
    if (!cliDir) return;
    try {
      await call("util_open", { path: cliDir });
    } catch (e) {
      const msg = errorMessage(e);
      toast.error(`打开目录失败：${msg}`);
    }
  }

  return (
    <Card data-testid="settings-cli-section">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-primary" />
          CLI 工具
        </CardTitle>
        <CardDescription>
          v2.10.1 起，CLI <strong className="text-foreground">不会</strong> 自动加入 PATH。
          请按下方说明手动启用，避免安装器误改系统环境变量。
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* 1. CLI 安装位置 + 状态 */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            {isLoading ? (
              <span className="text-muted-foreground">检测中…</span>
            ) : isError || !data ? (
              <>
                <AlertCircle className="h-4 w-4 text-destructive" />
                <span className="text-destructive">无法获取 CLI 路径</span>
              </>
            ) : exists ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                <span className="text-foreground">CLI 已就绪</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-4 w-4 text-destructive" />
                <span className="text-destructive">CLI 二进制未找到</span>
              </>
            )}
          </div>

          <PathRow label="CLI 目录（加 PATH 时用）" value={cliDir} testId="settings-cli-dir" />
          <PathRow label="CLI 完整路径（绝对路径调用）" value={cliPath} testId="settings-cli-path" />

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleOpenDir}
              disabled={!cliDir}
              data-testid="settings-cli-open-dir"
            >
              <FolderOpen className="mr-1.5 h-3.5 w-3.5" />
              在文件管理器中打开
            </Button>
            <span className="text-[11px] text-muted-foreground">
              点击「复制」按钮把路径放入剪贴板，再到系统环境变量里粘贴
            </span>
          </div>

          {!exists && (
            <p className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-[11px] text-destructive">
              未找到 CLI 二进制。请确认 Vada 是从 NSIS 安装包安装的（不是开发模式运行）。
              重新运行安装包，NSIS 钩子会自动把 vada-cli.exe 复制到 <code>{cliDir || "cli/"}</code>。
            </p>
          )}
        </section>

        <Separator />

        {/* 2. 三种手动启用方式（抽离到独立组件） */}
        <CliEnableMethods cliPath={cliPath} />

        <Separator />

        {/* 3. 验证步骤 */}
        <section className="space-y-2">
          <h3 className="text-sm font-medium">验证启用</h3>
          <p className="text-[11px] text-muted-foreground">
            配置 PATH 后，<strong className="text-foreground">新打开一个终端</strong>，执行：
          </p>
          <pre className="overflow-x-auto rounded bg-background p-2 text-[11px]">
            <code>vada --version    # 应输出 vada 2.10.1</code>
          </pre>
          <pre className="overflow-x-auto rounded bg-background p-2 text-[11px]">
            <code>vada health       # 应输出 Vada 数据库可访问</code>
          </pre>
          <p className="text-[11px] text-muted-foreground">
            终端必须新开，已打开的不会自动感知 PATH 变更。
          </p>
        </section>
      </CardContent>
    </Card>
  );
}
