# ColorSense 全组跨模块接口与数据契约 V1.0

版本日期：2026-12-04。状态：**审查与评审稿，尚未由提供方和消费方签署冻结**。

## 1. 项目背景与目标

本文服务 A/B/C/D 并行开发，覆盖资产、拼贴、AI 创作、站内公开、外部分发及公共集成。只定义契约和确认门槛，不实现业务接口、不迁移数据、不更换技术栈。建议接口名称、路径、字段和数值策略均需提供方确认；Mock 仅用于本地开发，不能冒充真实用户、数据库、模型结果或发布证据。

口径：代码确认存在 4 项基础接口/函数（E01–E04），不是全组正式确认；新增/扩展建议契约 22 项（K01–K22）；全组签署确认 0 项、实际联调通过 0 项。HTTP 操作数量不等同于接口族数量。下文每个接口族均列明 20 项要素。

## 2. 资料依据、优先级与审查边界

外部资料目录：`D:/wechat/xwechat_files/wxid_fd64bq8d6b2222_6113/msg/file/2026-12/`。

| 编号 | 已读取资料 | 用途与定位 |
|---|---|---|
| S1 | `ColorSense_四人开发分工与实施计划_V2.0_均衡修订版.docx` | 唯一职责、任务/阶段、7.2 数据归属、7.3 联调及 8.2 V-A01–V-A11 验收依据 |
| S2 | `ColorSense_社区模块开发功能说明_V3.0.md` | 第 1–12 章业务需求；同目录 (1) 副本 SHA256 相同：0A9747AA120F1DE306B9F113E84B390DF535999AD790FE383692E0111664C8E4 |
| S3 | `ColorSense_社区与AI穿搭系统_四人开发分工与实施计划.docx` | 内容为旧版分工；只补充 7.1–7.5 拼贴需求，不采用其旧职责矩阵 |
| S4 | `docs/ColorSense_D01_公共基础与跨模块依赖只读审查报告.md` | 历史审查；本次重新核实，原文保持不变 |
| S5 | 当前项目代码、SQL、配置及 `docs/fusion-diagnosis-api.md` | 判断实现事实；融合诊断契约不是新创作/发布契约 |
| S6 | 本轮用户粘贴要求及前轮 D 产品决定 | D 服装自由拼贴、不生成全身人物图，支持双画布和方案保存 |

优先级按领域适用：S1 管职责和验收，S2 管业务，S3 只补拼贴，S4/S5 管实现事实，S6 细化 D 实现。冲突登记在第 15 章，不通过覆盖需求消除冲突。未浏览第三方平台规则、未访问云控制台、未运行推理/收费 API，因此不确认平台准入、云端表/桶、GPU 和模型许可。V3.0 引用的模型许可说明属于来源文档陈述，不是本轮独立验证结论。

Git 基线：分支 `feature/full-project-sync-20261202`，HEAD `3e641f4989e4d53a97687b64d474b94ffdc5696b`。开始时已有一份未跟踪 D01 报告，保持不变。此前 lint 通过仅是 D01 历史结果，本次文档工作不重跑业务测试，不宣称当前运行环境验证通过。

## 3. 四人职责与数据归属

| 唯一维护人 | 业务事实源、API、迁移、任务、测试 | 消费边界 |
|---|---|---|
| A | 外部导入、人物选择、SCHP/SAM 候选解析、MGT 验证/条件服务、属性确认、实体衣橱/心愿/灵感、复刻方案 | D 只读衣橱和拥有状态；B 消费授权参考素材；C 只聚合公开/本人允许的信息 |
| B | 普通图文/AI 工作台、每次模式和配置、Prompt/服务适配、生成任务/额度/成本、授权素材、私人草稿、图片、五平台文案/Tag | C/D 消费用户最终选定的版本快照，不管理 B 生成任务 |
| C | CloudBase 统一身份/迁移、画像/隐私、社区/搜索/互动、收藏引用、公开复刻权限、审核/下架/申诉、站内公开和统计 | A/B/D 消费统一身份、归属和公开规则；不另建用户体系 |
| D | 无人物 2D 拼贴、布局/封面/方案、外部账号/渠道任务、辅助分发/条件直发、公共契约/存储访问/环境模板/集成 | 不代写 A/B/C 业务 API、迁移、单测或模型；不承担其他模块全部后端 |

快照可以保存消费时必要的名称/类别/拥有标记，但必须保留来源 ID、来源版本、读取时间；快照不是 A 库存副本。C 的公开快照与 B 草稿、D 拼贴分别独立，修改私人草稿不静默改已公开内容。各模块仅迁移自己表，跨域删除通过明确调用或事件协商，不直接操作对方数据库。

## 4. 当前真实架构与证据

所有项目相对路径均相对于 `D:/codex/colorsense/`。

| 事实 | 代码/配置证据 | 限制 |
|---|---|---|
| Next.js 14.2.24、React 18、App Router | `package.json:21–50`；`src/app/layout.tsx`、`src/app/api/**/route.ts` | 没有改框架计划 |
| CloudBase Web Auth、本地会话持久化 | `src/lib/cloudbase.ts:8–37`；`src/lib/auth-client.ts`；`src/components/AuthProvider.tsx` | 前端身份只用于 UI，服务端需重验 |
| 服务端 Bearer 校验 | `src/lib/auth-server.ts:27–111` | 调网关 user/me + introspect；无统一角色/资源规则；邮箱验证 fallback 语义待 C 核实 |
| PostgREST 服务端访问 | `src/lib/server/pg.ts:8–115`、`byUser()` | CloudBase /v1/rdb/rest，并非 Supabase SDK；service role 不隔离用户 |
| 数据表脚本 | `db/schema.sql:12–163`、`db/colorsense_init.sql` | diagnoses/users/outfit_records/community_posts/likes/comments；RLS 放行 service_role，不能替代 API 归属检查 |
| 衣橱访问层/编辑/分割已存在 | `src/lib/server/wardrobe.ts`；`src/app/api/wardrobe/route.ts`、`[id]/route.ts`、`segment/route.ts` | cs_wardrobe_items 未在仓库 SQL 定义，云端是否存在待 A；不等于衣橱全功能未实现 |
| 当前分类只有六种 | `src/lib/wardrobe-types.ts:16` | top/bottom/outerwear/shoes/bag/accessories，没有 dress；需对齐连衣裙，不擅自改代码 |
| 上传落盘公开路径 | `src/app/api/wardrobe/upload/route.ts:20–59` | 登录上传但静态读取无资源鉴权；8 MB、UUID 文件名，不是私有对象存储 |
| 图片临时存储/生成引用 | `src/lib/client/uploaded-image.ts:1–31`；`src/components/StyleImageCard.tsx`；`src/app/api/generate-style-image/route.ts` | localStorage/sessionStorage、data URL/供应商返回 URL；没有统一持久资源 ID |
| 现有穿搭是推荐历史 | `src/lib/outfit-types.ts:23–65`；`src/lib/server/outfit-records.ts` | 不是 D 的元素/画布方案；六槽位也无 dress |
| 基本社区创建/列表 | `src/app/api/community/posts/route.ts:22–79`；`src/lib/server/community.ts:74–126` | 无图片/来源/审核状态结构；登录用户列表直接读取，不能当作审核链路 |
| 两份 FastAPI 服务代码 | `inference_service/main.py`；`colorsense-api/main.py` | 前者有 /segment、/color-to-season，后者无这些路由；实际部署入口待确认 |
| 现有服务调用 | `src/app/api/wardrobe/segment/route.ts:39–76`；`src/lib/server/wardrobe.ts:80–101` | 60 秒分割、8 秒颜色；FastAPI 未见服务认证；CORS 不是认证 |
| 部署/日志 | `inference_service/Procfile`、`colorsense-api/Dockerfile`；`.env.example`、`src/lib/vision-diagnostics.ts` | 有部署片段/脱敏诊断日志，没发现全组备份恢复和集成环境基线 |
| 文档与代码冲突 | `README.md:8–17`、`LOCAL_SETUP_GUIDE.md`、`DEPLOYMENT_FREE.md` | 仍讲 Firebase；本次不改旧文档 |
| 鉴权并非所有 API 都具备 | `src/app/api/generate-style/route.ts:7` 未调用 verifyAuth | 付费建议入口需责任人评估；不能笼统宣称所有 API 已受保护 |

`.env.local` 存在且 `git ls-files .env.local` 无输出，当前未跟踪；未读取或输出其值。这不构成对全部历史提交和全部文件的秘密扫描结论。

## 5. 接口总览及状态口径

E = 代码已存在但未证明部署/端到端验收；K = 建议契约，待提供方及消费方确认。规范化 K 路径统一以 `/api/v1` 为候选版本，现有 `/api/*` 不强制搬迁。不得让客户端在未适配前按 K 包络解析 E 响应。


| 编号 | 接口族 | 唯一维护人 | 消费方 | 阶段 | 状态 |
|---|---|---|---|---|---|
| E01 | verifyAuth/requireAuth函数 | C | A/B/D | P0 | 代码存在 |
| E02 | GET /api/wardrobe | A | D/B | P0 | 代码存在 |
| E03 | POST /api/wardrobe/upload | A业务路由 | A页面/D参考 | P0 | 代码存在 |
| E04 | GET/POST /api/community/posts | C | C/B/D | P0 | 代码存在 |
| K01 | 统一身份与动作权限 | C | A/B/D | P0 | 建议待确认 |
| K02 | 公共资源注册/生命周期 | D | 全组 | P0 | 建议待确认 |
| K03 | 私有资源访问解析 | D | 全组 | P0 | 建议待确认 |
| K04 | 衣橱资产列表 | A | D/B | P0 | 建议待确认 |
| K05 | 授权原图/裁剪/Mask/透明素材 | A | B/D | P0 | 建议待确认 |
| K06 | 公开结构化作品/复刻许可 | C | A/B | P0权限/P1增强 | 建议待确认 |
| K07 | 私人收藏引用 | C | A | P0基础/P1灵感 | 建议待确认 |
| K08 | 私人复刻方案 | A | B/D/C | P1 | 建议待确认 |
| K09 | 已保存拼贴方案 | D | B/C/A | P0 | 建议待确认 |
| K10 | B确认的创作发布快照 | B | C/D | P0 | 建议待确认 |
| K11 | 站内投稿 | C | B/D | P0 | 建议待确认 |
| K12 | 站内结果/作者管理 | C | B/D/A | P0 | 建议待确认 |
| K13 | 外部分发预览/发布包/任务 | D | B/C/D | P0辅助/P1直发 | 建议待确认 |
| K14 | 渠道查询/核验/重试 | D | B/C/D | P0状态/P1官方 | 建议待确认 |
| K15 | 外部渠道运营数据 | D | C | P0状态/P2统计 | 建议待确认 |
| K16 | 创作画像及隐私 | C | B/A/D | P0/P2多画像 | 建议待确认 |
| K17 | B创作任务/恢复入口 | B | B页面/C个人中心/D集成 | P0/P1增强 | 建议待确认 |
| K18 | 外部账号授权/能力 | D | C个人中心/D | P1 | 建议待确认 |
| K19 | A导入任务/确认 | A | A页面/C入口/D集成 | P0/P1条件MGT | 建议待确认 |
| K20 | A个人中心摘要 | A | C | P0/P1灵感 | 建议待确认 |
| K21 | B个人中心摘要 | B | C | P0 | 建议待确认 |
| K22 | D个人中心摘要 | D | C | P0/P1账号 | 建议待确认 |

提供方唯一维护接口实现，职责按 V2.0 归属，不推断历史作者。公共资源访问由 D 维护基础适配，各域保留资源元数据和授权事实；C 维护身份与公开策略。

## 6. 统一身份与权限契约（建议，待 C 确认）

user_id 的唯一来源为 CloudBase 网关校验后的 uid。建议 DTO 用 ownerUserId/userId，数据库沿用 user_id，社区历史 uid 由 C 映射，不强制改表名。客户端提交 userId/ownerUserId/roles 不构成授权依据。

调用顺序：token验证 → 当前身份 → 各业务域归属/用途查询 → C公开/复刻/运营规则 → D访问解析。C维护统一策略，各域提供归属检查，不要求D复制所有业务表。单进程可用函数适配，不强制HTTP自调用；独立服务需服务认证和可验证用户上下文，不能信任裸userId头，CORS不是认证。

当前社区GET也要求登录，游客沿用现状；是否扩大公开浏览由C确认。游客不能写入/生成/读私图。运营审核角色仅服务端授予，不能从注册参数获取。读图、AI参考、公开展示、复刻、外部发布为不同权限；公开封面不解锁私人原图。

## 7. 公共资源与存储访问契约（建议，待 D/C/各域确认）

先统一资源引用，不选新存储供应商。CloudBase云端桶、区域、签名/代理能力需后续授权核查，不能认定必须购买某服务。候选访问方式为短时URL或鉴权代理。storageLocator/storageKey仅服务端保存，不能进入公开DTO，永久公开URL不能充当私图方案。

上传流程：业务域接收上传/申请直传 → 公共适配验证回执/所有者 → 注册资源 → 返回resourceId → 消费时按purpose解析。回执/直传签发接口需依据真实CloudBase能力另行冻结，K02并非已可用上传服务。

资源维护域删除/撤销时先置deleted/revoked、阻止新授权；排队任务启动前重验，已开始任务按域规则限制输出。D失效缓存，物理清理/公开衍生物处置依C治理决定。已发短时URL可能在TTL内仍有效，不能承诺瞬时撤销；敏感图可考虑代理，待验证。非敏感tombstone仅用于缺失提示，不无限期保留原图。

原图、裁剪、Mask、透明素材、MGT还原、B生成图、D画布封面分别注册，sourceResourceId保留谱系。生成图不覆盖原始色彩证据。D维护公共规范与适配，各域仍维护自己的资源元数据、业务授权和迁移。

## 8. 业务数据模型及通用 API

以下为**建议传输模型，不是建表 SQL**。无 ? 为必填非空；? 可省略但不允许null；显式 | null为必填可空。数组可空，业务最小数量另述。ID是不透明string，不规定生产前缀。UTC时间采用RFC3339；version整数>=1。所有下列新增字段待唯一维护人确认。

### 8.1 公共及 A 模型

~~~ts
type Domain = "A" | "B" | "C" | "D";
type Category = "top" | "bottom" | "outerwear" | "dress" | "shoes" | "bag" | "accessories";
type Ownership = "owned" | "wishlist" | "virtual" | "unknown";
type TaskState = "queued" | "processing" | "partial_success" | "success" | "failed" | "cancelled" | "unknown";
type ResourceState = "active" | "expired" | "revoked" | "deleted";
type Purpose = "canvas" | "ai_reference" | "community_publish" | "external_publish";
interface Source { type: "upload" | "community" | "external"; sourcePostId: string | null; rightsBasis: string; rightsVersion: number }
interface Identity { userId: string; roles: string[]; policyVersion: number }
interface AccessRequest { resourceId: string; action: "read" | "publish" | "remix" | "delete"; purpose: Purpose }
interface AccessDecision { identity: Identity; resourceId: string; action: AccessRequest["action"]; allowed: boolean; reason: string | null }
interface Resource {
 resourceId: string; ownerUserId: string; domain: Domain;
 kind: "original" | "crop" | "mask" | "garment_cutout" | "mgt_result" | "generated_image" | "canvas_cover" | "canvas_artwork" | "publish_package";
 origin: "original" | "original_crop" | "ai_generated" | "canvas_composite";
 mimeType: string; status: ResourceState; visibility: "private" | "authorized" | "public";
 sourceResourceId: string | null; version: number; width: number; height: number; createdAt: string;
}
interface ResourceRegister { domain: Domain; kind: Resource["kind"]; origin: Resource["origin"]; mimeType: string; uploadReceipt: string; sourceResourceId: string | null }
interface ResolveRequest { resourceId: string; purpose: Purpose }
interface ResourceAccess { resourceId: string; url: string; expiresAt: string; accessMode: "temporary_url" | "authenticated_proxy" }
interface WardrobeAsset {
 itemId: string; ownerUserId: string; name: string; category: Category; ownership: Ownership;
 status: ResourceState; processingStatus: TaskState;
 originalResourceId: string | null; cropResourceId: string | null; maskResourceId: string | null;
 cutoutResourceId: string | null; generatedResourceId: string | null; source: Source;
 version: number; createdAt: string; updatedAt: string;
}
interface ReferenceRequest { itemIds: string[]; purpose: "ai_reference" | "canvas" }
interface ReferenceBundle { items: WardrobeAsset[]; permittedResourceIds: string[]; rightsVersion: number }
interface Page<T> { items: T[]; nextCursor: string | null }
interface RemixRequest { postId: string; purpose: "import" | "replicate" }
interface PublicItem { publicItemId: string; name: string; category: Category; mediaResourceId: string | null }
interface RemixGrant {
 postId: string; postVersion: number; canRemix: boolean; rightsVersion: number; expiresAt: string;
 publicItems: PublicItem[]; mediaResourceIds: string[];
}
interface CollectionRef { collectionId: string; postId: string; postVersion: number; scene: string | null; style: string | null; availability: "active" | "unavailable"; createdAt: string }
interface Replica {
 replicaId: string; ownerUserId: string; sourcePostId: string | null; rightsVersion: number;
 mode: "original" | "season_adapted"; originalColorLocked: boolean;
 matchedItemIds: string[]; missingCategories: Category[]; version: number; status: ResourceState;
}
~~~

