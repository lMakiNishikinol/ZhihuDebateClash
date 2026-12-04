# 知乎黑客松前端

使用 React 19、TypeScript、Vite、Tailwind CSS v4、React Router v7、Zustand 和 Axios。

## 本地运行

在 `frontend/` 中运行。Node.js 支持范围见 `package.json` 的 `engines`。

```sh
npm ci
npm run dev
```

| 路径             | 用途                                        |
| ---------------- | ------------------------------------------- |
| `/`              | 正式产品首页：议题搜索、后端推荐与圆桌分析  |
| `/home`          | 产品首页别名                                |
| `/about`         | About 测试页，链接至 Home                   |
| `/throw`         | Loader 抛出带类型的测试错误，验证路由错误页 |
| 任意未匹配的路径 | 404 页                                      |

`npm run typecheck` 单独检查类型。`npm run build` 检查类型并输出 `dist/`，`npm run preview` 可预览该产物。依赖更新后随变更提交 `package-lock.json`。

## 圆桌联调

后端在独立终端启动：

```powershell
cd backend
npm ci
$env:MOCK_MODE='true'
npm run dev
```

前端在另一个终端启动：

```powershell
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

打开 `http://127.0.0.1:5173/`。Vite 将 `/api` 代理到 `http://localhost:8787`。
推荐调用 `GET /api/recommendations/questions?limit=4`；提交调用
`POST /api/roundtables/analyze/jobs`，请求体为 `{ query, retrievalBudget: 30 }`；
随后每约 1800ms 调用 `GET /api/roundtables/analyze/jobs/:jobId`。
请求默认 30 秒超时并携带 Cookie，但当前不提供登录入口。

推荐以接口返回为准，网络失败才使用明确标注的本地备用议题。Mock、Live 和 Fallback
均在结果中显示；Mock 后端来源指向知乎首页，只能验证链路，不能验证真实原文。
观点、子观点和论据均以各自的 `sourceIds` 关联来源，缺失时显示“暂无来源依据”。
圆桌保留三个可读席位，全部观点通过列表选择；选择其他观点后会同步到圆桌。

新搜索或离开页面会中止旧前端请求、清理定时器，并通过任务序号阻止迟到结果覆盖。
后端任务不会因此取消。临时网络错误会退避到 3～5 秒，连续第 6 次失败后显示重试；
不会自动重复发送创建任务请求。后端业务错误和成功／失败终态会立即停止轮询。

生产部署需配置同源 `/api` 反向代理，或构建前配置公开的 `VITE_API_BASE_URL`；
`vite preview` 和现有 Nginx 占位配置均不能替代实际的生产 API 反向代理。
任何后端密钥都不能放到 `VITE_*` 或前端源码中。

## 开发检查与格式化

所有命令均在 `frontend/` 执行。

| 命令                   | 用途                                     |
| ---------------------- | ---------------------------------------- |
| `npm run dev`          | 启动 Vite 开发服务                       |
| `npm run typecheck`    | 检查 TypeScript 类型                     |
| `npm run lint`         | 检查 JS、TS、TSX，警告也会使检查失败     |
| `npm run lint:fix`     | 修复 ESLint 可自动处理的问题             |
| `npm run format`       | 使用 Prettier 格式化前端源码、配置和文档 |
| `npm run format:check` | 检查格式，适合提交前或 CI 使用           |
| `npm run check`        | 依次执行类型、ESLint 和格式检查          |
| `npm run build`        | 检查类型并生成生产产物                   |
| `npm run preview`      | 本地预览生产产物                         |

ESLint 使用 `eslint.config.js` flat config，启用 TypeScript 推荐规则、类型导入约定、React Hooks 与组件 Fast Refresh 检查。源码中直接使用 `fetch`、`XMLHttpRequest` 或导入 `Link`、`Navigate`、`useNavigate`、`redirect`、`replace` 会报错，站内导航继续使用 `NavLink`。路由与入口可以导出 Router、初始化 React，Fast Refresh 的组件导出检查针对组件、页面和 Layout 目录。

