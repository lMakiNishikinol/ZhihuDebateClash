# 前端落地台账

> 按**代码事实**整理，每一条都能在仓库里指到文件；不写没落地的东西。
> 分支 `feat/roundtable-ui`，最后一次全量验证见文末。

## 一、已实现

| 范围 | 落点 | 说明 |
| --- | --- | --- |
| 长廊大厅 | `src/pages/LobbyPage/` | 地砖格 + 壁灯 + 红毯；一议题一桌，桌子左右交替；顶端空桌 `TABLE 00` 指向 `/ask`；右上常驻提问入口 |
| 大厅氛围 | `LobbyPage.module.css` | 地砖平面（远处淡出）+ 左右护墙板 + 顶部天光 + 顺红毯的光柱 + 浮尘 + 红毯扫光 + 每桌一盏吊灯（锥光落在桌面）+ 长廊尽头拱门（金边门框、门缝、门底透光）+ 桌面双套年轮与打蜡高光 + 空桌呼吸 + 开场文案依次浮起 |
| 提问页 | `src/pages/AskPage/` | 空桌意象（俯视桌面 + 虚线空位）；输入非空才是链接；`?q=` 预填；候选议题直接进桌；页面接同款地砖 / 天光 / 浮尘，空桌头顶一盏吊灯 |
| 圆桌房间 | `src/pages/RoomPage/` | 三栏（档案 / 舞台 / 导航），整屏无滚动；面包屑按层级给「↑ 上一层 / 大厅」 |
| 舞台场景 | `src/components/StageScene/` | 吊灯锥光 + 丁达尔条纹 + 浮尘 + 暗角四层；圆桌只露前景上弧；看山围桌、接地阴影；指针视差只写 `--px/--py` |
| 讨论导航 | `src/components/DiscussionNav/` | 递归多环罗盘（`wedge()` 环半径 28/54 步进）+ 72 格刻度表盘 + 子观点树 + 当前桌观点列表 |
| 层级推进 | `src/hooks/useRoomAnalysis.ts` | `/topic/:q` → `/topic/:q/:viewpointId` 两层；换层时座位整桌重排并播一次动画；分析结果按 `topic.query` 校验，不串题 |
| 探索进度 | `src/components/AppSteps/` | 三页共用一条进度：01 提问 / 02 汇聚观点 / 03 深入理由，提问页停 01、圆桌第 1 层 02、进层后 03；窄屏隐藏 |
| 左栏双功能 | `src/components/KanshanChat/` + `src/hooks/useKanshanChat.ts` | 「查看观点 / 看山对话」两个 tab：观点页是档案与来源；对话页是看山对话，输入/发送/清空/起手式、等待态、失败重试、引用链接都有，消息存 sessionStorage（同标签页切层级、刷新都在，关标签页即清），换议题用 `key` 重挂载读新会话；回复来自后端 `POST /api/roundtables/chat`（LangGraph 图，只依据本席来源作答） |
| 快捷跳转 | `RoomPage.tsx` / `DiscussionNav.tsx` | 四条路都能换层：舞台上的看山、「展开 N 个子观点」、左栏讲述者、右栏「当前桌的观点」；**罗盘中心与色块本身都是链接**（中心回议题全景，一级色块进自己那层，外环回所属观点层）——一级色块进它自己的层，外环子观点色块回到它所属的观点层（`useHref` + `useLinkClickHandler`，不碰被禁的 `useNavigate`），点击/回车都生效，左栏档案跟着切 |
| 提问入口 | `RoomPage.tsx` | 左栏底部「就这个话题再问一句」→ `/ask?q=<当前议题>`，预填可改 |
| 分析中状态 | `src/components/AnalysisLoading/` | 整屏居中：双层光环、衬线标题、议题引文、2px 进度线；阶段文案取 `useTopicStageLabel` |
| 议题级归纳 | `src/components/StageScene/StageScene.tsx` | 舞台标题下显示议题级 AI 归纳，带「AI 归纳」标签（数据来自 `view.summary`，此前算了没渲染） |
| 兜底页 | `src/pages/ErrorPage/` | 路由不存在或懒加载块失败时落到这里：暗底 + 地砖 + 面板，`错误 404/500` 金色小标 + 衬线标题 + 一句人话；500 给「重新加载」，都有「回到大厅」；顶栏保留主导航、页尾保留零高度 footer（完工检查要求） |
| 错误与空态 | src/pages/RoomPage/RoomPage.module.css | 后端不可用/请求失败时同样是整屏居中：议题 + 错误标题 + 提示 + 「重新提交 / 回到大厅」；大厅降级为空桌与一句说明 |
| 来源标注 | `src/components/AnalysisModeBadge/` | 圆桌页在「这一桌正在讨论」旁标出本次分析来源：Mock 示例数据 / 实时分析 / 降级分析，hover 给解释 |
| 数据可信 | `src/components/SourceList/` `DataSourceBadge` `WarningBanner` | 来源列表可回溯到 url；Mock / 预制标 `Mock 来源`；AI 归纳提示走接口 `warnings` |
| 依据层数 | `src/utils/evidence.ts` | `≥2 绿 / 1 金 / 0 灰`，只表达「依据充分度」，不叫可信度、不当正确率 |
| 窄屏 | 三个页面 CSS + src/hooks/useRoomPanels.ts | ≤1200 侧栏 264/288、舞台字号与看山一起收；≤1024 两侧栏改成盖在舞台上的抽屉：默认收起、一次只开一边、带遮罩、Esc 可收（matchMedia 只读一次）；1024/900/768 三档横向溢出均为 0 |
| 动效降级 | `globals.css` + 各 module | 全局 `prefers-reduced-motion` 兜底；浮尘、换层、缩放位移逐处关闭 |
| 长文本兜底 | `src/components/StageScene/StageScene.module.css` | 气泡限高 7.2rem + 内部滚动 + 底部 14px 渐隐：不截断、不出省略号，也不再把座位顶到 AI 归纳那一行；实测 90 字文案时三块气泡高 115px、互不重叠、与标题无交叠、横向溢出 0 |
| 加载态 | `src/pages/LobbyPage/LobbyPage.module.css` | 大厅等议题时给两张圆桌轮廓当骨架屏（`role=status` + 呼吸动画，reduced-motion 关闭），不是一行小字 |
| 长页面性能 | `LobbyPage.module.css` | 桌子行 `content-visibility: auto` + `contain-intrinsic-size`，一屏外的看山动画不解码 |

