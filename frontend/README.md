# 知乎黑客松前端 · 交锋

使用 React 19、TypeScript、Vite、Tailwind CSS v4、React Router v7、Zustand 和 Axios。

界面严格照 PM 原型还原，原型与抽取出的规格见
[`../docs/frontend-layout/`](../docs/frontend-layout/README.md)；改样式前先对照那里，不要凭感觉调。

## 本地运行

```sh
# 后端（MOCK_MODE=true 时返回固定示例，链路与真实模式一致）
cd backend && npm install && npm run dev

# 前端
cd frontend && npm ci && npm run dev
```

| 路径                  | 用途                                                                       |
| --------------------- | -------------------------------------------------------------------------- |
| `/`                   | 首页：标题、输入争议性问题、热榜争议问题列表                               |
| `/topic/:topicId`     | 论证页：命题、中心命题、论证地图、三列理由；`:topicId` 是 URL 编码后的提问 |
| `/topic/:topicId/map` | 旧链接别名，渲染同一个论证页                                               |
| `/throw`              | 仅开发环境：验证路由错误页                                                 |
| 任意未匹配的路径      | 404 页                                                                     |

`:topicId` 承载提问文本（后端分析接口只接受自由文本 `query`），因此论证页地址可以直接分享；
直接打开或刷新时会用同一个问题重新发起一次异步分析，不会展示与地址不一致的旧结果。

## 页面结构

两页，与原型一一对应（原型第三页是流程图，不需要实现）：

- **首页**：`h1 一个问题，看清所有交锋` + 说明 + 输入框 +「生成论证图」+ 热榜争议问题行。
  「生成论证图」是**链接**：站内导航禁用 `useNavigate`，输入非空时跳到 `/topic/<问题>`，
  由论证页发起真实分析；输入为空时不可点击。
- **论证页**：`‹ 返回首页` → `h1 <问题>` → `中心命题` 徽标 + 摘要 → 论证地图卡片 → 选择一条理由（三列）。
  地图是内联 SVG（`viewBox 0 0 640 300`）：大圆是立场、小圆是理由，选中理由时右侧出提示框并列出该理由的来源。

状态：论证页在分析中显示阶段与已收集来源数，失败显示错误文案 +「重新提交」「换个问题」。

## 数据层

| 位置                               | 角色         | 说明                                                                     |
| ---------------------------------- | ------------ | ------------------------------------------------------------------------ |
| `src/api/roundtable/`              | 传输层       | `types.ts` 与后端 DTO 一一对应；`roundtableApi.ts` 发请求并做边界校验    |
| `src/api/errors.ts`                | 错误归一化   | `ApiError` + `toApiError`，业务代码只判断 `ApiError.code`                |
| `src/hooks/useAnalysisJob.ts`      | 任务生命周期 | 创建任务 → 轮询 → 终态；`token` + `AbortController` 双重防旧结果覆盖     |
| `src/stores/topic/`                | 全局状态     | `useTopicStore`（状态容器）+ `useTopicAnalysis`（提交/取消，页面调一次） |
| `src/utils/roundtableViewModel.ts` | 视图转换     | 把扁平 `sources` 解析成每个观点/论据自带的来源，并分配 `tone` 配色       |
| `src/utils/topicPageState.ts`      | 页面状态派生 | `toPageState` 决定渲染哪一屏，`toErrorCopy` 决定错误文案与动作           |
| `src/testing/fixtures/`            | 开发用样例   | 只用于组件开发与测试，**不是运行时数据源**                               |

组件契约见 [`../docs/前端组件数据契约.md`](../docs/前端组件数据契约.md)。

## 接口契约映射

字段与错误码以 `backend/src/routes/` 与 [`../docs/前后端交接技术文档.md`](../docs/前后端交接技术文档.md) 为准。

| 后端接口                                    | 传输层方法                               | 页面 / Store                        |
| ------------------------------------------- | ---------------------------------------- | ----------------------------------- |
| `GET /api/recommendations/questions?limit=` | `getQuestionRecommendations(limit)`      | 首页热榜行（`loadRecommendations`） |
| `POST /api/roundtables/analyze/jobs`        | `createAnalysisJob(input)`               | 论证页进入时提交                    |
| `GET /api/roundtables/analyze/jobs/:jobId`  | `getAnalysisJob(jobId)`                  | `useAnalysisJob` 轮询到终态         |
| `GET /api/auth/zhihu/me`、`POST .../logout` | `getZhihuSession()`、`logoutZhihuUser()` | 暂未接界面（App Key 未到位）        |