已有映射：A的itemId来自id，name/category已有；ownerUserId来自服务端user_id而非现有GET DTO。旧imageUrl不自动成为resourceId。拥有/有效性/来源/多素材/版本均需A确认；旧值不得默认owned。dress由需求要求但当前枚举缺失，其迁移归A。公开publicItems使用独立PublicItem投影，只含C公开条目ID/类别/名称/公开素材引用，不返回A私人itemId、原图、用户库存或授权凭证。A解析复刻后自行创建本域私有单品ID，不能把publicItemId冒充本人的衣橱ID。

### 8.2 D 拼贴与 B 创作快照

~~~ts
interface SourceRef { type: "composition" | "draft" | "replica" | "manual"; id: string; version: number }
interface Canvas { width: number; height: number; background: string }
interface CanvasElement {
 elementId: string; itemId: string; itemVersion: number; slot: Category; resourceId: string | null;
 ownershipSnapshot: Ownership; x: number; y: number; width: number; height: number; scale: number;
 rotation: number; zIndex: number; locked: boolean; visible: boolean; assetStatus: ResourceState;
}
interface CompositionWrite { name: string; canvas: Canvas; canvasVersion: number; elements: CanvasElement[]; coverResourceId: string | null }
interface Composition extends CompositionWrite {
 compositionId: string; ownerUserId: string; version: number; status: ResourceState;
 missingItemIds: string[]; createdAt: string; updatedAt: string;
}
interface CompositionPatch { name?: string; canvas?: Canvas; canvasVersion?: number; elements?: CanvasElement[]; coverResourceId?: string | null }
interface PlatformCopy {
 title: string; body: string; tags: string[]; copyVersion: number; confirmed: boolean;
 tagSource: "ai_recommended" | "verified_source" | "manual"; sourceUrl: string | null; sourceDate: string | null;
}
interface Media { resourceId: string; width: number; height: number; mimeType: string; aiGenerated: boolean }
interface SnapshotRequest { draftId: string; draftVersion: number; imageVersion: number; platforms: string[]; confirmed: boolean }
interface CreationSnapshot {
 snapshotId: string; draftId: string; ownerUserId: string; draftVersion: number; imageVersion: number;
 confirmed: boolean; confirmedAt: string; media: Media[]; coverResourceId: string;
 platformCopies: Record<string,PlatformCopy>; source: SourceRef;
 itemRefs: {itemId: string; itemVersion: number; ownershipSnapshot: Ownership}[];
 aiGenerated: boolean; rightsVersion: number;
}
~~~

D布局：画布逻辑像素、左上角原点，x/y为元素中心，width/height为基础显示框，scale>0，rotation为顺时针角度，zIndex越大越靠前。所有单品引用和拥有状态向A重验，不信任提交快照。无透明素材时使用A允许的裁剪/原图手调，不发AI请求。dress和top/bottom冲突由用户确认替换，不悄悄删除。

双画布分别保存为两份独立Composition并返回各自ID，可同屏比较；是否加对比组关联待D确认，不阻B读取单方案。canvasVersion为格式版本，version为内容修订。封面可暂空，发布前必须生成有效图。背景/贴纸只属D，但未冻结装饰元素模型，不改变其他域职责。

B选择性消费A原始/裁剪素材、D完整预览和布局，是否全部使用待B确认。D不提供人体试穿数据。普通手写与AI草稿都可生成快照。五平台键候选colorsense/xiaohongshu/douyin/weibo/instagram；图文规格动态配置，不固定未核实上限。AI推荐Tag不称实时热榜，verified_source必须有来源和日期。换图递增imageVersion并提示文案复核；旧快照不可变，发布前仍重验权限，不能静默替换进行中的发布版本。

### 8.3 C 公开、D 分发、画像和任务

~~~ts
type PublicationState = "reviewing" | "published" | "rejected" | "withdrawn" | "hidden" | "deleted";
interface PublicationSubmit {
 source: SourceRef; snapshotId: string | null; compositionId: string | null;
 content: {title: string; body: string; tags: string[]} | null;
 confirmed: boolean; requestedVisibility: "public";
}
interface Publication {
 publicationId: string; postId: string | null; status: PublicationState; source: SourceRef;
 version: number; publicUrl: string | null; reviewReason: string | null; updatedAt: string;
}
interface PublicationAction { action: "hide" | "withdraw" }
type ChannelState = "draft" | "pending_auth" | "pending_user_action" | "exported" | "submitting" | "reviewing" | "published" | "failed" | "unknown";
interface Channel {
 channelId: string; platform: string; accountId: string | null;
 capability: "export_only" | "official_share" | "official_publish"; state: ChannelState;
 snapshotId: string; externalPostId: string | null; publicUrl: string | null;
 packageResourceId: string | null; verifiedAt: string | null; updatedAt: string;
}
interface DistributionCreate {
 snapshotId: string | null; compositionId: string | null; sourcePostId: string | null;
 manualCopies: Record<string,PlatformCopy> | null;
 channels: {platform: string; accountId: string | null; confirmed: boolean; action: "export" | "share" | "publish"}[];
}
interface Distribution {
 distributionId: string; ownerUserId: string; snapshotId: string; sourcePostId: string | null;
 channels: Channel[]; version: number; createdAt: string; updatedAt: string;
}
interface ChannelAction { channelId: string; action: "query" | "retry" }
interface ChannelMetric {
 channelId: string; platform: string; accountId: string | null; distributionId: string; sourcePostId: string | null;
 externalPostId: string | null; state: ChannelState; metricName: string; metricValue: number | null;
 availability: "available" | "unavailable"; observedAt: string | null;
 source: "official_api" | "user_verified" | "none";
}
interface CreativeContext {
 ownerUserId: string; profileVersion: number; season: string | null; seasonConfidence: number | null;
 palette: string[]; stylePreferences: string[]; persona: string | null; visualPreferences: string[];
 copyPreferences: string[]; language: string; forbiddenTerms: string[]; preferredPlatforms: string[];
 privacy: {showFace: boolean; keepSkinTone: boolean; allowDiagnosisPhoto: boolean};
}
interface Task {
 taskId: string; ownerUserId: string; status: TaskState; completed: number; total: number;
 resultResourceIds: string[]; errors: {unitId: string; code: string}[]; version: number; updatedAt: string;
}
interface CreationTaskRequest {
 mode: "ai_model" | "real_person" | "flat_lay" | "static_3d"; config: CreationConfig; source: SourceRef;
 referenceResourceIds: string[]; portraitConsentId: string | null;
 description: string; descriptionConfirmed: boolean; costConfirmed: boolean;
 count: number; aspectRatio: string; retryUnitId: string | null;
}
interface TaskAction { action: "cancel" | "retry"; unitId: string | null }
interface AuthorizationRequest { platform: string; returnPath: string }
interface ExternalAccount {
 accountId: string; platform: string; status: "pending_auth" | "active" | "expired" | "revoked";
 expiresAt: string | null; capability: Channel["capability"]; authorizationUrl: string | null;
}
interface ImportRequest {
 resourceId: string; sourcePostId: string | null; selectedPersonId: string;
 categories: Category[]; restoreRequested: boolean;
}
interface ImportConfirm {
 selectedItemIds: string[]; destination: "wishlist" | "inspiration";
 correctedItems: {itemId: string; name: string; category: Category; colorHex: string | null}[];
}
interface ImportTask { task: Task; items: WardrobeAsset[]; saved: boolean }
interface SummaryEntry { id: string; kind: string; label: string; resourceId: string | null; updatedAt: string }
interface WardrobeSummary { ownerUserId: string; ownedCount: number; wishlistCount: number; inspirationCount: number; entries: SummaryEntry[]; nextCursor: string | null }
interface CreationSummary { ownerUserId: string; draftCount: number; creationCount: number; entries: SummaryEntry[]; nextCursor: string | null }
interface DistributionSummary { ownerUserId: string; compositionCount: number; externalAccountCount: number; distributionCount: number; entries: SummaryEntry[]; nextCursor: string | null }
~~~

K11的snapshotId/compositionId恰好一项非null；source.type=draft时id/version对应B草稿版本，composition时对应D方案。B快照路径content=null，取用户选定colorsense文案；D纯拼贴需显式content手写或B生成后用户确认，不能由D生成AI文案。C读取来源/图/清单/色盘/AI标识后保存独立公开快照，不能根据作者季型补造适配季型。

K13从composition发起时manualCopies必须含已确认的各目标平台文案（允许手写），D固定方案/封面/文案形成自己的不可变发布快照；不写B草稿。snapshotId路径manualCopies=null，消费B确认快照。外部发布与站内公开独立，不要求先公开私人创作；sourcePostId为空合法，有值则需验证关联与权限。

K17 count整数1–6、默认建议3，aspectRatio默认建议3:4；本版请求要求显式提交两者。real_person必须有本人明确授权的有效portraitConsentId。未授权不调用真人生成，不自动读取诊断照片。平铺和3D静态按验证分期。K19确认前只是候选，confirm仅保存心愿或灵感，转owned需A单独的用户确认业务，D/B不能改拥有状态。

### 8.4 通用请求/响应与并发

所有K成功包络：success:true、data:本接口响应模型、meta:{requestId:string,apiVersion:"1.0",mock?:boolean}。失败同样带meta，error:{code:string,message:string,retryable:boolean}。生产不得带mock:true；本地fixture必须带mock:true。删除成功data:{id:string,deleted:true}；GET无body。现有E响应保持原样，不强制套新结构。

~~~json
{"success":false,"error":{"code":"RESOURCE_FORBIDDEN","message":"无权使用该资源","retryable":false},"meta":{"requestId":"mock-error-1","apiVersion":"1.0","mock":true}}
~~~

新接口分页query cursor?:string、limit?:integer（默认20、最大100为建议待确认），按(createdAt,id)稳定游标；Page<T>返回items和nextCursor，摘要模型返回entries/nextCursor，空页为[]及null。时间服务端生成，私人请求/响应no-store。

POST/DELETE变更建议带Idempotency-Key，按用户+操作+来源版本+平台/账号作用域持久化；同key同请求重放同结果，同key不同内容409。PATCH带If-Match内容版本，过期409。GET只读可重试；写请求只有幂等已持久化且确认无重复副作用时才重放。保留时长待域确认，不得超时清空幂等记录造成重复扣费/投稿。

轻量API建议10秒超时，异步创建返回202后轮询，现有60秒同步分割仍是旧实现。读操作暂定最多2次指数退避、尊重Retry-After；写操作超时先查询，不以网络失败推断业务失败。401刷新会话一次，403/404/422不盲重试。上述数值均为待提供方确认建议，不改现有配置。


### 8.5 字段来源、B配置/草稿与C公开内容边界

| 模型/字段 | 来源 | 唯一维护人 | 已有与建议区分 |
|---|---|---|---|
| Identity.userId | CloudBase验证后的uid | C | uid已存在，统一DTO/角色/策略版本建议 |
| Resource全部字段 | 上传回执/媒体检测/资源维护域；C许可决定visibility | D公共访问，业务域各管自己的资源记录 | 现仅URL/落盘，resourceId/状态/访问为建议 |
| WardrobeAsset身份/名称/类别 | A衣橱记录 | A | id/name/category已有，归属服务端行已有；拥有/来源/多素材/版本建议 |
| PublicItem/RemixGrant/CollectionRef | C允许公开作品及本人收藏 | C | 现文本帖，结构化引用/复刻许可建议 |
| Replica | A匹配方案，受C公开权利约束 | A | 新复刻业务待A核实/实现 |
| Canvas/CanvasElement/Composition | D画布操作与A单品引用 | D | 新方案/布局/封面未实现，不复用旧AI历史假装完成 |
| CreationConfig/CreationDraft/CreationSnapshot | B工作台确认内容/图文版本 | B | 现有AI建议/图卡基础；新工作台快照/任务字段为建议 |
| Publication/PublicWork | B或D确认快照 + C审核/公开规则 | C | 现有文本帖基础；新公开内容/治理契约建议 |
| Distribution/Channel/ChannelMetric/ExternalAccount | D发布包/官方回执/按授权采集 | D | 当前未实现，不把模拟状态当真实回执 |
| CreativeContext | C私有人设/诊断摘要/隐私选择 | C | 旧问卷已有，新增双画像/偏好投影为建议 |
| Task | A解析或B生成任务 | A/B各自任务 | 各自管理调度/成本，不由D接管 |
| 三类Summary | A/B/D自己的业务计数 | 各提供方；C聚合 | 新聚合契约建议，不开放跨用户私有数据 |

以下补充模型用于防止任务描述掩盖V3要求；仍为B/C待确认建议，不强制其内部数据库拆表。B的配置/草稿写入路径由B本域定义，跨域只消费冻结快照。

~~~ts
interface CreationConfig {
 personDescription: string; bodyDescription: string; scene: string; lighting: string;
 visualStyle: string; composition: string; background: string; props: string[];
 showFace: boolean; keepSkinTone: boolean;
}
interface CreationDraft {
 draftId: string; ownerUserId: string; version: number; imageVersion: number;
 status: "editing" | "confirmed" | "deleted"; config: CreationConfig;
 media: Media[]; coverResourceId: string | null; platformCopies: Record<string,PlatformCopy>;
 titleCandidates: Record<string,string[]>; source: SourceRef; updatedAt: string;
}
interface PublicWork {
 postId: string; publicAuthorId: string; authorNickname: string;
 title: string; body: string; tags: string[]; media: Media[];
 authorSeason: string | null; adaptedSeasons: string[]; palette: string[];
 source: SourceRef; aiGenerated: boolean; publicItems: PublicItem[];
 status: PublicationState; canRemix: boolean; rightsVersion: number;
}
~~~

B任务请求config只携本次选定参数，mode/count/aspectRatio/肖像授权仍为独立字段；用户本次输入优先于长期画像。参数可用空串表示用户未设置，由B确认描述展示后采用默认，不能虚构真人身体/诊断；showFace必须服从授权。图像质量检查、素材管理/模板及按平台标题候选由B本域维护，最终快照只包含选定版本。C PublicWork只返回审核允许公开部分，历史缺失的季型/色盘/清单用null或[]，不能补造。

## 9. 跨模块接口详细定义

