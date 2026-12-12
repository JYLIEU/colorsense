-- A04 后处理与属性确认：cs_wardrobe_items 加 5 列
-- crop_image_url：原图裁剪（含背景细节，与卡片图分开保存）
-- secondary_color / fit_type / pattern_type：A04 属性候选落库
-- brand：品牌（不确定为空串=未知）
-- 回滚：20261207_a04_wardrobe_attributes_down.sql
ALTER TABLE cs_wardrobe_items
  ADD COLUMN IF NOT EXISTS crop_image_url text,
  ADD COLUMN IF NOT EXISTS secondary_color varchar(7) DEFAULT '',
  ADD COLUMN IF NOT EXISTS fit_type varchar(20) DEFAULT '',
  ADD COLUMN IF NOT EXISTS pattern_type varchar(20) DEFAULT '',
  ADD COLUMN IF NOT EXISTS brand varchar(60) DEFAULT '';
