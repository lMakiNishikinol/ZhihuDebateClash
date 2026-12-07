# Issue #4：真实知乎 API 与页面最终验收

验收日期：2026-12-06（北京时间）。分支：`codex/related-posts-frontend`。PR：[#9](https://github.com/lMakiNishikinol/ZhihuHackathon/pull/9)，目标 `codex/related-posts-api`。本轮运行代码为 `51af20940e1dd4ba6be4074708d85388e04f55ae`，后端继承 PR #8 的 `78e35531067e3f3ab075d319afbf713852bcd80e`。

## 最终收口：V2.1历史窗口回放修复（2026-12-06）

本轮只使用第七阶段历史候选进行本地回放，没有再次调用知乎API、AI或打开原文；旧报告、证据和标签不变。后端修复提交4216de4c8d30f1115e0cb4f2d2673231d1ead41c，经正常双亲merge提交3297813676d88a18efa1ef2746fda6e67ac2217f进入前端分支，保留原a2d5cf0历史，不强推。PR #9目标仍codex/related-posts-api。

- 融资：将深度学习保护为完整概念；融资行为和AI/大模型等行业词须有同字段、80字符局部关系支持，保留课程/培训与明确否定控制，不添加公司白名单、不下调所有查询覆盖门槛。历史窗口从0条变3条，目标真实融资候选进入结果。
- Rust：用有多任务/同时性证据的异步任务、异步状态、同时等待补充并发概念，Rust和内存要求不变。真实“100万个任务同时等待”文章被识别并入选。
- 排序：移除0.06类型奖励，相关性优先、互动分其次，仅完全同分才作类型平局。原2赞G1回答退出前三，36赞相关文章保留；趋势三条及顺序不变。
- 验证：backend typecheck、44/44测试、build、evaluate:relevance、git diff --check通过。原17例指标不变，已见22例MRR由0.97619到1、NDCG由0.84072到0.85436，其他主要指标未退化。没有改标签或原门槛；已见集合不能称新盲测。

[完整修复验收与文件清单](issue4-related-posts-live/v2-live/followup-fix.md) · [真实历史窗口前后回放](issue4-related-posts-live/v2-live/followup-replay.json) · [已见合成集本轮指标](issue4-related-posts-live/v2-live/followup-metrics.json)。旧baseline、旧comparison和17/22例冻结SHA保持不变。

前端业务源码/脚本未改，后端目录与PR #8最新代码一致。合并时有一次仅因已核对的LF/CRLF状态被Git保护拦下，确认无内容修改后正常合并成功，没有未解决冲突；未使用覆盖式恢复、stash或强推。前端worktree额外编译一次合并后后端以避免旧dist，未重复运行整套前端测试。

当前无本地工程阻塞。仍有规则语义局限、同问题多个回答可能同时出现，以及此前40362原文访问限制；本轮没有重试真实验证，不能据此宣称原文可读性通过。两个PR保持打开，等待最终合并审核，不部署、不关闭Issue #4。

---

## 第七阶段：V2三题真实数据验收（2026-12-06）

本轮执行前确认远程HEAD仍06aa2c8，包含后端8097955且默认V2。独立127.0.0.1:8792服务显式MOCK_MODE=false，health实际200/mockMode=false。固定三题各一次GET、共3次Search(Count=10)，AI任务0；没有重试、换词或修改算法。

| 查询 | HTTP/mode | 返回数 | 内容评级 | P@3 | RR@3 |
| --- | --- | --- | --- | --- | --- |
| 人工智能行业的发展趋势 | 200/live | 3 | G3,G3,G3 | 1.0000 | 1.0000 |
| 深度学习 融资 | 200/live | 0 | 空 | 0.0000 | 0.0000 |
| Rust 并发 内存 | 200/live | 3 | G3,G1,G3 | 0.6667 | 1.0000 |

三题宏P@3=55.56%，MRR@3=0.6667，空结果1/3=33.33%，返回G0数量0。评级由本助手按标题与实际完整摘要审阅，未独立真人复核；不表示事实正确或原文已读。不计算Recall，不外推为知乎全站准确率。

融资题同次窗口有企业融资内容，却因V2要求“深度/学习/融资”字面全覆盖而全被过滤；Rust有“任务同时等待”的内存文章缺少字面“并发”被拒绝。Rust第二条G1提前也暴露词面同分下多样性软偏好的风险；该回答只有2赞，不能归因为高赞压制。

行业趋势第一条原文HTTP403/40362，立即停止后续原文打开；融资没有第一条，Rust按停止规则未打开。只调用一次显式goto，浏览器记录两条403主文档事件，无显式刷新/重试。原文可读性未通过，不能把URL结构有效当作可访问。

[本阶段完整报告](issue4-related-posts-live/v2-live/report.md) · [真实解析响应与脱敏窗口](issue4-related-posts-live/v2-live/evidence.json) · [逐条评级及统计](issue4-related-posts-live/v2-live/ranking-review.json) · [原文检查](issue4-related-posts-live/v2-live/link-check.json)。完整原始解析快照只在仓库外G盘保留，公开摘要片段有明确截断标记；历史evidence和报告证据不覆盖。

**API契约三题通过；语义质量发现问题、原文受限，不能宣布全面验收通过。** 仅更新验收资料，不改V2或AI，不读写前端业务；保持Issue打开、不合并、不部署，等待人工审核。

---

## 第六阶段：同步后端 V2 后的完整前端回归（2026-12-06）

**结论：已将最新 PR #8 后端正常合并到前端分支；要求的七个前端命令与 git diff --check 全部通过。** 本轮只有 Mock HTTP 与离线历史响应回放，没有真实知乎/AI调用，不构成新的真实数据质量验收。

### 分支同步与被测提交

| 项目 | SHA / 状态 |
| --- | --- |
| 同步前前端 HEAD | fa3e28c0a0b94ba0cc780120c706907fa670a32f |
| 本轮最新后端 PR #8 HEAD | 8097955ea668ab522e9a74b9ac5f333df30c6998 |
| 合并后、运行本次测试的代码 HEAD | 501b8db6152d6183a5806d7981d72bb403bd5e49 |
| 合并提交第一父 | fa3e28c0a0b94ba0cc780120c706907fa670a32f |
| 合并提交第二父 | 8097955ea668ab522e9a74b9ac5f333df30c6998 |
| PR #9 分支 / 目标 | codex/related-posts-frontend → codex/related-posts-api，目标不变 |
| 合并方式 | git merge --no-ff；不重写历史、不强推 |
| 冲突 | 自动合并成功，git ls-files -u 为空 |

fetch 前后确认前端与远程一致，工作区没有实质代码差异或暂存内容，既有 Windows 换行状态噪声不作为业务修改提交。合并后核实8097955为HEAD祖先，backend内容与远程后端分支完全一致，前端既有业务文件在合并中没有变化。最终报告提交后的最新 HEAD 由 PR #9 headRefOid 与交付说明记录；上述合并SHA标识本次被测业务代码。

Git在合并检出时将17个后端/文档文件转换为CRLF；逐个确认仅换行不同后，恢复为已提交Git blob的原始字节，未做业务改动或新增换行提交。原始数据集SHA保持048b58c0…8390；历史baseline及独立冻结集均保留。

### 测试环境与真实请求隔离

使用本合并分支重新构建的后端；显式 MOCK_MODE=true、Access Secret为空、dotenv默认查找指向不存在的非环境路径，上游地址固定为不可用的回环端口。后端仅绑定127.0.0.1:8791，健康接口实际返回 ok=true/mockMode=true。前端生产预览仅绑定127.0.0.1:5185，VITE_PROXY_TARGET指向8791。没有读取或复制真实.env、密钥、Token、Cookie，没有停止已有8787/5173服务。

集成命令BASE指向5185；页面检查VERIFY_BASE_URL指向同一预览，verify额外等待3000ms以收敛异步任务。历史响应回放脚本另用5187及仅本机HTTP fixture，脚本不连接正式后端或任何外部Provider，不发真实任务。测试独立进程在完成后关闭。

**Mock模式在服务入口返回演示数据，因此本轮HTTP验证的是“最新V2代码分支的接口/前端兼容性”，没有执行Live分支的V2候选评分，不能把它描述为V2真实排序已复验。** V2算法离线结果继承8097955及其验收报告；后续真实排序质量与原文可读性仍待单独授权测试。

### 全部工程检查结果

| 命令（frontend目录） | 实际结果 |
| --- | --- |
| npm run check | 通过，TypeScript/ESLint/Prettier通过 |
| npm test | 通过，9个文件，98/98项 |
| npm run build | 通过，2368 modules |
| npm run verify:page | 通过，5路由，failures=[]、warnings=[] |
| npm run audit:responsive | 通过，6尺寸×4路由=24组合，failures=[]、warnings=[] |
| npm run test:integration | 通过，9组真实本机HTTP/浏览器检查；health确认Mock |
| node scripts/test-related-posts-replay.mjs | 通过，历史响应离线回放，AI loading/error独立展示 |
| git diff --check | 通过 |

后端仅额外执行build以保证Mock进程使用合并后产物，没有发出真实检索或AI请求。[完整机器检查记录](issue4-related-posts-live/sync-v2/checks.json)。

### 功能、请求次数及桌面/移动回归

- 普通议题：Mock HTTP 200/mode=mock/items=3，类型、标题及演示标识可见，卡片不可点击example.invalid。mock:no-results：200/mode=mock/items=0，保留无字装饰。
- Live/Fallback标识、HTTPS知乎URL校验、最多3条、错误提示/重试、403、429不自动重试、取消及过期保护，由现有组件/Hook测试覆盖；不是本轮伪造真实上游错误或Fallback服务。
- 新增集成测试页面级计数：人工智能行业的发展趋势页面为1次相关帖子GET；另一个mock:no-results页面为1次。API直接参数探测与其他测试页另计，不能将整套测试误说成总共只有一次请求。调整视口、开关手机抽屉没有重复GET。
- 历史回放：同一页面loading→error→390px抽屉→Escape→重开，仅1次本地GET及1次本地模拟任务POST；真实知乎/AI均0。三条历史标题/类型/href与已保存响应一致，未点击知乎链接以避免新增访问。
- 分析成功：保留观点罗盘、子观点树、左右栏、原席位交互和手机抽屉；原HTTP联调的建任务/轮询/取消/URL编码等通过。
- 响应式：320×720、390×844、667×375、820×1180、1280×800、1440×900；检查24个路由组合，无横向溢出或未捕获页面异常。

[Mock HTTP与每页GET计数](issue4-related-posts-live/sync-v2/mock-http-report.json)；[历史回放计数](issue4-related-posts-live/sync-v2/replay-report.json)。本轮只在test-integration脚本增加计数断言，未修改前端业务功能或后端V2实现。

### 本阶段截图

以下为本阶段重新生成并人工查看的截图，历史阶段截图保持不变。

![本轮Mock桌面](issue4-related-posts-live/sync-v2/mock-desktop.png)

![本轮Mock手机](issue4-related-posts-live/sync-v2/mock-mobile.png)

![本轮离线回放：AI加载时独立展示](issue4-related-posts-live/sync-v2/replay-loading-desktop.png)

![本轮离线回放：AI失败仍展示](issue4-related-posts-live/sync-v2/replay-error-desktop.png)

![本轮离线回放：手机独立面板](issue4-related-posts-live/sync-v2/replay-error-mobile.png)

回放截图的实时检索字样来自历史mode=live，绝非本轮新发实时请求。

### 遗留事项

本轮没有新增阻塞。真实AI_OUTPUT_INVALID未修复；V2仍有关系/否定/近义表达局限；真实知乎页面、原文点击可读性及新V2真实排序质量均未在此轮验证，等待下一阶段批准。未引入新依赖，之前记录的依赖审计问题未作无关修复。

PR #9保持打开并继续以codex/related-posts-api为目标，不合并PR #8/#9，不部署，不关闭Issue #4。日志、任务存储和其余原始页面截图保留仓库外G盘工作目录，不上传凭证或运行缓存。

---

## 前一轮前端解耦回归（2026-12-06）

**本轮前端回归通过：相关帖子在 AI loading/error 时独立展示，AI 成功后保留原讨论导航布局。** 本轮只使用前次保存的真实响应及本地测试替身，没有新增知乎请求、没有创建真实 AI 任务。下方真实 API 的 200/live/3 数据与 AI_OUTPUT_INVALID 是此前联调记录，不是本轮再次调用的结果。

### 修改文件与机制

- `frontend/src/components/RelatedPosts/RelatedPosts.tsx`：抽取纯展示 RelatedPosts、无字 RoomOrnament，以及分析尚未成功时使用的 RelatedPostsPanel。直接复用已有模式、链接安全、三条上限和错误展示，不新增取数 Hook。
- `frontend/src/components/DiscussionNav/DiscussionNav.tsx`：以共享组件替换原相关帖子 JSX，保留罗盘几何、缩放、图例、子观点树和原布局。
- `frontend/src/pages/RoomPage/RoomPage.tsx`：loading/error 使用独立右侧帖子面板；成功仍使用原 DiscussionNav。右侧开关在分析失败或加载中也可用；左档案按钮仍仅在分析成功时显示。
- `frontend/src/pages/RoomPage/RoomPage.module.css`：独立面板只有一个开关时，维持开关靠右；其余使用原网格、遮罩和手机抽屉规则，不引入硬编码颜色。
- `frontend/src/pages/RoomPage/RoomPage.test.tsx`：6 项页面回归，直接读取已保存的历史公开响应；验证 loading/error 三条标题、类型和链接、状态切换无重复 GET、成功布局、手机关闭/Escape/重开、Mock/empty/error。
- `frontend/scripts/test-related-posts-replay.mjs`：可重复的离线浏览器回归。仅建立本机 HTTP fixture 和生产预览，响应回放来自仓库现有 evidence.json；分析状态为本地运行/失败替身。脚本不加载 .env、不配置真实知乎或 AI 客户端；断言页面请求只访问回环地址。未使用 page.route 或浏览器状态注入。
- 本文及 `issue4-related-posts-live/regression/`：本轮证据、截图与结果。

RoomPage 仍只有一次 useRelatedPosts(query)，展示层不取数。切换 AI 状态、替换展示面板、关闭或重新打开抽屉不会重新请求。现有 API 模块和请求 Hook 未修改：HTTPS 知乎校验、最多三条、取消与过期保护、网络/超时有限重试、429 不自动重试均保留。

模式展示保持：live“实时检索”且可打开合法知乎链接；mock“演示数据”且不可点击；fallback“兜底数据”；empty/loading/unsupported 保留原无字装饰；error 展示原错误文案，仅允许时显示重试。

### 回归结果

| 检查 | 结果 |
| --- | --- |
| npm run check | TypeScript、ESLint、Prettier 通过 |
| npm test | 9 个文件，98/98 通过（新增 6 项） |
| npm run build | 通过，2368 modules |
| node scripts/test-related-posts-replay.mjs | 通过：生产构建 + 本地 HTTP 回放，桌面 loading/error 和 390px 手机抽屉 |
| 历史 3 条真实元数据 | 标题、类型、规范链接与已保存 API 响应一致 |
| 状态切换/关闭/重开 | 单元测试覆盖 loading→error→overview→loading，保持一个区域、一次 GET；成功时仍有罗盘与子观点树 |
| 实际浏览器请求计数 | 同一页面 loading→error→390px抽屉→Escape→重开，仅一次本地相关帖子 GET、一次本地模拟任务 POST；不是调用真实后端任务 |
| 本轮真实知乎/AI 请求 | 均为 0；未消耗真实配额 |
| 页面异常及布局 | 无未捕获异常，1440px/390px 无横向溢出；截图人工查看通过 |

本地回放原始 mode=live 只用于验证既有响应的 UI 分支，截图上的“实时检索”来自该历史字段，**不能描述为本轮新的实时检索成功**。原文 href 已核对，但没有点击访问知乎，以遵守零新增知乎请求限制。AI 成功布局采用既有单元测试分析 fixture，不宣称真实 AI 已恢复。

### 本轮离线截图

![历史响应回放：分析加载中独立展示](issue4-related-posts-live/regression/loading-desktop.png)

![历史响应回放：分析失败仍独立展示](issue4-related-posts-live/regression/error-desktop.png)

![历史响应回放：390px 手机抽屉](issue4-related-posts-live/regression/error-mobile.png)

[离线浏览器回归记录](issue4-related-posts-live/regression/report.json)。此前真实请求及失败截图保留不变。

### 当前剩余事项

- 展示依赖已解除，前端离线回归通过；真实 AI_OUTPUT_INVALID 仍存在，本轮不修复、不重试。
- 原文实际可读性仍未验证；链接结构及历史响应一致性不等同于已打开知乎原文。
- 本轮未进行新的真实页面联调，最终人工验收待用户确认。不合并 PR、不部署、不关闭 Issue #4，不修改 Issue #5/#6、后端或 AI 模块。

---

以下为前次真实联调记录，反映修复前行为，保留作为历史证据。

## 此前真实联调结论（修复前历史记录）

**相关帖子真实 API 验收通过：HTTP 200、mode=live、3 条真实接口来源。正式圆桌桌面/手机的相关帖子展示验收未通过：真实 AI 分析返回 AI_OUTPUT_INVALID，当前页面只在分析成功后渲染讨论导航，相关帖子虽已返回但未展示。**

只打开一次正式圆桌页面，没有提前直调相关帖子接口：GET 相关帖子 1 次，POST 分析任务 1 次（使用项目默认检索预算 30，用户已补充授权）。没有刷新、换词、点击重试或自动重复提交，没有 page.route、浏览器数据注入或 Mock。真实页面失败后停止检索，不修改 AI 或其他成员模块。

本轮只更新验收文档和证据截图，没有重复开发或运行完整测试套件。

## 运行环境与安全

- 首先检查原服务：8787 健康接口返回 mockMode=false，8787/5173 均监听 127.0.0.1；但已定位的旧 worktree 构建不包含 PR #8 topics 路由，无法确认可复用，故保留原服务，另起测试进程。
- 临时脚本从既有 retrieval worktree 的 backend/.env 在内存中直接加载配置，强制 MOCK_MODE=false。未复制、打印或提交 Access Secret，没有新建环境文件，也没有向前端传递凭证或修改 OAuth。
- 后端使用当前分支继承的 PR #8 构建，显式绑定 127.0.0.1:8792；/api/health 实际返回 ok=true、mockMode=false。
- 前端使用既有生产构建，在 127.0.0.1:5186 运行 Vite preview，VITE_PROXY_TARGET=http://127.0.0.1:8792。复用已通过构建的产物，没有重新运行整套检查。
- 监听表核实两个独立进程均仅绑定回环地址。没有使用默认 server.ts 来假设监听范围，没有停止旧 8787/5173 服务。
- 独立测试入口设一次相关帖子请求、一次分析任务创建的次数保护；正常请求直接交给原 app，不伪造响应或改写输入/输出。前端 Playwright 仅监听真实请求和响应、调整视口及截图。
- 上一次启动被策略拒绝；在本轮用户明确重新授权独立临时启动脚本后，本次启动成功，不能继续沿用上轮“未执行”的结论。

## 实际请求与响应

正式页面：`http://127.0.0.1:5186/topic/` 加 URL 编码后的“人工智能行业的发展趋势”。

- 页面验收启动：2026-12-06 14:56:17.049 +08:00。
- 请求：GET /api/topics/related-posts?query=人工智能行业的发展趋势&limit=3。
- Playwright 收到响应并采集 JSON：2026-12-06 14:56:19.058 +08:00。
- HTTP：**200**。
- mode：**live**。
- query：**人工智能行业的发展趋势**，与请求完全一致。
- generatedAt：**2026-12-06T06:56:19.053Z**，有效 ISO 时间。
- items：数组，**3 条**（2 篇 article、1 条 answer）。
- 每条 id/type/title/url 均有值；类型合法；URL 为 HTTPS 知乎具体文章/回答路径，没有首页或外部伪域名。
- URL 和 ID 均唯一，数量不超过 3。标题与摘要人工抽查均围绕人工智能及发展趋势，没有明显跑题。

| 类型 | API 返回原标题 | 原文 URL |
| --- | --- | --- |
| article | 雪岭 · 万字概览:人工智能现状和发展趋势(硬件、模型和应用) - 知乎 | https://zhuanlan.zhihu.com/p/1999467514623718633 |
| answer | 如何看待人工智能在未来的发展趋势? - 知乎 | https://www.zhihu.com/question/14980372889/answer/2102921597707466319 |
| article | 人工智能正从单点突破走向系统性进化:腾讯2026人工智能十大趋势报告的解读 - 知乎 | https://zhuanlan.zhihu.com/p/2092978733179323291 |

以上标题和 URL 直接来自实际 HTTP 响应，没有 AI 改写、静态推荐替代或自行拼装。返回了 author 和 voteUpCount，未伪造发布时间。这里只证明正式 Live 接口返回及 URL 结构合法；没有独立打开原文核实全文，不能据此宣称所有原文均可阅读。

脱敏证据：[evidence.json](issue4-related-posts-live/evidence.json)。仅保留所需公开元数据、请求次数、阶段状态和校验结果，删除完整摘要；不上传环境文件、完整运行日志、任务存储或任何认证字段。

## 分析任务与正式页面结果

用户已允许一次真实 AI 分析。页面自然创建的唯一任务依次观测到：

1. collecting_answers：collectedSources=20。
2. analyzing：collectedSources=30。
3. failed：errorCode=AI_OUTPUT_INVALID。

没有重新提交任务，没有切换 Mock。collectedSources 是分析任务的采集计数，**不是**相关帖子数量；相关帖子实际始终是 3 条。AI_OUTPUT_INVALID 表示现有 AI 输出未通过项目解析/Schema 校验，不能当作知乎相关帖子搜索失败。本轮不修改 AI 实现，不推断模型失败的更细原因。

| 页面检查 | 实际结果 |
| --- | --- |
| 相关帖子真实 HTTP | 成功，200/live/3 |
| 相关帖子的实时检索标签 | 未能显示：讨论导航被分析成功状态门控 |
| 卡片标题与返回结果一致 | 未完成：卡片未渲染 |
| 原文卡片外链点击 | 未完成：卡片未渲染，未绕过页面直接打开来冒充点击成功 |
| 是否有 Mock 标识 | 两张实际页面截图均无 Mock/演示数据标识 |
| 相关帖子重复数据 | API 内无重复；页面无帖子，不能等同于卡片验收通过 |
| 桌面 1440×900 | 保存分析失败状态，相关帖子展示验收未通过 |
| 手机 390×844 | 同一页面仅调整视口后截图，无刷新；失败页无明显裁切，相关帖子移动抽屉验收未完成 |
| 未捕获页面异常 | pageErrors=[]；这是业务分析失败，不是浏览器 JS 崩溃 |

## 真实截图

两张截图来自同一页面、同一次真实请求；展示实际失败状态，不是成功效果图。

桌面 1440×900：

![真实桌面：分析失败导致侧栏未展示](issue4-related-posts-live/desktop.png)

手机 390×844：

![真实手机：同一页面分析失败状态](issue4-related-posts-live/mobile.png)

## 403 修复与既有自动化结果

前一提交已完成，未重复开发：

- DiscussionNav.relatedError() 单独识别 403，明确提示“知乎拒绝访问该内容，请联系后端确认访问权限”，优先于授权业务码，不暗示 OAuth 登录或普通服务器故障。
- 组件回归覆盖拒绝访问文案；Hook 回归确认 403 进入 error、不是 unsupported、无自动重试。
- 上轮 npm run check、npm test（8 文件，92/92）、npm run build 均通过。本轮依用户要求未重新运行完整测试套件，不把旧测试结果标记成本轮重跑。
- 本轮只改文档、JSON 证据和截图；提交前执行 git diff --check 与敏感内容检查。

## 未解决问题

1. **产品耦合阻塞**：相关帖子已成功返回，但 RoomPage 当前依赖分析成功才展示讨论导航。AI 输出无效时用户看不到独立成功的相关帖子。这是本轮实际发现的问题，不在此次验收中擅自改动页面或 AI 逻辑。
2. **真实 AI 任务失败**：AI_OUTPUT_INVALID，需要相应负责人后续定位；未复试、未修改 AI。
3. **原文可读性未验收**：三个链接结构有效且来自 Live 响应，但卡片未显示，因此没有完成原文点击及目标页面内容可访问性检查；不能声称原文均有效可读。
4. **最终产品验收未通过**：仍需在分析问题处理或讨论导航解耦经授权完成后，另行安排最小真实页面验收。不能自动重复消耗本轮配额。

保留 Issue #4 打开；只更新现有 PR #9，不合并、不部署，不修改 Issue #5/#6 或其他成员代码。