每节20项完整要素由本节表格、第8章类型和该节Mock共同定义。新K路径/字段均“建议契约，待提供方确认”。Mock-ID不是真实数据库记录；mock.invalid是不可请求的占位地址，UI应使用本地fixture handler映射受控测试图片。示例假token不能通过真实鉴权；Mock必须使用隔离处理器，生产禁止开启。GET示例{}表示无body/query。多方法接口逐操作采用上文指定的写入模型，不共用任意自由对象。

### 9.1 已存在基础接口

#### E01 CloudBase服务端鉴权

| 要素 | 代码事实 |
|---|---|
| 1 接口编号 | E01 |
| 2 名称 | CloudBase服务端鉴权 |
| 3 提供方/责任域 | C |
| 4 消费方 | A/B/D |
| 5 任务 | C01、D01 |
| 6 阶段 | P0既有基础 |
| 7 目的 | CloudBase服务端鉴权 |
| 8 方法/路径 | 函数 verifyAuth(): Promise<AuthenticatedUser / null>；requireAuth(): Promise<AuthenticatedUser> |
| 9 鉴权 | Bearer验证；E01是验证函数本身 |
| 10 请求参数 | 无body；读取Next headers().Authorization |
| 11 响应 | AuthenticatedUser={uid:string,email:string / null,email_verified:boolean}；失败前者null、后者抛Error('Unauthorized') |
| 12 字段类型/必填 | 以本表和真实类型为准；E02字段id/name/category/colorHex/colorSeason/seasonTag/imageUrl/material/occasions必有，createdAt可选；E04无审核字段 |
| 13 数据维护权 | C；不推断历史作者 |
| 14 资源权限 | E02/E03静态路径公开；E04文本；不具备K私有访问保证 |
| 15 错误码 | E01 null/Unauthorized；E02 401 UNAUTHORIZED、DB异常无统一包装；E03 400 INVALID_FORM_DATA/MISSING_FILE/UNSUPPORTED_IMAGE_TYPE/IMAGE_TOO_LARGE，500 UPLOAD_FAILED；E04 400 INVALID_JSON/CONTENT_REQUIRED，500 LOAD_FAILED/CREATE_FAILED |
| 16 幂等/重试 | 无统一幂等/超时；GET可安全重试，POST不自动重放 |
| 17 Mock | 下方保持旧返回格式；明确测试数据，非真实调用 |
| 18 验收测试 | 缺token/失效/伪造均拒绝；不信客户端uid；本轮未执行业务测试 |
| 19 当前状态 | 代码存在，部署/联调未确认。依据：src/lib/auth-server.ts:12–119 |
| 20 待确认 | C确认introspect会话有效性、邮箱默认true语义、角色和资源帮助函数 |

请求Mock：

~~~json
{
  "headers": {
    "Authorization": "Bearer mock-invalid-token"
  }
}
~~~

响应Mock：

~~~json
{
  "uid": "mock-user-1",
  "email": null,
  "email_verified": true
}
~~~

#### E02 衣橱列表

| 要素 | 代码事实 |
|---|---|
| 1 接口编号 | E02 |
| 2 名称 | 衣橱列表 |
| 3 提供方/责任域 | A |
| 4 消费方 | D/B |
| 5 任务 | A05、A06、D02 |
| 6 阶段 | P0既有基础 |
| 7 目的 | 衣橱列表 |
| 8 方法/路径 | GET /api/wardrobe |
| 9 鉴权 | Bearer验证；E01是验证函数本身 |
| 10 请求参数 | 无body/query；以验证后user.uid过滤 |
| 11 响应 | {success:true,items:WardrobeItem[]}，字段见src/lib/wardrobe-types.ts:135–149 |
| 12 字段类型/必填 | 以本表和真实类型为准；E02字段id/name/category/colorHex/colorSeason/seasonTag/imageUrl/material/occasions必有，createdAt可选；E04无审核字段 |
| 13 数据维护权 | A；不推断历史作者 |
| 14 资源权限 | E02/E03静态路径公开；E04文本；不具备K私有访问保证 |
| 15 错误码 | E01 null/Unauthorized；E02 401 UNAUTHORIZED、DB异常无统一包装；E03 400 INVALID_FORM_DATA/MISSING_FILE/UNSUPPORTED_IMAGE_TYPE/IMAGE_TOO_LARGE，500 UPLOAD_FAILED；E04 400 INVALID_JSON/CONTENT_REQUIRED，500 LOAD_FAILED/CREATE_FAILED |
| 16 幂等/重试 | 无统一幂等/超时；GET可安全重试，POST不自动重放 |
| 17 Mock | 下方保持旧返回格式；明确测试数据，非真实调用 |
| 18 验收测试 | 401和跨用户隔离、数据库失败；URL不是私有资源证明；本轮未执行业务测试 |
| 19 当前状态 | 代码存在，部署/联调未确认。依据：src/app/api/wardrobe/route.ts:27–35；src/lib/server/wardrobe.ts:107–113 |
| 20 待确认 | A确认真实表、分页、dress、拥有/有效状态，旧GET不含owner字段 |

请求Mock：

~~~json
{}
~~~

响应Mock：

~~~json
{
  "success": true,
  "items": [
    {
      "id": "mock-item-1",
      "name": "测试衬衫",
      "category": "top",
      "colorHex": "#FFFFFF",
      "colorSeason": "",
      "seasonTag": [
        "summer"
      ],
      "imageUrl": "/uploads/wardrobe/mock.png",
      "material": "薄棉麻",
      "occasions": []
    }
  ]
}
~~~

#### E03 衣橱上传

| 要素 | 代码事实 |
|---|---|
| 1 接口编号 | E03 |
| 2 名称 | 衣橱上传 |
| 3 提供方/责任域 | A业务路由 |
| 4 消费方 | A页面/D参考 |
| 5 任务 | A04、A05、D01 |
| 6 阶段 | P0既有基础 |
| 7 目的 | 衣橱上传 |
| 8 方法/路径 | POST /api/wardrobe/upload |
| 9 鉴权 | Bearer验证；E01是验证函数本身 |
| 10 请求参数 | multipart/form-data file:File必填，jpeg/png/webp/gif，0<size<=8MB |
| 11 响应 | {success:true,url:string}；url为公开本地路径 |
| 12 字段类型/必填 | 以本表和真实类型为准；E02字段id/name/category/colorHex/colorSeason/seasonTag/imageUrl/material/occasions必有，createdAt可选；E04无审核字段 |
| 13 数据维护权 | A业务路由；不推断历史作者 |
| 14 资源权限 | E02/E03静态路径公开；E04文本；不具备K私有访问保证 |
| 15 错误码 | E01 null/Unauthorized；E02 401 UNAUTHORIZED、DB异常无统一包装；E03 400 INVALID_FORM_DATA/MISSING_FILE/UNSUPPORTED_IMAGE_TYPE/IMAGE_TOO_LARGE，500 UPLOAD_FAILED；E04 400 INVALID_JSON/CONTENT_REQUIRED，500 LOAD_FAILED/CREATE_FAILED |
| 16 幂等/重试 | 无统一幂等/超时；GET可安全重试，POST不自动重放 |
| 17 Mock | 下方保持旧返回格式；明确测试数据，非真实调用 |
| 18 验收测试 | 登录/MIME/8MB边界/写入失败；访问静态URL没有归属检查；本轮未执行业务测试 |
| 19 当前状态 | 代码存在，部署/联调未确认。依据：src/app/api/wardrobe/upload/route.ts:9–59 |
| 20 待确认 | D/A确认存储/资源注册方案后才能用于私图 |

请求Mock：

~~~json
{
  "multipartField": "file",
  "mimeType": "image/png",
  "fileName": "mock.png"
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "url": "/uploads/wardrobe/mock.png"
}
~~~

#### E04 基本社区列表/创建

| 要素 | 代码事实 |
|---|---|
| 1 接口编号 | E04 |
| 2 名称 | 基本社区列表/创建 |
| 3 提供方/责任域 | C |
| 4 消费方 | C页面；B/D待适配 |
| 5 任务 | C03、C04、D05 |
| 6 阶段 | P0既有基础 |
| 7 目的 | 基本社区列表/创建 |
| 8 方法/路径 | GET/POST /api/community/posts |
| 9 鉴权 | Bearer验证；E01是验证函数本身 |
| 10 请求参数 | GET无body；POST content非空string必填，userName/seasonType/userEmail可选string，tags可选string[]；uid服务端取 |
| 11 响应 | POST {success:true,id:string}；GET {success:true,posts:CommunityPost[]}；模型src/lib/community-types.ts |
| 12 字段类型/必填 | 以本表和真实类型为准；E02字段id/name/category/colorHex/colorSeason/seasonTag/imageUrl/material/occasions必有，createdAt可选；E04无审核字段 |
| 13 数据维护权 | C；不推断历史作者 |
| 14 资源权限 | E02/E03静态路径公开；E04文本；不具备K私有访问保证 |
| 15 错误码 | E01 null/Unauthorized；E02 401 UNAUTHORIZED、DB异常无统一包装；E03 400 INVALID_FORM_DATA/MISSING_FILE/UNSUPPORTED_IMAGE_TYPE/IMAGE_TOO_LARGE，500 UPLOAD_FAILED；E04 400 INVALID_JSON/CONTENT_REQUIRED，500 LOAD_FAILED/CREATE_FAILED |
| 16 幂等/重试 | 无统一幂等/超时；GET可安全重试，POST不自动重放 |
| 17 Mock | 下方保持旧返回格式；明确测试数据，非真实调用 |
| 18 验收测试 | 401、空正文400、DB500、body.uid不可换作者；当前无审核门槛；本轮未执行业务测试 |
| 19 当前状态 | 代码存在，部署/联调未确认。依据：src/app/api/community/posts/route.ts:22–79；src/lib/server/community.ts:74–126 |
| 20 待确认 | C确认多图/来源/审核/权限，当前创建响应不等于新审核链路完成 |

请求Mock：

~~~json
{
  "content": "Mock测试正文",
  "userName": "测试昵称",
  "tags": [
    "搭配"
  ]
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "id": "mock-post-1"
}
~~~

### 9.2 建议接口 K01–K11

#### K01 统一身份与动作权限

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K01 |
| 2 名称 | 统一身份与动作权限 |
| 3 提供方 | C |
| 4 消费方 | A/B/D |
| 5 任务 | C01、C06、D01 |
| 6 阶段 | P0 |
| 7 目的 | 统一身份与动作权限，保持唯一事实源 |
| 8 方法/路径 | POST /api/v1/identity/access |
| 9 鉴权 | 先调用E01验证CloudBase Bearer，再执行C动作规则与所属域归属查询；K01不调用自身 |
| 10 请求参数 | AccessRequest；禁止客户端指定身份/角色 |
| 11 响应 | 成功包络data:AccessDecision；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | C维护本接口及本域业务；引用其他域只读，不直接修改对方表 |
| 14 资源权限 | 按purpose解析K03；不返回凭证/桶key/永久私图URL；公开字段用C白名单 |
| 15 错误码 | 401 UNAUTHORIZED；403 RESOURCE_FORBIDDEN；404 NOT_FOUND；409 VERSION_CONFLICT/IDEMPOTENCY_CONFLICT；422 VALIDATION_ERROR；410 RESOURCE_UNAVAILABLE；外部失败见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE Idempotency-Key；PATCH If-Match；有副作用超时先查询，unknown不重提 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地隔离handler，非真实结果 |
| 18 验收测试 | 过期token、伪造uid、越权资源及普通用户获取审核角色均拒绝；另测过期token、跨账号和资源撤销 |
| 19 当前状态 | 建议契约，待提供方确认；目标路径/字段未实现。旧基础见E，不等于无相近代码。 |
| 20 待确认 | C确认归属解析接入、角色、游客矩阵和policyVersion |

请求Mock：

