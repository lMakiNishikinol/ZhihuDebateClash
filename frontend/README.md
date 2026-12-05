# 知乎黑客松前端 · 交锋

做「一个议题，多种观点」的圆桌：大厅挑问题 → 提问页摆桌 → 圆桌里读问题、观点与来源。
React 19、TypeScript、Vite、Tailwind CSS v4、React Router v7、Zustand、Axios。

视觉是深绿的夜间沙龙（墙板、红毯、木桌、暖灯）。原型与抽取出的规格见
[`../docs/frontend-layout/`](../docs/frontend-layout/README.md)；改样式前先对照那里，不要凭感觉调。

## 本地运行

```sh
# 后端（MOCK_MODE=true 时返回固定示例，链路与真实模式一致）
cd backend && npm install && npm run dev

# 前端
cd frontend && npm ci && npm run dev
```

| 路径                           | 用途                                                       |
| ------------------------------ | ---------------------------------------------------------- |
| `/`                            | 大厅长廊：滚动看议题，点桌子进圆桌，顶端空桌去提问         |
| `/ask`                         | 提问页：写问题或从推荐议题里选一个，点「摆上圆桌」进圆桌   |
| `/topic/:topicId`              | 圆桌第 1 层：议题 + 主观点；`:topicId` 是 URL 编码后的提问 |
| `/topic/:topicId/:viewpointId` | 圆桌第 2 层：某个主观点下的子观点                          |
| `/throw`                       | 仅开发环境：验证路由错误页                                 |
| 任意未匹配的路径               | 404 页                                                     |

`:topicId` 承载提问文本（后端分析接口只接受自由文本 `query`），因此圆桌地址可以直接分享；
直接打开或刷新时会用同一个问题重新发起一次异步分析，不会展示与地址不一致的旧结果。

## 页面结构

三页，对应圆桌递进原型：

- **大厅**：`h1 走进观点的大厅` → 说明 → 长廊。一桌一个议题，看山围桌；第一张是空桌
  「带个问题来」。桌子的数量等于接口实际返回的条数，不补假桌；推荐失败时给「重新获取」「去提问」。
- **提问页**：`h1 你想聊什么？` → 输入框 +「摆上圆桌」（站内链接，输入为空时不可点）→
  推荐议题列表。真正的 `<form>`，输入框回车等同点提交。
- **圆桌**：顶栏（← 大厅 / 提问 / 左右栏开关）→ 层级行（议题 · 焦点 · 第 N 层）→
  左「观点档案」+ 中舞台 + 右「讨论罗盘」。

圆桌的交互只有两条规则，别混：

- **点席位 / 左栏观点 / 右栏观点树 = 只换左栏档案**，路由不变，也不换层。
- **点右侧罗盘才换层**：点主观点扇区进该分支（左栏回到本层总览），点子观点扇区直达那条档案，
  罗盘中心回到议题全景。进层不预选任何席位。

状态：分析中显示阶段与已收集来源数（可取消，取消后回到填好原文的提问页）；失败按错误码给
「重新提交」「登录知乎」「修改问题」；窄屏把左右栏收成抽屉，开关落在底部拇指区。

## 响应式

断点按内容需要定，不按设备型号：

| 宽度         | 行为                                                                         |
| ------------ | ---------------------------------------------------------------------------- |
| > 1200px     | 三栏 300 / 舞台 / 320，两侧可收起；站点整屏不滚，左右栏各自滚动              |
| 1025–1200px  | 三栏收窄到 264 / 舞台 / 288                                                  |
| ≤ 1024px     | 左右栏变成抽屉，开关落到底部（`env(safe-area-inset-bottom)` 让开手机横条）   |
| ≤ 900px      | 大厅桌子逐行排布；圆桌三席仍是一排                                           |
| ≤ 640px      | 大厅红毯收成左边缘带、每桌改成「桌图 + 文字」整行；圆桌席位改两列，气泡 13px |
| 高度 ≤ 560px | 舞台吊灯让位，标题只留天光                                                   |