## 二、有意不做（以及为什么）

| 项 | 原型/评审怎么说 | 为什么不做 |
| --- | --- | --- |
| 罗盘三色 = 支持/反驳/待核实 | `03-room.png` 的图例 | 后端只返回观点与来源，没有「关系」与「极性」。改用依据层数上色，图例同步改口径——不做假关系 |
| 座位名标正反方 | 原型写「应该考研（正方）」 | 同上，极性无数据来源 |
| 理由卡片打分 | 原型右下角是分数 | 没有打分数据，换成「依据充分度」，并写明不是正确率 |
| 「对理由的回应」虚线 | 原型画了 | 不返回反驳关系，不画 |
| 页脚声明 | 原型没有页脚 | 完工检查要求页面有 `footer` 元素，保留零高度 `<footer aria-hidden>`，界面不显示文字 |
| 子观点独立路由 | 原型第 3 层 | 后端 `subViewpoints` 是归属关系、不是议题，做成路由会造出不存在的层级；子观点用座位表达 |
| 同页旋转换层 | 原型是椭圆旋出旋入 | 需要把层级状态从 route 挪进页面，改动面大；当前用「座位整桌重排 + 一次进入动画」近似 |

## 二·补：试过并撤回的物件

舞台加过三样东西，截图判定后全部回滚——这块场景靠光与负空间成立，硬塞矩形物体只会掉质感：

| 试的 | 撤回原因 |
| --- | --- |
| 窗户（带竖挺与窗台） | 纯暗调舞台上读成悬浮线框 |
| 看山身后的椅子（SVG 剪影） | 被 140px 的看山完全挡住，等于没放 |
| 墙上挂画 + 角落绿植 | 挂画读成一块黑色矩形，绿植和背景糊在一起 |

保留下来的只有大厅每桌的吊灯：灯绳 / 灯罩 / 锥光都是纯 CSS，读得出来。

## 三、已知未完成

1. ~~看山对话的回复还没接~~ 已接：后端 `POST /api/roundtables/chat`（LangGraph），前端 `useKanshanChat.send` 会推一条 `role: 'kanshan'` 的回复并渲染引用。
2. ~~`DiscussionNav` 的子观点树仍是「选中」语义，子节点没有链接~~ 已改（issue #12）：树节点与罗盘共用 `nodeHref()`，主观点进 `basePath/<id>`、子观点进 `basePath/<id>?seat=<子观点 id>`，跨层与跨分支都能直接点，选中态按完整路径判定。
3. 舞台气泡长文本目前整段展开，极长文本（>80 字）会把座位顶得很高，没有折叠交互。**有意不折叠**：截断加省略号是用户明确否掉的。
4. 同页旋转换层没做：现在是「座位整桌重排 + 一次进入动画」近似原型的椭圆旋出旋入。


