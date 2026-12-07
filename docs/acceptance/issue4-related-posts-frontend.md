# Issue #4 相关帖子前端接入验收

验收日期：2026-12-06（北京时间）。分支：`codex/related-posts-frontend`。基线：PR #8 / `codex/related-posts-api` 的 `78e35531067e3f3ab075d319afbf713852bcd80e`。

## 结论与范围

本轮完成前端接入、状态管理、组件测试、实际 Mock HTTP 联调及页面检查。六项要求的前端工程命令均通过，90 项测试通过。仅以 PR #8 对应后端的 Mock 模式验收；未验证真实知乎 API，不以测试通过替代真实内容质量验收。Issue #4 保持打开，等待人工验收。

后端业务代码、OAuth、Issue #5/#6 均未修改；PR #7/#8 原有提交未改动。未合并、未部署，未使用真实凭证。

## 修改文件及作用

| 文件 | 作用 |
| --- | --- |
| frontend/src/api/topics/relatedPostsApi.ts | 复用 apiClient，固定 limit=3；完整响应、必填字段、知乎 URL 校验与去重 |
| frontend/src/hooks/useRelatedPosts.ts | 七种状态、取消请求、防旧结果覆盖、有限自动重试和手动重试 |
| frontend/src/hooks/useRelatedPosts.test.tsx | Hook 生命周期、错误、响应校验、URL、安全与数量测试 |
| frontend/src/components/DiscussionNav/DiscussionNav.tsx | 仅相关帖子区域增加模式、失败与重试展示；Mock 卡片不可点击 |
| frontend/src/components/DiscussionNav/DiscussionNav.module.css | 相关区域样式，沿用 CSS 变量，不改罗盘几何和导航整体布局 |
| frontend/src/components/DiscussionNav/DiscussionNav.test.tsx | 模式、卡片、无字装饰、安全链接、键盘重试等展示测试 |
| frontend/src/pages/RoomPage/RoomPage.tsx | 将完整 Hook 状态传入 DiscussionNav，仅两处引用调整 |
| frontend/scripts/test-integration.mjs | 保留现有联调，新增 PR #8 Mock HTTP、有/无结果、手机抽屉和截图检查 |
| docs/前端-待接入-相关帖子接口.md | 修正已过时的待接入事项，说明当前行为与剩余验收 |
| docs/acceptance/issue4-related-posts-frontend.md | 本报告 |
| docs/acceptance/issue4-related-posts-frontend/ | 三张截图、Mock HTTP 结果与机器检查报告 |

未引入依赖。Windows 新 worktree 的既有 CRLF 导致格式检查告警，已仅作 LF 规范化；逐项核对 Git 内容差异，提交清单排除无实质变化文件，未全仓格式化。其他 worktree 的 87 个受保护文件 SHA-256 核对无变化。

## Hook 状态与请求生命周期

返回 `status/posts/mode/query/generatedAt/errorCode/errorStatus/retryable/retry`。未收到响应的元数据保持 undefined，不虚构 live 模式或时间。

- idle：空议题，无请求。
- loading：新议题或手动重试立即清除旧帖子、旧模式和旧错误。
- ready：响应校验成功且有帖子，按 ID/规范 URL 去重，最多三条。
- empty：HTTP 200 且没有帖子，保留无字装饰。
- unsupported：只由现有 errors.ts 的 ENDPOINT_NOT_FOUND 触发，不使用会话永久禁用哨兵。
- error：其他错误有独立提示，不伪装成空结果。

请求使用 AbortController，议题切换和卸载取消请求，取消也会清理 600ms 退避定时器。请求身份同时区分议题与重试轮次，A→B→A 不短暂恢复旧 A。即使运输层忽略取消，旧响应也不更新当前结果。

响应必须有合法 mode、与请求一致的 query、可解析的 ISO 时间和 items 数组；每条必须有 id/type/title/url。格式不合法显示 MALFORMED_RESPONSE，不默默吞成空列表。live/fallback 仅接受 HTTPS 知乎具体 question/answer/article 路径，不接受首页、外站、伪域名、凭证 URL 或类型与路径不匹配的条目。

## 错误处理

| 场景 | 状态与交互 |
| --- | --- |
| 裸 404、无业务错误码 | errors.ts 转为 ENDPOINT_NOT_FOUND → unsupported，保留装饰 |
| 带业务码的 404 | 保留业务错误 → error，不禁用下一议题 |
| 400 / INVALID_REQUEST | 参数错误提示，建议修改问题，无原参数重试 |
| 401 / 403 | 内容授权或访问错误，不暗示需 OAuth；不会永久禁用后续请求 |
| 429 | 明确限流；不自动重试，用户可稍后手动重试 |
| 500 / 502 / 503 | 服务或上游错误；手动重试 |
| NETWORK_ERROR / REQUEST_TIMEOUT | 最多自动重试一次，600ms 退避；仍失败提供手动重试 |
| 取消请求 | 不显示错误，不更新过期状态 |
| MALFORMED_RESPONSE | 明确数据格式错误，无自动重试；换题仍可请求 |

