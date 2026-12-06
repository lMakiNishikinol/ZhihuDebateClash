# Issue #4 收口：V2.1 修复及本地回放验收

日期：2026-12-06。后端工作分支codex/related-posts-api，修复前8097955；同步目标为前端codex/related-posts-frontend，修复前a2d5cf0。只修改相关帖子内部排名，不改ZhihuClient、认证、.env、AI、PR #7、Issue #5/#6或前端业务。

**本轮使用历史真实候选窗口进行本地回放，没有再次调用知乎真实 API，也没有打开新的知乎原文。没有真实AI调用。** 第七阶段报告、原始evidence和标签保留。本报告不是新的真实验证，已见17/22例和已见真实窗口都不能称为新盲测。

## 修复方式

### 1. 深度学习融资

- 深度学习/deep learning作为完整概念，不再拆为深度和学习两个独立要求；融资/financing/funding作为融资意图。
- 在技术行业融资查询中，允许人工智能、机器学习、大模型等行业指示与融资/获投/筹资/投资构成语义支持。
- 两者必须在**同一字段的局部句段内**，间距不超过80字符；标题和摘要分散词项不能互相拼出融资关系。课程/培训/报名/学费/优惠等局部语境继续排除。
- 行业代理同样服从明确否定：标题有行业融资而摘要明确与人工智能无关时，不能用代理绕过否定。
- 没有DeepSeek或其他公司名称白名单；非融资查询的覆盖门槛没有下调。局部窗口是词面关系近似，并非完整语义理解，复杂句式仍可能误判；合法AI培训企业的融资也可能被课程负向控制过度过滤，待以后人工批准再研究。

### 2. Rust并发语义

- 并发/concurrency/concurrent保留直接匹配；候选内的异步任务、异步状态、同时等待可作为并发支持，但必须有大量/许多/多个/同时或多任务数量的局部证据。
- 单独异步、一个异步任务不会无条件过关；Rust和内存仍须各自得到支持，没有用并发别名替代这两个核心要求。
- 保留英文完整词边界、C++/C#、NFKC及原否定规则。文本规则不能完整区分一个任务等待多个事件等复杂语义，仍应人工审核。

### 3. 类型只作严格平局

删除0.06加分。先比较相关性，再比较已有含有界互动的score；仅在相关性和score完全相同时才偏好尚未出现的类型，最后用原索引保证稳定。较低相关或较低互动分的文章/回答/问题都不能靠类型翻盘。

原有多样性测试没有删除：按本次明确要求，将不同互动分的预期从[0,2,1]修正为[0,1,2]，另保留完全同分时[0,2,1]的平局断言，理由可审计，不是为掩盖退化调整门槛。

## 真实窗口的来源和本地回放

新增backend/test/fixtures/related-posts-v2-recorded-live-regressions.json，来自第七阶段保存的完整解析快照与Search响应。原始快照SHA与PR #9公开evidence中登记的快照SHA一致；公开证据此前声明了120字截取，所以这里使用同阶段仓库外保留的完整摘要，不从截断文本补造后半段。

只保留公开标题、摘要、类型、规范链接，以及**排序验证必需的原始公开赞同数**（如2与36）；不含作者个人资料、请求头、Cookie或认证字段，去除URL追踪参数。新增人工负例在独立测试中明确标为synthetic，不混入真实fixture。

为了准确复现“修复前”，test/support中保存8097955服务与评分器的测试专用转译快照，仅调整import路径，不改旧逻辑；以已有dist客户端访问回环HTTP替身。回放逐条断言旧V2返回的ID序列与第七阶段实际结果完全一致，再在相同候选上调用当前生产服务。

单次回放只有6次本地HTTP（3题×前后2版本），Count始终10，结果始终≤3；没有AI、没有访问返回链接。辅助脚本：backend/scripts/replay-recorded-related-posts.mjs。完整结果：[followup-replay.json](followup-replay.json)。

| 查询 | 修复前真实窗口回放 | V2.1同窗口回放 |
| --- | --- | --- |
| 人工智能行业的发展趋势 | 1. 雪岭 · 万字概览:人工智能现状和发展趋势(硬件、模型和应用) - 知乎<br>2. 2026年各大科技巨头对AI的趋势预测 - 知乎<br>3. 人工智能正从单点突破走向系统性进化:腾讯2026人工智能十大趋势报告的解读 - 知乎 | 1. 雪岭 · 万字概览:人工智能现状和发展趋势(硬件、模型和应用) - 知乎<br>2. 2026年各大科技巨头对AI的趋势预测 - 知乎<br>3. 人工智能正从单点突破走向系统性进化:腾讯2026人工智能十大趋势报告的解读 - 知乎 |
| 深度学习 融资 | 空 | 1. 曝 DeepSeek 推进 700 亿元融资,梁文锋称坚持开源 AI 模型,此举意味着什么? - 知乎<br>2. DeepSeek拟新融资1000亿元,腾讯、宁德时代出资最多,这会不会改写国内大模型的竞争格局? - 知乎<br>3. DeepSeek拟新融资1000亿元,腾讯、宁德时代出资最多,这会不会改写国内大模型的竞争格局? - 知乎 |
| Rust 并发 内存 | 1. 想不到内存差异竟然这么大:Go vs Rust - 知乎<br>2. 为什么高并发普遍用Java不用C++,C#,Rust或go? - 知乎<br>3. 异步性能测试 Rust、GO、JAVA、C#、Node.JS、Python、Elixir、Test Environment 内存占用测试 - 知乎 | 1. 100 万个任务同时等待,Rust 比 Go 少用 86% 内存 - 知乎<br>2. 想不到内存差异竟然这么大:Go vs Rust - 知乎<br>3. 异步性能测试 Rust、GO、JAVA、C#、Node.JS、Python、Elixir、Test Environment 内存占用测试 - 知乎 |

