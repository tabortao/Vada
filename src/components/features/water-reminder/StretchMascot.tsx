/**
 * 站立吉祥物「云朵猫伸展」（v2.32.0 / T-3126）
 *
 * 与喝水吉祥物完全不同的动画：
 * - 身体 squash & stretch（`vada-mascot-stretch`）
 * - 双臂高举 + 两侧伸展线
 * - 星星脉冲（`vada-stretch-sparkle`）
 * 不出现水滴 / float / zZ，明确区分「该起身了」。
 */
interface Props {
  /** 渲染尺寸（px），默认 104 */
  size?: number;
}

export function StretchMascot({ size = 104 }: Props) {
  return (
    <svg
      data-testid="stretch-mascot"
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      role="img"
      aria-hidden="true"
      focusable="false"
    >
      <g className="vada-mascot-stretch">
        {/* 高举的双臂（画在身体之前，从身体后方伸出） */}
        <path
          d="M34 40 C28 30 26 22 27 14"
          stroke="var(--mascot-body)"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path
          d="M86 40 C92 30 94 22 93 14"
          stroke="var(--mascot-body)"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path
          d="M34 40 C28 30 26 22 27 14"
          stroke="var(--mascot-outline)"
          strokeWidth="11"
          strokeLinecap="round"
          opacity="0.18"
        />
        <path
          d="M86 40 C92 30 94 22 93 14"
          stroke="var(--mascot-outline)"
          strokeWidth="11"
          strokeLinecap="round"
          opacity="0.18"
        />

        {/* 耳朵 */}
        <path
          d="M26 36 L24 16 L45 27 Z"
          fill="var(--mascot-ear)"
          stroke="var(--mascot-outline)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M94 36 L96 16 L75 27 Z"
          fill="var(--mascot-ear)"
          stroke="var(--mascot-outline)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* 云朵猫身体 */}
        <path
          d="M60 28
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

        {/* 高举的爪子 */}
        <ellipse
          cx="27"
          cy="12"
          rx="7"
          ry="6"
          fill="var(--mascot-body)"
          stroke="var(--mascot-outline)"
          strokeWidth="2.2"
        />
        <ellipse
          cx="93"
          cy="12"
          rx="7"
          ry="6"
          fill="var(--mascot-body)"
          stroke="var(--mascot-outline)"
          strokeWidth="2.2"
        />

        {/* 腮红 */}
        <ellipse cx="33" cy="66" rx="8" ry="5" fill="var(--mascot-blush)" />
        <ellipse cx="87" cy="66" rx="8" ry="5" fill="var(--mascot-blush)" />

        {/* 开心眯眼 */}
        <g fill="none" stroke="var(--mascot-eye)" strokeWidth="3" strokeLinecap="round">
          <path d="M40 56 q6 -7 12 0" />
          <path d="M68 56 q6 -7 12 0" />
        </g>

        {/* 大笑 */}
        <path
          d="M51 66 q9 10 18 0"
          stroke="var(--mascot-mouth)"
          strokeWidth="2.8"
          strokeLinecap="round"
          fill="none"
        />
      </g>

      {/* 伸展线 + 星星（独立于身体 squash，避免一起变形） */}
      <g
        stroke="var(--mascot-outline)"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.45"
      >
        <path d="M12 52 l-7 -5" />
        <path d="M11 62 l-8 0" />
        <path d="M12 72 l-7 5" />
        <path d="M108 52 l7 -5" />
        <path d="M109 62 l8 0" />
        <path d="M108 72 l7 5" />
      </g>

      <g fill="var(--water-drop)">
        <path
          className="vada-stretch-sparkle"
          d="M18 34 l2.2 4.6 4.8 2.2 -4.8 2.2 -2.2 4.6 -2.2 -4.6 -4.8 -2.2 4.8 -2.2 z"
        />
        <path
          className="vada-stretch-sparkle vada-stretch-sparkle--late"
          d="M102 30 l1.8 3.8 4 1.8 -4 1.8 -1.8 3.8 -1.8 -3.8 -4 -1.8 4 -1.8 z"
        />
        <path
          className="vada-stretch-sparkle vada-stretch-sparkle--late"
          d="M60 4 l1.6 3.4 3.6 1.6 -3.6 1.6 -1.6 3.4 -1.6 -3.4 -3.6 -1.6 3.6 -1.6 z"
        />
      </g>
    </svg>
  );
}
