# 知乎黑客松前端 · 交锋（圆桌探索）

使用 React 19、TypeScript、Vite、Tailwind CSS v4、React Router v7、Zustand 和 Axios。

## 本地运行

先起后端（默认 8787），再起前端；前端开发服务会把 `/api` 反代到后端。

```sh
# 后端（MOCK_MODE=true 时返回固定示例，链路与真实模式一致）
cd backend && npm install && npm run dev

# 前端
cd frontend && npm ci && npm run dev
```

| 路径                  | 用途                                                                    |
| --------------------- | ----------------------------------------------------------------------- |
| `/`                   | 议题入口 + 圆桌：提问 → 加载 → 观点总览 → 观点详情 → 失败，全在同一页里 |
| `/topic/:topicId`     | 可分享的圆桌讨论页；`:topicId` 是 URL 编码后的提问文本                  |
| `/topic/:topicId/map` | 观点关系页；后端不提供关系边，这里如实给空态说明                        |
| `/throw`              | 仅开发环境：Loader 抛出带类型的测试错误，验证路由错误页                 |
| 任意未匹配的路径      | 404 页                                                                  |

`/topic/:topicId` 直接打开（或刷新）时，会拿地址里的问题重新发起一次异步分析，
不会展示与地址不一致的旧结果。路由声明按域拆分在 `src/router/routes/`：
`topic.tsx` 承载议题域页面，`fallback.tsx` 承载 404 与开发期错误演示，
`src/router/index.tsx` 只负责组装根布局与统一错误页。

## 页面结构

首页与圆桌讨论页共用 `src/components/TopicWorkspace/`，保证两条路由看到的是同一个界面：

- **左侧**：`RoundtableStage`，纯 CSS/SVG 绘制的 2.5D 圆桌场景（雨窗、吊灯、桌面）+ 刘看山 GIF 角色。
  装饰态（还没有观点）只摆角色、**不发气泡**，避免把装饰当成真实观点。
- **右侧面板**按 `mode` 切换：`entry`（提问 + 推荐）→ `loading`（阶段与来源数）→ `overview`（观点总览）
  → `focus`（单个观点详情，由页面内的选中状态决定）→ `error`（失败文案 + 重试 / 换问法）。

## 数据层

数据层由两部分组成，页面只依赖上面的视图模型，不碰传输层字段：

| 位置                               | 角色           | 说明                                                                     |
| ---------------------------------- | -------------- | ------------------------------------------------------------------------ |
| `src/api/roundtable/`              | 传输层         | `types.ts` 与后端 DTO 一一对应；`roundtableApi.ts` 发请求并做边界校验    |
| `src/api/errors.ts`                | 错误归一化     | `ApiError` + `toApiError`，业务代码只判断 `ApiError.code`                |
| `src/hooks/useAnalysisJob.ts`      | 任务生命周期   | 创建任务 → 轮询 → 终态；`token` + `AbortController` 双重防旧结果覆盖     |
| `src/stores/topic/`                | 全局状态       | `useTopicStore`（状态容器）+ `useTopicAnalysis`（提交/取消，页面调一次） |
| `src/utils/roundtableViewModel.ts` | 视图转换       | 把扁平 `sources` 解析成每个观点/论据自带的来源，并分配 `tone` 配色       |
| `src/utils/topicPageState.ts`      | 页面状态派生   | `toPageState` 决定渲染哪一屏，`toErrorCopy` 决定错误面板文案与动作       |
| `src/testing/fixtures/`            | 开发用样例数据 | 只用于组件开发与测试，**不是运行时数据源**                               |

组件契约见 [`../docs/前端组件数据契约.md`](../docs/前端组件数据契约.md)。

## 接口契约映射

字段与错误码以 `backend/src/routes/` 与 [`../docs/前后端交接技术文档.md`](../docs/前后端交接技术文档.md) 为准。

