/**
 * CLI 工具 — 三种手动启用方式卡片（v2.10.1 抽离）
 *
 * 包含：
 * - 方式 1：用户级 PATH（推荐 · 免管理员）
 * - 方式 2：机器级 PATH（所有用户可用 · 需管理员）
 * - 方式 3：绝对路径调用（不改环境变量）
 *
 * 抽离原因：[CLISection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/CLISection.tsx) 行数接近 300，
 *          把静态文档卡片拆成独立组件可读性更好，便于单测。
 */
import { BookOpen } from "lucide-react";

interface Props {
  /** 完整 CLI 路径（用于「方式 3」绝对路径示例） */
  cliPath: string;
}

export function CliEnableMethods({ cliPath }: Props) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-sm font-medium">
        <BookOpen className="h-4 w-4 text-muted-foreground" />
        手动启用 CLI（3 种方式）
      </h3>

      {/* 方式 1：用户 PATH */}
      <div className="rounded-md border border-border bg-secondary/30 p-3">
        <div className="mb-1 flex items-center gap-2">
          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
            方式 1
          </span>
          <span className="text-xs font-medium">添加到当前用户的 PATH（推荐 · 免管理员）</span>
        </div>
        <ol className="ml-4 list-decimal space-y-1 text-[11px] text-muted-foreground">
          <li>
            <code className="rounded bg-background px-1">Win + R</code> → 输入{" "}
            <code className="rounded bg-background px-1">sysdm.cpl</code> → 回车
          </li>
          <li>切到「高级」选项卡 → 点「环境变量」</li>
          <li>
            在「<strong className="text-foreground">用户变量</strong>」里找到{" "}
            <code className="rounded bg-background px-1">Path</code>，双击打开
          </li>
          <li>
            点「新建」→ 粘贴上方「CLI 目录」路径（如{" "}
            <code className="rounded bg-background px-1">C:\Program Files\Vada\cli</code>）
          </li>
          <li>
            一路「确定」保存，<strong className="text-foreground">新打开一个终端</strong>让 PATH 生效
          </li>
        </ol>
      </div>

      {/* 方式 2：机器 PATH */}
      <div className="rounded-md border border-border bg-secondary/30 p-3">
        <div className="mb-1 flex items-center gap-2">
          <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
            方式 2
          </span>
          <span className="text-xs font-medium">添加到机器级 PATH（所有用户可用 · 需管理员）</span>
        </div>
        <p className="ml-4 text-[11px] text-muted-foreground">
          同方式 1，但选「<strong className="text-foreground">系统变量</strong>」里的{" "}
          <code className="rounded bg-background px-1">Path</code>。中间会弹 UAC 确认。
        </p>
      </div>

      {/* 方式 3：绝对路径 */}
      <div className="rounded-md border border-border bg-secondary/30 p-3">
        <div className="mb-1 flex items-center gap-2">
          <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
            方式 3
          </span>
          <span className="text-xs font-medium">不改 PATH · 直接用绝对路径调用</span>
        </div>
        <p className="ml-4 text-[11px] text-muted-foreground">
          不动环境变量，直接用上方「CLI 完整路径」。PowerShell 示例：
        </p>
        <pre className="ml-4 mt-1 overflow-x-auto rounded bg-background p-2 text-[11px]">
          <code>& &quot;{cliPath || "C:\\Program Files\\Vada\\cli\\vada.exe"}&quot; health</code>
        </pre>
      </div>
    </section>
  );
}
