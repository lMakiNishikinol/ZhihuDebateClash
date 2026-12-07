# 圆桌探索后端

## 启动

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

运行后端测试：

```powershell
npm test
```

默认监听 `http://localhost:8787`。

## 当前接口

- `GET /api/health`：服务健康检查。
- `GET /api/topics/related-posts`：圆桌相关帖子，`query` 必填、`limit=1-3`（默认 3）。
- `POST /api/roundtables/analyze`：搜索分析接口，默认使用 Mock 数据。
- `POST /api/roundtables/analyze/jobs`：创建异步深度分析任务，返回 `jobId`。
- `GET /api/roundtables/analyze/jobs/:jobId`：查询异步任务状态和结果。
- `POST /api/roundtables/chat`：看山对话（LangGraph 图，见下文「看山对话」）。
- `GET /api/auth/zhihu/start`：跳转知乎 OAuth 授权页。
- `GET /api/auth/zhihu/callback`：接收授权回调并创建后端会话。
- `GET /api/auth/zhihu/me`：获取当前登录用户信息。
- `POST /api/auth/zhihu/logout`：退出当前知乎会话。
- `GET /api/auth/zhihu/followees`：获取关注的人，支持 `offset`、`limit`。
- `GET /api/auth/zhihu/contents`：获取用户创作，支持 `offset`、`limit`、`contentType`。
- `GET /api/auth/zhihu/favorites/recent`：获取近期收藏。
- `GET /api/auth/zhihu/favorites/lists`：获取收藏夹列表。
- `GET /api/auth/zhihu/favorites/items`：获取指定收藏夹内容，支持 `favlistUrlToken`、`offset`、`limit`。
- `GET /api/recommendations/questions`：获取搜索页推荐问题，支持 `limit=1-12`。

请求体使用 `query` 和可选的 `retrievalBudget`。`retrievalBudget` 是后端检索预算，不等于单次知乎 API 返回条数；知乎站内搜索单次最多返回 10 条。默认预算为 30，当前同步接口会先使用最多 10 条，100 条以上的深度检索后续应通过异步任务实现。

返回结果按“大观点 → 子观点 → 论据”组织，不再使用容易与观点名称冲突的 `stance` 字段。

异步任务会先做知乎站内搜索，再展开搜索结果中的问题链接，按接口返回的 `NextOffset` 分页获取回答摘要，随后去重并交给 AI 分析。任务执行在当前后端进程中，任务快照保存到 `.runtime/analysis-jobs.json`。

服务启动时会读取任务快照：上次进程遗留的 `queued` 或 `running` 任务会被标记为 `failed`，并返回 `ANALYSIS_JOB_INTERRUPTED`，避免重启后产生永久等待的僵尸任务。服务运行期间还会定时扫描超过执行上限的任务，并清理过期的成功或失败记录。

OAuth 会话加密保存到 `.runtime/oauth-sessions.json`，服务重启后仍可恢复；文件已被 Git 忽略，过期会话会自动清理。推荐缓存仍只保存在当前进程内存中，服务重启后热榜缓存会重新获取。该取舍适合单实例、短期运行的黑客松 Demo，不需要 Redis。

来源筛选规则：只保留文章和回答；编辑时间早于近两年的内容会被过滤；同一内容 URL 会去重；知乎搜索结果优先按评论数、赞同数和权威等级排序。当前公开搜索与回答摘要接口不提供收藏数，`favoriteCount` 仅作为未来数据源的可选信号。问题下的回答摘要如果没有时间或互动字段，会排在有互动数据的来源之后，并在 `warnings` 中标记为补充来源。异步任务只扩展到请求预算，不为互动排序额外超采回答摘要，以免无效消耗问题发现额度。

异步扩展请求默认间隔 750ms，包括搜索后的首次回答扩展，以及上一次请求失败后的下一次扩展。任一问题返回 HTTP 429 时立即停止本次任务的全部问题扩展，不再轮转其他问题或请求后续页，保留已收集的来源交给原有 AI 分析，并在 `warnings` 中说明。普通上游临时错误只停止当前问题，下一问题仍须等待同样的请求间隔。

异步调用示例：

```powershell
$job = Invoke-RestMethod -Method Post http://localhost:8787/api/roundtables/analyze/jobs `
  -ContentType 'application/json' `
  -Body '{"query":"大学毕业后应该考研还是工作？","retrievalBudget":100}'

Invoke-RestMethod "http://localhost:8787/api/roundtables/analyze/jobs/$($job.jobId)"
```