| 后端接口                                    | 传输层方法                               | 页面 / Store                          |
| ------------------------------------------- | ---------------------------------------- | ------------------------------------- |
| `GET /api/recommendations/questions?limit=` | `getQuestionRecommendations(limit)`      | `useTopicStore.loadRecommendations`   |
| `POST /api/roundtables/analyze/jobs`        | `createAnalysisJob(input)`               | `useAnalysisJob` → `useTopicAnalysis` |
| `GET /api/roundtables/analyze/jobs/:jobId`  | `getAnalysisJob(jobId)`                  | 轮询到终态                            |
| `GET /api/auth/zhihu/me`、`POST .../logout` | `getZhihuSession()`、`logoutZhihuUser()` | 页头登录入口（`useAuthStore`）        |
| `GET /api/auth/zhihu/start`                 | `getZhihuLoginUrl()`                     | 浏览器跳转，不走 Axios                |

映射约定：

- **议题 ID 承载提问文本。** 后端分析接口只接受自由文本 `query`，所以 `Topic.id = encodeURIComponent(提问)`。
- **来源标注。** 分析结果 `mode: mock|live|fallback` → `preset|live|cache`；推荐 `mode: personalized|hot|cached_hot|static`
  → `live|live|cache|preset`，映射在 `src/utils/dataOrigin.ts`。
- **`confidence` 不是正确率。** 页面只表述为「依据充分度」，并注明它表示 AI 对该分类被来源支持的把握程度。
- **观点关系。** 后端不返回 `edges`，`ArgumentMapPage` 只列观点节点并说明没有已验证关系，绝不凭空画线。
- **缺失依据。** 论据引用了不存在的 `sourceId` 时显示「依据待补充」，不给假链接。
- **来源少于预算。** 结果头部会解释「实际拿到 N 条、为什么少于请求预算」。
- **推荐兜底。** 后端推荐不可用时用 `src/constants/recommendations.ts` 的本地备用议题，并标注「非实时」。
- **任务轮询。** 1.8 秒一次，连续网络失败退避到 4 秒，连续 3 次失败或 `ANALYSIS_JOB_NOT_FOUND` 即终止；
  切题、卸载、重搜都会取消旧任务。
- **登录入口是可选增强。** 只按推荐接口的 `oauthAvailable` 与 `/me` 的 401 决定是否显示。

## 开发检查与格式化

所有命令均在 `frontend/` 执行。

| 命令                  | 用途                                             |
| --------------------- | ------------------------------------------------ |
| `npm run dev`         | 启动 Vite 开发服务                               |
| `npm run typecheck`   | 检查 TypeScript 类型                             |
| `npm run lint`        | 检查 JS、TS、TSX，警告也会使检查失败             |
| `npm run format`      | 使用 Prettier 格式化前端源码、配置和文档         |
| `npm run check`       | 依次执行类型、ESLint 和格式检查                  |
| `npm run build`       | 检查类型并生成生产产物                           |
| `npm run test`        | 运行 Vitest 单元测试与路由测试                   |
| `npm run verify:page` | 起服务 → 逐路由全页截图 → 元素断言 → PASS / FAIL |

### 完工检查（硬约束）

页面改动收工前必须跑一次截图与元素检查，没有截图和元素断言就不算完成：

```sh
cd frontend
npm run verify:page
```

产物在 `artifacts/page-checks/<时间戳>/`（截图 + `report.json`）。可用环境变量：

| 变量                | 默认  | 说明                                                     |
| ------------------- | ----- | -------------------------------------------------------- |
| `VERIFY_ROUTES`     | `/`   | 逗号分隔的路由，例如 `/ ,/topic/demo`                    |
| `VERIFY_BASE_URL`   | 自起  | 复用已在跑的服务，例如 `http://127.0.0.1:5173`           |
| `VERIFY_PORT`       | 5183  | 自起服务端口                                             |
| `VERIFY_SETTLE_MS`  | 1200  | 页面加载后额外等待时间；验证分析结果页时调大到 6000 左右 |
| `VERIFY_TIMEOUT_MS` | 30000 | 等待单个路由就绪的上限                                   |

