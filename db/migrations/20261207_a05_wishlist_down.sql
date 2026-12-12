-- A05 回滚：删除心愿表 + 移除 cs_wardrobe_items 来源列（心愿数据为过渡态，不保留）
DROP TABLE IF EXISTS public.cs_wardrobe_wishlist;
ALTER TABLE public.cs_wardrobe_items
  DROP CONSTRAINT IF EXISTS cs_wardrobe_items_source_type_check;
ALTER TABLE public.cs_wardrobe_items
  DROP COLUMN IF EXISTS source_type,
  DROP COLUMN IF EXISTS source_post_id;
