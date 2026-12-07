# Issue #4：相关帖子后端接口验收报告

日期：2026-12-06。开发分支：`codex/related-posts-api`。
叠加基线：PR #7 分支 `codex/backend-engagement-ranking` 的 `3fcd8152470957645a1318cada68d1db483fe10e`。

## 交付范围

新增 `GET /api/topics/related-posts?query=<议题原文>&limit=3`。本轮只做后端、测试和文档；前端业务、useRelatedPosts、DiscussionNav、Issue #5/#6、OAuth、AI、PR #7 既有检索实现均未修改。Issue #4 仍需前端接入，不应关闭。

| 修改文件 | 内容 |
|---|---|
| `backend/src/routes/topics.ts` | GET 路由，统一交给现有 AppError/errorHandler |
| `backend/src/services/relatedPostsService.ts` | 参数、搜索/问题链接模式、URL 校验、排序、去重、Mock |
| `backend/src/app.ts` | 注册 topicsRouter |
| `backend/test/relatedPosts.test.mjs` | 14 项新增本地 HTTP 回归测试 |
| `backend/package.json` | 将新测试纳入 npm test |
| `backend/README.md` | 接口、错误、模式与请求示例 |
| `docs/前端-待接入-相关帖子接口.md` | 修正过时接入说明并列出前端剩余工作 |
| `docs/acceptance/issue4-related-posts-backend.md` | 本报告 |

## 核心逻辑与契约

- query trim 后必须是 1–300 字符；limit 默认 3，仅允许十进制整数 1、2、3。空值、超长、非法数字和重复参数通过 AppError 返回 400/INVALID_REQUEST，校验失败不访问上游。
- 普通议题复用 `ZhihuClient.search(query, 10)`。使用内置 Intl.Segmenter 提取中英文关键词，排除功能词；标题命中权重 3、摘要命中权重 1，赞同数只作为次级排序，同分稳定保留 API 顺序。无关键词命中就不返回，不用不相关高赞内容凑数。reason 只说明相关性，不表达支持/反驳。
- 仅接受明确 HTTPS 知乎 question/answer/article 路径，去掉查询参数与片段。ID 从 URL 中的数字串派生，避免大数字精度丢失；规范 URL 去重后截断到 limit。拒绝首页、外站、伪域名、带凭证或非标准端口 URL，未直接请求任何议题中的任意外部地址。
- 问题链接模式先调用 `questionAnswers(questionUrl, 10, 0)`，只收该问题下的回答，再按既有请求间隔调用 `search(questionUrl, 10)` 核对原标题。上游回答摘要无独立标题时，只能沿用该问题实际搜索返回的标题；仍无标题就排除，不能生成通用假标题。准确作者只从同一回答记录补充，不继承问题作者。
- id/type/title/url 为必有字段；excerpt/author/voteUpCount 等只提供实际可得值，0 票保留。只做 HTML/空白清洗，没有 AI 改写；EditTime 不作为发布时间，publishedAt 保持缺失。空相关列表为 HTTP 200/items: []。
- Mock 返回明确 mock 模式和 [Mock] 测试帖子，`mock:no-results` 是文档化的空场景。Mock 链接使用保留域 example.invalid，而不是伪造真实知乎引用，也不复用搜索页推荐。前端必须标示模式，不能把 Mock 当作证据。
- 当前没有缓存或静态兜底，因此不产生 fallback。Live 上游失败或无密钥直接按既有错误机制返回，不以空列表/Mock 掩盖故障；上游 HTTP 500 映射为原项目 502。

## 一、自动化结果

| 检查 | 结果 |
|---|---|
| `npm run typecheck`（backend） | 通过 |
| `npm test`（backend） | 30/30，通过，0 失败 |
| `npm run build`（backend） | 通过 |
| `git diff --check` | 通过 |

包含 PR #7 原有 16 项及本次新增 14 项。新增测试实际经过 Express 路由和回环 HTTP 替身，覆盖：

1. 正常搜索、关键词优先和赞同数次序，最多三条；
2. question/answer/article 映射、去重、稳定大数字 ID；
3. 问题链接优先 questionAnswers、原样参数和真实标题补全；
4. 外站、伪域名、凭证型 URL 不触发问题接口；
5. 无结果/不相关内容/空回答均 200 空数组；
6. query/limit、重复参数校验；
7. Mock 的确定性有/无结果，无上游请求；
8. 429、401、500 的现有错误映射和无伪 fallback；
9. 缺少 Access Secret 时 503，零上游请求；
10. 缺失字段不补造、零票、无效 URL/标题、HTML 清洗；
11. 回答没有可核对标题时为空，不造标题；
12. 回答已取到但标题补全失败时继续报告真实错误；
13. 畸形 Items 结构返回安全错误；
14. 中文功能词和英文子串误匹配回归。

## 二、Mock HTTP 联调结果

另在 `MOCK_MODE=true`、未配置 Access Secret、上游地址不可用的独立进程中，通过真实 Express 路由执行：

| query | HTTP | mode | items |
|---|---|---|---|
| 人工智能行业的发展趋势 | 200 | mock | 3 |
| mock:no-results | 200 | mock | 0 |

两种场景均通过，不调用上游。响应包含 query/items/generatedAt，条目类型分别为 question/answer/article。机器可读响应与命令日志保存在仓库外本地工作资料目录，未上传环境或凭证。

## 三、真实知乎 API 验证

**本轮未执行真实知乎 API 请求，真实配额消耗为 0。** 所有内容与错误响应均来自本地替身；测试中的 live 仅表示代码分支，不能当成真实知乎验收。此前独立 worktree 的真实搜索联调资料完整保留，但它不能替代这个新端点、问题标题补全或相关性质量的真实验证。本轮未读取、复制或提交真实凭证，没有调用 AI。

## 四、尚未完成及前端负责人交接

- 前端需消费 mode/query/generatedAt 并展示 live/mock/fallback 状态，不能只读取 items。
- useRelatedPosts 的 unsupported 只能在确认路由不存在时设置；401、429、网络错误等不可永久禁用会话后续请求。需处理有限重试/退避、取消和切换议题的过期响应。
- 展示层区分空结果和请求错误；空列表保留原装饰，Mock 不能标作真实来源或把其测试链接当知乎原文。
- 完成右侧最多三条卡片的有/无结果与异常状态页面联调，再另行安排少量真实 API 及链接访问核验。
- 关键词排序为启发式，未用真实检索评估其相关性；问题模式只用第一页 10 条，不保证代表全部回答。上游缺少元数据时宁可少返回。
- 不新增缓存、不更改认证协议、不重构其他成员模块，也不宣称 AI 语义或全产品质量已通过。

## 分支与发布边界

本报告为提交前验收记录。新功能提交到 codex/related-posts-api，PR 以 codex/backend-engagement-ranking 为 base；未直接提交 PR #7 原分支，不合并、不部署。Issue #4 保持打开，最终提交和 PR 地址以交付回复及 GitHub 记录为准。
