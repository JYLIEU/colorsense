# CloudBase PG：K02/K03 与 D04 SQL 执行顺序

2026-12-13 · main 6e97435。**本轮仅生成/检查文件，未连接目标数据库、执行SQL、修改真实配置或Git提交。** 现有Bucket、实际Storage API/PostgREST执行角色、迁移创建者仍需核实。这些脚本仅供人工选择，禁止整目录自动执行，不需要psql变量或独立COS/S3/MinIO配置。

## 1. 先执行只读预检，返回结果后选择Bucket

| 顺序 | 文件 | 预期结果及停止条件 |
|---|---|---|
| 1 | [Storage/资源预检](../db/checks/20261207_k02_storage_readonly_preflight.sql) | 列出Bucket配置、两张平台表RLS/策略/ACL、按桶对象数量、auth.uid函数及资源表结构。平台表应存在且RLS开启；不存在或权限不足则停止，不自行建平台表。候选标记只代表配置可接纳图片，不代表已批准复用。 |
| 2 | [D04原预检](../db/checks/20261206_d041_compositions_readonly_preflight.sql) | 已取得第1/2/3/11项时重点补齐第4–10项：schema、已有表、列、约束、索引、策略、ACL。无表返回0行表示尚未创建，不是查询失败。 |

当前双桶约束固定 D 为 `colorsense-private`。仅考虑复用同 ID 的现有**私有、用途和权限兼容**的Bucket。预检应使用具有完整元数据可见性的维护身份，否则受RLS过滤的0行不能解释为没有Bucket。通用存储上限为每个对象 8 MiB，支持 JPEG/PNG/WebP/GIF。D 自定义背景仅接受 JPEG/PNG/WebP，成图只用 PNG。C 支持四种输入；候选查询同时显示是否精确匹配及ID是否兼容当前Adapter（字母、数字、下划线和连字符）。限制更严格或缺少任一类型不能支持全部现有输入；限制更宽并不自动等于不安全，但须确认桶用途，应用仍执行8MiB/MIME/解码验证。不要为匹配D而修改其他成员正在使用的Bucket配置。

复用前还需确认：既有客户端是否依赖此桶直传/直读、生命周期是否兼容、宽泛策略是否会开放本项目路径。如果其他成员仍依赖用户JWT直接访问整个桶，**不能直接套用本轮的后端专用限制策略**。先确认不影响其访问；无合适既有桶时才使用下方新桶方案。当前未收到真实Bucket查询结果，尚未选定可复用桶，也未断言必须新建。

SQL编辑器的current_user、角色成员关系、service_role名称均不能证明真实API执行角色。请从服务端配置/CloudBase管理信息确认Storage API和PostgREST实际执行角色；只反馈角色名和属性，不反馈API Key/JWT。现有实现复用服务端CLOUDBASE_APIKEY，预期使用已确认BYPASSRLS=true的service_role；若实际不同，先停止启用，不猜角色或扩大授权。

## 2. 确认后逐份部署

执行前保存现有Bucket配置、策略定义、D表结构/ACL以及已有数据备份；确认目标是预期测试库。以下每份写入文件自带事务。SQL编辑器报错后先确保该事务已回滚，再处理下一份，不继续执行未完成的部署。

