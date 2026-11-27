/**
 * 喝水吉祥物「云朵猫抱水杯」（v2.32.0 / T-3126）
 *
 * 纯内联 SVG：复用云朵猫身体 / 耳朵 / 腮红（`--mascot-*` 主题令牌），
 * 新增透明水杯 + 水位 + 下落水滴（`vada-water-drop` 循环动画）。
 *
 * 与作息吉祥物（Mascot.tsx）共用同一套配色令牌，自动适配深浅色与 8 套主题。
 */
interface Props {
  /** 渲染尺寸（px），默认 104 */
  size?: number;
}

export function WaterMascot({ size = 104 }: Props) {
  return (
    <svg
      data-testid="water-mascot"
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      role="img"
      aria-hidden="true"
      focusable="false"
    >
      <g className="vada-mascot-float">
        {/* 耳朵 */}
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
        <path d="M29 30 L28 18 L39 25 Z" fill="var(--mascot-ear-inner)" />
        <path d="M91 30 L92 18 L81 25 Z" fill="var(--mascot-ear-inner)" />

        {/* 云朵猫身体 */}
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
        <ellipse cx="33" cy="64" rx="8" ry="5" fill="var(--mascot-blush)" />
        <ellipse cx="83" cy="64" rx="7" ry="4.5" fill="var(--mascot-blush)" />

        {/* 圆眼 + 眨眼 */}
        <g className="vada-mascot-blink">
          <circle cx="46" cy="54" r="5.2" fill="var(--mascot-eye)" />
          <circle cx="72" cy="54" r="5.2" fill="var(--mascot-eye)" />
          <circle cx="47.8" cy="52" r="1.6" fill="var(--mascot-eye-highlight)" />
          <circle cx="73.8" cy="52" r="1.6" fill="var(--mascot-eye-highlight)" />
        </g>

        {/* 小口喝水（o 形） */}
        <ellipse cx="59" cy="68" rx="3.6" ry="4.2" fill="var(--mascot-mouth)" />

        {/* 水杯：杯身 + 水位 + 杯沿 */}
        <g>
          <path
            d="M86 72 h20 l-2.4 24 a3 3 0 0 1 -3 2.6 h-9.2 a3 3 0 0 1 -3 -2.6 z"
            fill="var(--mascot-cup)"
            stroke="var(--mascot-outline)"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* 水位（约 60%） */}
          <path
            d="M87.6 84 h16.8 l-1.4 12.4 a2.4 2.4 0 0 1 -2.4 2.1 h-9.2 a2.4 2.4 0 0 1 -2.4 -2.1 z"
            fill="var(--water-liquid)"
          />
          <path
            d="M85 72 h22"
            stroke="var(--mascot-outline)"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </g>

        {/* 抱杯的小爪 */}
        <ellipse
          cx="84"
          cy="88"
          rx="7"
          ry="6"
          fill="var(--mascot-body)"
          stroke="var(--mascot-outline)"
          strokeWidth="2.2"
        />

        {/* 下落水滴（两滴错峰） */}
        <g fill="var(--water-drop)">
          <path
            className="vada-water-drop"
            d="M99 58 c-2.4 3.2 -3.8 5.2 -3.8 7 a3.8 3.8 0 0 0 7.6 0 c0 -1.8 -1.4 -3.8 -3.8 -7 z"
          />
          <path
            className="vada-water-drop vada-water-drop--late"
            d="M106 51 c-1.9 2.5 -3 4.1 -3 5.5 a3 3 0 0 0 6 0 c0 -1.4 -1.1 -3 -3 -5.5 z"
          />
        </g>
      </g>
    </svg>
  );
}
