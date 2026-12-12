-- A04 回滚：移除后处理与属性列（历史数据 image_url 不动）
ALTER TABLE cs_wardrobe_items
  DROP COLUMN IF EXISTS crop_image_url,
  DROP COLUMN IF EXISTS secondary_color,
  DROP COLUMN IF EXISTS fit_type,
  DROP COLUMN IF EXISTS pattern_type,
  DROP COLUMN IF EXISTS brand;