映射约定：

- **观点 → 立场**：`viewpoints[]` 就是图上三条立场，按数组顺序配蓝 / 橙 / 灰，最多画三条。
- **子观点 → 理由**：`subViewpoints[]` 是理由，每条最多取四个；「来源 N」按论据与子观点来源去重统计。
- **`confidence` 不是正确率**：页面只表述为「依据充分度」并注明语义。
- **没有反驳关系**：后端不返回「对理由的回应」，图上不画虚线空心圆，并在图下说明。
- **推荐兜底**：推荐接口不可用时首页给出提示，不编造热榜。
- **轮询**：1.8 秒一次，连续网络失败退避到 4 秒，连续 3 次失败或任务不存在即终止；切题、卸载会取消旧任务。

## 开发检查与格式化

所有命令均在 `frontend/` 执行。

| 命令                  | 用途                                         |
| --------------------- | -------------------------------------------- |
| `npm run dev`         | 启动 Vite 开发服务                           |
| `npm run typecheck`   | 检查 TypeScript 类型                         |
| `npm run lint`        | 检查 JS、TS、TSX，警告也会使检查失败         |
| `npm run format`      | 使用 Prettier 格式化                         |
| `npm run check`       | 依次执行类型、ESLint 和格式检查              |
| `npm run build`       | 检查类型并生成生产产物                       |
| `npm run test`        | 运行 Vitest 单元与路由测试                   |
| `npm run verify:page` | 起服务 → 逐路由截图 → 元素断言 → PASS / FAIL |

### 完工检查（硬约束）

页面改动收工前必须跑，没有截图和元素断言就不算完成：

```sh
cd frontend
npm run verify:page
```

产物在 `artifacts/page-checks/<时间戳>/`。可用环境变量：

| 变量                | 默认  | 说明                                             |
| ------------------- | ----- | ------------------------------------------------ |
| `VERIFY_ROUTES`     | `/`   | 逗号分隔的路由，例如 `/ ,/topic/demo`            |
| `VERIFY_BASE_URL`   | 自起  | 复用已在跑的服务，例如 `http://127.0.0.1:5173`   |
| `VERIFY_PORT`       | 5183  | 自起服务端口                                     |
| `VERIFY_SETTLE_MS`  | 1200  | 页面加载后额外等待；验证论证页时调大到 6000 左右 |
| `VERIFY_TIMEOUT_MS` | 30000 | 等待单个路由就绪的上限                           |

FAIL 判据：未捕获异常、非 `/api` 资源请求失败、缺 `main#main-content` / `nav[aria-label="主导航"]` / `footer`、
`h1` 为空、主内容文字少于 20 字、主内容高度为 0、横向溢出超过 2px。`/api` 失败只记 WARN
（后端没起不是页面的错），但汇报时必须写明「后端未联调」。

## 原型相关脚本

| 脚本                            | 用途                                                     |
| ------------------------------- | -------------------------------------------------------- |
| `scripts/shot-prototype.mjs`    | 把原型 HTML 渲染出来整页截图（原型运行时生成，必须真跑） |
| `scripts/extract-prototype.mjs` | 抽出三个 `iframe` 的源码与内联 SVG，作为还原依据         |

## 测试

Vitest + jsdom，覆盖 `src/**/*.test.{ts,tsx}`，共 6 个文件 41 个用例：

| 文件                                                | 覆盖内容                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------- |
| `src/utils/apiErrorMessages.test.ts`                | 全部错误码文案与可否重试、未知码兜底                             |
| `src/utils/roundtableViewModel.test.ts`             | 立场配色稳定分配、缺失来源、来源去重计数、预算不足、进度比例钳制 |
| `src/utils/topicPageState.test.ts`                  | 界面态派生、可重试/需登录判定、错误文案动作                      |
| `src/lib/theme.test.ts`                             | 主题偏好校验、解析、存储与应用                                   |
| `src/components/RequestState/RequestState.test.tsx` | 加载、错误、不可重试、空态与内容五种表现                         |
| `src/router/navigation.test.tsx`                    | 首页热榜行与兜底提示、论证页命题/地图/理由栏、`/map` 别名、404   |