任务状态为 `queued`、`running`、`succeeded` 或 `failed`，`progress.stage` 会显示当前阶段。

任务完成后默认保留 15 分钟，单个任务默认最多执行 10 分钟，最多保留 100 个任务，每分钟扫描一次。可通过 `ANALYSIS_JOB_TTL_MS`、`ANALYSIS_JOB_TIMEOUT_MS`、`ANALYSIS_JOB_MAX_COUNT`、`ANALYSIS_JOB_SWEEP_INTERVAL_MS` 和 `ANALYSIS_JOB_STORE_PATH` 调整。

将 `MOCK_MODE=false` 并配置 `ZHIHU_ACCESS_SECRET` 后，接口会依次调用知乎站内搜索和知乎直答，返回结构化的总结、观点、子观点、论据和来源。

实时模式示例：

```powershell
$env:MOCK_MODE="false"
$env:ZHIHU_ACCESS_SECRET="仅在后端环境配置，不要提交到 Git"
npm run dev
```

Access Secret 只放在后端 `.env`，不要放入前端环境变量、URL、日志或响应。

OAuth 配置：

```powershell
$env:ZHIHU_OAUTH_APP_ID="项目页面分配的 App ID"
$env:ZHIHU_OAUTH_APP_KEY="项目页面分配的 App Key"
$env:ZHIHU_OAUTH_REDIRECT_URI="http://localhost:8787/api/auth/zhihu/callback"
$env:ZHIHU_OAUTH_SUCCESS_REDIRECT_URI="http://localhost:5173"
```

OAuth Token 只保存在后端会话中，浏览器只持有 HttpOnly Cookie。用户数据接口会同时使用后端 Access Secret 和当前会话的 OAuth Token。知乎黑客松回调在部分实测中不返回 `state`，当前代码会发送并校验有返回的 `state`，同时兼容缺少 `state` 的回调；正式上线前应以赛事平台最新协议为准。

## 推荐问题兜底

推荐接口不依赖 OAuth 才能工作：

1. 有有效 OAuth 会话时，读取近期收藏并对知乎热榜进行兴趣重排。
2. 未登录、近期收藏为空或用户数据接口失败时，直接返回知乎热榜，并通过 `fallbackReason` 区分原因。
3. 热榜原始数据可以继续使用缓存，但展示问题会在候选池中随机无重复抽取，并尽量避免连续两次返回完全相同的一组。
3. 热榜接口临时失败时，返回最近一次缓存的热榜。
4. 热榜和缓存都不可用时，返回内置示例问题，保证搜索页推荐区不为空。

响应中的 `mode` 为 `personalized`、`hot`、`cached_hot` 或 `static`，`fallbackReason` 会说明没有进入个性化推荐的原因。热榜新鲜缓存默认保留 10 分钟，过期兜底缓存默认保留 6 小时，可通过 `RECOMMENDATION_CACHE_TTL_MS` 和 `RECOMMENDATION_STALE_TTL_MS` 调整。

## 看山对话（LangGraph）

`POST /api/roundtables/chat` 是房间页左栏「看山对话」的后端。服务端**不保存会话**：前端每次把当前观点、来源摘要和最近几轮对话一起带上来，后端跑一遍 LangGraph 图就返回。

请求：

```json
{
  "topic": "议题原文",
  "question": "用户这一句追问",
  "seat": {
    "viewpointId": "v1",
    "label": "观点名",
    "summary": "观点概括",
    "subViewpoints": [{ "label": "子观点", "summary": "一句话", "conditions": [], "risks": [] }],
    "sources": [{ "id": "s1", "title": "标题", "url": "https://...", "excerpt": "摘要" }]
  },
  "history": [{ "role": "user", "text": "上一轮问的" }, { "role": "kanshan", "text": "上一轮答的" }]
}
```

`seat.sources` 最多 12 条（超出会按 url 去重后截断），`history` 最多 12 条。

响应：

```json
{
  "threadId": "4dbd6fd5952a3eaa",
  "answer": "...依据见 [s1]...",
  "citations": [{ "sourceId": "s1", "title": "标题", "url": "https://..." }],
  "grounded": true,
  "mode": "live",
  "warnings": []
}
```

