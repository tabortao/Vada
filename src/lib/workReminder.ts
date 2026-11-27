/**
 * 作息提醒文案生成（v2.31.0 / T-3125）
 *
 * 设计要点：
 * - **纯函数**：不读 IPC / 不读时间系统，入参即所需数据 → 便于单测
 * - 文案池按「一年中的第几天」轮换，同一天多次打开文案保持一致（避免每次预览都变）
 * - 早间结合今日待办 / 进行中项目 / 逾期数；晚间结合今日完成 / 剩余待办
 *
 * 调用入口：`src/routes/WorkReminderPopup.tsx` 渲染前调用一次。
 */
import type { WorkReminderPayload } from "@/types/workReminder";

/** 生成后的文案 */
export interface WorkReminderCopy {
  /** 顶部小字：`11月26日 周四 · 20:28` */
  caption: string;
  /** 主标题 */
  title: string;
  /** 副文案（1~2 行） */
  message: string;
  /** 主按钮文案：「开工啦」/「收工」 */
  actionLabel: string;
}

/** 早间标题池 */
const MORNING_TITLES = ["早安，开工啦", "今天也要元气满满", "新的一天，慢慢来"] as const;
/** 午休标题池（上午结束，去吃午饭） */
const LUNCH_TITLES = ["午饭时间到", "上午收工，去吃饭吧", "该补充能量啦"] as const;
/** 下午上班标题池 */
const AFTERNOON_TITLES = ["下午好，继续加油", "下午场开始", "回到工位，慢慢推进"] as const;
/** 晚间标题池 */
const EVENING_TITLES = ["今天辛苦啦", "收工时间到", "该下班啦，回家吧"] as const;

/** 中文星期（Date.getDay() 的 0=周日） */
const CN_WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"] as const;

/** 补零到两位 */
function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 取「一年中的第几天」（1~366，本地时区） */
export function dayOfYear(d: Date): number {
  const start = new Date(d.getFullYear(), 0, 1);
  const diff = d.getTime() - start.getTime();
  // 用本地零点对齐，避免夏令时/时区偏移导致非整数天
  return Math.floor(diff / 86_400_000) + 1;
}

/** 按天数轮换文案池（池为空时返回兜底字符串） */
export function pickByDay<T>(pool: readonly T[], day: number): T {
  const index = ((day - 1) % pool.length + pool.length) % pool.length;
  return pool[index];
}

/** `11月26日 周四 · 20:28` */
export function formatCaption(now: Date): string {
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const weekday = CN_WEEKDAYS[now.getDay()];
  return `${month}月${day}日 周${weekday} · ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

/** 早间副文案（结合今日待办 / 项目 / 逾期） */
function buildMorningMessage(p: WorkReminderPayload): string {
  const { today_todo, active_projects, overdue_tasks } = p.stats;
  if (today_todo <= 0) {
    return "今天还没有排任务，先挑一件最想推进的开始吧，我陪着你。";
  }
  const overdue = overdue_tasks > 0 ? `，另有 ${overdue_tasks} 件已逾期` : "";
  return `今天有 ${today_todo} 件待办、${active_projects} 个进行中项目${overdue}。挑最重要的一件先开始吧～`;
}

/** 晚间副文案（结合今日完成 / 剩余待办） */
function buildEveningMessage(p: WorkReminderPayload): string {
  const { today_done, today_todo } = p.stats;
  if (today_done <= 0) {
    return "今天还没记录完成项也没关系，先合上电脑，明天再战。";
  }
  const rest = today_todo > 0 ? `，还有 ${today_todo} 件留到明天` : "";
  return `今天已完成 ${today_done} 件${rest}。早点下班，好好休息～`;
}

/** 午休副文案（上午结束，去吃饭） */
function buildLunchMessage(p: WorkReminderPayload): string {
  const { today_done } = p.stats;
  if (today_done > 0) {
    return `上午已完成 ${today_done} 件。先离开工位好好吃顿饭，回来再继续～`;
  }
  return "上午先到这，先离开工位好好吃顿饭，下午再继续。";
}

/** 下午上班副文案（回到工位，继续推进） */
function buildAfternoonMessage(p: WorkReminderPayload): string {
  const { today_todo, overdue_tasks } = p.stats;
  if (today_todo <= 0) {
    return "下午还没有排任务，喝口水，挑一件小事开始吧。";
  }
  const overdue = overdue_tasks > 0 ? `，其中 ${overdue_tasks} 件已逾期` : "";
  return `下午还有 ${today_todo} 件待办${overdue}。先挑最重要的一件推进吧～`;
}

/**
 * 生成作息提醒完整文案
 *
 * @param p   后端推送的 payload（kind + 统计）
 * @param now 当前时间（用于 caption；测试可注入固定值）
 */
export function buildWorkReminderCopy(p: WorkReminderPayload, now: Date): WorkReminderCopy {
  const day = dayOfYear(now);
  const caption = formatCaption(now);

  switch (p.kind) {
    case "morning":
      return {
        caption,
        title: pickByDay(MORNING_TITLES, day),
        message: buildMorningMessage(p),
        actionLabel: "开工啦",
      };
    case "lunch":
      return {
        caption,
        title: pickByDay(LUNCH_TITLES, day),
        message: buildLunchMessage(p),
        actionLabel: "去吃饭",
      };
    case "afternoon":
      return {
        caption,
        title: pickByDay(AFTERNOON_TITLES, day),
        message: buildAfternoonMessage(p),
        actionLabel: "开始下午场",
      };
    case "evening":
      return {
        caption,
        title: pickByDay(EVENING_TITLES, day),
        message: buildEveningMessage(p),
        actionLabel: "收工",
      };
  }
}
