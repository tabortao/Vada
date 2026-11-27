/**
 * 喝水 / 站立提醒文案生成（v2.32.0 / T-3126）
 *
 * 设计要点：
 * - **纯函数**：入参即所需数据 → 便于单测
 * - 复用作息提醒的 `dayOfYear` / `pickByDay` / `formatCaption`，保持文案日期格式一致
 * - 文案池按「一年中的第几天」轮换，同一天多次打开保持一致
 *
 * 调用入口：`src/routes/WaterReminderPopup.tsx`。
 */
import type { WaterReminderPayload } from "@/types/waterReminder";
import { dayOfYear, formatCaption, pickByDay } from "@/lib/workReminder";

/** 生成后的文案 */
export interface WaterReminderCopy {
  /** 顶部小字：`11月26日 周四 · 10:05` */
  caption: string;
  title: string;
  message: string;
  actionLabel: string;
}

/** 喝水标题池 */
const DRINK_TITLES = ["该喝水啦", "补水时间到", "云朵猫喊你喝水"] as const;
/** 站立标题池 */
const STAND_TITLES = ["起来动一动", "站立时间到", "伸个懒腰吧"] as const;

/** 喝水副文案 */
function buildDrinkMessage(p: WaterReminderPayload): string {
  if (p.today_total_ml <= 0) {
    return `今天还没喝水，先来一杯 ${p.amount_ml}ml 吧～`;
  }
  return `今天已喝 ${p.today_total_ml}ml，再来一杯保持状态～`;
}

/** 站立副文案 */
function buildStandMessage(p: WaterReminderPayload): string {
  const delay = p.stand_delay_minutes > 0 ? p.stand_delay_minutes : 20;
  return `刚才喝了 ${p.amount_ml}ml，已经坐了 ${delay} 分钟，起来活动 2 分钟～`;
}

/**
 * 生成水提醒完整文案
 *
 * @param p   后端推送的 payload（kind + 水量 + 今日累计）
 * @param now 当前时间（用于 caption；测试可注入固定值）
 */
export function buildWaterReminderCopy(
  p: WaterReminderPayload,
  now: Date,
): WaterReminderCopy {
  const caption = formatCaption(now);
  const day = dayOfYear(now);

  if (p.kind === "stand") {
    return {
      caption,
      title: pickByDay(STAND_TITLES, day),
      message: buildStandMessage(p),
      actionLabel: "起来活动",
    };
  }

  return {
    caption,
    title: pickByDay(DRINK_TITLES, day),
    message: buildDrinkMessage(p),
    actionLabel: `喝了 ${p.amount_ml}ml`,
  };
}