图为 `validate → (mock | assemble → generate → cite)`，另有 `refuse`（没有来源或问句过短）与 `fallback`（上游失败时只列来源）两个出口：

- **引用白名单**：`cite` 只认本桌 `sources` 里真实存在的编号，模型编出的 `[s31]` 一律剔除；一次没写编号会重试一次，仍没有就如实返回 `grounded: false`。
- **无来源不编**：`seat.sources` 为空时直接走 `refuse`，用固定话术说没有依据。
- **降级**：直答 429 / 超时会走 `fallback`，返回 `mode: "fallback"` 与来源列表，不假装分析过。
- **Mock**：`MOCK_MODE=true` 时走 `mock` 分支，本地演示不需要知乎额度。

### 两个踩过的坑

1. **知乎直答忽略 `system` 角色**。实测在 system 里写「只回复 PONG」仍然会得到一段寒暄，所以人设、铁律、来源清单全部并入 user 消息（`services/chat/chatPrompt.ts`），历史对话也压平成文本，不依赖 `assistant` 角色是否被识别。
2. **云托管静态托管的默认域名不支持 SPA 深链接**。所以前端构建产物直接由本服务托管：`npm --prefix ../frontend run build` 后把 `frontend/dist` 拷到 `backend/public`，`src/app.ts` 会用 `express.static` + 非 `/api` 的 GET 回退，`/topic/xxx` 刷新不再 404，页面与接口也天然同源。

## 部署（CloudBase 云托管）

镜像定义在 `Dockerfile`（node:22-alpine，两阶段，`dist` 与 `public` 都打进运行阶段）。环境变量一律由云托管注入，`.env` 不进镜像（`.dockerignore` 已排除）。

```powershell
# 1 构建前端产物并拷进后端（同源托管）
npm --prefix ..\frontend run build
if (Test-Path public) { Remove-Item public -Recurse -Force }
Copy-Item ..\frontend\dist public -Recurse

# 2 部署（服务名 zhihu-roundtable，容器端口 8080）
tcb cloudrun deploy -s zhihu-roundtable --source . --port 8080 `
  --min-num 0 --max-num 1 --open-access-types OA,PUBLIC,MINIAPP `
  --env-params '<完整环境变量 JSON>' --wait

# 3 验收
curl https://<服务默认域名>/api/health
```

注意 `--env-params` 是**整包覆盖**：部署前先 `tcb cloudrun detail -s zhihu-roundtable --json` 取出现网 `ServerConfig.EnvParams`，改完再整体传回去，否则会把 `ZHIHU_ACCESS_SECRET` 之类冲掉。

PowerShell 传这个 JSON 参数时双引号会被吞（`--env-params must be a valid JSON string`），用 Node 的 `spawn` 传参数数组最稳。


## PR #7 检索补充回归

多个问题按轮次轮转，各自维护 `NextOffset`。`IsEnd=true`、无效/重复/倒退游标或连续两页没有新增有效来源时停止该问题，避免重复页持续消耗额度。达到候选预算即停止，不为测试额外请求真实 API。

互动数据未知仅指评论、赞同和收藏三个字段均未提供；零值是已知数据。`SourceFilterStats.unknownEngagement` 按去重后保留的来源计数，最终 `warnings` 再按预算截断后实际返回的来源计数。提示不再把所有未知数据归因于回答摘要接口，也不会把重复或未返回的候选算入最终缺失数量。

前端 `Source` DTO 新增可选 `commentCount`，与现有后端字段同步；页面、展示组件和 Issue #5、#6 不在本轮范围。