圆桌座位在正常流里排布，内容超出时在舞台内部滚动（`overscroll-behavior: contain`），
不再用 `calc(100dvh - 112px)` 这类写死高度，也不靠绝对定位把座位挤出画面。
触控目标 ≥ 44px，所有动效在 `prefers-reduced-motion` 下停掉。

## 数据层

| 位置                               | 角色         | 说明                                                                     |
| ---------------------------------- | ------------ | ------------------------------------------------------------------------ |
| `src/api/roundtable/`              | 传输层       | `types.ts` 与后端 DTO 一一对应；`roundtableApi.ts` 发请求并做边界校验    |
| `src/api/errors.ts`                | 错误归一化   | `ApiError` + `toApiError`，业务代码只判断 `ApiError.code`                |
| `src/hooks/useAnalysisJob.ts`      | 任务生命周期 | 创建任务 → 轮询 → 终态；`token` + `AbortController` 双重防旧结果覆盖     |
| `src/hooks/useRoomAnalysis.ts`     | 房间取数     | 解析层级、串起 loading / error / overview 三态，提交与取消               |
| `src/hooks/useRoomView.ts`         | 视图装配     | 议题、焦点、席位与气泡文案                                               |
| `src/hooks/useRoomPanels.ts`       | 面板状态     | 桌面左右栏、窄屏抽屉、左栏 tab，跨断点时各自保持                         |
| `src/stores/topic/`                | 全局状态     | `useTopicStore`（状态容器）+ `useTopicAnalysis`（提交/取消，页面调一次） |
| `src/utils/roundtableViewModel.ts` | 视图转换     | 把扁平 `sources` 解析成每个观点/子观点自带的来源，并分配证据档位         |
| `src/utils/topicPageState.ts`      | 页面状态派生 | `toPageState` 决定渲染哪一屏，`toErrorCopy` 决定错误文案与动作           |
| `src/testing/fixtures/`            | 开发用样例   | 只用于组件开发与测试，**不是运行时数据源**                               |

组件契约见 [`../docs/前端组件数据契约.md`](../docs/前端组件数据契约.md)。

## 接口契约映射

字段与错误码以 `backend/src/routes/` 与 [`../docs/前后端交接技术文档.md`](../docs/前后端交接技术文档.md) 为准。

| 后端接口                                    | 传输层方法                               | 页面 / Store                                  |
| ------------------------------------------- | ---------------------------------------- | --------------------------------------------- |
| `GET /api/recommendations/questions?limit=` | `getQuestionRecommendations(limit)`      | 大厅计数与提问页候选（`loadRecommendations`） |
| `POST /api/roundtables/analyze/jobs`        | `createAnalysisJob(input)`               | 圆桌进入时提交                                |
| `GET /api/roundtables/analyze/jobs/:jobId`  | `getAnalysisJob(jobId)`                  | `useAnalysisJob` 轮询到终态                   |
| `GET /api/auth/zhihu/me`、`POST .../logout` | `getZhihuSession()`、`logoutZhihuUser()` | 暂未接界面（App Key 未到位）                  |

映射约定：

- **观点 → 席位**：`viewpoints[]` 就是桌上的几席，按数组顺序分配到看山，最多 6 席。
- **子观点 → 下一层的席位**：`subViewpoints[]` 是第 2 层的席位，最多 6 席。
- **依据三档**：气泡下方的「N 条来源」与圆点表示能不能核对（2 条以上 / 1 条 / 暂无），
  罗盘图例写着同一套语义；**不是**支持、反驳这类关系。
- **AI 归纳**：议题摘要带「AI 归纳」标注；来源与原文链接在左栏「来源与摘要」。
- **推荐兜底**：推荐接口不可用时大厅给出提示，不编造议题。
- **轮询**：1.8 秒一次，连续网络失败退避到 4 秒，连续 3 次失败或任务不存在即终止；切题、卸载会取消旧任务。

