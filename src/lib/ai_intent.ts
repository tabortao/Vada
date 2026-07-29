/**
 * AI 助理意图识别工具（v2.26.3 / T-3096-4）
 *
 * **问题背景**：
 * - v2.26.2 / T-3095-3 在 SYSTEM_PROMPT 中加了「工具调用铁律」（反口头承诺）
 * - 但 LLM 偶尔仍会忘记调 `create_task` 工具（context 长、system prompt 被稀释）
 * - **多层防御**：在 user_message 上下文附近**动态追加**强提示，比 system prompt 更显著
 *
 * **设计原则**：
 * - 纯函数（无副作用），便于单测
 * - 误报容错：宁可注入多余提示（几个 token），不可漏检真正任务意图
 * - 排除明确的"查询 / 修改 / 完成 / 删除"意图（这些应调其他工具）
 *
 * **使用位置**：
 * - `AIAssistantPanelContent.handleSend`：检测到意图 → 在 system prompt 追加 `buildTaskCreateIntentReminder()`
 * - 不修改 user_message（避免污染对话历史 / 上下文缓存）
 */

/**
 * 用户消息中的「任务创建」意图关键词
 *
 * ## 设计逻辑
 * - **必须命中**任意一个 createPatterns 才算「创建任务」意图
 * - 若先命中 queryPatterns / modifyPatterns / completePatterns / deletePatterns → 返回 false（不算创建）
 * - 中文任务动词：「创建」「新建」「添加」「记」「提醒」「加」+ 名词「任务」
 * - 隐式意图：「我要做 X」「明天要做 X」「X 点去 Y」「X 点看书」+ 显式「建个明天的事」
 */
const CREATE_PATTERNS: RegExp[] = [
  // ===== 显式动词 =====
  // 创建/新建/添加 + 任务
  /创建[一]?个?任务/,
  /新建[一]?个?任务/,
  /添加[一]?个?任务/,
  /加[一]?个?任务/,
  /新增[一]?个?任务/,
  /加[一]?个?[事事项]/,
  /建[一]?个?(?:今|明|昨|后)?天?(?:的)?[事事项]?/, // "建个明天的事" / "建个事" / "建个明天的"

  // 记一下 / 记一个
  /记[一]?下/,
  /记[一]?个/,
  /帮我记/,

  // 提醒我
  /提醒我/,

  // 帮我加 / 帮我建
  /帮我[加建创][一]?个?/,

  // ===== 隐式意图 =====
  // 我要做
  /我要做/,

  // 时间 + 动作动词（覆盖自然语言隐式意图）
  // "明早 7 点去跑步" / "今晚 8 点看书" / "今天 3 点给客户打电话"
  // 注：「点/时」后跟常见动作动词（要/去/看/打/给/取/带/做/写/开/寄/收/买/吃/整理/提交/发送/联系/拜访/复盘）
  /.{0,8}[点时][要去看打给取带做写开寄收买吃整理提交发送联系拜访复盘]/,
  // "明天下午 3 点要做汇报" / "晚上要去取快递" / "明天 9 点要开会"
  /.{0,8}要[去看打给取带做写开寄收买吃整理提交发送联系拜访复盘开会]/,
  // "明早 7 点去..." - "点去" variant
  /.{0,8}点去/,
];

/**
 * 排除模式：明确的非创建意图（不调 create_task）
 *
 * 这些情况下即使有"任务"字，也**不是**创建意图：
 * - **查询类**："任务列表"/"任务数"/"什么任务" → 应调 list_tasks
 * - **修改类**："把任务 X 改..." → 应调 update_task
 * - **完成类**："完成任务 X" → 应调 complete_task
 * - **删除类**："删除任务 X" → 应调 delete_task
 */
const QUERY_PATTERNS: RegExp[] = [
  // 任务相关查询
  /什么任务/, /哪些任务/, /几个任务/, /有什么任务/,
  /任务列表/, /任务分类/, /所有任务/, /任务数/, /任务总/,
  /完成[了]?几/, /完成[了]?多少/, /完成[了]?多/, /完成[率比]/,
  /太多任务/, /任务[归]?档/,
  /有没有[这那]?[个些]?任务/, /还有[几多少][个]?任务/,
  // 通用疑问模式（覆盖 "今晚吃什么" / "明天穿什么" 等隐式问句）
  /[?？]/, // 显式问号
  /.{0,10}什么$/, // "今晚吃什么"
  /.{0,10}怎么样$/, // "明天怎么样"
  /怎么[办做弄用]/, // "怎么办"
];

const MODIFY_PATTERNS: RegExp[] = [
  /^改[一]?[下了]/, /修改[一]?[下了]/, /更新[一]?[下了]/,
  /把.{1,10}改/, /把.{1,10}任务/, /.{1,10}改[一]?[下了]任务/,
];

const COMPLETE_PATTERNS: RegExp[] = [
  /完成[了]?[了这]?个?任务?/, /^完成[一]?个/,
  /标[记为][完已]?完成/, /设为完成/,
];

const DELETE_PATTERNS: RegExp[] = [
  /删除[一]?个?任务?/, /删[一]?个?$/, /扔掉[一]?个?任务?/,
  /扔了[这]?个?/, /不要[这]?个?任务/,
];

/**
 * 检测用户消息是否包含「创建任务」意图
 *
 * @param text 用户输入的原始文本
 * @returns true = 含创建意图；false = 查询 / 修改 / 完成 / 删除 / 无任务相关
 *
 * @example
 * detectTaskCreateIntent("帮我创建一个任务：明天跑步")  // true
 * detectTaskCreateIntent("明天去跑步")                  // true （"明天 + 做"）
 * detectTaskCreateIntent("提醒我明早 8 点起床")          // true
 * detectTaskCreateIntent("今天的任务有哪些")            // false
 * detectTaskCreateIntent("把任务 X 删了")               // false
 * detectTaskCreateIntent("完成任务 X")                  // false
 */
export function detectTaskCreateIntent(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 2) return false;

  // 优先检查排除模式（一旦命中即返回 false，不再继续）
  const excludePatterns = [
    ...QUERY_PATTERNS,
    ...MODIFY_PATTERNS,
    ...COMPLETE_PATTERNS,
    ...DELETE_PATTERNS,
  ];
  if (excludePatterns.some((p) => p.test(trimmed))) {
    return false;
  }

  // 命中任意创建模式
  return CREATE_PATTERNS.some((p) => p.test(trimmed));
}

/**
 * 构建「任务创建意图」强提示（v2.26.3 / T-3096-4 多层防御）
 *
 * 当用户消息含创建任务意图时，**追加**到 system prompt 末尾（不修改 user_message）。
 * 这样：
 * 1. LLM 在最接近决策点看到强提示（比 system prompt 中段更显著）
 * 2. 不污染对话历史（user_message 保持原始文本）
 * 3. 不破坏上下文缓存键（system prompt 仍是确定性的）
 *
 * @returns 强提示文本（多行）
 */
export function buildTaskCreateIntentReminder(): string {
  return [
    "",
    "## 🔔 任务意图提醒（v2.26.3 / T-3096-4 — 多层防御层）",
    "",
    "你刚才收到的最后一条用户消息**含「创建任务」意图**。",
    "你**必须**调用 `create_task` 工具**实际写入数据库**（返回 task id 才是成功）；",
    "**严禁**只在文字中回复「已创建」「已记下」「已加上」等空头承诺。",
    "",
    "如果缺少必填参数（时间、标签、描述），**先询问**用户；",
    "**不要**凭空虚构时间；**不要**口头创建任务。",
    "",
  ].join("\n");
}
