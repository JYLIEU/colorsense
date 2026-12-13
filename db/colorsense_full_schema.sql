-- ============================================================
-- ColorSense 全量建库脚本（腾讯云 CloudBase PostgreSQL / PostgREST）
--
-- 来源：db/schema.sql + db/colorsense_init.sql + db/migrations/*.sql 合并后的最终形态
-- 用途：迁移到新的 CloudBase 环境时，一次性建好全部表 / 索引 / 约束 / RLS / 授权
-- 特性：
--   1. 幂等：全部使用 if not exists，可重复执行；不删除、不清空任何数据
--   2. 只适用于空库或新环境；旧库无需执行
--   3. 不含业务数据；旧库数据需另行导出导入（见文件末尾说明）
-- 执行：CloudBase 控制台 → 数据库（PostgreSQL）→ SQL 编辑器 → 全量粘贴执行
-- ============================================================

-- 0. UUID 扩展（PG13+ 内置 gen_random_uuid，若此处报权限错误可忽略）
create extension if not exists pgcrypto;


-- ============================================================
-- 1. 用户账号与个人信息（成员 C：C01 / C02）
-- ============================================================
create table if not exists public.cs_users (
  user_id                 text primary key,
  email                   text not null default '',
  nickname                text not null default '',
  onboarding_completed    boolean not null default false,
  profile_version         integer not null default 2,
  profile                 jsonb,
  generated_profile_advice jsonb,
  bio                     text not null default '',
  avatar_url              text not null default '',
  role                    text not null default 'user',
  legacy_role             text,
  persona                 jsonb,
  privacy_settings        jsonb,
  persona_skipped         boolean not null default false,
  active_persona_id       uuid,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint cs_users_role_check
    check (role in ('user', 'moderator', 'admin'))
);

create index if not exists cs_users_created_at_idx
  on public.cs_users (created_at desc);


-- ============================================================
-- 2. 季型诊断记录（成员 A / 核心诊断）
-- ============================================================
create table if not exists public.cs_diagnoses (
  id                       uuid primary key default gen_random_uuid(),
  user_id                  text not null,
  season_type              text not null,
  confidence               double precision not null default 0,
  color_palette            text[] not null default '{}',
  style_keywords           text[] not null default '{}',
  avoid_colors             text[] not null default '{}',
  ai_description           text not null default '',
  lab_features             jsonb,
  source                   text not null default 'model',
  scores                   jsonb,
  face_detected            boolean,
  used_original_image      boolean,
  face_confidence          double precision,
  ai_advice                jsonb,
  doubao_advice            jsonb,
  fusion_diagnosis         jsonb,
  diagnosis_status         text,
  inference_mode           text,
  uncertainty_reasons      text[],
  risks                    jsonb,
  decisive_reasons         text[],
  soft_warnings            text[],
  recommendations          text[],
  has_valid_season_result  boolean,
  created_at               timestamptz not null default now()
);

create index if not exists cs_diagnoses_user_created_idx
  on public.cs_diagnoses (user_id, created_at desc);


-- ============================================================
-- 3. 穿搭灵感记录（成员 B）
-- ============================================================
create table if not exists public.cs_outfit_records (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null,
  request     jsonb not null default '{}'::jsonb,
  result      jsonb not null default '{}'::jsonb,
  source      text not null default 'mock',
  image_url   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists cs_outfit_records_user_created_idx
  on public.cs_outfit_records (user_id, created_at desc);


-- ============================================================
-- 4. 衣橱单品（成员 A）
--    说明：历史库中该表由成员 A 直接创建，未纳入 db/ 迁移文件；
--    这里按 src/lib/server/wardrobe.ts 实际读写的列还原。
--    为避免历史数据不通用的枚举，不加 category / weather 的 check 约束。
-- ============================================================
create table if not exists public.cs_wardrobe_items (
  id               uuid primary key default gen_random_uuid(),
  user_id          text not null,
  name             text not null,
  category         text not null,
  color_hex        text not null default '#000000',
  color_season     text,
  wearable_weather text[] not null default '{}',
  image_url        text not null default '',
  material         text,
  occasions        text[],
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists cs_wardrobe_items_user_created_idx
  on public.cs_wardrobe_items (user_id, created_at desc);


-- ============================================================
-- 5. 社区动态（成员 C：C03 / C04 / C06 / C08）
-- ============================================================
create table if not exists public.cs_community_posts (
  id                uuid primary key default gen_random_uuid(),
  uid               text not null,
  user_email        text not null default '',
  user_name         text not null default '',
  title             text not null default '',
  content           text not null,
  cover_url         text,
  media             jsonb not null default '[]'::jsonb,
  season_type       text,
  author_season     text,
  adapted_seasons   text[] not null default '{}',
  color_palette     text[] not null default '{}',
  tags              text[] not null default '{}',
  scenes            text[] not null default '{}',
  styles            text[] not null default '{}',
  outfit_items      jsonb not null default '[]'::jsonb,
  source_type       text not null default 'legacy',
  source_id         text,
  source_version    text,
  is_ai_generated   boolean not null default false,
  ai_label          text not null default '',
  status            text not null default 'published',
  allow_recreation  boolean not null default true,
  user_confirmed_at timestamptz,
  published_at      timestamptz,
  reviewed_by       text,
  reviewed_at       timestamptz,
  review_note       text,
  idempotency_key   text,
  payload_hash      text,
  revision          integer not null default 1,
  view_count        integer not null default 0,
  like_count        integer not null default 0,
  comment_count     integer not null default 0,
  favorite_count    integer not null default 0,
  recreation_count  integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint cs_community_posts_source_type_check
    check (source_type in ('manual', 'ai_draft', 'canvas_snapshot', 'legacy')),
  constraint cs_community_posts_status_check
    check (status in ('pending_review', 'published', 'rejected', 'hidden', 'removed', 'deleted'))
);

create index if not exists cs_community_posts_created_idx
  on public.cs_community_posts (created_at desc);
create index if not exists cs_community_posts_status_pub_idx
  on public.cs_community_posts (status, published_at desc, id desc);
create index if not exists cs_community_posts_uid_status_idx
  on public.cs_community_posts (uid, status, created_at desc);
create index if not exists cs_community_posts_adapted_seasons_gin
  on public.cs_community_posts using gin (adapted_seasons);
create index if not exists cs_community_posts_tags_gin
  on public.cs_community_posts using gin (tags);
create index if not exists cs_community_posts_scenes_gin
  on public.cs_community_posts using gin (scenes);
create index if not exists cs_community_posts_styles_gin
  on public.cs_community_posts using gin (styles);
create unique index if not exists cs_community_posts_uid_idempotency_uidx
  on public.cs_community_posts (uid, idempotency_key)
  where idempotency_key is not null;


-- ============================================================
-- 6. 社区点赞（成员 C）
-- ============================================================
create table if not exists public.cs_post_likes (
  post_id    uuid not null references public.cs_community_posts (id) on delete cascade,
  uid        text not null,
  user_email text not null default '',
  created_at timestamptz not null default now(),
  primary key (post_id, uid)
);

create index if not exists cs_post_likes_post_idx
  on public.cs_post_likes (post_id);
create index if not exists cs_post_likes_post_created_idx
  on public.cs_post_likes (post_id, created_at desc);


-- ============================================================
-- 7. 社区评论（成员 C：C05）
-- ============================================================
create table if not exists public.cs_post_comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.cs_community_posts (id) on delete cascade,
  uid        text not null,
  user_email text not null default '',
  user_name  text not null default '',
  content    text not null,
  parent_id  uuid references public.cs_post_comments (id) on delete set null,
  status     text not null default 'published',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cs_post_comments_status_check
    check (status in ('published', 'deleted', 'removed'))
);

create index if not exists cs_post_comments_post_created_idx
  on public.cs_post_comments (post_id, created_at asc);
create index if not exists cs_post_comments_post_parent_created_idx
  on public.cs_post_comments (post_id, parent_id, created_at asc);


-- ============================================================
-- 8. 私人收藏夹（成员 C：C05）
-- ============================================================
create table if not exists public.cs_post_favorites (
  post_id        uuid not null references public.cs_community_posts (id) on delete cascade,
  uid            text not null,
  scene_category text not null default '未分类',
  style_category text not null default '未分类',
  note           text not null default '',
  snapshot       jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (post_id, uid)
);

create index if not exists cs_post_favorites_uid_created_idx
  on public.cs_post_favorites (uid, created_at desc);
create index if not exists cs_post_favorites_post_created_idx
  on public.cs_post_favorites (post_id, created_at desc);


-- ============================================================
-- 9. 举报 / 审核 / 申诉 / 屏蔽（成员 C：C06）
-- ============================================================
create table if not exists public.cs_community_reports (
  id              uuid primary key default gen_random_uuid(),
  reporter_uid    text not null,
  target_type     text not null
                  check (target_type in ('post', 'comment', 'user')),
  target_id       text not null,
  reason          text not null,
  detail          text not null default '',
  status          text not null default 'open'
                  check (status in ('open', 'dismissed', 'actioned')),
  resolved_by     text,
  resolution_note text,
  created_at      timestamptz not null default now(),
  resolved_at     timestamptz
);

create unique index if not exists cs_community_reports_open_uidx
  on public.cs_community_reports (reporter_uid, target_type, target_id)
  where status = 'open';
create index if not exists cs_community_reports_status_created_idx
  on public.cs_community_reports (status, created_at desc);

create table if not exists public.cs_moderation_actions (
  id            uuid primary key default gen_random_uuid(),
  moderator_uid text not null,
  target_type   text not null
                check (target_type in ('post', 'comment', 'report', 'appeal', 'user')),
  target_id     text not null,
  action        text not null,
  from_status   text,
  to_status     text,
  reason        text not null default '',
  metadata      jsonb,
  created_at    timestamptz not null default now()
);

create index if not exists cs_moderation_actions_created_idx
  on public.cs_moderation_actions (created_at desc);

create table if not exists public.cs_moderation_appeals (
  id              uuid primary key default gen_random_uuid(),
  post_id         uuid not null references public.cs_community_posts (id) on delete cascade,
  author_uid      text not null,
  reason          text not null,
  status          text not null default 'open'
                  check (status in ('open', 'approved', 'rejected')),
  resolved_by     text,
  resolution_note text,
  created_at      timestamptz not null default now(),
  resolved_at     timestamptz
);

create index if not exists cs_moderation_appeals_status_created_idx
  on public.cs_moderation_appeals (status, created_at desc);

create table if not exists public.cs_user_blocks (
  blocker_uid text not null,
  blocked_uid text not null,
  created_at  timestamptz not null default now(),
  primary key (blocker_uid, blocked_uid),
  check (blocker_uid <> blocked_uid)
);

create index if not exists cs_user_blocks_blocked_idx
  on public.cs_user_blocks (blocked_uid);


-- ============================================================
-- 10. 关注与通知（成员 C：C07）
-- ============================================================
create table if not exists public.cs_user_follows (
  follower_uid  text not null,
  following_uid text not null,
  created_at    timestamptz not null default now(),
  primary key (follower_uid, following_uid),
  check (follower_uid <> following_uid)
);

create index if not exists cs_user_follows_following_idx
  on public.cs_user_follows (following_uid);

create table if not exists public.cs_notifications (
  id            uuid primary key default gen_random_uuid(),
  recipient_uid text not null,
  actor_uid     text not null,
  type          text not null
                check (type in ('like', 'comment', 'reply', 'follow', 'moderation')),
  target_type   text not null,
  target_id     text not null,
  dedupe_key    text not null,
  payload       jsonb not null default '{}'::jsonb,
  is_read       boolean not null default false,
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);

create unique index if not exists cs_notifications_recipient_dedupe_uidx
  on public.cs_notifications (recipient_uid, dedupe_key);
create index if not exists cs_notifications_recipient_created_idx
  on public.cs_notifications (recipient_uid, created_at desc);


-- ============================================================
-- 11. 浏览 / 复刻统计事件（成员 C：C06 / C08）
-- ============================================================
create table if not exists public.cs_engagement_events (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.cs_community_posts (id) on delete cascade,
  event_type text not null
             check (event_type in ('view', 'recreation_confirmed')),
  actor_uid  text,
  dedupe_key text not null,
  metadata   jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists cs_engagement_events_dedupe_uidx
  on public.cs_engagement_events (post_id, event_type, dedupe_key);
create index if not exists cs_engagement_events_post_type_idx
  on public.cs_engagement_events (post_id, event_type);
create index if not exists cs_engagement_events_type_created_idx
  on public.cs_engagement_events (event_type, created_at desc);


-- ============================================================
-- 12. 独立管理员账号（成员 C：C06 管理后台）
-- ============================================================
create table if not exists public.cs_admin_accounts (
  id                    uuid primary key default gen_random_uuid(),
  username              text not null,
  password_hash         text not null,
  user_id               text not null unique
                        references public.cs_users (user_id) on delete cascade,
  is_active             boolean not null default true,
  failed_login_attempts integer not null default 0,
  locked_until          timestamptz,
  token_version         integer not null default 1,
  last_login_at         timestamptz,
  password_changed_at   timestamptz not null default now(),
  created_by            text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint cs_admin_accounts_username_format_check
    check (username ~ '^[a-zA-Z0-9_.-]{3,32}$')
);

create unique index if not exists cs_admin_accounts_username_lower_uidx
  on public.cs_admin_accounts (lower(username));
create index if not exists cs_admin_accounts_user_id_idx
  on public.cs_admin_accounts (user_id);
create index if not exists cs_admin_accounts_active_updated_idx
  on public.cs_admin_accounts (is_active, updated_at desc);


-- ============================================================
-- 13. 多套创作人设（成员 C：C10）
-- ============================================================
create table if not exists public.cs_creator_personas (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references public.cs_users (user_id) on delete cascade,
  name        text not null,
  description text not null default '',
  persona     jsonb not null default '{}'::jsonb,
  is_default  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint cs_creator_personas_name_length_check
    check (char_length(btrim(name)) between 1 and 40)
);

create unique index if not exists cs_creator_personas_user_default_uidx
  on public.cs_creator_personas (user_id)
  where is_default = true;
create index if not exists cs_creator_personas_user_updated_idx
  on public.cs_creator_personas (user_id, updated_at desc);


-- ============================================================
-- 14. 创作工作台草稿（成员 B：B05）
-- ============================================================
create table if not exists public.cs_creation_drafts (
  id         uuid primary key default gen_random_uuid(),
  user_id    text not null,
  title      text not null default '',
  content    text not null default '',
  mode       text not null default 'manual',
  payload    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cs_creation_drafts_user_updated_idx
  on public.cs_creation_drafts (user_id, updated_at desc);


-- ============================================================
-- 15. AI 异步生成任务与额度（成员 B：B04 / B05）
-- ============================================================
create table if not exists public.cs_generation_tasks (
  id             uuid primary key default gen_random_uuid(),
  user_id        text not null,
  request_key    text not null,
  diagnosis_id   text not null,
  params         jsonb not null default '{}'::jsonb,
  model          text not null,
  status         text not null default 'queued'
                 check (status in ('queued', 'running', 'succeeded', 'partial', 'failed', 'cancelled')),
  total          integer not null check (total between 1 and 6),
  succeeded      integer not null default 0 check (succeeded >= 0),
  failed         integer not null default 0 check (failed >= 0),
  quota_consumed integer not null default 0 check (quota_consumed >= 0),
  cover_item_id  uuid,
  extra_quota    integer not null default 0,
  created_at     timestamptz not null default now(),
  started_at     timestamptz,
  finished_at    timestamptz,
  updated_at     timestamptz not null default now(),
  constraint cs_generation_tasks_request_key_uidx unique (user_id, request_key)
);

create index if not exists cs_generation_tasks_user_created_idx
  on public.cs_generation_tasks (user_id, created_at desc);

create table if not exists public.cs_generation_task_items (
  id               uuid primary key default gen_random_uuid(),
  task_id          uuid not null references public.cs_generation_tasks (id) on delete cascade,
  position         integer not null check (position between 1 and 6),
  status           text not null default 'pending'
                   check (status in ('pending', 'running', 'succeeded', 'failed', 'cancelled')),
  image_url        text,
  error_code       text,
  is_selected      boolean not null default false,
  sort_order       integer,
  crop             jsonb,
  regenerate_count integer not null default 0,
  started_at       timestamptz,
  finished_at      timestamptz,
  constraint cs_generation_task_items_position_uidx unique (task_id, position)
);

create index if not exists cs_generation_task_items_task_idx
  on public.cs_generation_task_items (task_id, position);
create index if not exists cs_generation_task_items_selected_idx
  on public.cs_generation_task_items (task_id, is_selected, sort_order);


-- ============================================================
-- 16. 资源元数据（成员 D：K02 / K03）
--    私有桶 colorsense-private + 社区私有桶 colorsense-community
-- ============================================================
create table if not exists public.cs_resources (
  id              uuid primary key,
  owner_uid       text not null check (length(btrim(owner_uid)) > 0),
  kind            text not null
                  check (kind in ('wardrobe_original', 'garment_crop', 'garment_mask', 'garment_cutout',
                                  'outfit_cover', 'outfit_canvas', 'ai_generated_image', 'community_image')),
  bucket_id       text not null check (length(bucket_id) > 0),
  storage_key text not null,
  mime_type       text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  size_bytes      bigint not null check (size_bytes > 0 and size_bytes <= 8388608),
  width           integer not null check (width > 0 and width <= 8000),
  height          integer not null check (height > 0 and height <= 8000),
  checksum_sha256 text not null check (checksum_sha256 ~ '^[a-f0-9]{64}$'),
  access          text not null default 'private'
                  check (access in ('private', 'authorized', 'public')),
  version         integer not null default 1 check (version > 0),
  status          text not null default 'active'
                  check (status in ('active', 'expired', 'revoked', 'deleted')),
  state           text not null
                  check (state in ('uploading', 'ready', 'failed', 'deleting', 'deleted')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (bucket_id, storage_key),
  check ((status = 'deleted') = (state in ('deleting', 'deleted'))),
  constraint cs_resources_bucket_id_check
    check (bucket_id in ('colorsense-private', 'colorsense-community')),
  constraint cs_resources_storage_key_check
    check (
      (bucket_id = 'colorsense-private'
        and storage_key ~ '^d-resources/[a-f0-9-]{36}/v1\.(jpg|png|webp|gif)$')
      or
      (bucket_id = 'colorsense-community'
        and kind = 'community_image'
        and storage_key ~ '^posts/[a-f0-9-]{36}/v[1-9][0-9]*\.(jpg|png|webp|gif)$')
    )
);

create index if not exists cs_resources_owner_created
  on public.cs_resources (owner_uid, created_at desc);
create index if not exists cs_resources_cleanup
  on public.cs_resources (state, updated_at) where state <> 'ready';


-- ============================================================
-- 17. 搭配作品（成员 D：D04）
-- ============================================================
create table if not exists public.cs_compositions (
  id                   uuid primary key,
  user_id              text not null check (length(user_id) > 0),
  client_request_id    uuid not null,
  name                 text not null check (length(name) between 1 and 80),
  snapshot             jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  cover_resource_id    text,
  canvas_schema_version integer not null check (canvas_schema_version = 1),
  revision             integer not null default 1 check (revision > 0),
  status               text not null default 'active' check (status in ('active', 'deleted')),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (user_id, client_request_id)
);

create index if not exists cs_compositions_owner_updated
  on public.cs_compositions (user_id, updated_at desc) where status = 'active';


-- ============================================================
-- 18. 开启 RLS（全部业务表只允许服务端访问，前端一律走 /api/*）
-- ============================================================
alter table public.cs_users                enable row level security;
alter table public.cs_diagnoses            enable row level security;
alter table public.cs_outfit_records       enable row level security;
alter table public.cs_wardrobe_items       enable row level security;
alter table public.cs_community_posts      enable row level security;
alter table public.cs_post_likes           enable row level security;
alter table public.cs_post_comments        enable row level security;
alter table public.cs_post_favorites       enable row level security;
alter table public.cs_community_reports    enable row level security;
alter table public.cs_moderation_actions   enable row level security;
alter table public.cs_moderation_appeals   enable row level security;
alter table public.cs_user_blocks          enable row level security;
alter table public.cs_user_follows         enable row level security;
alter table public.cs_notifications        enable row level security;
alter table public.cs_engagement_events    enable row level security;
alter table public.cs_admin_accounts       enable row level security;
alter table public.cs_creator_personas     enable row level security;
alter table public.cs_creation_drafts      enable row level security;
alter table public.cs_generation_tasks     enable row level security;
alter table public.cs_generation_task_items enable row level security;
alter table public.cs_resources            enable row level security;
alter table public.cs_compositions         enable row level security;


-- ============================================================
-- 19. 授权：service_role 全权访问（CloudBase REST 服务端角色）
-- ============================================================
do $$
declare
  t text;
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant usage on schema public to service_role';

    foreach t in array array[
      'cs_users',
      'cs_diagnoses',
      'cs_outfit_records',
      'cs_wardrobe_items',
      'cs_community_posts',
      'cs_post_likes',
      'cs_post_comments',
      'cs_post_favorites',
      'cs_community_reports',
      'cs_moderation_actions',
      'cs_moderation_appeals',
      'cs_user_blocks',
      'cs_user_follows',
      'cs_notifications',
      'cs_engagement_events',
      'cs_admin_accounts',
      'cs_creator_personas',
      'cs_creation_drafts',
      'cs_generation_tasks',
      'cs_generation_task_items'
    ] loop
      execute format('grant all privileges on table public.%I to service_role', t);
      execute format('drop policy if exists %I on public.%I', t || '_service_all', t);
      execute format(
        'create policy %I on public.%I for all to service_role using (true) with check (true)',
        t || '_service_all', t
      );
    end loop;

    execute 'grant usage, select on all sequences in schema public to service_role';
  else
    raise notice '未找到 service_role：请先确认新环境 CloudBase REST 使用的数据库角色名，再调整第 19 节授权。';
  end if;
end $$;


-- 19.1 资源表：仅授予 SELECT / INSERT / UPDATE（业务上禁止物理删除）
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant select, insert, update on table public.cs_resources to service_role';
    execute 'drop policy if exists cs_resources_service_all on public.cs_resources';
    execute 'create policy cs_resources_service_all on public.cs_resources
             for all to service_role using (true) with check (true)';
  end if;
end $$;


-- 19.2 搭配作品表：同样只授予 SELECT / INSERT / UPDATE（软删除走 UPDATE）
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant select, insert, update on table public.cs_compositions to service_role';
    execute 'drop policy if exists cs_compositions_service_all on public.cs_compositions';
    execute 'create policy cs_compositions_service_all on public.cs_compositions
             for all to service_role using (true) with check (true)';
  end if;
end $$;


-- ============================================================
-- 20. 历史数据兼容回填（空库执行无影响；导入旧数据后可再执行一次本脚本）
-- ============================================================
update public.cs_community_posts
set
  published_at = coalesce(published_at, created_at),
  adapted_seasons = case
    when (adapted_seasons is null or cardinality(adapted_seasons) = 0)
      and season_type is not null
      and btrim(season_type) <> ''
      then array[btrim(season_type)]
    else coalesce(adapted_seasons, '{}')
  end
where published_at is null
   or adapted_seasons is null
   or (cardinality(adapted_seasons) = 0 and season_type is not null and btrim(season_type) <> '');

update public.cs_community_posts p
set
  like_count = coalesce((select count(*)::integer from public.cs_post_likes l where l.post_id = p.id), 0),
  comment_count = coalesce((select count(*)::integer from public.cs_post_comments c where c.post_id = p.id), 0);

insert into public.cs_creator_personas (user_id, name, description, persona, is_default)
select
  u.user_id,
  '默认创作人设',
  '由历史单套人设自动兼容迁移',
  u.persona,
  true
from public.cs_users u
where u.persona is not null
  and u.persona <> '{}'::jsonb
  and not exists (
    select 1 from public.cs_creator_personas p where p.user_id = u.user_id
  );

update public.cs_users u
set active_persona_id = (
  select p.id
  from public.cs_creator_personas p
  where p.user_id = u.user_id
  order by p.is_default desc, p.updated_at desc
  limit 1
)
where u.active_persona_id is null
  and exists (
    select 1 from public.cs_creator_personas p where p.user_id = u.user_id
  );


-- ============================================================
-- 21. 自检：确认全部表已创建
-- ============================================================
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'cs_users', 'cs_diagnoses', 'cs_outfit_records', 'cs_wardrobe_items',
    'cs_community_posts', 'cs_post_likes', 'cs_post_comments',
    'cs_post_favorites', 'cs_community_reports', 'cs_moderation_actions',
    'cs_moderation_appeals', 'cs_user_blocks', 'cs_user_follows',
    'cs_notifications', 'cs_engagement_events', 'cs_admin_accounts',
    'cs_creator_personas', 'cs_creation_drafts',
    'cs_generation_tasks', 'cs_generation_task_items',
    'cs_resources', 'cs_compositions'
  )
order by table_name;


-- ============================================================
-- 附：旧库数据迁移说明（不是 SQL，仅供人工操作参考）
--
-- 1) 建结构：在新环境 SQL 编辑器执行本文件（幂等，可重复执行）。
-- 2) 导数据（二选一）：
--    a. CloudBase 控制台 → 数据库 → 数据导出，按表导出 CSV/INSERT，再在新库导入；
--    b. 若新实例开放了直连地址，用 pg_dump 只导出数据：
--       pg_dump --data-only --no-owner --no-privileges \
--         --table='public.cs_*' -h <旧库host> -U <user> -d <db> -f colorsense_data.sql
--       psql "<新库连接串>" -f colorsense_data.sql
--       注意：直连地址、账号密码以 CloudBase 控制台为准；不要把连接串写进仓库。
-- 3) 导入顺序（有外键依赖）：
--    cs_users → cs_diagnoses → cs_outfit_records → cs_wardrobe_items
--    → cs_community_posts → cs_post_likes → cs_post_comments
--    → cs_post_favorites → cs_moderation_appeals → cs_engagement_events
--    → cs_creator_personas → cs_admin_accounts → cs_creation_drafts
--    → cs_generation_tasks → cs_generation_task_items
--    → cs_resources → cs_compositions
-- 4) 导入完成后再次执行本文件：第 20 节会补齐 published_at / 统计计数 / 人设兼容数据。
-- 5) 应用侧只需把 NEXT_PUBLIC_CLOUDBASE_ENV_ID 与 CLOUDBASE_APIKEY 指向新环境
--    （.env.local 不提交到 Git）；社区本地图片目录 uploads/community-media 不在数据库中，
--    如仍使用 local_dev_only 存储模式，需一并复制该目录。
-- ============================================================