- 融资0→3，指定的真实1000亿元融资候选进入结果。两条标题相同的是同一问题下不同回答URL，不是重复URL；按问题去重未纳入本轮扩展范围。
- Rust“100万个任务同时等待”进入前三并排在首位；原2赞G1回答退出前三，36赞相关文章保留。单独排序控制也证明2赞新类型不能跨过36赞文章。
- 行业趋势原三个ID及顺序不变。没有重新给这些内容打独立新标签或声称真实质量分数已提高。

## 冻结合成集指标：V2→V2.1

原17例SHA `048b58c02fde141cfb027ceadc3ffe7a17fd29e41e0366f7ea1c337f69da8390`、22例SHA `f18dc46916453ad44a24fe49c75a94e9e08d0de58ad9a58e7abc95d31b83a3a1`、原baseline SHA `edccb5f89f902c0a4c91594c552902691ca6d2886a53f3706904b3ac405ac185`均保持不变。旧comparison.json也未覆盖。

| 已见数据集 | 指标 | 原V2 | V2.1 |
| --- | --- | --- | --- |
| original | P@3 | 70.83% | 70.83% |
| original | Recall@3 | 78.75% | 78.75% |
| original | MRR | 0.90625 | 0.90625 |
| original | NDCG@3 | 0.82436 | 0.82436 |
| original | 相关结果覆盖 | 93.75% | 93.75% |
| original | 微平均实际精度 | 89.47% | 89.47% |
| heldout | P@3 | 66.67% | 66.67% |
| heldout | Recall@3 | 66.67% | 66.67% |
| heldout | MRR | 0.97619 | 1.00000 |
| heldout | NDCG@3 | 0.84072 | 0.85436 |
| heldout | 相关结果覆盖 | 100.00% | 100.00% |
| heldout | 微平均实际精度 | 89.36% | 91.30% |

39个合成案例逐例检查，P@3、Recall、RR、NDCG均未下降；原17例上述汇总全部不变。22例改进主要来自融资负例排除/排序，MRR由0.97619到1.00000、NDCG由0.84072到0.85436。没有修改标签或原有门槛。必须承认这些集合都已见过，结果只是回归，不是新的独立质量证明。

npm run evaluate:relevance现在输出本目录followup-metrics.json，旧baseline及旧comparison仍原样保留。JSON中内部算法键v2表示当前V2系列实现（现为V2.1），对照原V2数值来自8097955历史comparison。与旧V1比较的原门槛也保留并通过。[本轮指标明细](followup-metrics.json)。

## 工程验证与新增测试

| 检查 | 结果 |
| --- | --- |
| backend npm run typecheck | 通过 |
| backend npm test | 44/44通过：原39项保留，新增5项 |
| backend npm run build | 通过 |
| backend npm run evaluate:relevance | 两套已见合成集与V1比较、冻结校验、原门槛全部通过 |
| git diff --check | 提交前通过 |

新增独立relatedPostsLiveRegression.test.mjs覆盖：真实前后HTTP回放；融资完整概念与无公司特例；课程/周报/跨字段/远距/明确否定控制；真实异步任务及Rust/内存核心门槛；互动优先及精确类型平局。

首次新增负例检查发现行业代理曾绕过摘要里的明确行业否定，该测试保留并修正实现后通过，未删除失败用例。既有接口、DTO、URL规范化、去重、AppError及问题链接测试均通过。没有新依赖、没有改请求协议、没有扩大池、没有新增AI调用。前端业务代码不变，因此未重复整套已通过的前端页面验收。

## 修改文件

- backend/src/services/relatedPostsRanking.ts：三个限定修复。
- backend/test/fixtures/related-posts-v2-recorded-live-regressions.json：脱敏已见真实窗口。
- backend/test/relatedPostsLiveRegression.test.mjs：5项新回归。
- backend/test/relatedPostsRanking.test.mjs：更新被本次要求取代的类型奖励断言，保留原测试覆盖。
- backend/test/support/ranking-v2-frozen.mjs、service-v2-frozen.mjs：旧版本测试快照。
- backend/scripts/replay-recorded-related-posts.mjs：真实历史窗口本地回放。
- backend/scripts/compare-related-posts.mjs：新结果保存到新路径，保护历史报告。
- backend/package.json、backend/README.md：接入测试及运行说明。
- 本报告、followup-replay.json、followup-metrics.json：本轮验收。

## 分支同步与剩余问题

后端提交到codex/related-posts-api/PR #8，再以正常merge commit进入codex/related-posts-frontend/PR #9，不强推、不改写历史；PR #9目标继续codex/related-posts-api。最终SHA与GitHub mergeable状态在PR验收说明及交付消息登记，避免在报告自身写入循环依赖的提交哈希。

当前没有本地工程阻塞，但仍有边界：本轮仅已见窗口回放，不能保证所有未来语境；课程负向控制可能过严、复杂否定或异步语义仍有局限。同问题的不同回答可能同时出现，这是现有URL去重契约。此前40362原文限制未解决也未重试，不能宣布原文可读性通过。没有重新做真实API或原文验证，也不擅自再消耗配额。

等待最终合并审核。PR #7不修改；不合并任何GitHub PR、不部署、不关闭Issue #4。历史第七阶段真实报告及原evidence保持完整。
