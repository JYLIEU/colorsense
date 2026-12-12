# ColorSense AI · 墨刀系统原型（与真实系统一致）

## 最新版本（按 1440×1024 画板补足内容）

- 单页可点击版（推荐演示）：https://modao.cc/proto/design/pb2mcpVdPGApIA0zMyzV
- 上册（01–12 页，无死链版）：https://modao.cc/proto/design/pb2mcpVdPE2va1hD2sh
- 下册（13–20 页，无死链版）：https://modao.cc/proto/design/pb2mcpVdPED3sqzaCZ8M
- 上一版（含跨页 href，点击会提示“页面已删除”）：上册 `pb2mcpVdPA2e8UGqZf45`、下册 `pb2mcpVdPANnDI9YyUFd`
- 画布：1440 × 1024（与墨刀导入画板一致）
- 视觉依据：合并 Chuangzuo1、feature/d02-d04-integration 后的 main
- 主色 `#181698`、辅助色 `#578af4`、背景 `#f4f8fe`，白色卡片、圆角 14–18px

## 页面清单

| 编号 | 页面 | 对应真实路由 |
| --- | --- | --- |
| 01 | 首页 | `/` |
| 02 | 登录注册 | `/login` |
| 03 | 照片上传 | `/upload` |
| 04 | 诊断结果（模拟深秋型） | `/result/[id]` |
| 05 | 历史记录 | `/history` |
| 06 | 数字衣橱 | `/wardrobe` |
| 07 | 穿搭灵感 | `/outfit` |
| 08 | 搭配工作室 | `/studio` |
| 09 | 创作工作台 · 普通图文 | `/create` |
| 10 | 新手引导（遮罩挖孔第 3 步） | `/create`（首次进入） |
| 11 | 创作工作台 · AI 形象图卡 | `/create`（AI 模式） |
| 12 | 美学社区 | `/community` |
| 13 | 帖子详情（模拟） | `/community/posts/[id]` |
| 14 | 图文发布 | `/community/publish` |
| 15 | 个人中心 | `/me` |
| 16 | 双画像与创作人设 | `/me/persona` |
| 17 | 账户设置 | `/settings` |
| 18 | 后台登录 | `/admin/login` |
| 19 | 管理后台 · 工作台概览 | `/admin` |
| 20 | 独立审核工作台 | `/moderation` |

## 说明

1. 旧版页面内容只写到约 450–700px，而墨刀画板固定 1440×1024，因此看起来“只有上半截”。本版统一改为 1024 高并补足各页模块（首页增加开始方式、诊断结果增加场景穿搭、社区增加话题、后台增加趋势等）。
2. 墨刀单次导入在当前会话有输出长度限制，20 页拆为上、下两册；在编辑器中重命名为「ColorSense 上册 / 下册」即可。
3. 早前的 20 页旧版与测试项目（`pb2mcpVdOoJaAy4ILDPE`、`pb2mcpVdP8A7cck5dgE8`、`pb2mcpVdP9j6o4HcYVyF` 等）可删除，仅保留上述两册。
4. 页面为可编辑 HTML 结构，保留真实导航、字段与空状态；诊断结果、帖子详情、推荐卡片为脱敏模拟数据，已在页内标注。
5. 像素级高保真版本见 `../03-html-prototype/index.html`（24 页，900 高；如需同步 1024 画板可再统一调整）。