| 顺序 | 文件 | 预期结果 |
|---|---|---|
| 3（可选） | [新建私有Bucket](../db/migrations/20261207_k03_create_private_bucket.sql) | **仅无可复用桶时执行**。新增一行`colorsense-private`，public=false、8388608字节、四种图片MIME。保存创建回执和精确 created_at。存在同 ID 或同名立即报错并回滚，不覆盖、不重复创建。复用既有桶跳过本文件。 |
| 4 | [Storage范围限制策略](../db/migrations/20261207_k03_private_storage_policies.sql) | 默认目标`colorsense-private`；与当前双桶约束一致，不替换 ID。新增两个带D标记的RESTRICTIVE策略，其他策略原样保留。同名策略已存在即停止比对。平台RLS或角色属性不符则整个事务失败。 |
| 5 | [cs_resources迁移](../db/migrations/20261207_k02_create_cs_resources.sql) | 新增D业务资源表及两个显式索引、主键和桶/路径唯一约束；RLS开启，普通角色无表权限，service_role仅SELECT/INSERT/UPDATE。已有同名表会失败，不掩盖结构差异；先比对预检结果，已完整部署则跳过。 |
| 6（可独立执行） | [cs_compositions迁移](../db/migrations/20261206_d04_create_cs_compositions.sql) | 新增D搭配表、用户/幂等键唯一约束及归属/更新时间索引；RLS和最小权限同上。已有表须先比对，不能盲目重跑。 |
| 6a（已有搭配表） | [ACL 收紧](../db/migrations/20261207_d04_existing_compositions_permissions.sql) | 已核对表结构、RLS、服务角色与 ACL 快照时使用。与新建表分支二选一，可重跑。只授予 SELECT/INSERT/UPDATE，继承越权则中止。 |
| 6b | [现有社区双桶约束](../db/migrations/20261207_k03_community_bucket_constraints.sql) | 与 C 协调确认已部署状态、旧路径兼容性及社区桶独立权限。已部署跳过，本轮不改、不代执行。 |
| 6c | [D04 背景类型](../db/migrations/20261211_d04_add_outfit_background_kind.sql) | K02 后、启用背景前。需表所有者、TEMP 权限、完整可见性和维护窗口。独占锁下用事务临时表生成同版本标准定义，比对原 8 项，只增加 outfit_background。已带本次标记且完全匹配则跳过。其他定义、未验证约束、未知注释或未标记旧版扩展均停下人工比对。 |
| 7 | [部署后只读复查](../db/checks/20261207_k03_storage_deployment_verify.sql) | 选定桶一行；D策略两行，RESTRICTIVE、ALL、仅anon/authenticated，表达式排除目标桶；两张平台表和已部署的两张D表RLS均true；D表每个角色一行，anon/authenticated所有操作false，service_role前三项true，其余false。列和索引与各迁移一致。 |

依赖关系：平台Storage已就绪 → 选定Bucket → 限制策略 → 资源启用准备。`cs_resources`没有指向`storage.objects`或C业务表的外键；`cs_compositions`也不依赖资源表或Bucket，两条迁移可独立部署/回滚。**未做云端功能验收前不启用开关**。本轮不修改任何真实环境变量。

## 3. 权限与元数据边界

- 当前适配器通过受信后端API Key操作，不使用终端用户JWT；路径为`d-resources/<UUID>/v1.<扩展名>`，没有用户UID目录。`storage.objects.owner_id`可能是服务凭据身份，不能当业务ownerUid。
- 因此不新增`auth.uid()=owner_id`放行策略。本轮普通用户和匿名角色不能直接访问选定桶。将来若改为用户JWT直传，必须另行验证JWT sub与业务UID的映射、路径规范和owner写入行为，不能直接启用宽泛策略。
- 两个RESTRICTIVE策略把选定桶从anon/authenticated既有放行结果中排除；非选定桶表达式为true，仍由原策略决定，不额外开放。它们不限制service_role；**BYPASSRLS始终要求服务端业务校验**。策略不授予任何角色权限，不改其他成员策略或全局默认权限。
- `cs_resources.id`就是唯一resourceId；owner_uid有复合索引；bucket_id/storage_key唯一。kind、MIME、大小、状态、版本和路径与现有Adapter一致。它保存业务归属、资源引用及失败/删除生命周期；平台对象表保存物理对象信息。少量路径/MIME重复用于关联、校验和失败补偿，并非重复实现平台对象目录。本轮保留两张D表原迁移/回滚，不做重构。
- 普通资源入口验证服务端身份、归属/用途、版本和生命周期。C专用能力仅限受信后端、community_image；C在响应字节前继续检查作者/审核员/公开状态。不要向浏览器暴露资源Repository或C后端能力。
- 两张D表撤销PUBLIC、anon、authenticated、service_role既有宽泛权限后仅重新授予服务角色三项必要权限，并检测额外继承权限（PG17+还检查MAINTAIN）。不授予TRUNCATE/DELETE或序列权限。service_role用户隔离由应用实现；D04读/改/软删除附带已验证user_id及必要revision条件。
- 对象上传/删除必须经过Storage API；临时签名只按需返回、不入帖子数据库或资源表。公开社区内容仍可由C鉴权代理从私有桶读取。

## 4. 独立回滚