Prettier 使用 `.prettierrc.json`，统一两空格、单引号、无分号、100 列和 LF 换行，Tailwind 插件根据 `src/styles/globals.css` 排序工具类，同时识别 `cn` 与 `cva`。ESLint 通过 `eslint-config-prettier` 关闭冲突的排版规则。`.prettierignore` 排除依赖、构建产物、公开资源、源码资源与锁文件。 [Prettier 安装指南](https://prettier.io/docs/install)

当前使用 ESLint 10 和 TypeScript 6.0.3。原初始化的 TypeScript 7 超出当前 `typescript-eslint` 支持范围，因此已调整到兼容版本。Node.js 版本要求同步见 `package.json`。 [typescript-eslint 兼容范围](https://typescript-eslint.io/users/dependency-versions/)

## 路径别名与 shadcn/ui

`@` 指向 `src/`，在 `vite.config.ts` 的 `resolve.alias` 与 `tsconfig.json` 的 `compilerOptions.paths` 中同时配置。跨目录导入使用 `@/...`，组件同目录的样式与辅助模块使用相对路径。

```tsx
import { Button } from '@/components/ui/Button/Button'
import { cn } from '@/lib/utils'
import styles from './Example.module.css'
```

shadcn/ui 已通过 CLI 初始化，采用 Radix Nova、neutral 基础配色、CSS 变量和本地 Geist Variable 字体。应用已有蓝色主色变量继续用于当前界面。配置位于 `components.json`，样式入口为 `src/styles/globals.css`，公共工具入口为 `src/lib/utils.ts`。

当前已有 `Button/Button.tsx`、`Button/Button.module.css` 和 `Button/buttonVariants.ts`。变体定义独立导出以支持 Fast Refresh，组件文件只导出组件。需要带按钮外观的导航入口时使用 `Button asChild` 包裹 `NavLink`。

添加组件时先从 shadcn/ui 获取源码，再按本项目同名目录规范整理。以 Input 为例，在 PowerShell 中执行以下命令。

```powershell
npx shadcn@latest add input --path src/components/ui/Input
Move-Item -LiteralPath ./src/components/ui/Input/input.tsx -Destination ./src/components/ui/Input/Input.tsx
New-Item -ItemType File -Path ./src/components/ui/Input/Input.module.css
```

随后把组件专属样式写入并导入 `Input.module.css`，通过 `@/components/ui/Input/Input` 使用。若生成代码引用其他 UI 组件，将导入路径更新为对应的 PascalCase 同名目录。一个生成文件包含多个组件时，各组件分别整理到同名文件夹，公共变体函数等辅助逻辑放在普通 TS 模块中。生成器提供的 Tailwind 工具类继续保留。整理后运行 `npm run format` 和 `npm run check`。 [shadcn/ui Vite 指南](https://ui.shadcn.com/docs/installation/vite)

## 前端规范

- **目录和组件。** 业务目录按需创建，具体归属见下方目录规范。项目自定义组件使用 PascalCase，文件夹与组件同名，例如 `HomePage/HomePage.tsx` 和 `HomePage/HomePage.module.css`。页面组件同样遵循此约定。
- **样式。** 布局、间距和常用排版优先用 Tailwind。组件专属规则写在同目录的 CSS Module 中，类名用 lower camelCase，例如 `.pageLink`，通过 `styles.pageLink` 引用。Vite 使用 `localsConvention: 'camelCaseOnly'` 和 `generateScopedName: '[name]**[local]**_[hash:base64:8]'`。全局颜色变量集中在 `src/styles/globals.css`。原则上避免行内样式与 CSS-in-JS。 [Tailwind Vite 指南](https://tailwindcss.com/docs/installation/using-vite) · [Vite CSS Modules](https://vite.dev/config/shared-options.html#css-modules)
- **路由。** 入口在 `src/router/index.tsx`。站内导航统一使用 `NavLink`。未匹配路由和 Loader、Action 或页面渲染抛出的错误统一由根路由 `errorElement` 接管。错误页展示面向用户的提示和状态码，内部异常信息留在诊断渠道。 [React Router NavLink](https://reactrouter.com/api/components/NavLink) · [React Router useRouteError](https://api.reactrouter.com/v7/functions/react-router.useRouteError.html)
- **全局状态。** 新的 Zustand Store 统一通过 `src/stores/createAppStore.ts` 创建，默认启用 Immer，开发环境启用 Zustand DevTools。组件用 selector 订阅所需字段，跨组件共享的状态和操作按业务聚合。 [Zustand Immer](https://zustand.docs.pmnd.rs/reference/integrations/immer-middleware.html)
- **请求。** AJAX 统一使用 `src/api/apiClient.ts` 导出的 Axios 实例，禁止在业务代码中使用 `fetch` 或直接调用 `XMLHttpRequest`。默认 API 基地址为 `/api`，可通过 `.env.local` 的 `VITE_API_BASE_URL` 覆盖。Vite 会把该值写入前端产物，配置变更后需重新构建。 [Axios 实例](https://axios.rest/pages/advanced/create-an-instance)

## 文件结构与归属

本项目确定采用按职责分层、层内按业务域组织的目录结构。公共基础目录在初始化阶段预留，页面、组件、API 与 Store 的具体业务目录随需求创建。空目录通过 `.gitkeep` 纳入 Git，首次增加实际文件时可删除该目录的占位文件。

结构取舍参考 Bulletproof React 的共享目录和 API 集中管理方式，以及 Feature-Sliced Design 的依赖方向与按需分层原则，并结合本项目已经确定的 `pages/`、`router/`、`stores/`、`api/` 落位。以下为本项目的具体约定。 [Bulletproof React](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md) · [Feature-Sliced Design](https://feature-sliced.design/docs/reference/layers)

`node_modules/` 和 `dist/` 为本机依赖与构建产物，目录树中省略。树中的预留空目录均已创建。

```text
frontend/
├── deploy/
│   └── nginx.conf
├── public/
│   └── static/
│       ├── audio/
│       ├── downloads/
│       ├── fonts/
│       ├── icons/
│       ├── images/
│       └── videos/
├── src/
│   ├── api/
│   │   └── apiClient.ts
│   ├── assets/
│   │   ├── audio/
│   │   ├── fonts/
│   │   ├── icons/
│   │   ├── images/
│   │   └── videos/
│   ├── components/
│   │   └── ui/
│   │       └── Button/
│   │           ├── Button.tsx
│   │           ├── Button.module.css
│   │           └── buttonVariants.ts
│   ├── config/
│   ├── constants/
│   ├── hooks/
│   ├── layouts/
│   ├── lib/
│   │   └── utils.ts
│   ├── pages/
│   │   ├── AboutPage/
│   │   │   ├── AboutPage.tsx
│   │   │   └── AboutPage.module.css
│   │   ├── ErrorPage/
│   │   │   ├── ErrorPage.tsx
│   │   │   └── ErrorPage.module.css
│   │   └── HomePage/
│   │       ├── HomePage.tsx
│   │       └── HomePage.module.css
│   ├── router/
│   │   ├── actions/
│   │   ├── loaders/
│   │   ├── routes/
│   │   └── index.tsx
│   ├── stores/
│   │   └── createAppStore.ts
│   ├── styles/
│   │   └── globals.css
│   ├── testing/
│   │   ├── fixtures/
│   │   └── mocks/
│   ├── types/
│   ├── utils/
│   ├── main.tsx
│   └── vite-env.d.ts
├── .gitignore
├── .prettierignore
├── .prettierrc.json
├── components.json
├── eslint.config.js
├── index.html
├── package.json
├── package-lock.json
├── README.md
├── tsconfig.json
└── vite.config.ts
```

| 内容           | 固定位置与职责                                                                                                                                                                                                     | 增加时的例子                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| 页面           | `src/pages/<PageName>/`，组合页面与页面专属交互，路由导入页面入口                                                                                                                                                  | `pages/TopicPage/TopicPage.tsx` 与 `TopicPage.module.css`                                    |
| 页面私有组件   | 所属页面内的 `components/<ComponentName>/`，供该页面使用                                                                                                                                                           | `pages/TopicPage/components/TopicHeader/TopicHeader.tsx` 与同目录的 `TopicHeader.module.css` |
| 公共基础组件   | `src/components/ui/<ComponentName>/`，放置 shadcn/ui 基础组件，按需安装，安装后按同名目录约定整理导入与样式                                                                                                        | `components/ui/Button/Button.tsx` 与 `Button.module.css`                                     |
| 公共业务组件   | `src/components/<ComponentName>/`，用于多个页面共享的业务 UI                                                                                                                                                       | `components/SourceCard/SourceCard.tsx` 与 `SourceCard.module.css`                            |
| 页面布局       | `src/layouts/<LayoutName>/`，组织共享页头、侧栏、内容容器和 Outlet                                                                                                                                                 | `layouts/WorkspaceLayout/WorkspaceLayout.tsx` 与 `WorkspaceLayout.module.css`                |
| 路由           | `src/router/index.tsx` 创建并导出唯一 Router；路由声明放在 `router/routes/<domain>.tsx`，复杂数据加载放在 `router/loaders/<domain>.ts`，路由提交逻辑放在 `router/actions/<domain>.ts`，其中网络请求调用 Axios 模块 | `router/routes/topic.tsx`、`router/loaders/topic.ts` 与 `router/actions/topic.ts`            |
| Zustand        | `src/stores/createAppStore.ts` 提供统一中间件；具体业务状态按域放在 `stores/<domain>/use<Domain>Store.ts`，状态类型放在同域的 `types.ts`                                                                           | `stores/topic/useTopicStore.ts`                                                              |
| Axios          | `src/api/apiClient.ts` 负责实例配置；接口按域放在 `api/<domain>/<domain>Api.ts`，请求与响应类型放在同目录 `types.ts`                                                                                               | `api/topic/topicApi.ts` 与 `api/topic/types.ts`                                              |
| 公共 Hooks     | `src/hooks/`，放置跨页面复用的 React Hooks                                                                                                                                                                         | `hooks/useMediaQuery.ts`                                                                     |
| 环境与运行配置 | `src/config/`，集中解析环境变量、配置 API 地址与功能开关                                                                                                                                                           | `config/env.ts`                                                                              |
| 公共常量       | `src/constants/`，放置共享且固定的配置值                                                                                                                                                                           | `constants/pagination.ts`                                                                    |
| 第三方集成     | `src/lib/`，放置第三方库的配置与适配；Axios 统一由 `api/apiClient.ts` 管理                                                                                                                                         | `lib/utils.ts` 可放 shadcn/ui 的 `cn` 工具                                                   |
| 公共类型       | `src/types/`，放置多业务域共享的 TypeScript 类型                                                                                                                                                                   | `types/pagination.ts`                                                                        |
| 公共工具       | `src/utils/`，放置与 React 和 UI 无关的纯函数                                                                                                                                                                      | `utils/formatDate.ts`                                                                        |
| 测试辅助       | `src/testing/fixtures/` 保存测试样例，`src/testing/mocks/` 保存模拟响应与依赖替身                                                                                                                                  | 测试文件就近放为 `*.test.ts` 或 `*.test.tsx`                                                 |
| 全局样式       | `src/styles/globals.css` 管理 Tailwind 入口、颜色变量和全局基础规则                                                                                                                                                | 组件样式仍就近放在 CSS Module                                                                |
| 源码资源       | `src/assets/<类别>/`，通过 import 使用并进入 Vite 构建流程                                                                                                                                                         | `src/assets/images/`                                                                         |
| 固定 URL 资源  | `public/`，详细规则见下一节                                                                                                                                                                                        | `public/static/images/`                                                                      |

基础目录已经预留，表中的 Topic、SourceCard、WorkspaceLayout 等名称仅用于说明归属，对应业务代码随需求创建。测试辅助目录已预留，测试运行器与脚本在引入测试时配置。

组件目录统一命名为复数 `components`。所有组件与 Layout 均遵循“同名文件夹 + 同名 TSX + 同名 CSS Module”。页面私有的 Hook、工具和类型分别放在该页面的 `hooks/`、`utils/`、`types.ts`，首次跨页面复用时再提取至公共目录。组件 Props 可直接定义在该组件 TSX 中。

环境变量解析统一落在 `config/`，固定值落在 `constants/`，第三方库适配落在 `lib/`，通用纯函数落在 `utils/`。例如 shadcn/ui 的 `cn` 留在其约定的 `lib/utils.ts`，业务格式化函数放在 `utils/`。

页面和共享组件可调用 Store 与 API 模块。Store 和 API 模块保持 UI 无关，API 模块负责请求和返回类型，页面或 Store 负责加载状态与用户反馈。组件本地状态使用 React state，跨组件共享状态进入 Store。持久化按具体状态的需求启用，现有 Store 工厂默认使用 Immer 和开发环境 DevTools。

依赖方向从入口、路由到页面与 Layout，再到公共组件及状态、请求等基础模块。公共基础组件保持业务无关，公共模块保持页面无关。跨业务域协作优先由页面或业务 Hook 组合，避免 API、Store 和页面之间形成循环依赖。普通模块直接导入实际文件，路由使用 `index.tsx` 作为明确入口。

除组件目录与 TSX 文件采用 PascalCase 外，普通 TypeScript 模块采用 lower camelCase。组件内部 CSS 类名继续使用 lower camelCase。可复用组件先从现有公共组件查找，基础交互组件按项目约定使用 shadcn/ui。

CSS Modules 会将模板展开后的星号和点转成连字符，产物中的类名类似 `HomePage-module--pageLink--_6KAWuF3b`。

创建 Store 的示例

```ts
// 文件位置示例为 src/stores/example/useExampleStore.ts
import { createAppStore } from '@/stores/createAppStore'

interface ExampleState {
  count: number
  increment: () => void
}

export const useExampleStore = createAppStore<ExampleState>()('example', (set) => ({
  count: 0,
  increment: () =>
    set((draft) => {
      draft.count += 1
    }),
}))
```

## public 目录

Vite 将 `public/` 下的资源原样复制到 `dist/` 根目录。仅将需要固定 URL 或保留原文件名的公开资源放在这里。

| 位置                       | 约定                                                                            |
| -------------------------- | ------------------------------------------------------------------------------- |
| `public/` 根目录           | 放置有固定 URL 的站点文件，例如 `favicon.ico`、`robots.txt`、`site.webmanifest` |
| `public/static/images/`    | 需要固定 URL 的图片，例如对外引用的分享图                                       |
| `public/static/icons/`     | 需要固定 URL 的图标与站点图标变体                                               |
| `public/static/fonts/`     | 需要固定 URL 的字体                                                             |
| `public/static/audio/`     | 需要固定 URL 的音频                                                             |
| `public/static/videos/`    | 需要固定 URL 的视频                                                             |
| `public/static/downloads/` | 供用户直接下载的公开文件                                                        |
| `src/assets/<类别>/`       | 应用使用并通过 import 引用的图片、图标、字体、音视频，进入构建资源图            |

资源优先通过源码 import 使用，需要固定文件名或公开路径时放在 `public/`。同一资源根据引用方式选择一个位置。例如 `public/static/images/round-table.webp` 在页面中引用为 `/static/images/round-table.webp`。资源文件名和资源分类目录统一使用小写 kebab-case，路径区分大小写。

保留 `/assets/` 给 Vite 的带哈希产物，`public/` 中的内容可被公开访问。当前使用 `.gitkeep` 保留分类目录。 [Vite public 目录](https://vite.dev/guide/assets.html#the-public-directory)

## Nginx 部署

`deploy/nginx.conf` 是独立 Nginx 实例的配置。它使用 Nginx 安装目录内的 `frontend-dist/`，监听 `8080`，并通过 `try_files` 将页面路径交给 React Router。 [Nginx try_files](https://nginx.org/en/docs/http/ngx_http_core_module.html#try_files)

以 Windows 为例，先准备一个专用于该前端的 [Nginx 解压目录](https://nginx.org/en/download.html)。在 `frontend/` 中运行以下 PowerShell 命令，并替换 `$nginxDir`：

```powershell
npm ci
npm run build

$nginxDir = 'C:/nginx'
$siteDir = Join-Path $nginxDir 'frontend-dist'
New-Item -ItemType Directory -Path $siteDir -Force | Out-Null
Copy-Item -LiteralPath ./deploy/nginx.conf -Destination "$nginxDir/conf/nginx.conf" -Force
Copy-Item -Path ./dist/* -Destination $siteDir -Recurse -Force

Push-Location $nginxDir
try {
    .\nginx.exe -t
    if ($LASTEXITCODE -eq 0) {
        Start-Process -FilePath .\nginx.exe -WindowStyle Hidden
    }
} finally {
    Pop-Location
}
```

在浏览器访问 `http://localhost:8080/home`。直接打开或刷新 `/about`、`/throw` 和未知路径均会加载应用。页面的 404 和 500 由客户端渲染，Nginx 的 SPA 回退响应为 HTTP 200。缺失的静态资源返回 HTTP 404。接入同源后端时，将 `/api`、`/api/` 的占位响应替换为实际的反代配置。

部署更新后，从 Nginx 目录执行 `.\nginx.exe -t` 检查配置，再执行 `.\nginx.exe -s reload`。停止实例时执行 `.\nginx.exe -s quit`。