新增 `analysisServiceExpansion.test.mjs` 使用本地 HTTP 替身覆盖轮转、分页、重复来源、429 保留部分结果继续分析、503 后的间隔和缺失数量。不会调用知乎或真实 AI，不加载其他工作目录的环境配置。完整验收见 [PR #7 修复报告](../docs/acceptance/pr7-retrieval-fixes.md)。


## 圆桌相关帖子接口（Issue #4 后端）

```http
GET /api/topics/related-posts?query=人工智能行业的发展趋势&limit=3
```

`query` trim 后为 1–300 字符；`limit` 只能是十进制整数 1、2、3，缺省为 3。空值、重复参数、超长 query 或非法 limit 返回项目 `AppError` 的 `400 / INVALID_REQUEST`。

成功返回 `{ mode, query, items, generatedAt }`。每条 items 必须有稳定 `id`、`type`（question/answer/article）、真实原标题和规范知乎 `url`；excerpt、author、voteUpCount、publishedAt、reason 仅按实际信息提供。正常搜索用 10 条候选，按标题/摘要关键词命中程度优先，再按真实赞同数降序，去重后最多返回 limit 条。无相关结果为 `200 / items: []`，不调用 AI，不复用热榜或推荐议题凑数。

议题中含可验证的 HTTPS 知乎问题链接（或其回答链接）时，先调用原 `questionAnswers(questionUrl, 10, 0)`，只保留该问题下的真实回答链接；再按既有请求间隔用 `search(questionUrl, 10)` 核对原始标题与可获取的准确作者/票数。回答摘要 API 缺少独立标题时仅沿用同一问题的实际搜索标题，不生成假标题；没有可核对标题则排除该条。问题作者不会被当作回答作者，EditTime 不会被冒充发布时间。该分支最多两次内容 GET，不翻页。

Live 模式缺少 Access Secret 或上游 401/429/5xx 时使用原有错误机制（上游 500 映射为 502），不伪装成功或 fallback。本轮没有实现缓存或兜底，响应只会产生 live 或 mock；fallback 留作契约允许的真实缓存模式。

本地 Mock 联调不需要凭证：设置 `MOCK_MODE=true`，普通非空 query 返回最多三条 `[Mock]` 明确标记的独立测试帖子；`query=mock:no-results` 返回空数组。Mock 使用保留域 `example.invalid`，不是知乎引用，不能当作真实来源，也不会调用内容 API。数据与搜索页推荐完全独立。

```powershell
Invoke-RestMethod 'http://127.0.0.1:8787/api/topics/related-posts?query=AI&limit=3'
Invoke-RestMethod 'http://127.0.0.1:8787/api/topics/related-posts?query=mock%3Ano-results&limit=3'
```

完整契约和前端待办见 [相关帖子接口说明](../docs/前端-待接入-相关帖子接口.md)；本次验收见 [Issue #4 后端报告](../docs/acceptance/issue4-related-posts-backend.md)。前端仍需消费 mode、修正任意错误永久禁用请求的问题；后端完成不代表整个 Issue 已完成。


## 相关帖子 V2.1 排序与离线评估

普通文本相关帖子默认使用 V2.1：保留短语/概念，先检查覆盖和明确否定，再以有限字段证据及有界点赞重排；仅在相关性分和互动分完全相等时，类型可作最终平局处理；不再叠加类型奖励。问题链接模式、外部 DTO、limit≤3、Count=10 及错误机制不变。纯关键词无法保证消除多义/否定误判，见下面报告。

```bash
# 不需要 .env 或真实凭证，仅回环 HTTP fixture；固定输出 followup-metrics.json，保留历史 comparison.json
npm run evaluate:relevance
# 构建后可运行本地 CPU 微基准，不是 API 耗时
node scripts/benchmark-related-posts-ranking.mjs
```

原17例及历史baseline逐字节保留；新增22议题/110候选在实现前冻结。比较器为两算法使用相同输入，包含 P@3、Recall@3、MRR、NDCG@3、覆盖率及实际返回精度。标签和案例均是 synthetic fixture，不能当真实知乎数据或真实检索准确率。历史未标注真实响应不计入指标。

当前报告：[V1/V2实施验收](../docs/acceptance/issue4-related-posts-ranking-v2.md)；历史阶段四报告：[原始基线](../docs/acceptance/issue4-related-posts-relevance.md)。旧报告中的命令与默认算法属于历史阶段；当前统一使用上述入口，输出 followup-metrics.json，不改写原 baseline.json 或旧 comparison.json。npm test 包含冻结校验、历史V1复现、V2门槛与生产默认路径对照。

本轮真实问题修复及已见候选本地回放：[V2.1收口验收](../docs/acceptance/issue4-related-posts-live/v2-live/followup-fix.md)。新增融资局部关系和并发语义证据均保持核心概念门槛，不含公司白名单；可以在构建后运行 `node scripts/replay-recorded-related-posts.mjs`。它只使用第七阶段已保存的脱敏候选，不调用知乎或AI，不打开原文，不能当作新盲测或新真实验收。