FAIL 判据：未捕获异常、非 `/api` 资源请求失败、缺 `main#main-content` / `nav[aria-label="主导航"]` / `footer`、
`h1` 为空、主内容文字少于 20 字、主内容高度为 0、横向溢出超过 2px。`/api` 失败只记 WARN
（后端没起不是页面的错），但汇报时必须写明「后端未联调」。

## 测试

Vitest + jsdom，覆盖 `src/**/*.test.{ts,tsx}`，共 6 个文件 40 个用例：

| 文件                                                | 覆盖内容                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------- |
| `src/utils/apiErrorMessages.test.ts`                | 全部错误码文案与可否重试、未知码兜底                             |
| `src/utils/roundtableViewModel.test.ts`             | 观点配色稳定分配、缺失来源、来源去重计数、预算不足、进度比例钳制 |
| `src/utils/topicPageState.test.ts`                  | 五种界面态的派生、可重试/需登录判定、错误文案动作                |
| `src/lib/theme.test.ts`                             | 主题偏好校验、解析、存储与应用                                   |
| `src/components/RequestState/RequestState.test.tsx` | 加载、错误、不可重试、空态与内容五种表现                         |
| `src/router/navigation.test.tsx`                    | 首页推荐兜底、深链重新分析并渲染观点、关系页空态、404 兜底       |

`navigation.test.tsx` 只替换网络边界（`@/api/roundtable/roundtableApi` 与 `@/api/auth`），
Store、Hook、页面与转换层都跑真实代码，因此不需要后端也不会真实等待。

## 路径别名与 shadcn/ui

`@` 指向 `src/`，在 `vite.config.ts` 的 `resolve.alias` 与 `tsconfig.json` 的 `compilerOptions.paths` 中同时配置。

```tsx
import { Button } from '@/components/ui/Button/Button'
import { cn } from '@/lib/utils'
import styles from './Example.module.css'
```

shadcn/ui 已初始化（Radix Nova、neutral、CSS 变量、本地 Geist Variable 字体）。现有基础组件：
`components/ui/Button`、`components/ui/Input`。变体定义独立导出以支持 Fast Refresh，组件文件只导出组件。

添加组件时先从 shadcn/ui 获取源码，再按本项目同名目录规范整理（PascalCase 目录 + 同名 TSX + 同名 CSS Module）：

```powershell
npx shadcn@latest add input --path src/components/ui/Input
Move-Item -LiteralPath ./src/components/ui/Input/input.tsx -Destination ./src/components/ui/Input/Input.tsx
New-Item -ItemType File -Path ./src/components/ui/Input/Input.module.css
```

生成器的导入路径要改成 `@/lib/utils` 的 `cn`，组件专属样式写进 `Input.module.css`，然后跑 `npm run format` 与 `npm run check`。

## 前端规范

- **目录和组件。** 项目自定义组件使用 PascalCase，文件夹与组件同名。页面私有组件放
  `pages/<PageName>/components/<Name>/`，跨页面复用的业务组件放 `components/<Name>/`。
- **样式。** 布局与间距优先用 Tailwind；组件专属规则写在同目录 CSS Module，类名 lower camelCase。
  全局颜色变量集中在 `src/styles/globals.css`。
- **颜色。** 只引用 `globals.css` 的 CSS 变量，**禁止硬编码 hex**。圆桌场景与观点配色已收敛成
  `--stage-*` 与 `--tone-*` 两组变量；观点用 `data-tone` 选色，见 `[data-tone='primary'] { --tone: … }`。
- **路由。** 站内导航统一使用 `NavLink`；ESLint 禁止导入 `Link`/`Navigate`/`useNavigate`/`redirect`，
  也不允许直接 `fetch` / `XMLHttpRequest`。未匹配路由与渲染抛错统一由根路由 `errorElement` 接管。
- **全局状态。** 新的 Zustand Store 通过 `src/stores/createAppStore.ts` 创建（启用 Immer，开发环境启用 DevTools）。
- **请求。** AJAX 统一用 `src/api/apiClient.ts` 的 Axios 实例（`withCredentials: true`、30 秒超时、
  响应拦截器把异常转成 `ApiError`）。
