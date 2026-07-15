-- v2.6.22 T-1073：任务状态色再升级为"淡淡"浅色系（pastel v2）
-- 触发原因：v2.6.21 马卡龙色（#A7D8F0 / #E5D4F1 / #FFD1DC / #B5EAD7 / #FFDAC1）依然偏深；
--   用户反馈"看板颜色整体还是太深了，我需要淡淡的浅色系"
-- 方案：饱和度 30-40% → 12-18%；明度 80% → 92-95%。配合 bg-[color]/20 透明叠加，
--   视觉上"几乎无色"但保留状态辨识度
--
-- 影响范围：只升级 is_system=1 的 5 个默认状态色（用户自定义状态保持不动）

UPDATE task_statuses
SET color = CASE value
    WHEN 'doing'      THEN '#D6EAF8'   -- 进行中：淡淡天蓝（v2: A7D8F0 → D6EAF8）
    WHEN 'short_term' THEN '#EBE0F2'   -- 短期：   淡淡丁香紫（v2: E5D4F1 → EBE0F2）
    WHEN 'long_term'  THEN '#FCE4EC'   -- 长期：   淡淡樱花粉（v2: FFD1DC → FCE4EC）
    WHEN 'done'       THEN '#D6F0E5'   -- 已完成：淡淡薄荷绿（v2: B5EAD7 → D6F0E5）
    WHEN 'cancelled'  THEN '#FCE5D2'   -- 已取消：淡淡蜜桃橙（v2: FFDAC1 → FCE5D2）
    ELSE color
END
WHERE is_system = 1
  AND value IN ('doing', 'short_term', 'long_term', 'done', 'cancelled');