以下为独立操作边界，并非按表格逐项执行。先停止对应写入并备份。回滚只针对本轮实际创建的对象；**复用Bucket不能删除**，原来已存在的D表也不能未经确认当作新表回滚。

| 文件 | 执行边界及预期结果 |
|---|---|
| [搭配表回滚](../db/migrations/20261206_d04_create_cs_compositions.rollback.sql) | 独立删除cs_compositions及附属索引/约束/ACL，无CASCADE，不改C表。会删除D作品，须先备份。 |
| [新Bucket回滚](../db/migrations/20261207_k03_create_private_bucket.rollback.sql) | 仅新建桶。先用Storage API清空对象并完成资源清理；脚本检查空桶、未清理资源记录、配置匹配。仅在平台明确允许直接删除桶配置、已核对创建回执并停止并发写入后，填写 expected_created_at 并将确认值从false改为true；否则直接拒绝。只删除Bucket配置，不操作storage.objects。平台保护触发器拒绝时停止，不绕过。 |
| [策略回滚](../db/migrations/20261207_k03_private_storage_policies.rollback.sql) | 新桶先清空并回滚桶，再执行此文件；复用桶先评估移除保护后原策略的效果。只删除名称与D标记均匹配的两个策略；其他策略不动，不关闭RLS。target_bucket须与up一致。 |
| [资源表回滚](../db/migrations/20261207_k02_create_cs_resources.rollback.sql) | 完成对象清理后再删cs_resources；无CASCADE。先删元数据会丢失归属及清理路径，禁止这样操作。复用桶中的其他成员对象不得清理。 |

资源与对象没有跨系统事务；清理失败时保留元数据重试，不手工删平台对象行。仅撤销资源表时也要先完成其对象清理，无须删除复用桶或其他成员策略。

## 5. 提交前复核与回滚顺序

1. 所有 db/checks 文件仅供只读预检或验收，不能作为正式迁移。既有搭配表先核对 existing_compositions_verify 和 compositions_acl_sources_verify，完成后核对 compositions_final_readonly_acceptance 与 k03_storage_deployment_verify。另核对 kind 定义、标记和真实角色。
2. D 通过 compositions/media-http.ts 验证用户，media.ts 校验所有者、类型和版本，resources/index.ts 创建服务端适配器。D 桶配置必须等于 colorsense-private。C 通过社区上传与媒体代理鉴权，member-c/media-storage.ts 默认走 K03，非生产可选 local_dev_only。新 C 图片写 colorsense-community 的 posts 路径，历史私有桶数据按行路由。D 策略不保护 C 新桶。
3. PG Storage 模式才适用。PostgreSQL 10+ 支持 RESTRICTIVE。预检角色、平台表 RLS、service_role 的 schema 与表权限和实际 API 身份，不能凭 BYPASSRLS 推定有表授权。建桶与策略是两个事务，完成策略验收前禁止上传。策略重跑遇到同名即停。
4. 回退先停写和备份。先核实作品引用；[背景回滚](../db/migrations/20261211_d04_add_outfit_background_kind.rollback.sql) 要求匹配本轮标记和九项定义，任何背景行（包括软删除、失败）都阻止回滚，不自动删数据。原始八项无标记时重跑跳过。已有搭配 ACL 只可按事前快照独立审批恢复，不用删表脚本。
5. 新建桶在保护策略仍有效时确认无对象、无业务依赖后再退桶，优先官方 deleteBucket。SQL 删除路径默认禁用，不能仅凭 ID 或时间戳认定归属。复用桶永不删。最后评估原策略是否会暴露数据，再按名称、目标表、角色、类型及标记撤策略。无匹配策略时无操作。K02 与社区约束不随本次回退。
6. 本轮仅静态检查。未确认目标版本、实际配置、平台 DDL 权限和触发器，未做数据库解析执行或真实联调。SET LOCAL row_security = off 使受 RLS 过滤的访问报错，不授予绕过能力。出现错误须回滚整个事务。禁止在生产环境直接试跑。

参考：[CloudBase Bucket 管理](https://docs.cloudbase.net/storage/pg/bucket)、[PG Storage 权限](https://docs.cloudbase.net/storage/pg/data-permission)、[PG 10 策略](https://www.postgresql.org/docs/10/sql-createpolicy.html)。
