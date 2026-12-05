# 原型与还原依据

## 以哪一份为准

**唯一对齐目标：** [`scroll-demo/`](./scroll-demo)（Codex 交付的圆桌滚动演示，`index.html` + `app.js` + `roundtable-room.js/.css` + `style.css`），
渲染截图在 [`scroll-demo-shots/`](./scroll-demo-shots)：

| 截图 | 状态 |
| --- | --- |
| `01-lobby.png` | 长廊大厅：地砖格、壁灯、红毯、圆桌三座、`TABLE NN` 标签、`06 / 圆桌` 计数 |
| `03-room.png` | 圆桌房间：吊灯、标题、三只看山围桌、观点卡片、`展开 N 个子观点`、桌沿上弧 |
| `04-viewpoint.png` | 单只看山的一层（讲者视角） |

**不再是目标：** [`pmp-prototype.html`](./pmp-prototype.html) 是 PM 早期交付的「论证树」版演示（`iframe[srcdoc]`，内容运行时生成）。
它只保留两条用途：**中文文案措辞** 与 **论证地图的历史形态**，版式、交互、配色都不再跟随。
`proto-src/` 是它的抽取结果，仅作留档。

## 当前前端落点

| 原型 | 前端 |
| --- | --- |
| 长廊大厅 | `/` — `LobbyPage`，桌子条数 = `GET /api/recommendations/questions` 的 `items.length` |
| 空桌 / 提问 | `/ask` — `AskPage`，大厅顶端的 `TABLE 00` 与右上角常驻入口都指向这里 |
| 圆桌房间 | `/topic/:topicId` — `RoomPage`，进页即时提交 `POST /api/roundtables/analyze/jobs` |
| 进入某一层 | `/topic/:topicId/:viewpointId` — 同一页面的下一层，座位整桌重排并播一次换层动画 |
| 右侧讨论导航 | `DiscussionNav`：递归多环罗盘（`wedge(160,160,28+(level-1)*28,54+(level-1)*28,…)`）+ 子观点树 |

几何与配色都收敛到 `frontend/src/styles/globals.css` 的 `--room-*` / `--hall-*` / `--evidence-*` 变量，组件里不写 hex。

## 和原型不一致的地方（有意为之，均已写进代码注释）

1. **罗盘三色语义**：原型用「支持 / 反驳 / 待核实」。后端不返回关系数据，所以同一个多环罗盘改为按**依据层数**上色——`≥2 条来源 → 绿`、`1 条 → 金`、`0 条 → 灰`，图例同步改成「有依据 / 依据薄弱 / 待补充」。形状、环数与层级切换行为原样保留。
2. **不标正反方**：后端只给观点名、不给极性，所以座位名直接叫「优先考研 / 先工作 / 视情况」，不做正方/反方判定。
3. **灯位**：原型吊灯在左上 15% 处形成窄锥光；当前是「吊灯偏左 + 宽锥 + 丁达尔条纹 + 浮尘 + 暗角」的四层光，锥光更宽是为了让三只看山都落在光里。
4. **桌沿高度**：原型圆桌占据前景下缘约 135px；当前同比例（约 110–140px），但桌面用 `color-mix` 叠了光池与木纹弧，避免出现「飞碟」式的整圈亮边。
5. **页脚**：原型没有页脚；仓库完工检查要求页面有 `footer` 元素，因此保留一个零高度的 `<footer aria-hidden="true" />`，不显示任何声明文字。
6. **`TABLE NN` 的来源**：取该议题在推荐列表里的序号；直接输入的问题（不在推荐列表里）一律显示 `TABLE 01`，不编造序号。

## 重新抽取（原型更新时）

```powershell
cd frontend
# 渲染滚动演示并逐状态截图
node scripts/shot-scroll-demo.mjs ..\docs\frontend-layout\scroll-demo ..\docs\frontend-layout\scroll-demo-shots
# PM 论证树原型（仅留档）
node scripts/shot-prototype.mjs ..\docs\frontend-layout\pmp-prototype.html ..\docs\frontend-layout\prototype-shots
node scripts/extract-prototype.mjs ..\docs\frontend-layout\pmp-prototype.html ..\docs\frontend-layout\proto-src
```

## 落地状态与验证口径

每一条「做了什么 / 有意不做什么 / 还差什么」都记在 [LANDING-LEDGER.md](./LANDING-LEDGER.md)，
含最后一次 `check` / `test` / `build` / `check:bundle` / `verify:page` 的实际数字。
## 完工检查

```powershell
cd frontend
npm run check               # tsc + eslint(0 warning) + prettier
npm test                    # 47 项单元/路由测试
npm run build               # 生产构建
npm run check:bundle        # 体积预算
npm run verify:page         # 起 vite → 逐路由截图 → 元素断言 → PASS/FAIL
```

浏览器级的三套（都需要先起服务，`BASE` / `VERIFY_BASE_URL` 可指定地址）：

| 脚本 | 作用 |
| --- | --- |
| `npm run verify:page` | 逐路由截图 + 元素断言。**不传 `VERIFY_ROUTES` 时默认跑五条**：`/`、`/ask`、`/topic/<议题>`、`/topic/<议题>/v1`、`/definitely-not-a-route` |
| `npm run smoke:interactions` | 交互冒烟十项：换层两跳、左栏两 tab、罗盘色块直达、窄屏抽屉/遮罩/Esc、窄屏无横向溢出 |
| `npm run audit:a11y` | 减少动态（七处动画逐项确认 `animation-name: none`）+ 按 token 实算 WCAG 对比度（最低 6.25:1） |

多路由：`VERIFY_ROUTES="/,/ask,/topic/<问题>,/topic/<问题>/<观点>"`；
复用已跑的开发服：`VERIFY_BASE_URL=http://127.0.0.1:5173`。
产物在 `frontend/artifacts/page-checks/<时间戳>/`。
