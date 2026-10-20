-- ============================================================================
-- 0012_task_statuses_macaron.sql：默认任务状态颜色升级为马卡龙色系（T-1072，v2.6.21）
--
-- 用户反馈：v2.6.20 默认的 5 个状态色（#2563EB / #64748B / #7C3AED / #059669 / #DC2626）
-- 颜色过深、对比度过强，长时间观看易疲劳。改用马卡龙色系（pastel，高明度低饱和度）。
--
-- 旧 → 新：
--   进行中   #2563EB → #A7D8F0  （粉蓝 powder blue）
--   短期     #64748B → #E5D4F1  （浅紫 light purple）
--   长期     #7C3AED → #FFD1DC  （浅粉 light pink）
--   已完成   #059669 → #B5EAD7  （薄荷 mint）
--   已取消   #DC2626 → #FFDAC1  （桃 peach）
--
-- 仅更新 5 个系统内置（is_system=1）状态的颜色；用户自定义状态不受影响。
-- ============================================================================

UPDATE task_statuses
SET color = CASE value
    WHEN 'doing'     THEN '#A7D8F0'
    WHEN 'short_term' THEN '#E5D4F1'
    WHEN 'long_term'  THEN '#FFD1DC'
    WHEN 'done'       THEN '#B5EAD7'
    WHEN 'cancelled'  THEN '#FFDAC1'
    ELSE color
END
WHERE is_system = 1
  AND value IN ('doing', 'short_term', 'long_term', 'done', 'cancelled');