- **环境变量。** 业务代码不直接读 `import.meta.env`，统一从 `src/config/env.ts` 取。
- **无障碍。** 每个界面态恰好一个 `h1`；圆桌角色是真实 `button`（`aria-pressed` 表示选中）；
  `prefers-reduced-motion` 下关闭雨丝、呼吸、骨架屏等动效。

## 文件结构

```text
frontend/
├── deploy/nginx.conf
├── public/static/
│   └── images/kanshan/          # 刘看山动画（来自 资料/素材，200×200 优化）
├── scripts/verify-page.mjs      # 完工检查
└── src/
    ├── api/
    │   ├── apiClient.ts
    │   ├── errors.ts
    │   ├── auth/{authApi,index,types}.ts
    │   └── roundtable/{roundtableApi,types}.ts
    ├── components/
    │   ├── AnalysisError/
    │   ├── AnalysisLoading/
    │   ├── DataSourceBadge/
    │   ├── RecommendationList/
    │   ├── RequestState/
    │   ├── RoundtableStage/
    │   ├── SearchEntry/
    │   ├── SourceList/
    │   ├── TopicWorkspace/
    │   ├── ViewpointDetail/
    │   ├── ViewpointOverview/
    │   ├── WarningBanner/
    │   └── ui/{Button,Input}/
    ├── config/env.ts
    ├── constants/{api,app,recommendations}.ts
    ├── hooks/{useAnalysisJob.ts,useMediaQuery.ts,useTheme.tsx}
    ├── layouts/MainLayout/
    ├── lib/{theme.ts,utils.ts}
    ├── pages/
    │   ├── ArgumentMapPage/
    │   ├── ErrorPage/
    │   ├── HomePage/
    │   └── RoundtablePage/
    ├── router/{index.tsx,routes/{topic,fallback}.tsx}
    ├── stores/{createAppStore.ts,auth/,topic/}
    ├── styles/globals.css
    ├── testing/fixtures/roundtableFixtures.ts
    ├── types/{api,request}.ts
    ├── utils/{apiErrorMessages,dataOrigin,roundtableViewModel,topicPageState}.ts
    ├── main.tsx
    └── vite-env.d.ts
```

组件目录统一用复数 `components`；普通 TypeScript 模块用 lower camelCase。
依赖方向：入口 / 路由 → 页面与 Layout → 公共组件 → Store 与 API。API 与 Store 保持 UI 无关。

## 环境变量与联调

| 变量                | 默认   | 说明                                            |
| ------------------- | ------ | ----------------------------------------------- |
| `VITE_API_BASE_URL` | `/api` | API 前缀。开发期由 Vite 反代到 `127.0.0.1:8787` |

前端**没有**离线数据源开关：后端没起时页面走错误态（这正是要演示的失败路径之一）。
后端 `MOCK_MODE=true` 时返回固定示例，链路与真实模式完全一致，结果页会标注「演示数据」。

前后端分域部署时把 `VITE_API_BASE_URL` 改成后端完整地址，并让后端 `CORS_ORIGIN` 指向前端域名；
客户端已设 `withCredentials: true`。Access Secret 与 OAuth App Key 只放后端 `.env`。

## public 目录

| 位置                    | 约定                                   |
| ----------------------- | -------------------------------------- |
| `public/static/images/` | 需要固定 URL 的图片（如 `kanshan/`）   |
| `public/static/icons/`  | 站点图标与图标变体                     |
| `public/static/fonts/`  | 需要固定 URL 的字体                    |
| `public/static/audio/`  | 需要固定 URL 的音频                    |
| `src/assets/<类别>/`    | 通过 import 引用、进入构建资源图的资源 |

资源文件名与分类目录统一小写 kebab-case，路径区分大小写。

## Nginx 部署

`deploy/nginx.conf` 是独立 Nginx 实例的配置：使用安装目录内的 `frontend-dist/`，监听 8080，
并通过 `try_files` 把页面路径交给 React Router。构建时把 `VITE_API_BASE_URL` 指向真实后端，
并把 `/api`、`/api/` 的占位响应替换成实际反代配置。配置改动后先 `.\nginx.exe -t` 再 `-s reload`。