## 开发检查与格式化

所有命令均在 `frontend/` 执行。

| 命令                         | 用途                                                  |
| ---------------------------- | ----------------------------------------------------- |
| `npm run dev`                | 启动 Vite 开发服务（默认 5173，`/api` 反代到 8787）   |
| `npm run typecheck`          | 检查 TypeScript 类型                                  |
| `npm run lint`               | 检查 JS、TS、TSX，警告也会使检查失败                  |
| `npm run format`             | 使用 Prettier 格式化                                  |
| `npm run check`              | 依次执行类型、ESLint 和格式检查                       |
| `npm run build`              | 检查类型并生成生产产物                                |
| `npm run test`               | 运行 Vitest 单元与路由测试                            |
| `npm run verify:page`        | 起服务 → 逐路由截图 → 元素断言 → PASS / FAIL          |
| `npm run audit:responsive`   | 六种视口 × 四个路由截图，查溢出、裁切、字号与触控目标 |
| `npm run smoke:interactions` | 换层、左右栏、看山对话、罗盘直达、窄屏抽屉的点击冒烟  |
| `npm run audit:a11y`         | 减少动态与关键文字的对比度实测                        |
| `npm run test:integration`   | 浏览器 + 真实 HTTP 的联调回归（需先起 Mock 后端）     |
| `npm run check:bundle`       | 生产包体与体积预算检查                                |

### 完工检查（硬约束）

页面改动收工前必须跑，没有截图和元素断言就不算完成：

```sh
cd frontend
npm run verify:page
```

产物在 `artifacts/page-checks/<时间戳>/`。可用环境变量：

| 变量                | 默认  | 说明                                                 |
| ------------------- | ----- | ---------------------------------------------------- |
| `VERIFY_ROUTES`     | 五条  | 逗号分隔的路由，例如 `/ ,/ask,/topic/demo`           |
| `VERIFY_BASE_URL`   | 自起  | 复用已在跑的服务，例如 `http://127.0.0.1:5173`       |
| `VERIFY_PORT`       | 5183  | 自起服务端口                                         |
| `VERIFY_SETTLE_MS`  | 1200  | 页面加载后额外等待；验证圆桌结果态时调大到 6000 左右 |
| `VERIFY_TIMEOUT_MS` | 30000 | 等待单个路由就绪的上限                               |

FAIL 判据：未捕获异常、非 `/api` 资源请求失败、缺 `main#main-content` / `nav[aria-label="主导航"]` / `footer`、
`h1` 为空、主内容文字少于 20 字、主内容高度为 0、横向溢出超过 2px。`/api` 失败只记 WARN
（后端没起不是页面的错），但汇报时必须写明「后端未联调」。

改响应式时再跑一次 `npm run audit:responsive`：六种视口（320 / 390 / 667×375 / 820 / 1280 / 1440）
× 四个路由，**FAIL** 判据是横向溢出、席位被舞台裁掉、未捕获异常；触控目标小于 40px、
圆桌气泡小于 12px 记 **WARN**。产物在 `artifacts/responsive/<时间戳>/`。

## 测试

Vitest + jsdom，覆盖 `src/**/*.test.{ts,tsx}`，共 6 个文件 48 个用例：

| 文件                                                | 覆盖内容                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| `src/utils/apiErrorMessages.test.ts`                | 全部错误码文案与可否重试、未知码兜底                                |
| `src/utils/roundtableViewModel.test.ts`             | 证据档位、缺失来源、来源去重计数、预算不足、进度比例钳制            |
| `src/utils/topicPageState.test.ts`                  | 界面态派生、可重试/需登录判定、错误文案动作                         |
| `src/lib/theme.test.ts`                             | 主题偏好校验、解析、存储与应用                                      |
| `src/components/RequestState/RequestState.test.tsx` | 加载、错误、不可重试、空态与内容五种表现                            |
| `src/router/navigation.test.tsx`                    | 大厅长廊、提问提交、圆桌两层、点席位不换层、罗盘换层、窄屏抽屉、404 |