~~~json
{
  "resourceId": "mock-res-cutout-1",
  "action": "read",
  "purpose": "canvas"
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "identity": {
      "userId": "mock-user-1",
      "roles": [
        "user"
      ],
      "policyVersion": 1
    },
    "resourceId": "mock-res-cutout-1",
    "action": "read",
    "allowed": true,
    "reason": null
  },
  "meta": {
    "requestId": "mock-request-K01",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K02 公共资源注册与生命周期

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K02 |
| 2 名称 | 公共资源注册与生命周期 |
| 3 提供方 | D |
| 4 消费方 | A/B/C/D |
| 5 任务 | D01、A04、B05、C04 |
| 6 阶段 | P0 |
| 7 目的 | 公共资源注册与生命周期，保持唯一事实源 |
| 8 方法/路径 | POST /api/v1/resources；DELETE /api/v1/resources/{resourceId} |
| 9 鉴权 | CloudBase Bearer验证+K01；C维护统一规则，各域校验归属 |
| 10 请求参数 | POST ResourceRegister；DELETE路径resourceId，无body，返回删除确认 |
| 11 响应 | 成功包络data:Resource；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | D维护本接口及本域业务；引用其他域只读，不直接修改对方表 |
| 14 资源权限 | 按purpose解析K03；不返回凭证/桶key/永久私图URL；公开字段用C白名单 |
| 15 错误码 | 401 UNAUTHORIZED；403 RESOURCE_FORBIDDEN；404 NOT_FOUND；409 VERSION_CONFLICT/IDEMPOTENCY_CONFLICT；422 VALIDATION_ERROR；410 RESOURCE_UNAVAILABLE；外部失败见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE Idempotency-Key；PATCH If-Match；有副作用超时先查询，unknown不重提 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地隔离handler，非真实结果 |
| 18 验收测试 | 回执不可伪造、跨域不能修改、删除后无法新授权、原图与生成图不覆盖；另测过期token、跨账号和资源撤销 |
| 19 当前状态 | 建议契约，待提供方确认；目标路径/字段未实现。旧基础见E，不等于无相近代码。 |
| 20 待确认 | D核实CloudBase能力/回执/删除SLA，各域确认资源元数据维护与迁移 |

请求Mock：

~~~json
{
  "domain": "A",
  "kind": "garment_cutout",
  "origin": "original_crop",
  "mimeType": "image/png",
  "uploadReceipt": "mock-receipt-1",
  "sourceResourceId": "mock-res-original-1"
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "resourceId": "mock-res-cutout-1",
    "ownerUserId": "mock-user-1",
    "domain": "A",
    "kind": "garment_cutout",
    "origin": "original_crop",
    "mimeType": "image/png",
    "status": "active",
    "visibility": "private",
    "sourceResourceId": "mock-res-original-1",
    "version": 1,
    "width": 600,
    "height": 800,
    "createdAt": "2026-12-04T08:00:00Z"
  },
  "meta": {
    "requestId": "mock-request-K02",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K03 私有资源访问解析

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K03 |
| 2 名称 | 私有资源访问解析 |
| 3 提供方 | D |
| 4 消费方 | A/B/C/D |
| 5 任务 | D01、C01、A06、B03 |
| 6 阶段 | P0 |
| 7 目的 | 私有资源访问解析，保持唯一事实源 |
| 8 方法/路径 | POST /api/v1/resource-access |
| 9 鉴权 | CloudBase Bearer验证+K01；C维护统一规则，各域校验归属 |
| 10 请求参数 | ResolveRequest；调用K01与所属域资源检查 |
| 11 响应 | 成功包络data:ResourceAccess；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | D维护本接口及本域业务；引用其他域只读，不直接修改对方表 |
| 14 资源权限 | 按purpose解析K03；不返回凭证/桶key/永久私图URL；公开字段用C白名单 |
| 15 错误码 | 401 UNAUTHORIZED；403 RESOURCE_FORBIDDEN；404 NOT_FOUND；409 VERSION_CONFLICT/IDEMPOTENCY_CONFLICT；422 VALIDATION_ERROR；410 RESOURCE_UNAVAILABLE；外部失败见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE Idempotency-Key；PATCH If-Match；有副作用超时先查询，unknown不重提 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地隔离handler，非真实结果 |
| 18 验收测试 | 跨账号拒绝、到期重新解析、撤销阻止新地址、授权用途最小化和日志脱敏；另测过期token、跨账号和资源撤销 |
| 19 当前状态 | 建议契约，待提供方确认；目标路径/字段未实现。旧基础见E，不等于无相近代码。 |
| 20 待确认 | D确认短时URL/代理；C确认规则；A/B验证供应商可达性 |

请求Mock：

~~~json
{
  "resourceId": "mock-res-cutout-1",
  "purpose": "canvas"
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "resourceId": "mock-res-cutout-1",
    "url": "https://mock.invalid/temporary/cutout.png",
    "expiresAt": "2026-12-04T08:05:00Z",
    "accessMode": "temporary_url"
  },
  "meta": {
    "requestId": "mock-request-K03",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K04 衣橱单品资产列表

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K04 |
| 2 名称 | 衣橱单品资产列表 |
| 3 提供方 | A |
| 4 消费方 | D/B |
| 5 任务 | A05、A06、D02、D04、B01 |
| 6 阶段 | P0 |
| 7 目的 | 衣橱单品资产列表，保持唯一事实源 |
| 8 方法/路径 | GET /api/v1/wardrobe/assets |
| 9 鉴权 | CloudBase Bearer验证+K01；C维护统一规则，各域校验归属 |
| 10 请求参数 | query ownership?:Ownership、category?:Category、cursor?:string、limit?:integer；无body |
| 11 响应 | 成功包络data:Page<WardrobeAsset>；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | A维护本接口及本域业务；引用其他域只读，不直接修改对方表 |
| 14 资源权限 | 按purpose解析K03；不返回凭证/桶key/永久私图URL；公开字段用C白名单 |
| 15 错误码 | 401 UNAUTHORIZED；403 RESOURCE_FORBIDDEN；404 NOT_FOUND；409 VERSION_CONFLICT/IDEMPOTENCY_CONFLICT；422 VALIDATION_ERROR；410 RESOURCE_UNAVAILABLE；外部失败见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE Idempotency-Key；PATCH If-Match；有副作用超时先查询，unknown不重提 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地隔离handler，非真实结果 |
| 18 验收测试 | 实体/心愿隔离，dress类别，素材缺失仍保留布局；非透明图手调；跨用户拒绝；另测过期token、跨账号和资源撤销 |
| 19 当前状态 | 建议契约，待提供方确认；目标路径/字段未实现。旧基础见E，不等于无相近代码。 |
| 20 待确认 | A确认真实表/云端DDL、字段映射、dress、拥有/失效/版本；旧值不默认owned |

请求Mock：

~~~json
{}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "items": [
      {
        "itemId": "mock-item-1",
        "ownerUserId": "mock-user-1",
        "name": "测试衬衫",
        "category": "top",
        "ownership": "owned",
        "status": "active",
        "processingStatus": "success",
        "originalResourceId": "mock-res-original-1",
        "cropResourceId": "mock-res-crop-1",
        "maskResourceId": null,
        "cutoutResourceId": "mock-res-cutout-1",
        "generatedResourceId": null,
        "source": {
          "type": "upload",
          "sourcePostId": null,
          "rightsBasis": "user_owned",
          "rightsVersion": 1
        },
        "version": 1,
        "createdAt": "2026-12-04T08:00:00Z",
        "updatedAt": "2026-12-04T08:00:00Z"
      }
    ],
    "nextCursor": null
  },
  "meta": {
    "requestId": "mock-request-K04",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K05 授权原图/裁剪/Mask/透明素材包

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K05 |
| 2 名称 | 授权原图/裁剪/Mask/透明素材包 |
| 3 提供方 | A |
| 4 消费方 | B/D |
| 5 任务 | A04、A06、B03、B05 |
| 6 阶段 | P0 |
| 7 目的 | 授权原图/裁剪/Mask/透明素材包，保持唯一事实源 |
| 8 方法/路径 | POST /api/v1/wardrobe/reference-bundles |
| 9 鉴权 | CloudBase Bearer验证+K01；C维护统一规则，各域校验归属 |
| 10 请求参数 | ReferenceRequest；itemIds至少1；purpose为ai_reference或canvas |
| 11 响应 | 成功包络data:ReferenceBundle；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | A维护本接口及本域业务；引用其他域只读，不直接修改对方表 |
| 14 资源权限 | 按purpose解析K03；不返回凭证/桶key/永久私图URL；公开字段用C白名单 |
| 15 错误码 | 401 UNAUTHORIZED；403 RESOURCE_FORBIDDEN；404 NOT_FOUND；409 VERSION_CONFLICT/IDEMPOTENCY_CONFLICT；422 VALIDATION_ERROR；410 RESOURCE_UNAVAILABLE；外部失败见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE Idempotency-Key；PATCH If-Match；有副作用超时先查询，unknown不重提 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地隔离handler，非真实结果 |
| 18 验收测试 | 原图无权仅裁剪可用；Mask不存在为null；启动AI前重验授权，不把全部引用都视为可下载；另测过期token、跨账号和资源撤销 |
| 19 当前状态 | 建议契约，待提供方确认；目标路径/字段未实现。旧基础见E，不等于无相近代码。 |
| 20 待确认 | A/B确认必需素材及可发供应商的授权用途；D只读允许素材 |

请求Mock：

~~~json
{
  "itemIds": [
    "mock-item-1"
  ],
  "purpose": "ai_reference"
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "items": [
      {
        "itemId": "mock-item-1",
        "ownerUserId": "mock-user-1",
        "name": "测试衬衫",
        "category": "top",
        "ownership": "owned",
        "status": "active",
        "processingStatus": "success",
        "originalResourceId": "mock-res-original-1",
        "cropResourceId": "mock-res-crop-1",
        "maskResourceId": null,
        "cutoutResourceId": "mock-res-cutout-1",
        "generatedResourceId": null,
        "source": {
          "type": "upload",
          "sourcePostId": null,
          "rightsBasis": "user_owned",
          "rightsVersion": 1
        },
        "version": 1,
        "createdAt": "2026-12-04T08:00:00Z",
        "updatedAt": "2026-12-04T08:00:00Z"
      }
    ],
    "permittedResourceIds": [
      "mock-res-crop-1",
      "mock-res-cutout-1"
    ],
    "rightsVersion": 1
  },
  "meta": {
    "requestId": "mock-request-K05",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K06 公开结构化作品与新复刻许可

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K06 |
| 2 名称 | 公开结构化作品与新复刻许可 |
| 3 提供方 | C |
| 4 消费方 | A/B |
| 5 任务 | C04、C06、C08、A02、A08、A09 |
| 6 阶段 | P0权限/P1增强 |
| 7 目的 | 公开结构化作品与新复刻许可，保持唯一事实源 |
| 8 方法/路径 | POST /api/v1/community/remix-permissions |
| 9 鉴权 | CloudBase Bearer验证+K01；C维护统一规则，各域校验归属 |
| 10 请求参数 | RemixRequest；提交及启动解析/复刻前均重验 |
| 11 响应 | 成功包络data:RemixGrant；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | C维护本接口及本域业务；引用其他域只读，不直接修改对方表 |
| 14 资源权限 | 按purpose解析K03；不返回凭证/桶key/永久私图URL；公开字段用C白名单 |
| 15 错误码 | 401 UNAUTHORIZED；403 RESOURCE_FORBIDDEN；404 NOT_FOUND；409 VERSION_CONFLICT/IDEMPOTENCY_CONFLICT；422 VALIDATION_ERROR；410 RESOURCE_UNAVAILABLE；外部失败见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE Idempotency-Key；PATCH If-Match；有副作用超时先查询，unknown不重提 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地隔离handler，非真实结果 |
| 18 验收测试 | 关闭/下架后阻新复刻；队列启动再校验；现有私人结果按C权利规则限制而非A自行判断；另测过期token、跨账号和资源撤销 |
| 19 当前状态 | 建议契约，待提供方确认；目标路径/字段未实现。旧基础见E，不等于无相近代码。 |
| 20 待确认 | C确认撤销竞态、公开白名单和历史方案矩阵；不泄露作者私人库存 |

请求Mock：

~~~json
{
  "postId": "mock-post-1",
  "purpose": "replicate"
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "postId": "mock-post-1",
    "postVersion": 1,
    "canRemix": true,
    "rightsVersion": 1,
    "expiresAt": "2026-12-04T08:05:00Z",
    "publicItems": [
      {
        "publicItemId": "mock-public-item-1",
        "name": "测试公开衬衫",
        "category": "top",
        "mediaResourceId": "mock-res-public-1"
      }
    ],
    "mediaResourceIds": [
      "mock-res-public-1"
    ]
  },
  "meta": {
    "requestId": "mock-request-K06",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K07 私人收藏及灵感引用

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K07 |
| 2 名称 | 私人收藏及灵感引用 |
| 3 提供方 | C |
| 4 消费方 | A |
| 5 任务 | C05、A08 |
| 6 阶段 | P0收藏/P1灵感 |
| 7 目的 | 私人收藏及灵感引用，保持唯一事实源 |
| 8 方法/路径 | GET /api/v1/community/collections |
| 9 鉴权 | CloudBase Bearer验证+K01；C维护统一规则，各域校验归属 |
| 10 请求参数 | query cursor?、limit?，无body，仅本人 |
| 11 响应 | 成功包络data:Page<CollectionRef>；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | C维护本接口及本域业务；引用其他域只读，不直接修改对方表 |
| 14 资源权限 | 按purpose解析K03；不返回凭证/桶key/永久私图URL；公开字段用C白名单 |
| 15 错误码 | 401 UNAUTHORIZED；403 RESOURCE_FORBIDDEN；404 NOT_FOUND；409 VERSION_CONFLICT/IDEMPOTENCY_CONFLICT；422 VALIDATION_ERROR；410 RESOURCE_UNAVAILABLE；外部失败见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE Idempotency-Key；PATCH If-Match；有副作用超时先查询，unknown不重提 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地隔离handler，非真实结果 |
| 18 验收测试 | 本人收藏、下架引用标不可用；新复刻仍查K06，不能把收藏变为实体库存；另测过期token、跨账号和资源撤销 |
| 19 当前状态 | 建议契约，待提供方确认；目标路径/字段未实现。旧基础见E，不等于无相近代码。 |
| 20 待确认 | C/A确认分类和tombstone，收藏不构成永久授权 |

请求Mock：

~~~json
{}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "items": [
      {
        "collectionId": "mock-col-1",
        "postId": "mock-post-1",
        "postVersion": 1,
        "scene": "daily",
        "style": "minimal",
        "availability": "active",
        "createdAt": "2026-12-04T08:00:00Z"
      }
    ],
    "nextCursor": null
  },
  "meta": {
    "requestId": "mock-request-K07",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K08 私人复刻方案读取

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K08 |
| 2 名称 | 私人复刻方案读取 |
| 3 提供方 | A |
| 4 消费方 | B/D/C |
| 5 任务 | A09、B07、C08、D04 |
| 6 阶段 | P1 |
| 7 目的 | 私人复刻方案读取，保持唯一事实源 |
| 8 方法/路径 | GET /api/v1/replicas/{replicaId} |
| 9 鉴权 | CloudBase Bearer验证+K01；C维护统一规则，各域校验归属 |
| 10 请求参数 | path replicaId:string必填；C仅当前用户入口，禁止公开本人库存 |
| 11 响应 | 成功包络data:Replica；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | A维护本接口及本域业务；引用其他域只读，不直接修改对方表 |
| 14 资源权限 | 按purpose解析K03；不返回凭证/桶key/永久私图URL；公开字段用C白名单 |
| 15 错误码 | 401 UNAUTHORIZED；403 RESOURCE_FORBIDDEN；404 NOT_FOUND；409 VERSION_CONFLICT/IDEMPOTENCY_CONFLICT；422 VALIDATION_ERROR；410 RESOURCE_UNAVAILABLE；外部失败见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE Idempotency-Key；PATCH If-Match；有副作用超时先查询，unknown不重提 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地隔离handler，非真实结果 |
| 18 验收测试 | 原款/适配、已有/缺失、原色锁定；B试穿失败保留方案；另测过期token、跨账号和资源撤销 |
| 19 当前状态 | 建议契约，待提供方确认；目标路径/字段未实现。旧基础见E，不等于无相近代码。 |
| 20 待确认 | A确认方案/颜色字段，B确认试穿输入，C确认历史权利限制 |

请求Mock：

~~~json
{}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "replicaId": "mock-replica-1",
    "ownerUserId": "mock-user-1",
    "sourcePostId": "mock-post-1",
    "rightsVersion": 1,
    "mode": "season_adapted",
    "originalColorLocked": true,
    "matchedItemIds": [
      "mock-item-1"
    ],
    "missingCategories": [
      "bottom"
    ],
    "version": 1,
    "status": "active"
  },
  "meta": {
    "requestId": "mock-request-K08",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K09 已保存自由服装拼贴方案

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K09 |
| 2 名称 | 已保存自由服装拼贴方案 |
| 3 提供方 | D |
| 4 消费方 | B/C/A |
| 5 任务 | D02–D04、B01、C04、A09 |
| 6 阶段 | P0 |
| 7 目的 | 已保存自由服装拼贴方案，保持唯一事实源 |
| 8 方法/路径 | POST /api/v1/compositions；GET/PATCH/DELETE /api/v1/compositions/{compositionId} |
| 9 鉴权 | CloudBase Bearer验证+K01；C维护统一规则，各域校验归属 |
| 10 请求参数 | POST CompositionWrite；PATCH CompositionPatch至少1字段及If-Match；GET可选query version:integer>=1固定版本，DELETE只路径；指定旧版本不存在返回409，不静默返回新版本 |
| 11 响应 | 成功包络data:Composition；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | D维护本接口及本域业务；引用其他域只读，不直接修改对方表 |
| 14 资源权限 | 按purpose解析K03；不返回凭证/桶key/永久私图URL；公开字段用C白名单 |
| 15 错误码 | 401 UNAUTHORIZED；403 RESOURCE_FORBIDDEN；404 NOT_FOUND；409 VERSION_CONFLICT/IDEMPOTENCY_CONFLICT；422 VALIDATION_ERROR；410 RESOURCE_UNAVAILABLE；外部失败见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE Idempotency-Key；PATCH If-Match；有副作用超时先查询，unknown不重提 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地隔离handler，非真实结果 |
| 18 验收测试 | 上装+下装同画布、滑动不丢其他槽位、双画布独立恢复、拖缩调层/锁定/撤销重做/缺失提示；无AI请求；另测过期token、跨账号和资源撤销 |
| 19 当前状态 | 建议契约，待提供方确认；目标路径/字段未实现。旧基础见E，不等于无相近代码。 |
| 20 待确认 | D/B确认三类参考输入；D确认dress替换规则和双画布细节，不含人体照片 |

请求Mock：

~~~json
{
  "name": "测试搭配",
  "canvas": {
    "width": 1080,
    "height": 1350,
    "background": "#F6F4EF"
  },
  "canvasVersion": 1,
  "elements": [
    {
      "elementId": "mock-el-1",
      "itemId": "mock-item-1",
      "itemVersion": 1,
      "slot": "top",
      "resourceId": "mock-res-cutout-1",
      "ownershipSnapshot": "owned",
      "x": 120,
      "y": 80,
      "width": 400,
      "height": 520,
      "scale": 1,
      "rotation": 0,
      "zIndex": 1,
      "locked": false,
      "visible": true,
      "assetStatus": "active"
    }
  ],
  "coverResourceId": "mock-res-cover-1"
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "compositionId": "mock-cmp-1",
    "ownerUserId": "mock-user-1",
    "name": "测试搭配",
    "version": 1,
    "canvasVersion": 1,
    "canvas": {
      "width": 1080,
      "height": 1350,
      "background": "#F6F4EF"
    },
    "elements": [
      {
        "elementId": "mock-el-1",
        "itemId": "mock-item-1",
        "itemVersion": 1,
        "slot": "top",
        "resourceId": "mock-res-cutout-1",
        "ownershipSnapshot": "owned",
        "x": 120,
        "y": 80,
        "width": 400,
        "height": 520,
        "scale": 1,
        "rotation": 0,
        "zIndex": 1,
        "locked": false,
        "visible": true,
        "assetStatus": "active"
      }
    ],
    "coverResourceId": "mock-res-cover-1",
    "status": "active",
    "missingItemIds": [],
    "createdAt": "2026-12-04T08:00:00Z",
    "updatedAt": "2026-12-04T08:00:00Z"
  },
  "meta": {
    "requestId": "mock-request-K09",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K10 B确认的创作发布快照

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K10 |
| 2 名称 | B确认的创作发布快照 |
| 3 提供方 | B |
| 4 消费方 | C/D |
| 5 任务 | B01、B05、B06、C04、D05 |
| 6 阶段 | P0 |
| 7 目的 | B确认的创作发布快照，保持唯一事实源 |
| 8 方法/路径 | POST /api/v1/creation-snapshots；GET /api/v1/creation-snapshots/{snapshotId} |
| 9 鉴权 | CloudBase Bearer验证+K01；C维护统一规则，各域校验归属 |
| 10 请求参数 | POST SnapshotRequest；GET path snapshotId；必须已确认、版本匹配 |
| 11 响应 | 成功包络data:CreationSnapshot；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | B维护本接口及本域业务；引用其他域只读，不直接修改对方表 |
| 14 资源权限 | 按purpose解析K03；不返回凭证/桶key/永久私图URL；公开字段用C白名单 |
| 15 错误码 | 401 UNAUTHORIZED；403 RESOURCE_FORBIDDEN；404 NOT_FOUND；409 VERSION_CONFLICT/IDEMPOTENCY_CONFLICT；422 VALIDATION_ERROR；410 RESOURCE_UNAVAILABLE；外部失败见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE Idempotency-Key；PATCH If-Match；有副作用超时先查询，unknown不重提 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地隔离handler，非真实结果 |
| 18 验收测试 | 手写/AI草稿均可；仅选定图片；换图提示复核/确认失效；五平台独立版本；另测过期token、跨账号和资源撤销 |
| 19 当前状态 | 建议契约，待提供方确认；目标路径/字段未实现。旧基础见E，不等于无相近代码。 |
| 20 待确认 | B确认快照有效期、不可变版本、五平台键、手写降级与确认记录 |

请求Mock：

~~~json
{
  "draftId": "mock-draft-1",
  "draftVersion": 1,
  "imageVersion": 1,
  "platforms": [
    "colorsense",
    "xiaohongshu"
  ],
  "confirmed": true
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "snapshotId": "mock-snapshot-1",
    "draftId": "mock-draft-1",
    "ownerUserId": "mock-user-1",
    "draftVersion": 1,
    "imageVersion": 1,
    "confirmed": true,
    "confirmedAt": "2026-12-04T08:00:00Z",
    "media": [
      {
        "resourceId": "mock-res-generated-1",
        "width": 1080,
        "height": 1440,
        "mimeType": "image/png",
        "aiGenerated": true
      }
    ],
    "coverResourceId": "mock-res-generated-1",
    "platformCopies": {
      "colorsense": {
        "title": "测试标题",
        "body": "Mock文案",
        "tags": [
          "蓝白搭配"
        ],
        "copyVersion": 1,
        "confirmed": true,
        "tagSource": "ai_recommended",
        "sourceUrl": null,
        "sourceDate": null
      },
      "xiaohongshu": {
        "title": "测试标题",
        "body": "Mock文案",
        "tags": [
          "蓝白搭配"
        ],
        "copyVersion": 1,
        "confirmed": true,
        "tagSource": "ai_recommended",
        "sourceUrl": null,
        "sourceDate": null
      }
    },
    "source": {
      "type": "composition",
      "id": "mock-cmp-1",
      "version": 1
    },
    "itemRefs": [
      {
        "itemId": "mock-item-1",
        "itemVersion": 1,
        "ownershipSnapshot": "owned"
      }
    ],
    "aiGenerated": true,
    "rightsVersion": 1
  },
  "meta": {
    "requestId": "mock-request-K10",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K11 B/D作品站内审核投稿

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K11 |
| 2 名称 | B/D作品站内审核投稿 |
| 3 提供方 | C |
| 4 消费方 | B/D |
| 5 任务 | C04、C06、B05、D04、D05 |
| 6 阶段 | P0 |
| 7 目的 | B/D作品站内审核投稿，保持唯一事实源 |
| 8 方法/路径 | POST /api/v1/community/publications |
| 9 鉴权 | CloudBase Bearer验证+K01；C维护统一规则，各域校验归属 |
| 10 请求参数 | PublicationSubmit；snapshotId/compositionId二选一，D直投content非null，来源版本一致 |
| 11 响应 | 成功包络data:Publication；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | C维护本接口及本域业务；引用其他域只读，不直接修改对方表 |
| 14 资源权限 | 按purpose解析K03；不返回凭证/桶key/永久私图URL；公开字段用C白名单 |
| 15 错误码 | 401 UNAUTHORIZED；403 RESOURCE_FORBIDDEN；404 NOT_FOUND；409 VERSION_CONFLICT/IDEMPOTENCY_CONFLICT；422 VALIDATION_ERROR；410 RESOURCE_UNAVAILABLE；外部失败见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE Idempotency-Key；PATCH If-Match；有副作用超时先查询，unknown不重提 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地隔离handler，非真实结果 |
| 18 验收测试 | 未确认不公开，私图失权拒绝，重复不建双帖，审核后才published；缺色盘不虚构；另测过期token、跨账号和资源撤销 |
| 19 当前状态 | 建议契约，待提供方确认；目标路径/字段未实现。旧基础见E，不等于无相近代码。 |
| 20 待确认 | C确认来源校验/状态/AI标识，C/D确认纯拼贴手写标题正文输入 |

请求Mock：

~~~json
{
  "source": {
    "type": "draft",
    "id": "mock-draft-1",
    "version": 1
  },
  "snapshotId": "mock-snapshot-1",
  "compositionId": null,
  "content": null,
  "confirmed": true,
  "requestedVisibility": "public"
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "publicationId": "mock-publication-1",
    "postId": null,
    "status": "reviewing",
    "source": {
      "type": "draft",
      "id": "mock-draft-1",
      "version": 1
    },
    "version": 1,
    "publicUrl": null,
    "reviewReason": null,
    "updatedAt": "2026-12-04T08:00:00Z"
  },
  "meta": {
    "requestId": "mock-request-K11",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

### 9.3 建议接口 K12–K22

#### K12 站内结果查询与作者管理

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K12 |
| 2 名称 | 站内结果查询与作者管理 |
| 3 提供方 | C |
| 4 消费方 | B/D/A |
| 5 任务 | C04、C06、C08、B05、D05 |
| 6 阶段 | P0/P1入口增强 |
| 7 目的 | 站内结果查询与作者管理，保持唯一事实源 |
| 8 方法/路径 | GET/PATCH/DELETE /api/v1/community/publications/{publicationId} |
| 9 鉴权 | CloudBase Bearer验证+K01；本人资源或C授权角色；公开权限不代表外部发布权 |
| 10 请求参数 | GET无body；PATCH PublicationAction hide/withdraw；DELETE路径；正文修改以新源版本再审核 |
| 11 响应 | 成功包络data:Publication；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径ID:string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | C维护本接口/本域数据，其他域资源只读，不改对方表 |
| 14 资源权限 | 用途授权+K03解析，不回传OAuth令牌/存储key/私图永久URL |
| 15 错误码 | UNAUTHORIZED、RESOURCE_FORBIDDEN、NOT_FOUND、RESOURCE_UNAVAILABLE、VALIDATION_ERROR、VERSION_CONFLICT、IDEMPOTENCY_CONFLICT、CAPABILITY_UNAVAILABLE、UPSTREAM_TIMEOUT、RESULT_UNKNOWN；HTTP映射见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE带Idempotency-Key；PATCH If-Match；unknown先查询，retry仅安全失败渠道 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地handler，非真实发布/模型证据 |
| 18 验收测试 | 拒绝、撤回、隐藏、删除/下架由C裁定；查询不泄露私人草稿，外部结果不覆写站内状态；另测过期token、跨账号和失权 |
| 19 当前状态 | 建议契约，待提供方确认；此目标路径和完整字段未实现，旧基础不等于新链路完成 |
| 20 待确认 | C确认postId产生时间、原因可见范围、编辑/删除/申诉关联 |

请求Mock：

~~~json
{}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "publicationId": "mock-publication-1",
    "postId": null,
    "status": "reviewing",
    "source": {
      "type": "draft",
      "id": "mock-draft-1",
      "version": 1
    },
    "version": 1,
    "publicUrl": null,
    "reviewReason": null,
    "updatedAt": "2026-12-04T08:00:00Z"
  },
  "meta": {
    "requestId": "mock-request-K12",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K13 外部分发预览与发布包/任务

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K13 |
| 2 名称 | 外部分发预览与发布包/任务 |
| 3 提供方 | D |
| 4 消费方 | B/C/D |
| 5 任务 | D05、D06；D08 |
| 6 阶段 | P0辅助/P1直发 |
| 7 目的 | 外部分发预览与发布包/任务，保持唯一事实源 |
| 8 方法/路径 | POST /api/v1/distributions |
| 9 鉴权 | CloudBase Bearer验证+K01；本人资源或C授权角色；公开权限不代表外部发布权 |
| 10 请求参数 | DistributionCreate；来源二选一；每目标需confirmed；纯拼贴manualCopies非null，B快照路径为null |
| 11 响应 | 成功包络data:Distribution；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径ID:string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | D维护本接口/本域数据，其他域资源只读，不改对方表 |
| 14 资源权限 | 用途授权+K03解析，不回传OAuth令牌/存储key/私图永久URL |
| 15 错误码 | UNAUTHORIZED、RESOURCE_FORBIDDEN、NOT_FOUND、RESOURCE_UNAVAILABLE、VALIDATION_ERROR、VERSION_CONFLICT、IDEMPOTENCY_CONFLICT、CAPABILITY_UNAVAILABLE、UPSTREAM_TIMEOUT、RESULT_UNKNOWN；HTTP映射见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE带Idempotency-Key；PATCH If-Match；unknown先查询，retry仅安全失败渠道 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地handler，非真实发布/模型证据 |
| 18 验收测试 | 逐平台预览规格/文案；exported不算published；无权限可export或官方share；单失败不回滚已成功；另测过期token、跨账号和失权 |
| 19 当前状态 | 建议契约，待提供方确认；此目标路径和完整字段未实现，旧基础不等于新链路完成 |
| 20 待确认 | D确认能力来源、图规、确认摘要；纯拼贴文案手写或消费B，不重复实现B生成 |

请求Mock：

~~~json
{
  "snapshotId": "mock-snapshot-1",
  "compositionId": null,
  "sourcePostId": null,
  "manualCopies": null,
  "channels": [
    {
      "platform": "xiaohongshu",
      "accountId": null,
      "confirmed": true,
      "action": "export"
    }
  ]
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "distributionId": "mock-dist-1",
    "ownerUserId": "mock-user-1",
    "snapshotId": "mock-snapshot-1",
    "sourcePostId": null,
    "channels": [
      {
        "channelId": "mock-channel-1",
        "platform": "xiaohongshu",
        "accountId": null,
        "capability": "export_only",
        "state": "exported",
        "snapshotId": "mock-snapshot-1",
        "externalPostId": null,
        "publicUrl": null,
        "packageResourceId": "mock-res-package-1",
        "verifiedAt": null,
        "updatedAt": "2026-12-04T08:00:00Z"
      }
    ],
    "version": 1,
    "createdAt": "2026-12-04T08:00:00Z",
    "updatedAt": "2026-12-04T08:00:00Z"
  },
  "meta": {
    "requestId": "mock-request-K13",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K14 分渠道查询核验与安全重试

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K14 |
| 2 名称 | 分渠道查询核验与安全重试 |
| 3 提供方 | D |
| 4 消费方 | B/C/D |
| 5 任务 | D06、D08 |
| 6 阶段 | P0状态/P1官方核验 |
| 7 目的 | 分渠道查询核验与安全重试，保持唯一事实源 |
| 8 方法/路径 | GET /api/v1/distributions/{distributionId}；POST /api/v1/distributions/{distributionId}/actions |
| 9 鉴权 | CloudBase Bearer验证+K01；本人资源或C授权角色；公开权限不代表外部发布权 |
| 10 请求参数 | GET无body；POST ChannelAction；query只查询，retry仅确认失败且不存在成功记录 |
| 11 响应 | 成功包络data:Distribution；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径ID:string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | D维护本接口/本域数据，其他域资源只读，不改对方表 |
| 14 资源权限 | 用途授权+K03解析，不回传OAuth令牌/存储key/私图永久URL |
| 15 错误码 | UNAUTHORIZED、RESOURCE_FORBIDDEN、NOT_FOUND、RESOURCE_UNAVAILABLE、VALIDATION_ERROR、VERSION_CONFLICT、IDEMPOTENCY_CONFLICT、CAPABILITY_UNAVAILABLE、UPSTREAM_TIMEOUT、RESULT_UNKNOWN；HTTP映射见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE带Idempotency-Key；PATCH If-Match；unknown先查询，retry仅安全失败渠道 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地handler，非真实发布/模型证据 |
| 18 验收测试 | unknown先查询不重复提交；失败安全重试仅本渠道；成功渠道不重做；外部修改删除不默认同步；另测过期token、跨账号和失权 |
| 19 当前状态 | 建议契约，待提供方确认；此目标路径和完整字段未实现，旧基础不等于新链路完成 |
| 20 待确认 | D逐平台确认查询和幂等能力；无法核实保持unknown提示用户 |

请求Mock：

~~~json
{
  "channelId": "mock-channel-1",
  "action": "query"
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "distributionId": "mock-dist-1",
    "ownerUserId": "mock-user-1",
    "snapshotId": "mock-snapshot-1",
    "sourcePostId": null,
    "channels": [
      {
        "channelId": "mock-channel-1",
        "platform": "xiaohongshu",
        "accountId": null,
        "capability": "export_only",
        "state": "exported",
        "snapshotId": "mock-snapshot-1",
        "externalPostId": null,
        "publicUrl": null,
        "packageResourceId": "mock-res-package-1",
        "verifiedAt": null,
        "updatedAt": "2026-12-04T08:00:00Z"
      }
    ],
    "version": 1,
    "createdAt": "2026-12-04T08:00:00Z",
    "updatedAt": "2026-12-04T08:00:00Z"
  },
  "meta": {
    "requestId": "mock-request-K14",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K15 渠道结果与运营指标供C10

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K15 |
| 2 名称 | 渠道结果与运营指标供C10 |
| 3 提供方 | D |
| 4 消费方 | C |
| 5 任务 | D06、D10、C10 |
| 6 阶段 | P0状态记录/P2统计 |
| 7 目的 | 渠道结果与运营指标供C10，保持唯一事实源 |
| 8 方法/路径 | GET /api/v1/channel-results |
| 9 鉴权 | CloudBase Bearer验证+K01；本人资源或C授权角色；公开权限不代表外部发布权 |
| 10 请求参数 | query sourcePostId?:string、platform?:string、cursor?、limit?；本人/授权运营角色 |
| 11 响应 | 成功包络data:Page<ChannelMetric>；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径ID:string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | D维护本接口/本域数据，其他域资源只读，不改对方表 |
| 14 资源权限 | 用途授权+K03解析，不回传OAuth令牌/存储key/私图永久URL |
| 15 错误码 | UNAUTHORIZED、RESOURCE_FORBIDDEN、NOT_FOUND、RESOURCE_UNAVAILABLE、VALIDATION_ERROR、VERSION_CONFLICT、IDEMPOTENCY_CONFLICT、CAPABILITY_UNAVAILABLE、UPSTREAM_TIMEOUT、RESULT_UNKNOWN；HTTP映射见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE带Idempotency-Key；PATCH If-Match；unknown先查询，retry仅安全失败渠道 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地handler，非真实发布/模型证据 |
| 18 验收测试 | 无权/无指标用null不伪造0；平台/渠道/账号隔离聚合；站内浏览与外部不相加；另测过期token、跨账号和失权 |
| 19 当前状态 | 建议契约，待提供方确认；此目标路径和完整字段未实现，旧基础不等于新链路完成 |
| 20 待确认 | D/C确认统计授权、来源时间窗口/去重；不承诺平台可返回全部指标 |

请求Mock：

~~~json
{}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "items": [
      {
        "channelId": "mock-channel-1",
        "platform": "xiaohongshu",
        "distributionId": "mock-dist-1",
        "sourcePostId": null,
        "externalPostId": null,
        "state": "exported",
        "metricName": "views",
        "metricValue": null,
        "availability": "unavailable",
        "observedAt": null,
        "source": "none",
        "accountId": null
      }
    ],
    "nextCursor": null
  },
  "meta": {
    "requestId": "mock-request-K15",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K16 创作画像与隐私上下文

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K16 |
| 2 名称 | 创作画像与隐私上下文 |
| 3 提供方 | C |
| 4 消费方 | B/A/D |
| 5 任务 | C02、B02、B03；C10 |
| 6 阶段 | P0；P2多画像 |
| 7 目的 | 创作画像与隐私上下文，保持唯一事实源 |
| 8 方法/路径 | GET /api/v1/profiles/creative-context |
| 9 鉴权 | CloudBase Bearer验证+K01；本人资源或C授权角色；公开权限不代表外部发布权 |
| 10 请求参数 | 无body；仅当前用户；P0单画像 |
| 11 响应 | 成功包络data:CreativeContext；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径ID:string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | C维护本接口/本域数据，其他域资源只读，不改对方表 |
| 14 资源权限 | 用途授权+K03解析，不回传OAuth令牌/存储key/私图永久URL |
| 15 错误码 | UNAUTHORIZED、RESOURCE_FORBIDDEN、NOT_FOUND、RESOURCE_UNAVAILABLE、VALIDATION_ERROR、VERSION_CONFLICT、IDEMPOTENCY_CONFLICT、CAPABILITY_UNAVAILABLE、UPSTREAM_TIMEOUT、RESULT_UNKNOWN；HTTP映射见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE带Idempotency-Key；PATCH If-Match；unknown先查询，retry仅安全失败渠道 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地handler，非真实发布/模型证据 |
| 18 验收测试 | 跳过问卷/未诊断可创作；不确定诊断只作参考；本次输入优先，不返回诊断原图；另测过期token、跨账号和失权 |
| 19 当前状态 | 建议契约，待提供方确认；此目标路径和完整字段未实现，旧基础不等于新链路完成 |
| 20 待确认 | C确认旧问卷/画像映射、隐私白名单、null语义；不强制补人设 |

请求Mock：

~~~json
{}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "ownerUserId": "mock-user-1",
    "profileVersion": 1,
    "season": null,
    "seasonConfidence": null,
    "palette": [],
    "stylePreferences": [],
    "persona": null,
    "visualPreferences": [],
    "copyPreferences": [],
    "language": "zh-CN",
    "forbiddenTerms": [],
    "preferredPlatforms": [],
    "privacy": {
      "showFace": false,
      "keepSkinTone": true,
      "allowDiagnosisPhoto": false
    }
  },
  "meta": {
    "requestId": "mock-request-K16",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K17 B创作任务与恢复入口

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K17 |
| 2 名称 | B创作任务与恢复入口 |
| 3 提供方 | B |
| 4 消费方 | B工作台/C个人中心/D集成 |
| 5 任务 | B02–B05、B07、D06 |
| 6 阶段 | P0；P1增强/可选试穿 |
| 7 目的 | B创作任务与恢复入口，保持唯一事实源 |
| 8 方法/路径 | POST /api/v1/creation-tasks；GET /api/v1/creation-tasks/{taskId}；POST /api/v1/creation-tasks/{taskId}/actions |
| 9 鉴权 | CloudBase Bearer验证+K01；本人资源或C授权角色；公开权限不代表外部发布权 |
| 10 请求参数 | POST CreationTaskRequest；动作TaskAction；C只读本人摘要；D不控制扣费 |
| 11 响应 | 成功包络data:Task；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径ID:string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | B维护本接口/本域数据，其他域资源只读，不改对方表 |
| 14 资源权限 | 用途授权+K03解析，不回传OAuth令牌/存储key/私图永久URL |
| 15 错误码 | UNAUTHORIZED、RESOURCE_FORBIDDEN、NOT_FOUND、RESOURCE_UNAVAILABLE、VALIDATION_ERROR、VERSION_CONFLICT、IDEMPOTENCY_CONFLICT、CAPABILITY_UNAVAILABLE、UPSTREAM_TIMEOUT、RESULT_UNKNOWN；HTTP映射见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE带Idempotency-Key；PATCH If-Match；unknown先查询，retry仅安全失败渠道 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地handler，非真实发布/模型证据 |
| 18 验收测试 | 同账号独立选AI模特/真人，未授权真人拒绝；未开始取消不扣；单张重试/局部成功/离页恢复且保留配置；另测过期token、跨账号和失权 |
| 19 当前状态 | 建议契约，待提供方确认；此目标路径和完整字段未实现，旧基础不等于新链路完成 |
| 20 待确认 | B确认供应商预算/额度/授权、任务取消/扣费与四模式验证，D不替代B调度 |

请求Mock：

~~~json
{
  "mode": "ai_model",
  "source": {
    "type": "composition",
    "id": "mock-cmp-1",
    "version": 1
  },
  "referenceResourceIds": [
    "mock-res-cutout-1"
  ],
  "portraitConsentId": null,
  "description": "Mock用户确认的创作描述",
  "descriptionConfirmed": true,
  "costConfirmed": true,
  "count": 3,
  "aspectRatio": "3:4",
  "retryUnitId": null,
  "config": {
    "personDescription": "虚拟模特",
    "bodyDescription": "",
    "scene": "校园",
    "lighting": "自然光",
    "visualStyle": "简约",
    "composition": "全身场景构图",
    "background": "校园步道",
    "props": [],
    "showFace": false,
    "keepSkinTone": true
  }
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "taskId": "mock-gen-1",
    "ownerUserId": "mock-user-1",
    "status": "partial_success",
    "completed": 1,
    "total": 3,
    "resultResourceIds": [
      "mock-res-generated-1"
    ],
    "errors": [
      {
        "unitId": "mock-image-2",
        "code": "UPSTREAM_TIMEOUT"
      }
    ],
    "version": 1,
    "updatedAt": "2026-12-04T08:00:00Z"
  },
  "meta": {
    "requestId": "mock-request-K17",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K18 官方OAuth与账号能力摘要

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K18 |
| 2 名称 | 官方OAuth与账号能力摘要 |
| 3 提供方 | D |
| 4 消费方 | C个人中心/D |
| 5 任务 | D07、D08、C06 |
| 6 阶段 | P1 |
| 7 目的 | 官方OAuth与账号能力摘要，保持唯一事实源 |
| 8 方法/路径 | POST /api/v1/external-accounts/authorizations；GET/DELETE /api/v1/external-accounts/{accountId} |
| 9 鉴权 | CloudBase Bearer验证+K01；本人资源或C授权角色；公开权限不代表外部发布权 |
| 10 请求参数 | POST AuthorizationRequest；GET/DELETE路径；returnPath仅站内白名单；callback由D适配官方协议 |
| 11 响应 | 成功包络data:ExternalAccount；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径ID:string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | D维护本接口/本域数据，其他域资源只读，不改对方表 |
| 14 资源权限 | 用途授权+K03解析，不回传OAuth令牌/存储key/私图永久URL |
| 15 错误码 | UNAUTHORIZED、RESOURCE_FORBIDDEN、NOT_FOUND、RESOURCE_UNAVAILABLE、VALIDATION_ERROR、VERSION_CONFLICT、IDEMPOTENCY_CONFLICT、CAPABILITY_UNAVAILABLE、UPSTREAM_TIMEOUT、RESULT_UNKNOWN；HTTP映射见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE带Idempotency-Key；PATCH If-Match；unknown先查询，retry仅安全失败渠道 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地handler，非真实发布/模型证据 |
| 18 验收测试 | state/回调伪造拒绝、过期重授权、解绑清凭证；授权不等发布权；无token到前端；另测过期token、跨账号和失权 |
| 19 当前状态 | 建议契约，待提供方确认；此目标路径和完整字段未实现，旧基础不等于新链路完成 |
| 20 待确认 | D核验各平台OAuth/官方准入、服务端凭证保护/PKCE支持，不作为P0前置 |

请求Mock：

~~~json
{
  "platform": "xiaohongshu",
  "returnPath": "/settings"
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "accountId": "mock-account-1",
    "platform": "xiaohongshu",
    "status": "pending_auth",
    "expiresAt": null,
    "capability": "export_only",
    "authorizationUrl": "https://mock.invalid/oauth/authorize"
  },
  "meta": {
    "requestId": "mock-request-K18",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K19 A导入任务及确认入库

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K19 |
| 2 名称 | A导入任务及确认入库 |
| 3 提供方 | A |
| 4 消费方 | A导入页/C入口/D集成 |
| 5 任务 | A02–A06；A07 |
| 6 阶段 | P0裁剪/原型；P1条件MGT |
| 7 目的 | A导入任务及确认入库，保持唯一事实源 |
| 8 方法/路径 | POST /api/v1/import-tasks；GET /api/v1/import-tasks/{taskId}；POST /api/v1/import-tasks/{taskId}/confirm |
| 9 鉴权 | CloudBase Bearer验证+K01；本人资源或C授权角色；公开权限不代表外部发布权 |
| 10 请求参数 | POST ImportRequest；confirm ImportConfirm；GET路径；社区原图须K06 |
| 11 响应 | 成功包络data:ImportTask；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径ID:string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | A维护本接口/本域数据，其他域资源只读，不改对方表 |
| 14 资源权限 | 用途授权+K03解析，不回传OAuth令牌/存储key/私图永久URL |
| 15 错误码 | UNAUTHORIZED、RESOURCE_FORBIDDEN、NOT_FOUND、RESOURCE_UNAVAILABLE、VALIDATION_ERROR、VERSION_CONFLICT、IDEMPOTENCY_CONFLICT、CAPABILITY_UNAVAILABLE、UPSTREAM_TIMEOUT、RESULT_UNKNOWN；HTTP映射见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE带Idempotency-Key；PATCH If-Match；unknown先查询，retry仅安全失败渠道 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地handler，非真实发布/模型证据 |
| 18 验收测试 | 人物选择、人工修正/跳过、裁剪降级；只保存心愿/灵感；MGT三类别实测失败不强生成，不能抠图即owned；另测过期token、跨账号和失权 |
| 19 当前状态 | 建议契约，待提供方确认；此目标路径和完整字段未实现，旧基础不等于新链路完成 |
| 20 待确认 | A确认人物定位/修正字段、模型版本与GPU/许可/质量；本例候选仍未入库，不能作为成功闭环证据 |

请求Mock：

~~~json
{
  "resourceId": "mock-res-original-1",
  "sourcePostId": null,
  "selectedPersonId": "mock-person-1",
  "categories": [
    "top"
  ],
  "restoreRequested": false
}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "task": {
      "taskId": "mock-import-1",
      "ownerUserId": "mock-user-1",
      "status": "success",
      "completed": 1,
      "total": 1,
      "resultResourceIds": [
        "mock-res-cutout-1"
      ],
      "errors": [],
      "version": 1,
      "updatedAt": "2026-12-04T08:00:00Z"
    },
    "items": [
      {
        "itemId": "mock-item-1",
        "ownerUserId": "mock-user-1",
        "name": "测试衬衫",
        "category": "top",
        "ownership": "wishlist",
        "status": "active",
        "processingStatus": "success",
        "originalResourceId": "mock-res-original-1",
        "cropResourceId": "mock-res-crop-1",
        "maskResourceId": null,
        "cutoutResourceId": "mock-res-cutout-1",
        "generatedResourceId": null,
        "source": {
          "type": "upload",
          "sourcePostId": null,
          "rightsBasis": "user_owned",
          "rightsVersion": 1
        },
        "version": 1,
        "createdAt": "2026-12-04T08:00:00Z",
        "updatedAt": "2026-12-04T08:00:00Z"
      }
    ],
    "saved": false
  },
  "meta": {
    "requestId": "mock-request-K19",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K20 A个人中心衣橱/心愿/灵感摘要

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K20 |
| 2 名称 | A个人中心衣橱/心愿/灵感摘要 |
| 3 提供方 | A |
| 4 消费方 | C |
| 5 任务 | A05、A08、C06 |
| 6 阶段 | P0基础/P1灵感 |
| 7 目的 | A个人中心衣橱/心愿/灵感摘要，保持唯一事实源 |
| 8 方法/路径 | GET /api/v1/wardrobe/me/summary |
| 9 鉴权 | CloudBase Bearer验证+K01；本人资源或C授权角色；公开权限不代表外部发布权 |
| 10 请求参数 | query cursor?、limit?；仅本人 |
| 11 响应 | 成功包络data:WardrobeSummary；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径ID:string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | A维护本接口/本域数据，其他域资源只读，不改对方表 |
| 14 资源权限 | 用途授权+K03解析，不回传OAuth令牌/存储key/私图永久URL |
| 15 错误码 | UNAUTHORIZED、RESOURCE_FORBIDDEN、NOT_FOUND、RESOURCE_UNAVAILABLE、VALIDATION_ERROR、VERSION_CONFLICT、IDEMPOTENCY_CONFLICT、CAPABILITY_UNAVAILABLE、UPSTREAM_TIMEOUT、RESULT_UNKNOWN；HTTP映射见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE带Idempotency-Key；PATCH If-Match；unknown先查询，retry仅安全失败渠道 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地handler，非真实发布/模型证据 |
| 18 验收测试 | C仅本人聚合、灵感不算实体、不可用来源显示提示；另测过期token、跨账号和失权 |
| 19 当前状态 | 建议契约，待提供方确认；此目标路径和完整字段未实现，旧基础不等于新链路完成 |
| 20 待确认 | A/C确认计数/分类/分页和入口 |

请求Mock：

~~~json
{}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "ownerUserId": "mock-user-1",
    "ownedCount": 2,
    "wishlistCount": 1,
    "inspirationCount": 1,
    "entries": [
      {
        "id": "mock-item-1",
        "kind": "wardrobe",
        "label": "测试单品",
        "resourceId": "mock-res-cutout-1",
        "updatedAt": "2026-12-04T08:00:00Z"
      }
    ],
    "nextCursor": null
  },
  "meta": {
    "requestId": "mock-request-K20",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K21 B个人中心草稿/创作摘要

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K21 |
| 2 名称 | B个人中心草稿/创作摘要 |
| 3 提供方 | B |
| 4 消费方 | C |
| 5 任务 | B05、C06 |
| 6 阶段 | P0 |
| 7 目的 | B个人中心草稿/创作摘要，保持唯一事实源 |
| 8 方法/路径 | GET /api/v1/creations/me/summary |
| 9 鉴权 | CloudBase Bearer验证+K01；本人资源或C授权角色；公开权限不代表外部发布权 |
| 10 请求参数 | query cursor?、limit?；仅本人，不含人物原图/完整配置 |
| 11 响应 | 成功包络data:CreationSummary；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径ID:string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | B维护本接口/本域数据，其他域资源只读，不改对方表 |
| 14 资源权限 | 用途授权+K03解析，不回传OAuth令牌/存储key/私图永久URL |
| 15 错误码 | UNAUTHORIZED、RESOURCE_FORBIDDEN、NOT_FOUND、RESOURCE_UNAVAILABLE、VALIDATION_ERROR、VERSION_CONFLICT、IDEMPOTENCY_CONFLICT、CAPABILITY_UNAVAILABLE、UPSTREAM_TIMEOUT、RESULT_UNKNOWN；HTTP映射见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE带Idempotency-Key；PATCH If-Match；unknown先查询，retry仅安全失败渠道 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地handler，非真实发布/模型证据 |
| 18 验收测试 | 私有草稿可删、摘要同步；不把草稿视为公开帖子；C不操作B生成任务；另测过期token、跨账号和失权 |
| 19 当前状态 | 建议契约，待提供方确认；此目标路径和完整字段未实现，旧基础不等于新链路完成 |
| 20 待确认 | B/C确认草稿/作品计数、状态和入口 |

请求Mock：

~~~json
{}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "ownerUserId": "mock-user-1",
    "draftCount": 1,
    "creationCount": 1,
    "entries": [
      {
        "id": "mock-draft-1",
        "kind": "draft",
        "label": "测试草稿",
        "resourceId": "mock-res-generated-1",
        "updatedAt": "2026-12-04T08:00:00Z"
      }
    ],
    "nextCursor": null
  },
  "meta": {
    "requestId": "mock-request-K21",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

#### K22 D个人中心方案/分发/账号摘要

| 要素 | 定义 |
|---|---|
| 1 接口编号 | K22 |
| 2 名称 | D个人中心方案/分发/账号摘要 |
| 3 提供方 | D |
| 4 消费方 | C |
| 5 任务 | D04–D07、C06 |
| 6 阶段 | P0方案/分发；P1账号 |
| 7 目的 | D个人中心方案/分发/账号摘要，保持唯一事实源 |
| 8 方法/路径 | GET /api/v1/distribution/me/summary |
| 9 鉴权 | CloudBase Bearer验证+K01；本人资源或C授权角色；公开权限不代表外部发布权 |
| 10 请求参数 | query cursor?、limit?；仅本人，不含OAuth凭证 |
| 11 响应 | 成功包络data:DistributionSummary；失败error见10章；DELETE data:{id:string,deleted:true} |
| 12 类型/必填/null | 严格采用8章同名模型；路径ID:string必填；query标?可省略；只显式null可为空 |
| 13 数据维护权 | D维护本接口/本域数据，其他域资源只读，不改对方表 |
| 14 资源权限 | 用途授权+K03解析，不回传OAuth令牌/存储key/私图永久URL |
| 15 错误码 | UNAUTHORIZED、RESOURCE_FORBIDDEN、NOT_FOUND、RESOURCE_UNAVAILABLE、VALIDATION_ERROR、VERSION_CONFLICT、IDEMPOTENCY_CONFLICT、CAPABILITY_UNAVAILABLE、UPSTREAM_TIMEOUT、RESULT_UNKNOWN；HTTP映射见10章 |
| 16 幂等/重试 | GET安全重试；POST/DELETE带Idempotency-Key；PATCH If-Match；unknown先查询，retry仅安全失败渠道 |
| 17 Mock | 下方JSON，meta.mock=true；仅本地handler，非真实发布/模型证据 |
| 18 验收测试 | C展示方案和渠道真实状态；P0无OAuth仍可用；外部失败不污染站内；另测过期token、跨账号和失权 |
| 19 当前状态 | 建议契约，待提供方确认；此目标路径和完整字段未实现，旧基础不等于新链路完成 |
| 20 待确认 | D/C确认入口/统计/授权到期提示 |

请求Mock：

~~~json
{}
~~~

响应Mock：

~~~json
{
  "success": true,
  "data": {
    "ownerUserId": "mock-user-1",
    "compositionCount": 1,
    "externalAccountCount": 0,
    "distributionCount": 1,
    "entries": [
      {
        "id": "mock-cmp-1",
        "kind": "composition",
        "label": "测试搭配",
        "resourceId": "mock-res-cover-1",
        "updatedAt": "2026-12-04T08:00:00Z"
      }
    ],
    "nextCursor": null
  },
  "meta": {
    "requestId": "mock-request-K22",
    "apiVersion": "1.0",
    "mock": true
  }
}
~~~

## 10. 统一错误码与状态（建议待提供方确认）

### 10.1 HTTP 与业务错误

| HTTP | 业务码 | 行为 |
|---|---|---|
| 200 | 成功读取/同步变更 | data按模型返回，不以HTTP成功推断published |
| 201 | 新资源/方案/快照创建 | 返回稳定ID与版本 |
| 202 | 异步任务/投稿/分发受理 | 返回任务ID；状态仍需查询 |
| 400 | INVALID_JSON / INVALID_FORM_DATA | 请求无法解析；修正后重发 |
| 401 | UNAUTHORIZED | 登录/刷新会话，不伪造userId |
| 403 | RESOURCE_FORBIDDEN / CONSENT_REQUIRED / REMIX_FORBIDDEN | 权限或本人授权不满足；不可重试绕过 |
| 404 | NOT_FOUND | 私有对象不可见可统一404，避免枚举 |
| 409 | VERSION_CONFLICT / IDEMPOTENCY_CONFLICT / RESULT_UNKNOWN | 版本冲突刷新；不同请求同key拒绝；结果不明先查 |
| 410 | RESOURCE_UNAVAILABLE | 删除/失效；历史显示缺失 |
| 422 | VALIDATION_ERROR / CAPABILITY_UNAVAILABLE | 字段语义/模式或平台能力不满足；可降级导出 |
| 429 | RATE_LIMITED / QUOTA_EXCEEDED | 限流/额度归各域，按Retry-After，生成前提示消耗 |
| 502/503/504 | UPSTREAM_ERROR / SERVICE_UNAVAILABLE / UPSTREAM_TIMEOUT | 判断有无副作用；不能据此认定未发布 |

建议错误结构见8.4；现有E保留旧字符串error，通过明确适配迁移，不直接更改公共客户端解析。内部堆栈/数据库details/供应商令牌不返回客户端。错误message是面向用户的描述，不作为状态机依据。

### 10.2 生成/解析任务状态（V2.0 7.3 原词保留）

queued → processing → partial_success/success/failed；queued可cancelled；处理中取消规则由A/B依据供应商费用确认；unknown表示上游结果不明确，应恢复/查询。partial_success保留已完成单品/图片并按unitId重试，不能整批无条件重跑。failed/cancelled不删除搭配或配置。费用分图像生成/服装还原/文本，A/B记账，D仅按脱敏口径汇总。

### 10.3 外部渠道状态（本轮指定词）

| 状态 | 定义与后续 |
|---|---|
| draft | 尚未逐平台确认 |
| pending_auth | 需要官方授权，P0仍可改选导出 |
| pending_user_action | 分享/跳转等需要用户完成，不能当已公开 |
| exported | 发布包已生成/下载，不是发布成功 |
| submitting | 官方已提交、尚待结果 |
| reviewing | 官方审核中，不能当已公开 |
| published | 官方结果已核验公开（或可信人工核验有证据；方式需D确认） |
| failed | 明确未成功，确认安全后可仅本渠道重试 |
| unknown | 超时/回执不明，先查，不能直接重新投稿 |

按distributionId/channelId/platform/accountId独立记录。P0没有官方权限时export/share是成功完成辅助动作，不是published。只有capability=official_publish且权限/用户确认/资源有效时才提交官方API。P1 OAuth有效不代表有发布权。外部编辑/删除不默认同步站内，也不承诺远程删除；站内下架时限制新操作并向用户说明既有外部副本由渠道规则处理。

D01旧报告中awaiting_authorization/awaiting_user_action/under_review只是草案，分别映射为pending_auth/pending_user_action/reviewing。本轮采用用户指定词，旧报告保持不变并列入冲突记录。

## 11. 四条核心流程

### 11.1 外部图片 → 衣橱

1. C验证身份；如来自社区，A先调用K06获取当下公开/复刻许可。
2. A接收有权素材，使用K02/K03资源引用；在K19选择人物、质量检查、服装解析，必要时SAM辅助/人工修正/跳过。
3. MGT原型A03独立验证上装/下装/连衣裙；原人物图+类别输入，不把Mask强制作为必需输入；许可/GPU/质量未过则裁剪降级，不阻断P0。
4. A保留原图可见区域、Mask/透明素材与生成图的不同ID，属性可手填/修正；不确定材质品牌标未知，原图颜色优先。
5. K19 confirm只保存勾选的心愿单或明确灵感，A确认“实际拥有”后才转实体。D不操作此迁移。
6. K04/K05供D/B消费；失权或失效时禁止新处理并提示，不污染真实库存。

### 11.2 衣橱 → 拼贴 → AI 创作

1. D调用K04读A单品及拥有状态，K03取得用途限为canvas的访问；无透明图手动调整。
2. D02横向滑动切换上装/下装/外套/连衣裙/鞋包，保留其他槽位；D03拖动、缩放、旋转（可选）、层级、锁定、重置、撤销重做，不请求AI。
3. D04经K09保存方案版本和封面，双画布独立保存；失权元素留缺失提示，不伪造素材。
4. B从K09选择已保存版本，按需取K05原图/裁剪/透明素材及K16画像；未拥有标记随方案进入创作。
5. B在独立工作台选择AI模特/真人等本次模式，确认描述/本人授权/消耗，K17启动自己的任务；D不生成用户全身图、不做虚拟上身或真人试穿。
6. 失败保留原方案；B预览/裁剪/排序/单张重生后生成文案，再冻结K10。

### 11.3 创作 → 站内发布及外部分发

B普通或AI草稿 → 用户选定图片/封面/五平台文案/Tag并确认 → K10不可变快照。

- 站内：B/D调用K11 → C校验/审核 → K12返回postId/公开状态 → C维护互动和治理。草稿不是帖子，受理不是公开，站内默认选中仍必须确认。
- 外部：D调用K13按各平台能力/规格逐项预览 → 无权导出/复制/官方分享（P0）或有权官方提交（P1） → K14查询独立渠道结果 → K15供C10授权统计。单渠道失败不回滚其他渠道。
- D纯拼贴可手写content/manualCopies走相应接口，不被强制先进行AI生成；用户需要场景上身时由B消费K09处理。
- B草稿修改生成新版本和新确认，不能覆盖已发布快照。C审核失败保留私人草稿；撤回/删除由C执行，不自动删除外部作品。

### 11.4 社区 → 复刻 → 试穿

C结构化公开作品/收藏K06/K07 → A检查当前复刻许可 → A解析槽位、原版/季型方案、锁原色、真实衣橱匹配/缺失提示 → K08私人方案 → 用户可进入D画布或B可选试穿。下架/关闭后停止新复刻，已排队操作重验；已有私人方案按C权利矩阵处理，不默认全删、不默认无限保留。外部作者肖像/文案不能因衣物参考权而复制。

## 12. P0/P1/P2 范围及并行规则

| 阶段 | 原任务范围（V2.0） | 契约交付/边界 |
|---|---|---|
| P0 | A01–A06、B01–B06、C01–C06、D01–D06 | 统一身份/资源访问、导入裁剪心愿、MGT原型验证、AI模特/真人和普通图文、文案/草稿、社区审核发布、2D拼贴保存、发布包和基础集成；不等OAuth/直发 |
| P1 | A07–A09、B07–B08、C07–C09、D07–D09 | 条件MGT服务化、灵感/复刻、可选试穿/增强图、关注通知/推荐治理、官方授权和有权发布、画布增强/完整回归；能力不足明确降级 |
| P2 | A10、B09、C10、D10 | 模型优化、合规热点、模板/多画像、运营统计、更多平台/多账号/定时发布，需实际需求/收益/权限，不称已实现 |

A可直接用K06授权+K02资源Mock开发解析确认/心愿；B用K04/K05/K09/K16 Mock开发创作；C用K10/K09 Mock开发审核发布；D用K01/K04/K10/K12 Mock开发拼贴/分发。Mock handler必须隔离，接口字段与第8/9章一致。冻结最小字段后各域独立推进，不要求等D完成所有公共/画布/运维功能。Mock联调可与真实服务联调并行，但验收最终必须有真实权限/数据证据。

### V3.0 相关需求全覆盖追踪

| V3.0来源 | 保留的功能 | V2任务 | 契约与本域实现 |
|---|---|---|---|
| 1、2.1 | 既有系统保留、统一登录、历史迁移、游客和审核角色 | A01/C01/D01 | E01/K01，第6章；不重训/不改栈 |
| 2.2 | 双画像可跳过、隐私、本次模式独立、无诊断自由创作 | C02/B02/B03/C10 | K16/K17，未诊断null、多画像P2 |
| 3.1 | 推荐/同季型/最新/热门、搜索分页、详情、多图、互动/收藏、个人中心、举报/审核/下架/申诉 | C03–C08/C10/A08 | E04/K06/K07/K11/K12/K15/K20–K22；排序/搜索/互动API由C本域自行维护，不能被本契约删减 |
| 4.1 | 普通/AI入口、衣橱/历史/复刻/空衣橱、可编辑描述、额度确认、草稿 | B01–B06/C04 | K04/K08/K09/K10/K16/K17；普通图文不强制AI |
| 4.2–4.3 | 四模式/肖像授权/1–6张/3:4、素材中心、质量、恢复/单图重生/裁剪排序封面/模板 | B02–B05/B07/B08 | K05/K10/K17，素材/模板/质量业务仍B维护 |
| 5.1–5.3 | 五平台独立文案、候选/重写、换图复核、手填、热点真实性/联网来源 | B06/B09 | K10/PlatformCopy；热点API非P0前置 |
| 6、6.1 | 独立OAuth、逐平台确认、能力校验、降级/渠道状态/未知查询 | D05–D08/D10/C04 | K11–K15/K18，OAuth P1、多账号定时P2 |
| 7.1–7.3 | 上传/公开复刻图、人物选择、SCHP/SAM、MGT三类、人工修正/裁剪、属性确认 | A01–A04/A06/A07/A10 | K02/K03/K05/K06/K19；不指定新模型前置，许可待核 |
| 7.4 | 实体/心愿/灵感、来源、拥有/重复提示、确认转实体 | A04/A05/A08/C05 | K04/K07/K19/K20；重复只提示不自动覆盖 |
| 8 | 原款/适配/锁色、版型视觉相似/衣橱已有缺失、复刻权/历史方案、可选试穿 | A08/A09/B07/C06/C08 | K06/K08/K17，D仅接结果 |
| 9 | 全部10类页面 | 各域任务按V2 | 账号/社区/创作/生图预览/图文编辑/授权分发/导入/单品/灵感/草稿由各域保留，本契约不接管页面 |
| 10 | 恢复、费用、私人可删、AI标识、安全、失败不丢配置 | A04–A07/B03–B06/C01/C04/C06/D01/D06–D08 | 第6/7/10/14章与K17/K19 |
| 11–12 | 阶段、20–30张授权测试图、质量指标、待验证项 | 各工作包 | 第12–15章、联调清单；图文一致性≥90%是人工抽检目标非实测 |
| V1 7章（V2保留） | 槽位滑动、2D手调、保存恢复、失权、创作衔接 | D02–D04/D09/A06/B01/C04 | K04/K09，D调整记录见第15章，不把拼贴变成试穿 |

## 13. V-A01–V-A11 验收映射

验收编号与A成员任务号不同；下表通过条件依据V2.0 8.2原要求保留。测试方法为计划，本轮未执行业务验收。协作成员提供本域证据，主责签端到端结论，不能用Mock替代真实验收。

| 验收编号 | 对应原始需求 | 关联任务 | 涉及接口 | 数据字段 | 主责 | 协作 | 前置依赖 | 测试方法 | 通过条件 |
|---|---|---|---|---|---|---|---|---|---|
| V-A01 | V3 2.1/12 A01 | C01、A01、D01 | E01/K01/K20–K22 | userId、ownerUserId、角色、历史ID | C | A/B/D | 账号迁移/回滚与历史样本 | 新注册/旧账号、跨用户访问、前后对账 | 无身份二选一；历史数据保留；所有登录用户可创作；越权拒绝 |
| V-A02 | V3 4.2/12 A02 | B02/B03、C01/C02 | K16/K17 | mode、portraitConsentId、隐私 | B | C | 本人授权记录/模式能力 | 同一账号先AI模特再真人，未授权真人负例 | 同账号独立选择AI模特/真人；未授权禁止真人生成 |
| V-A03 | V3 4.3/5.1/12 A03 | B04/B05/B06、A06、D04 | K05/K09/K10/K17 | unitId、imageVersion、copyVersion、confirmed | B | A/D | 授权服装/供应商/额度/图像预览 | 部分失败、单张重试、换图复核、断线恢复 | 生成预览、单图重试不重做整批、换图提示文案复核 |
| V-A04 | V3 5/12 A04 | B06/B09、D05 | K10/K13 | platformCopies、tags、tagSource、来源日期 | B | D | 五平台文案独立版本 | 编辑单平台不改其他；联网无结果降级 | 平台文案独立版本可编辑，无可信热点不标实时 |
| V-A05 | V3 6/12 A05 | D05–D08、C04、B05/B06 | K10–K14/K18 | publication.status、channel.state、capability、verifiedAt | D | C/B | C真实公开；直发按平台准入（条件性） | 站内审核公开、无权导出、有权查询、单渠道失败 | 站内真实公开、外部无权可导出、有权才核验、渠道隔离 |
| V-A06 | V3 7.1/7.2/7.4/12 A06 | A02/A04–A06、C01/C06 | K02/K03/K06/K19 | selectedPersonId、selectedItemIds、destination、ownership | A | C | 有权图片/人物/确认UI | 多人/修正/跳过/勾选，检查保存空间 | 选择人物、修正并勾选单品，只入心愿或明确灵感库 |
| V-A07 | V3 7.3/12 A07 | A03/A04/A07、D01/D06 | K02/K03/K05/K19 | category、原图/生成图资源、processingStatus | A | D | 权重/许可核验、授权20–30图、GPU原型 | 上装/下装/连衣裙独立实测，原图对照，失败裁剪 | MGT三类实测、原图对照，失败裁剪，不强制生成 |
| V-A08 | V3 7.4/12 A08 | A05/A06、D02/D04 | K04/K05/K09 | ownership、source、itemId | A | D | 实体/心愿分离及显式确认 | 心愿进虚拟拼贴仍标未拥有；真实推荐排除；确认转入后再测 | 未拥有不参与真实推荐，确认实际拥有才转实体 |
| V-A09 | V3 8/12 A09 | A08/A09、B07、C06/C08 | K06/K08/K17 | mode、锁色、matchedItemIds、missingCategories、aiGenerated | A | B/C | 有效复刻许可、真实衣橱、可选效果图能力 | 原版/季型对照、已有缺失、试穿失败恢复 | 原款/适配、已有/缺失、试穿失败保留方案，AI标识 |
| V-A10 | V3 10/12 A10 | C01/C04/C06、A06、B04/B05、D01/D06/D08 | K01–K03/K10–K14/K17/K19 | owner、幂等key、任务状态、删除/审核 | C | A/B/D | 私有访问/删除/审核/恢复 | 跨账号/删素材/重复投稿/任务未知恢复/举报下架 | 草稿/素材私有可删、任务恢复、重复投稿去重、举报审核 |
| V-A11 | V1 7.5 + V2 8.2 | D02–D04/D09、A06、B01 | K04/K05/K09/K17 | slots、x/y、scale、zIndex、canvasVersion、ownership | D | A/B | 单品/布局/封面/存储接口 | 横滑即时合成，上装下装同时显示，移除/拖缩调层、保存再编辑、未拥有、送B | 横滑即时合成、上装+下装、调整/恢复、未拥有标识、创作衔接 |

V-A11不因移除人台而降低其原通过条件；双画布是本轮D实现要求，另加双份独立保存/恢复证据，不将其强加A/B/C；人台措辞调整进入决策记录。

## 14. 安全、隐私、日志与公共集成

- 真人参考照必须本人明确授权且用途可验证，默认不自动使用诊断照；外部博主人像仅限有权的服饰参考，不转为用户肖像。私有草稿、原图/裁剪/生成图分别授权，可删除。
- OAuth access/refresh token、client secret只D服务端安全保存/轮换/清除。API不返回凭证，前端只接账号状态和能力。授权与发布权限分离，平台规则上线前逐项核实。
- 公共日志建议字段：requestId、domain、operation、durationMs、status、errorCode、taskId/渠道非敏感内部ID；用户关联用脱敏标识。禁止密钥/token、签名URL及query、原图/base64、Prompt、人像/画像、供应商原始响应。当前auth开发日志会记录me对象，C需评估脱敏；本次不改。
- 任务日志/成本：A服装还原、B图像与文本分别记录，D聚合不接管额度。建议成本记录含domain/taskId/costKind/currency/estimated/actual/time，预算/口径待A/B确认。不得把无数据写0造成假统计。
- 环境：沿用NEXT_PUBLIC_CLOUDBASE_ENV_ID/PUBLISHABLE_KEY/REGION和服务端CLOUDBASE_APIKEY；已有推理URL命名待D/A核对，推理私网地址不应为了方便自动暴露前端。新增存储/OAuth/日志变量只列待确认命名与秘密归类，不在本轮写.env。浏览器仅允许公开配置，真实secret不得NEXT_PUBLIC_。
- 本地/集成/生产环境必须隔离身份、资源和配置，Mock仅本地；集成使用授权测试素材及脱敏账号，不读写生产库。D后续提供部署模板、健康检查、结构化监控/告警、备份恢复演练基线，各域提交自己的服务说明和恢复依赖。
- FastAPI服务A/B各自负责；接入规范至少包含版本、服务认证、请求ID、用途授权、输入MIME/体积、超时、统一错误适配与健康探针。服务认证实现依部署能力确认，不把当前无认证路由称已安全。
- 数据迁移：唯一域维护人提交版本脚本、前后字段映射、备份、回滚、权限/历史对账证据；D协调顺序不代写。先扩展兼容再切流，不无审批重命名历史uid。跨域外键不直接耦合表生命周期。
- Git建议每任务独立codex/分支（如团队另定则遵其规则）、PR审查、只提交本域文件；保护未提交修改，禁止秘密/图片原件入库；本次不建分支、不提交。context.md不属于本轮授权写入范围。
- 灾备需确定实际CloudBase备份能力、对象版本/保留、负责人、RPO/RTO与恢复验证，当前均未确认；不能仅凭Procfile称已有发布运维体系。

## 15. 冲突、待确认问题与决策记录

### 15.1 冲突登记

| ID | 来源/冲突事实 | 影响 | 建议处理与状态 | 确认人 |
|---|---|---|---|---|
| X01 | 旧V1由C统管页面、D统管后端；V2改端到端域 | 全组任务/迁移/测试 | 按用户指定V2职责执行；旧分工仅补拼贴，不恢复旧职责。未更改原文 | 全组确认采用版本 |
| X02 | V2 D02及V1 7.3使用人台/轮廓；本轮D明确无人物服装拼贴 | D02–D04/D09、V-A11 | 记录实现调整：聚焦滑动搭配、免全身照、双画布/手调/保存；理由为用户最新产品决定，不降V-A11；不影响B人物模式/试穿 | D，A/B核对输入，验收主责D |
| X03 | 代码六类别无dress；V2 D02/A03及V3要求连衣裙 | A资产、B消费、D槽位 | A确认扩展/旧数据映射，D/B保持明确dress占位契约，不把dress当top | A/B/D |
| X04 | README等写Firebase；代码CloudBase | 启动/部署/新人接入 | 以真实代码陈述实现，旧文档待独立批准更新，不改技术栈 | D/C |
| X05 | 衣橱代码访问cs_wardrobe_items，仓库SQL缺DDL | A05/A06、D02/B01 | A提供云端DDL/迁移证据；不能推断云端表不存在或擅自建表 | A |
| X06 | 当前上传公开本地文件；需求默认私有 | A/B/C/D私人素材 | 先冻资源接口，再核实CloudBase私有访问；公共规范D，各域迁移各自维护 | D/C及A/B |
| X07 | 旧D01草案渠道状态词与本轮词不同 | D06/D08消费者 | 本轮用pending_auth/pending_user_action/reviewing；旧词只做兼容映射，不改历史报告 | D及消费者 |
| X08 | 现有社区直接写文本/返回列表，无新审核流程 | C04/C06、B/D发布 | 不能用E04视为已满足公开审核；K11/K12由C确认实现 | C/B/D |
| X09 | 两个FastAPI目录路由不一致，部署目标不明 | A服务/集成 | A/D确认活跃入口、模型版本和部署URL，不修改已有推理 | A/D |
| X10 | D01报告曾笼统描述无统一素材/文案能力；代码已有抠图/AI推荐/图卡但无新快照 | A/B现状判断 | 区分“基础已有”与“V2新链路未完成”，本轮不把已有能力删去或称零基础 | A/B/D |
| X11 | 通用错误对象与现有apiJson把error转String不兼容 | 所有消费者 | E保持原样；K使用版本化适配，后续批准修改客户端再切换，禁止静默破坏旧API | D及各域 |

### 15.2 按成员的具体确认项

| 编号 | 确认人 | 必须作答的问题 | 冻结影响 |
|---|---|---|---|
| Q-A01 | A | cs_wardrobe_items是否云端存在？DDL/版本/回滚在哪？id与user_id如何映射？ | E02/K04 |
| Q-A02 | A，B/D消费确认 | dress、ownership、有效/处理状态、来源权利版本的最终枚举？旧记录unknown如何提示？ | K04/K05/K09 |
| Q-A03 | A/B | 原图/裁剪/Mask/透明图哪些实际有？哪些可以给供应商，撤销后在途任务如何处理？ | K05/K17 |
| Q-A04 | A/C | 社区下架后候选/已存私人复刻保留范围，排队任务何时重验？ | K06/K08/K19 |
| Q-A05 | A | SCHP/SAM/MGT验证证据、三类/失败回退、许可/GPU预算状态，活跃FastAPI目录？ | K19与V-A07 |
| Q-B01 | B/D | B需A原素材、D完整封面、D布局三类中的哪些？坐标是否仅参考？ | K09 |
| Q-B02 | B | draft/image/copy版本、换图确认失效、快照保留/过期如何定？ | K10/K13 |
| Q-B03 | B | 五平台键、文案手填、普通图文、素材中心/模板/单图重试与额度返回字段？ | K10/K17 |
| Q-B04 | B/C | 真人明确授权凭证、脸部设置、诊断照默认禁止及本次参数优先如何执行？ | K16/K17 |
| Q-C01 | C | uid/user_id统一映射、当前会话/邮箱验证、游客与运营角色、各域归属适配？ | E01/K01 |
| Q-C02 | C/B/D | 投稿/审核/最终postId状态机、拒绝理由、版本编辑/撤回/删除及申诉？ | K11/K12 |
| Q-C03 | C/A | 公开结构化字段/复刻许可/关闭下架竞态/私人历史方案权利矩阵？ | K06/K07/K08 |
| Q-C04 | C/D | 渠道指标/站内统计分离、平台账号去重/时间窗和权限？ | K15 |
| Q-C05 | C及A/B/D | 个人中心摘要和公开主页白名单、分页/缺失和入口协议？ | K20–K22 |
| Q-D01 | D及环境管理员 | CloudBase桶/签名/代理/回执、持久化、删除与备份能力实际有哪些？ | K02/K03 |
| Q-D02 | D/B/C | 纯D拼贴content/manualCopies输入、双画布独立ID/可选组、封面输出规格如何冻结？ | K09/K11/K13 |
| Q-D03 | D | 官方授权/发布/查询权限逐平台核实、unknown恢复、凭证保护/到期机制？ | K13/K14/K18 |
| Q-ALL01 | 全组 | API版本、HTTP包络、幂等保留期、分页/超时数值、环境/日志/迁移/测试证据如何签署？ | 全组 |

### 15.3 决策状态

已获用户明确决定：维持V2职责；D无人物/不生成全身图、支持双画布；不改A/B/C功能；P0发布包不等OAuth。尚待团队签署：本文所有K路径、字段、范围细节和公共数值策略。决策记录必须写日期、提供方/消费方、原因/替代项、影响任务/验收、兼容/迁移计划、证据链接；未回复不可标同意。原验收标准无权在本契约内自行降低。

## 16. 契约版本管理与冻结门槛

1. 本文V1.0是评审稿；仅在提供方及所有实际消费者签署、Mock/schema校验、权限/失败路径对照后逐接口标记“冻结”，不等整组全部完工。
2. 兼容性新增字段可minor，删除/重命名/类型或必填改变、状态语义改变必须major并提供双版本过渡；已冻结快照不得原地修改含义。
3. 修改者更新配套联调清单、Mock、验收关联、字段来源与确认日期。业务迁移由唯一维护人完成；D协调公共版本，不覆盖其他域数据。
4. 接口实现/联调/验收状态分别记录，代码存在不等真实发布，Mock通过不等真实权限。
5. 本次只新增两份Markdown，停止在资料审查和契约编写阶段；后续代码/SQL/配置变更需另行范围、原因、风险说明和用户明确批准。

## 附录：多操作请求示例及数据写入边界

下面补充动作接口的请求Mock。响应采用对应接口第9章模型；DELETE只返回删除确认。写请求携带Authorization与Idempotency-Key，PATCH另带If-Match。示例可直接解析，但必须走本地隔离handler。

~~~json
{
 "mock": true,
 "examples": [
  {"interface":"K09","method":"PATCH","path":"/api/v1/compositions/mock-cmp-1","headers":{"If-Match":"1"},"body":{"name":"Mock重命名搭配"}},
  {"interface":"K12","method":"PATCH","path":"/api/v1/community/publications/mock-publication-1","headers":{"If-Match":"1"},"body":{"action":"withdraw"}},
  {"interface":"K14","method":"POST","path":"/api/v1/distributions/mock-dist-1/actions","body":{"channelId":"mock-channel-1","action":"query"}},
  {"interface":"K17","method":"POST","path":"/api/v1/creation-tasks/mock-gen-1/actions","body":{"action":"retry","unitId":"mock-image-2"}},
  {"interface":"K19","method":"POST","path":"/api/v1/import-tasks/mock-import-1/confirm","body":{"selectedItemIds":["mock-item-1"],"destination":"wishlist","correctedItems":[{"itemId":"mock-item-1","name":"测试衬衫","category":"top","colorHex":"#FFFFFF"}]}}
 ]
}
~~~

原模型没有把A实体衣橱“确认拥有”、C举报/审核、B文案生成等所有本域API强制指定路径；这些功能按V2任务由本域保留。跨模块契约覆盖其消费输出和权限边界，不以省略本域路径为理由删功能或重分工。提供方后续可扩展本域schema，影响跨域字段必须通知消费者。

### 建议数据落地清单（无本轮迁移）

| 域 | 已有证据 | 后续由谁设计/迁移 |
|---|---|---|
| A | 代码cs_wardrobe_items，仓库DDL缺失 | A补本域DDL/回滚/拥有及素材关联；D只评消费契约 |
| B | cs_outfit_records为旧推荐历史，不是新草稿任务库 | B设计草稿/任务/素材/文案/额度表，不能直接让D接管 |
| C | cs_users、community_posts/likes/comments | C设计审核/公开/来源/角色/收藏/隐私/历史迁移 |
| D | 尚无Composition/渠道/外部账号表 | D后续设计方案/布局/封面/发布快照/渠道/凭证表，表名待确认 |
| 公共资源 | 尚无统一资源注册/访问记录 | D定义公共适配与可选资源索引；各域保留业务事实和迁移，C维护公开策略 |