## 四、验证口径（最后一次全量）

```bash
cd Zhihu_hackathon/frontend
npm run check          # tsc --noEmit + eslint --max-warnings 0 + prettier --check
npm test               # 48 项（6 个文件）
npm run build          # entry gzip 98KB / RoomPage 11KB
npm run check:bundle   # PASS（看山素材 6 个 980KB）
npm run verify:page    # 默认五条路由 PASS（/、/ask、/topic/:q、/topic/:q/:v、404）
npm run smoke:interactions  # 交互冒烟：换层 / 两 tab / 罗盘直达 / 窄屏抽屉（需先起服务）
npm run check:layout        # 圆桌布局闸门：桌面一屏、6 席不裁、两栏各自滚（需先起服务）
```

- 截图：`frontend/artifacts/page-checks/<时间戳>/`（四条路由各一张，最后一次 `2026-12-05T04-04-29-972Z`）
- 真接口联调：后端 `MOCK_MODE=true` 起在 8787，前端 `VITE_USE_MOCK_API=false` 跑 `/` 与 `/topic/...` 均 PASS
- 响应式：1440 / 1280 / 1024 / 900 / 768 五档，三页横向溢出均为 0（`overflow` 实测）；窄屏两侧栏是抽屉，默认收起
- 事实口径：`MOCK_MODE=true` 的运行会用 `Mock 来源` 标注；联调时后端返回什么就渲染什么，不补假数据

## 五、一句话交接

三页都在 `src/pages/` 下，舞台在 `src/components/StageScene/`，导航在 `src/components/DiscussionNav/`，
颜色只走 `globals.css` 的 `--hall-*` / `--room-*` / `--evidence-*`，接口在 `src/api/roundtable/`。
改完页面记得 `npm run verify:page`——没有截图与元素断言就不算改完。

## 五·补：交互冒烟（`npm run smoke:interactions`）

十项断言：展开子观点进第 2 层、第 2 层标签、上一层回到第 1 层、看山对话打开、切回查看观点、罗盘色块直达该层、窄屏默认收起两侧栏、抽屉带遮罩、Esc 收起、窄屏无横向溢出。最近一次全 PASS。

## 五·补二：键盘焦点

用 Playwright 连按 Tab 走了一遍：大厅 8 个停点、房间 12 个、房间对话 5 个，**焦点环缺失 0 个**。房间面包屑/返回、舞台看山与展开按钮、对话里的清空/起手式/发送、顶栏导航都补了 `focus-visible` 描边；大厅桌子的环画在桌面元素上（链接本身 `outline: none`）。

## 五·补三：降级与可读性实测（`npm run audit:a11y`）

**减少动态**：用 Playwright 以 `reducedMotion: 'reduce'` 打开大厅与房间，逐个读计算样式——尘点、红毯扫光、开场浮起、空桌呼吸、探索箭头、房间浮尘、座位进场，七处 `animation-name` 全部为 `none`。

**对比度**（WCAG 比值，全部按 token 实际色值计算）：

| 组合 | 比值 |
| --- | --- |
| 大厅正文 / 底色 | 15.71:1 |
| 大厅次要文字 / 底色 | 6.95:1 |
| 大厅金色小标 / 底色 | 12.22:1 |
| 房间正文 / 底色 | 13.68:1 |
| 房间次要文字 / 底色 | 7.67:1 |
| 房间次要文字 / 面板 | 6.75:1 |
| 房间金色 / 底色 | 10.74:1 |
| 依据·有 / 弱 / 缺 | 6.25 / 10.74 / 7.17:1 |

最低 6.25:1，正文与次要文字都过 4.5:1 门槛。

## 六、滚动与体积实测（开发服，1440×900）

大厅全页滚动 40 段、608 帧采样：

| 指标 | 值 |
| --- | --- |
| 帧间隔 p50 / p95 | 4ms / 4ms |
| 最长帧 | 13ms |
| >33ms 的长帧 | 0 |
| DOM 节点 | 127 |
| 页面高度 | 2688px |

