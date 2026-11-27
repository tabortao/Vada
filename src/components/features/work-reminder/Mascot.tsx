/**
 * 作息搭子吉祥物（v2.31.0 / T-3125）
 *
 * 纯内联 SVG「云朵猫」：圆润身体 + 双耳 + 腮红 + 细描边。
 * - `morning` / `afternoon`：圆眼 + 微笑 + 挥动的小爪
 * - `lunch`：开心眯眼 + 大笑 + 旁边的小饭碗
 * - `evening`：困倦眯眼 + 打哈欠 + 右侧 zZ
 *
 * ## 主题适配
 * 所有颜色都引用 `html.work-reminder-window` 作用域内定义的 `--mascot-*` 令牌
 * （见 globals.css），令牌又派生自主题的 `--card / --border / --accent /
 * --destructive / --foreground / --muted-foreground`：
 * - 浅色 / 莫兰迪 / 动森主题：白（或主题卡片色）身体 + 主题强调色耳朵
 * - 深色主题：深色身体 + 亮色描边与眼睛 → 自然变成"夜晚小猫"
 *
 * 设计约束：
 * - **不使用外部图片资源**（离线可用、随窗口缩放不糊）
 * - 动画关键帧统一在 globals.css 的 `html.work-reminder-window` 作用域内
 * - 纯装饰：`aria-hidden="true"`
 */
import type { WorkReminderKind } from "@/types/workReminder";

interface Props {
  kind: WorkReminderKind;
  /** 渲染尺寸（px），默认 104 */
  size?: number;
}

/** 有精神（上班 / 下午上班）：圆眼 + 眨眼 */
function AlertEyes() {
  return (
    <g className="vada-mascot-blink">
      <circle cx="46" cy="55" r="5.2" fill="var(--mascot-eye)" />
      <circle cx="74" cy="55" r="5.2" fill="var(--mascot-eye)" />
      <circle cx="47.8" cy="53" r="1.6" fill="var(--mascot-eye-highlight)" />
      <circle cx="75.8" cy="53" r="1.6" fill="var(--mascot-eye-highlight)" />
    </g>
  );
}

/** 开心眯眼（午休） */
function HappyEyes() {
  return (
    <g fill="none" stroke="var(--mascot-eye)" strokeWidth="3" strokeLinecap="round">
      <path d="M40 56 q6 -7 12 0" />
      <path d="M68 56 q6 -7 12 0" />
    </g>
  );
}

/** 困倦眯眼（下班） */
function SleepyEyes() {
  return (
    <g fill="none" stroke="var(--mascot-eye)" strokeWidth="3" strokeLinecap="round">
      <path d="M40 55 q6 5 12 0" />
      <path d="M68 55 q6 5 12 0" />
    </g>
  );
}

/** 小饭碗（午休装饰） */
function RiceBowl() {
  return (
    <g>
      <path
        d="M85 76 h22 a11 11 0 0 1 -22 0 z"
        fill="var(--mascot-body)"
        stroke="var(--mascot-outline)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M90 76 h12"
        stroke="var(--mascot-ear)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* 热气 */}
      <path
        d="M91 68 c0 -3 2.5 -3.5 2.5 -6.5 M99 68 c0 -3 2.5 -3.5 2.5 -6.5"
        fill="none"
        stroke="var(--mascot-zz)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </g>
  );
}

export function Mascot({ kind, size = 104 }: Props) {
  const isAlert = kind === "morning" || kind === "afternoon";
  const isLunch = kind === "lunch";
  const isEvening = kind === "evening";

  return (
    <svg
      data-testid="work-reminder-mascot"
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      role="img"
      aria-hidden="true"
      focusable="false"
    >
      <g className="vada-mascot-float">
        {/* 耳朵（画在身体之前，露出上半截） */}
        <path
          d="M26 34 L24 12 L45 25 Z"
          fill="var(--mascot-ear)"
          stroke="var(--mascot-outline)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M94 34 L96 12 L75 25 Z"
          fill="var(--mascot-ear)"
          stroke="var(--mascot-outline)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* 耳内浅色 */}
        <path d="M29 30 L28 18 L39 25 Z" fill="var(--mascot-ear-inner)" />
        <path d="M91 30 L92 18 L81 25 Z" fill="var(--mascot-ear-inner)" />

        {/* 云朵猫身体（单一轮廓，避免内部出现多余线条） */}
        <path
          d="M60 24
             c7 0 12 3 15 8
             c3 -2 7 -3 11 -3
             c9 0 16 6 16 14
             c0 2 0 3 -1 5
             c8 3 13 10 13 18
             c0 11 -9 18 -20 18
             H26
             c-11 0 -20 -7 -20 -18
             c0 -8 5 -15 13 -18
             c-1 -2 -1 -3 -1 -5
             c0 -8 7 -14 16 -14
             c4 0 8 1 11 3
             c3 -5 8 -8 15 -8
             z"
          fill="var(--mascot-body)"
          stroke="var(--mascot-outline)"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />

        {/* 腮红 */}
        <ellipse cx="33" cy="66" rx="8" ry="5" fill="var(--mascot-blush)" />
        <ellipse cx="87" cy="66" rx="8" ry="5" fill="var(--mascot-blush)" />

        {isAlert && <AlertEyes />}
        {isLunch && <HappyEyes />}
        {isEvening && <SleepyEyes />}

        {/* 嘴：微笑 / 大笑 / 打哈欠 */}
        {isAlert && (
          <path
            d="M54 66 q6 7 12 0"
            stroke="var(--mascot-mouth)"
            strokeWidth="2.6"
            strokeLinecap="round"
            fill="none"
          />
        )}
        {isLunch && (
          <path
            d="M52 66 q8 9 16 0"
            stroke="var(--mascot-mouth)"
            strokeWidth="2.6"
            strokeLinecap="round"
            fill="none"
          />
        )}
        {isEvening && (
          <>
            <ellipse cx="60" cy="68" rx="5" ry="6.5" fill="var(--mascot-mouth)" />
            <ellipse cx="60" cy="71.5" rx="3" ry="2.4" fill="var(--mascot-tongue)" />
          </>
        )}

        {/* 挥动的小爪（上班 / 下午上班） */}
        {isAlert && (
          <g className="vada-mascot-paw">
            <ellipse
              cx="93"
              cy="76"
              rx="10"
              ry="8"
              fill="var(--mascot-body)"
              stroke="var(--mascot-outline)"
              strokeWidth="2.4"
            />
            <circle cx="89" cy="74" r="1.8" fill="var(--mascot-blush)" />
            <circle cx="95" cy="72.5" r="1.8" fill="var(--mascot-blush)" />
            <circle cx="97" cy="78" r="1.8" fill="var(--mascot-blush)" />
          </g>
        )}

        {/* 小饭碗（午休） */}
        {isLunch && <RiceBowl />}

        {/* 睡眠 zZ（下班） */}
        {isEvening && (
          <g fill="var(--mascot-zz)" fontFamily="inherit" fontWeight="700">
            <text x="92" y="40" fontSize="15">
              z
            </text>
            <text x="102" y="30" fontSize="10">
              z
            </text>
          </g>
        )}
      </g>
    </svg>
  );
}
