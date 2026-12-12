-- A05 实体衣橱与心愿清单：新建 cs_wardrobe_wishlist（与 cs_wardrobe_items 同构）
-- + cs_wardrobe_items 补 A02 预留来源列（source_type / source_post_id；parse_status 留给 A06）
-- RLS / 授权照项目既有约定（db/schema.sql、20261203_member_c_up.sql）：
--   显式 service_role 放行策略，不依赖 BYPASSRLS；心愿表授权含 DELETE（确认拥有后移除条目）。
-- 回滚：20261207_a05_wishlist_down.sql
create extension if not exists pgcrypto;

BEGIN;
-- 迁移执行者必须是库 owner 类角色；PostgREST 无法执行 DDL，应用角色直接拒绝
DO $preflight$
BEGIN
  IF current_user IN ('anon','authenticated','service_role') THEN
    RAISE EXCEPTION 'Use a verified migration owner, not an application role';
  END IF;
END;
$preflight$;
CREATE TABLE public.cs_wardrobe_wishlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL CHECK(length(user_id) > 0),
  name text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'accessories',
  color_hex varchar(7) NOT NULL DEFAULT '#000000',
  color_season text,
  wearable_weather text[] NOT NULL DEFAULT '{}',
  image_url text NOT NULL DEFAULT '',
  material text,
  occasions text[],
  -- A04 属性（心愿条目可来自导入解析，卡片图与属性候选一并保留）
  crop_image_url text,
  secondary_color varchar(7) DEFAULT '',
  fit_type varchar(20) DEFAULT '',
  pattern_type varchar(20) DEFAULT '',
  brand varchar(60) DEFAULT '',
  -- A02 预留来源（本阶段只有 local；社区导入时填 source_post_id）
  source_type text NOT NULL DEFAULT 'local' CHECK(source_type IN ('local','community')),
  source_post_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cs_wardrobe_wishlist_owner_created ON public.cs_wardrobe_wishlist(user_id, created_at DESC);
ALTER TABLE public.cs_wardrobe_wishlist ENABLE ROW LEVEL SECURITY;

-- 放行 service_role（无论其是否具备 BYPASSRLS 都能访问）；清除可能由默认 ACL 继承给前端角色的权限
DO $acl$
DECLARE
  frontend_role text;
BEGIN
  FOREACH frontend_role IN ARRAY array['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = frontend_role) THEN
      EXECUTE format('REVOKE ALL ON public.cs_wardrobe_wishlist FROM %I', frontend_role);
    END IF;
  END LOOP;
  REVOKE ALL ON public.cs_wardrobe_wishlist FROM PUBLIC;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT usage ON SCHEMA public TO service_role';
    -- 心愿确认拥有后需 DELETE 移除条目，故授权含 DELETE
    EXECUTE 'GRANT SELECT,INSERT,UPDATE,DELETE ON public.cs_wardrobe_wishlist TO service_role';
    EXECUTE 'DROP POLICY IF EXISTS cs_wardrobe_wishlist_service_all ON public.cs_wardrobe_wishlist';
    EXECUTE 'CREATE POLICY cs_wardrobe_wishlist_service_all ON public.cs_wardrobe_wishlist FOR ALL TO service_role USING (true) WITH CHECK (true)';
    EXECUTE 'GRANT usage, select ON ALL SEQUENCES IN SCHEMA public TO service_role';
  END IF;
END;
$acl$;

-- cs_wardrobe_items 补来源列（幂等；历史行 source_type 默认 'local'）
ALTER TABLE public.cs_wardrobe_items
  ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'local',
  ADD COLUMN IF NOT EXISTS source_post_id text;
ALTER TABLE public.cs_wardrobe_items
  DROP CONSTRAINT IF EXISTS cs_wardrobe_items_source_type_check;
ALTER TABLE public.cs_wardrobe_items
  ADD CONSTRAINT cs_wardrobe_items_source_type_check CHECK (source_type IN ('local','community'));

-- 行级隔离由 service_role 每次查询的已验证 user_id 过滤保证；前端角色无表权限且无放行策略。
COMMIT;
-- 若平台REST服务需要刷新schema cache，由维护者按平台文档操作。