也就是说：固定层（地砖 / 天光 / 光柱 / 浮尘）+ 5 盏吊灯 + 5 张桌子一起滚，没有掉帧。

跨浏览器与降级：遮罩都写了 `-webkit-mask-image`；桌子聚焦时桌面给金色描边、标题同步变金色；所有常驻动画（浮尘、扫光、呼吸、入场、箭头）在 `prefers-reduced-motion: reduce` 下逐项关闭。

## 七、性能实测（生产构建 + `vite preview`，1440×900）

| 页面 | FCP | DCL | DOM 节点 | 首屏图片 | 已传资源 |
| --- | --- | --- | --- | --- | --- |
| 大厅 `/` | 212ms | 127ms | 96 | 14 张（6 个看山文件，余为复用） | 811KB（几乎全是看山 WebP） |
| 提问 `/ask` | 96ms | 60ms | 52 | 0 | 忽略不计 |
| 房间 `/topic/:q` | 96ms | 54ms | 228 | 4 | 527KB |

- 大厅首屏体积就是看山素材本身（6 个动画 WebP 合计 980KB），`loading="lazy"` 让一屏外的桌子延后加载；
  桌子行再加 `content-visibility: auto`，滚出视口的子树连动画解码都省掉。
- 房间页 DOM 228 个节点，其中罗盘 72 根刻度线是纯 SVG `<line>`，不参与布局计算以外的开销。
- 页面之间是路由级 `React.lazy` 分包：`LobbyPage` / `AskPage` / `RoomPage` 各自 2–10KB（gzip）。



## 八、最终快照（2026-12-05 14:09）

| 项 | 值 |
| --- | --- |
| 分支 | `feat/roundtable-ui`，HEAD `ed61ac2`，已推送，0 落后 main |
| PR | [#2](https://github.com/lMakiNishikinol/ZhihuHackathon/pull/2)，mergeable |
| `npm run check` | PASS（tsc + eslint 0 warning + prettier） |
| `npm test` | 47 项 / 6 个文件 |
| `npm run build` | 通过（entry gzip 99KB，RoomPage 13KB，LobbyPage 4KB） |
| `npm run check:bundle` | PASS（看山素材 6 个 980KB） |
| `npm run verify:page` | PASS（默认五条路由：大厅 / 提问 / 第 1 层 / 第 2 层 / 404） |
| `npm run smoke:interactions` | PASS（十项交互断言） |
| `npm run audit:a11y` | PASS（七处动画 reduce 下全停；对比度最低 6.25:1） |
| 真接口联调 | 后端 `MOCK_MODE=true` + 前端 `VITE_USE_MOCK_API=false`：`/` 与 `/topic/...` 均 PASS（截图 `2026-12-05T06-08-48-819Z`） |

剩下的三件事（都不影响现场演示）：

1. ~~看山对话的回复要等后端 `/chat` 端点~~ 已接 `POST /api/roundtables/chat`；剩余的只有 SSE 流式（当前一次请求返回整段答复）
2. 同页椭圆旋转换层未做，当前是「座位整桌重排 + 一次进入动画」
3. 后端整体不可用时大厅给可重试卡片，没有内置本地备用议题


## 九、去文字噪音（一轮编辑清理）

用户反馈「到处是不必要的文字」，这轮按"能删就删"处理：

| 位置 | 处理 |
| --- | --- |
| 罗盘底下那句用法说明 | 删 |
| 步骤条 01 提问 / 02 汇聚观点 / 03 深入理由 | 整个组件删掉（`AppSteps` 文件一并移除） |
| 顶栏「观点档案 / 讨论导航」文字开关 | 换成图标按钮，挪到**左下角与右下角**（44px 圆钮，名字只留给读屏） |
| 舞台底部「观点探索 / N」「灯下圆桌」 | 删 |
| 舞台眉标「这一桌正在讨论」 | 删，只留 Mock/实时 的模式徽标 |
| 加载页「来源收集完成后开始整理观点」 | 换成英文 `SETTING THE TABLE` |
| 大厅「灯下圆桌 · 点击进入」 | 只留「点击进入」 |
| 大厅失败卡片解释句 / 空态提示 | 删，卡片只留标题与两个出口 |
| 提问页两句话说明 | 压成一句 |
| 房间错误态的网络解释 | 删，标题 + 按钮 |
| 看山对话底部说明 | 换成 `SESSION ONLY · REPLIES PENDING` |