页面只显示安全固定文案，不显示后端 details、原始异常信息或敏感内容。

## 模式展示与无障碍

- live 显示“实时检索”，卡片为真实知乎外链：类型、标题、外链图标，整卡可键盘聚焦，target=_blank，rel=noopener noreferrer。
- mock 显示“演示数据”，保留测试标题，卡片为非链接元素。即使 Mock URL 合法也不伪装成真实来源，example.invalid 没有点击入口。
- fallback 显示“兜底数据”，仅经同样校验的真实知乎链接可点击。当前后端没有兜底数据路径，此分支由单元测试验证。
- generatedAt 通过模式标识的 title 提供，避免额外挤占栏位。
- loading/empty/unsupported 保留原 RoomOrnament。错误用 role=alert，模式用 role=status，重试为原生 button，可键盘激活。移动端抽屉和 Escape 保留。

## 自动化测试

在 frontend 目录执行，全部退出码为 0：

| 命令 | 实际结果 |
| --- | --- |
| npm run check | TypeScript、ESLint、Prettier 全部通过 |
| npm test | 8 个文件，90/90 项通过 |
| npm run build | TypeScript + Vite 生产构建通过，2367 modules |
| npm run verify:page | 5 路由通过，failures=[]、warnings=[] |
| npm run audit:responsive | 6 尺寸 × 4 路由 = 24 组合通过，failures=[]、warnings=[] |
| npm run test:integration | 8 组实际 HTTP/浏览器检查通过 |

新增测试覆盖：live 三条与空数组、mock 有/无结果及不可点击、fallback 标识、只有 ENDPOINT_NOT_FOUND 为 unsupported、401/429/网络错误不禁用、网络/超时一次自动重试、429 手动重试、卸载/取消/切题防过期回写、切题立即清旧、A→B→A、退避定时器清理、无效结构与外链、重复去重、最多三条及键盘重试。

页面验证：大厅、提问、圆桌全景、子观点、404。响应式尺寸为 320×720、390×844、667×375、820×1180、1280×800、1440×900。无横向溢出及未捕获页面异常。保留原有非本任务按钮的尺寸，未扩展到无关视觉整改。

机器结果：[checks.json](issue4-related-posts-frontend/checks.json)。完整原始运行日志及其余页面截图保留在仓库外本轮工作目录，未上传运行缓存、个人路径或凭证。

## 实际 Mock HTTP 联调

后端直接使用当前继承的 PR #8 代码。测试进程强制 MOCK_MODE=true，凭证为空，上游地址设为不可用的本机端口以防意外外联；没有使用真实 .env。后端与生产预览仅监听回环地址，使用 8791/5185，避免占用或停止用户此前的 8787/5173 服务。

前端使用构建后的 Vite preview，代理到测试后端，不改仓库代理配置。测试脚本通过 BASE 指向 5185，页面检查通过 VERIFY_BASE_URL 指向同一地址（verify 的 settle 调为 3000ms 等待异步结果）。生产预览避免把开发 StrictMode 的额外 effect 周期混入本次请求计数。前端没有 page.route、浏览器注入响应或静态数据代替真实 HTTP。

| GET /api/topics/related-posts，limit=3 | HTTP | mode | items |
| --- | --- | --- | --- |
| query=人工智能行业的发展趋势 | 200 | mock | 3 |
| query=mock:no-results | 200 | mock | 0 |

实际响应包含 Mock question/answer/article，各卡片显示类型及标题；演示标识可见，没有 example.invalid 可点击链接。空结果区域文字为空、RoomOrnament 存在。手机抽屉可打开及 Escape 关闭，横向无溢出。原有大厅推荐、建任务/轮询、观点呈现、URL 编码、取消返回编辑等联调仍通过。

[实际 HTTP 响应及通过项目](issue4-related-posts-frontend/mock-http-report.json)。这些结果只证明 Mock 协议与页面链路，不证明知乎真实检索或 AI 语义质量。

## 页面截图

已人工查看截图，检查模式标签、三个不可点击卡片、手机抽屉及空结果装饰；截图全部来自上述真实 Mock HTTP 流程。

桌面（1440px，完整页面）：

![桌面 Mock 相关帖子](issue4-related-posts-frontend/related-mock-desktop.png)

手机（390×844，右侧抽屉）：

![手机 Mock 相关帖子](issue4-related-posts-frontend/related-mock-mobile.png)

空结果（保留无字装饰）：

![空结果桌面](issue4-related-posts-frontend/related-empty-desktop.png)

## 尚未完成与限制

1. 未调用真实知乎 API，未消耗配额；真实 live 返回、知乎原文打开及真实内容质量需另行少量人工验收。
2. Live/Fallback、错误响应与重试分支以单元测试覆盖，未声称存在实际 fallback 上游或已完成真实限流测试。
3. 本轮复用 PR #8 Mock 后端。后续合并叠加 PR 时需由维护者协调基线；本轮不改 PR #7/#8、不合并、不关闭 Issue #4。
4. 依赖安装报告既有 5 项 audit 问题（4 moderate、1 critical），本轮未改依赖或运行无关自动修复；需另行依赖审计。