## 路径别名与 shadcn/ui

`@` 指向 `src/`。现有基础组件：`components/ui/Button`、`components/ui/Input`。
缺组件时用 `npx shadcn@latest add <name> --path src/components/ui/<Name>`，再按同名目录规范整理
（PascalCase 目录 + 同名 TSX + 同名 CSS Module），生成器的 `cn` 导入改为 `@/lib/utils`。

## 前端规范

- **颜色**：只引用 `globals.css` 的 CSS 变量，禁止硬编码 hex。深绿场景用
  `--hall-*`（长廊）、`--room-*`（圆桌）、`--evidence-strong|weak|missing`（依据三档），
  通用语义走 `--background` / `--card` / `--border` / `--foreground` / `--muted-foreground` / `--input`。
- **路由**：站内导航统一 `NavLink`；ESLint 禁止 `Link`/`Navigate`/`useNavigate`/`redirect`，
  也不允许直接 `fetch` / `XMLHttpRequest`。
- **状态**：Zustand Store 通过 `src/stores/createAppStore.ts` 创建（Immer + 开发环境 DevTools）。
- **请求**：统一用 `src/api/apiClient.ts`（`withCredentials`、30 秒超时、异常转 `ApiError`）。
- **无障碍**：每屏恰好一个 `h1`；圆桌席位是真按钮（`aria-pressed`），罗盘扇区可 Tab 聚焦、
  Enter/Space 选中；抽屉支持 Esc 关闭；`prefers-reduced-motion` 下关闭动效。
- **响应式**：不要写死 `calc(100dvh - Npx)` 这类与顶栏高度耦合的尺寸；触控目标 ≥ 44px；
  贴底元素用 `env(safe-area-inset-bottom)`。

## 目录结构

```text
frontend/
├── deploy/nginx.conf
├── public/static/
│   ├── fonts/                        # 交锋宋（思源宋体子集，OFL 许可证随包）
│   └── images/{kanshan,salon}/       # 看山动画、木纹与织毯（Poly Haven CC0）
├── scripts/                          # 页面/响应式/联调/无障碍检查与原型截图
└── src/
    ├── api/{apiClient.ts,errors.ts,auth/,roundtable/}
    ├── components/
    │   ├── AnalysisLoading/          # 分析中：阶段、来源计数、取消
    │   ├── AnalysisModeBadge/        # 「演示数据」等来源标注
    │   ├── DataSourceBadge/
    │   ├── DiscussionNav/            # 右栏：观点罗盘 / 子观点树
    │   ├── KanshanChat/              # 左栏「看山对话」
    │   ├── RequestState/
    │   ├── SourceList/
    │   ├── StageScene/               # 舞台：吊灯、桌沿、席位
    │   └── ui/{Button,Input}/
    ├── config/env.ts
    ├── constants/{api,app}.ts
    ├── hooks/{useAnalysisJob,useMediaQuery,usePointerParallax,useRoomAnalysis,useRoomPanels,useRoomView,useTheme,useDocumentTitle,useKanshanChat}.ts(x)
    ├── layouts/MainLayout/
    ├── lib/{theme.ts,utils.ts}
    ├── pages/{AskPage/,ErrorPage/,LobbyPage/,RoomPage/}
    ├── router/{index.tsx,routes/{topic,fallback}.tsx}
    ├── stores/{createAppStore.ts,auth/,topic/}
    ├── styles/globals.css
    ├── testing/fixtures/roundtableFixtures.ts
    ├── types/{api,request}.ts
    ├── utils/{apiErrorMessages,dataOrigin,evidence,roundtableViewModel,topicPageState}.ts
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