## 路径别名与 shadcn/ui

`@` 指向 `src/`。现有基础组件：`components/ui/Button`、`components/ui/Input`。
缺组件时用 `npx shadcn@latest add <name> --path src/components/ui/<Name>`，再按同名目录规范整理
（PascalCase 目录 + 同名 TSX + 同名 CSS Module），生成器的 `cn` 导入改为 `@/lib/utils`。

## 前端规范

- **颜色**：只引用 `globals.css` 的 CSS 变量，禁止硬编码 hex。原型色值已收敛成
  `--background` / `--card` / `--border` / `--foreground` / `--muted-foreground` / `--input` /
  `--link` / `--stance-pro|con|neutral`（含 `-soft`）。立场配色用 `data-stance` 选择。
- **路由**：站内导航统一 `NavLink`；ESLint 禁止 `Link`/`Navigate`/`useNavigate`/`redirect`，
  也不允许直接 `fetch` / `XMLHttpRequest`。
- **状态**：Zustand Store 通过 `src/stores/createAppStore.ts` 创建（Immer + 开发环境 DevTools）。
- **请求**：统一用 `src/api/apiClient.ts`（`withCredentials`、30 秒超时、异常转 `ApiError`）。
- **无障碍**：每屏恰好一个 `h1`；论证地图的理由点可 Tab 聚焦、Enter/Space 选中；
  `prefers-reduced-motion` 下关闭动效。

## 目录结构

```text
frontend/
├── deploy/nginx.conf
├── public/static/images/kanshan/     # 刘看山动画（原型阶段素材，正式页面未使用）
├── scripts/                          # verify-page + 原型截图/抽取
└── src/
    ├── api/{apiClient.ts,errors.ts,auth/,roundtable/}
    ├── components/
    │   ├── AnalysisLoading/          # 分析中：阶段、来源计数、取消
    │   ├── ArgumentMap/              # 论证地图（内联 SVG，坐标取自原型）
    │   ├── DataSourceBadge/
    │   ├── RequestState/
    │   ├── SourceList/
    │   ├── StanceColumn/             # 一个立场的理由栏
    │   ├── WarningBanner/
    │   └── ui/{Button,Input}/
    ├── config/env.ts
    ├── constants/{api,app}.ts
    ├── hooks/{useAnalysisJob.ts,useMediaQuery.ts,useTheme.tsx}
    ├── layouts/MainLayout/
    ├── lib/{theme.ts,utils.ts}
    ├── pages/{ArgumentPage/,ErrorPage/,HomePage/}
    ├── router/{index.tsx,routes/{topic,fallback}.tsx}
    ├── stores/{createAppStore.ts,auth/,topic/}
    ├── styles/globals.css
    ├── testing/fixtures/roundtableFixtures.ts
    ├── types/{api,request}.ts
    ├── utils/{apiErrorMessages,dataOrigin,roundtableViewModel,topicPageState}.ts
    ├── main.tsx
    └── vite-env.d.ts
```

## 环境变量与联调

| 变量                | 默认   | 说明                                            |
| ------------------- | ------ | ----------------------------------------------- |
| `VITE_API_BASE_URL` | `/api` | API 前缀。开发期由 Vite 反代到 `127.0.0.1:8787` |
| `VITE_PROXY_TARGET` | 空     | 覆盖反代目标，例如后端跑在别的端口时            |

前端**没有**离线数据源开关：后端没起时页面走错误态（这正是要演示的失败路径之一）。
后端 `MOCK_MODE=true` 时返回固定示例，结果页会标注「演示数据」。Access Secret 与 OAuth App Key
只放后端 `.env`。

## Nginx 部署

`deploy/nginx.conf` 使用 Nginx 安装目录内的 `frontend-dist/`，监听 8080，`try_files` 交给 React Router。
接入同源后端时把 `/api`、`/api/` 的占位响应替换成真实反代，构建时设置 `VITE_API_BASE_URL`。
