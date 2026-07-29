/**
 * AI 助理意图识别工具单测（v2.26.3 / T-3096-6）
 *
 * 覆盖：
 * - detectTaskCreateIntent 正例（应返回 true 的创建意图）
 * - detectTaskCreateIntent 反例（应返回 false 的查询 / 修改 / 完成 / 删除）
 * - detectTaskCreateIntent 边界（空字符串、过短）
 * - buildTaskCreateIntentReminder 输出格式
 */
import { describe, it, expect } from "vitest";
import {
  detectTaskCreateIntent,
  buildTaskCreateIntentReminder,
} from "../ai_intent";

describe("ai_intent - v2.26.3 / T-3096-4 detectTaskCreateIntent 正例", () => {
  const positiveCases: string[] = [
    // 显式 动词 + 任务
    "帮我创建一个任务：明天跑步",
    "添加任务：周五提交周报",
    "新建任务：联系客户",
    "加个任务：下周二开评审会",
    "新增一个任务：写完方案",

    // 记一下 / 记一个
    "帮我记一下：明天 8 点起床",
    "记一个：周三和团队对齐",
    "帮我记个事：周五前发邮件",

    // 提醒我
    "提醒我：明早 8 点吃药",
    "提醒我周三下午 3 点开会",
    "提醒我别忘了交水电费",

    // 帮我加 / 帮我建
    "帮我加个任务：下周一交设计稿",
    "帮我建一个：周末整理书架",

    // 我要做 / 明天要做 / X 点去
    "我要做明天的月度复盘",
    "明天下午 3 点要做汇报",
    "明早 7 点去跑步",
    "今晚 8 点看书",
    "晚上要去取快递",
    "明天 9 点给客户打电话",

    // 隐式：建个明天的事
    "建个明天的事",
  ];

  it.each(positiveCases)("detectTaskCreateIntent(%j) === true", (text) => {
    expect(detectTaskCreateIntent(text)).toBe(true);
  });
});

describe("ai_intent - v2.26.3 / T-3096-4 detectTaskCreateIntent 反例", () => {
  const negativeCases: string[] = [
    // 查询类
    "今天的任务有哪些",
    "什么任务还没完成",
    "哪些任务是本周的",
    "有几个任务逾期了",
    "任务列表",
    "任务总数",
    "完成了多少",
    "完成率",
    "还有几个任务",
    "有没有未完成的任务",
    "所有任务",
    "任务分类",

    // 修改类
    "把任务 X 改成明天下午",
    "修改任务：标题改为 X",
    "更新任务：加个标签",
    "把标题改一下",
    "任务 X 的描述改下",

    // 完成类
    "完成任务 X",
    "完成了这个任务",
    "把 X 标为完成",
    "完成一个",
    "设为完成",

    // 删除类
    "删除任务 X",
    "把 X 删了",
    "扔掉这个任务",
    "不要这个任务",
    "删一个",
  ];

  it.each(negativeCases)("detectTaskCreateIntent(%j) === false", (text) => {
    expect(detectTaskCreateIntent(text)).toBe(false);
  });
});

describe("ai_intent - v2.26.3 / T-3096-4 detectTaskCreateIntent 边界", () => {
  it("空字符串 → false", () => {
    expect(detectTaskCreateIntent("")).toBe(false);
  });

  it("只有空白 → false", () => {
    expect(detectTaskCreateIntent("   ")).toBe(false);
  });

  it("单字符 → false", () => {
    expect(detectTaskCreateIntent("任")).toBe(false);
  });

  it("无任务关键词的普通对话 → false", () => {
    expect(detectTaskCreateIntent("你好")).toBe(false);
    expect(detectTaskCreateIntent("今天天气不错")).toBe(false);
    expect(detectTaskCreateIntent("你能做什么")).toBe(false);
  });

  it("前后空白不影响判断", () => {
    expect(detectTaskCreateIntent("  帮我创建一个任务  ")).toBe(true);
    expect(detectTaskCreateIntent("  任务列表  ")).toBe(false);
  });
});

describe("ai_intent - v2.26.3 / T-3096-4 buildTaskCreateIntentReminder", () => {
  it("返回非空多行字符串", () => {
    const reminder = buildTaskCreateIntentReminder();
    expect(reminder).toBeTruthy();
    expect(reminder.length).toBeGreaterThan(50);
    expect(reminder.split("\n").length).toBeGreaterThan(3);
  });

  it("包含关键提示词", () => {
    const reminder = buildTaskCreateIntentReminder();
    expect(reminder).toContain("create_task");
    expect(reminder).toContain("严禁");
    expect(reminder).toContain("已创建");
    expect(reminder).toContain("已记下");
    expect(reminder).toContain("T-3096-4");
  });

  it("结构清晰：标题 + 要点 + 反面 + 询问建议", () => {
    const reminder = buildTaskCreateIntentReminder();
    // 标题在换行后（便于拼接 system prompt 时不破坏段落）
    expect(reminder).toMatch(/\n## /);
    expect(reminder).toContain("询问");
  });
});
