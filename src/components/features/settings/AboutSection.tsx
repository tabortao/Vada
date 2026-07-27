/**
 * 关于页面（v2.25.0 新增）
 *
 * 包含 4 块信息：
 * 1. **项目名称 + 标语**：Vada + 简短介绍（本地优先 AI 增强项目全生命周期管理）
 * 2. **项目版本号**：从 tauri.conf.json 读取（用 Tauri `getVersion()` API）
 * 3. **GitHub 仓库地址**：https://github.com/tabortao/Vada（点击调用 plugin-shell 打开）
 * 4. **简短说明**：M0-M5 路线图、关键特性（任务/项目/复盘/报告/AI 助理等）
 *
 * 数据来源：
 * - 版本：`@tauri-apps/api/app::getVersion()`（运行时调 tauri.conf.json 的 version）
 * - GitHub：硬编码常量（用户反馈地址）
 * - 描述：硬编码（项目门面 + 简述）
 *
 * 设计原则：
 * - 静态展示为主（无 settings 写操作）
 * - 复用 Card / CardHeader / CardTitle / CardDescription / CardContent 视觉风格
 * - 居中布局 + 大图标 + 大字版本号（参考 macOS「关于本机」）
 */
import { useEffect, useState } from "react";
import { Info, Github, Sparkles, Copy, Check } from "lucide-react";
import { getVersion } from "@tauri-apps/api/app";
import { open as openShell } from "@tauri-apps/plugin-shell";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

/** v2.25.0：项目 GitHub 仓库地址（用户反馈） */
const GITHUB_URL = "https://github.com/tabortao/Vada";

/** v2.25.0：项目简短介绍（About 页面 + README 同步使用） */
const PROJECT_TAGLINE = "本地优先的 AI 增强项目全生命周期管理工具";

/** v2.25.0：项目关键特性列表（关于页展示） */
const KEY_FEATURES = [
  "任务管理：标签 / 优先级 / 收藏 / 提醒 / 截止时间",
  "项目与合同：多 Tab 结构 + 复盘记录",
  "AI 助理：灵魂三件套 + 记忆 + 技能 + 21 个 AI 工具",
  "RESTful API + MCP：第三方 AI 工具集成",
  "CLI 工具：脚本与自动化集成",
  "本地优先：数据存于本地 SQLite（%AppData%\\Vada\\vada.db）",
];

/**
 * AboutSection：关于页面
 *
 * 不接 Props（静态展示），由 Settings.tsx 直接挂载。
 * 内部用 useState 缓存 version（避免重复 IPC 调用）。
 */
export function AboutSection() {
  const [version, setVersion] = useState<string>("…");
  const [copied, setCopied] = useState(false);

  // 加载版本号（一次性）
  useEffect(() => {
    let cancelled = false;
    getVersion()
      .then((v) => {
        if (!cancelled) setVersion(v);
      })
      .catch((e) => {
        // eslint-disable-next-line no-console
        console.warn("[AboutSection] 读取版本号失败:", e);
        if (!cancelled) setVersion("unknown");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * 打开 GitHub 仓库（用 plugin-shell 调系统默认浏览器）
   * - Tauri 2.x plugin-shell 默认允许 http/https/mailto scope，无需额外配置
   * - 失败时 fallback 到 window.open（开发环境 / 非 Tauri 场景）
   */
  async function openGithub() {
    try {
      await openShell(GITHUB_URL);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn("[AboutSection] plugin-shell 打开失败，fallback window.open:", e);
      window.open(GITHUB_URL, "_blank", "noopener,noreferrer");
    }
  }

  /**
   * 复制 GitHub 地址到剪贴板
   */
  async function copyGithubUrl() {
    try {
      await navigator.clipboard.writeText(GITHUB_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn("[AboutSection] 复制失败:", e);
    }
  }

  return (
    <Card data-testid="settings-about-section">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Info className="h-4 w-4 text-primary" />
          关于 Vada
        </CardTitle>
        <CardDescription>项目信息与版本</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* 1. 项目名称 + 标语 */}
        <div
          className="flex flex-col items-center gap-2 rounded-md border border-border bg-card/50 py-6"
          data-testid="about-hero"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <Sparkles className="h-7 w-7 text-primary" />
          </div>
          <div className="text-2xl font-semibold tracking-tight">Vada</div>
          <div
            className="px-4 text-center text-xs text-muted-foreground"
            data-testid="about-tagline"
          >
            {PROJECT_TAGLINE}
          </div>
        </div>

        {/* 2. 版本号 */}
        <div className="flex items-center justify-between rounded-md border border-border bg-card/50 px-4 py-3">
          <div>
            <div className="text-xs text-muted-foreground">当前版本</div>
            <div
              className="mt-0.5 font-mono text-lg font-medium"
              data-testid="about-version"
            >
              v{version}
            </div>
          </div>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] text-primary">
            最新
          </span>
        </div>

        {/* 3. GitHub 仓库地址 */}
        <div className="space-y-2">
          <div className="text-xs text-muted-foreground">GitHub 仓库</div>
          <div
            className="flex items-center gap-2 rounded-md border border-border bg-card/50 px-3 py-2"
            data-testid="about-github-row"
          >
            <Github className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
            <code
              className="flex-1 truncate font-mono text-xs"
              data-testid="about-github-url"
              title={GITHUB_URL}
            >
              {GITHUB_URL}
            </code>
            <Button
              size="sm"
              variant="ghost"
              onClick={copyGithubUrl}
              data-testid="about-copy-btn"
              className="h-7 px-2"
              title="复制 GitHub 地址"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-primary" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={openGithub}
              data-testid="about-open-github-btn"
              className="h-7 px-2"
            >
              打开
            </Button>
          </div>
        </div>

        <Separator />

        {/* 4. 关键特性列表 */}
        <div>
          <div className="mb-2 text-xs text-muted-foreground">关键特性</div>
          <ul
            className="space-y-1.5 text-xs"
            data-testid="about-features"
          >
            {KEY_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-2">
                <span className="mt-1 h-1 w-1 flex-shrink-0 rounded-full bg-primary" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* 底部：版权 + 致谢 */}
        <div className="pt-2 text-center text-[11px] text-muted-foreground">
          © 2026 T先生 · 本地优先 · MIT License
        </div>
      </CardContent>
    </Card>
  );
}
