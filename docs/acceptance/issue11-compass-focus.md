# Issue #11 观点罗盘焦点框修复验收

验收日期：2026-12-07。分支：`main`（未提交）。环境：Windows 11 / Chrome 158.0.8127.108 / 视口 1280x800。

## 结论与范围

「观点罗盘」鼠标点击扇区后沿 SVG 外接矩形出现的金色焦点框已修复：`outline` 在 `:focus` 与 `:focus-visible` 两个态都归零，键盘焦点改用沿扇区轮廓的 `--room-gold-soft` 描边加外发光。Enter/Space 激活、路由跳转、0.7～2 倍缩放均保持正常。

改动只在 `frontend/src/components/DiscussionNav/`（组件样式与测试）与新增的浏览器回归脚本、验收产物；未改 `package.json`、未引入依赖、未执行 `npm install`，未动其他业务文件。

## 根因

1. 扇区是带 `tabIndex=0` 的 SVG `<path>`（中心入口是 `<g>`）。鼠标点击时浏览器只让它匹配 `:focus`，**不匹配 `:focus-visible`**。
2. Chrome 的 UA 样式表给 `:focus` 声明了 `outline: auto 5px`（CDP `CSS.getMatchedStylesForNode` 可查，origin 为 `user-agent`）。对 SVG 元素，这个 `auto` 焦点框会沿元素**外接矩形**绘制，正是 issue 里那条盖住相邻扇区的金色方框。
3. 金色不是浏览器默认色：`globals.css` 的 `@layer base { * { @apply outline-ring/50 } }` 给所有元素设了 `outline-color`，而 `--ring` 指向 `--room-gold`，于是 UA 焦点框被染成金色、50% 透明。
4. 原样式只有 `.sector:focus-visible { outline: none }`。鼠标点击不进入 `:focus-visible`，这条规则永远不生效，所以方框照样出现。

## 修改文件及作用

| 文件                                                           | 作用                                                                                                                                                        |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| frontend/src/components/DiscussionNav/DiscussionNav.module.css | `.sector:focus` / `.centerGroup:focus` 一并清零 outline；键盘焦点改为轮廓描边 + drop-shadow 外发光；修正 `[aria-current]` 规则把焦点描边压回 1.4px 的旧问题 |
| frontend/src/components/DiscussionNav/DiscussionNav.test.tsx   | 新增 5 条罗盘用例：可聚焦、Enter 跳转、Space 跳座位、鼠标点击跳转、焦点样式契约                                                                             |
| frontend/scripts/verify-compass-focus.mjs                      | 新增真实 Chromium 回归脚本（拦截 `/api/**` 喂固定分析结果，41 条断言 + 截图）                                                                               |
| docs/acceptance/issue11-compass-focus.md                       | 本报告                                                                                                                                                      |
| docs/acceptance/issue11-compass-focus/                         | 修复前后截图与机器检查报告                                                                                                                                  |

## 浏览器实证

脚本：`node scripts/verify-compass-focus.mjs`（需先起服务，默认 `http://127.0.0.1:5199`；本次针对 `npm run build` 产物用 `vite preview` 验证）。

关键断言（全部 PASS，41/41）：

- 鼠标点击扇区后 `document.activeElement` 是 `<path>`，`getComputedStyle(...).outlineStyle === "none"`，`:focus-visible` 未命中。
- 同一裁切区域内「有焦点 / 无焦点」两张截图**逐字节一致**，说明鼠标焦点没有额外画出任何图形（修复前同为 `outline: auto 5px` 的金色矩形）。
- 中心入口 `<g>` 点击后 `outlineStyle === "none"`，同样逐字节一致。
- Tab 聚焦扇区：`:focus-visible` 命中，`outlineStyle === "none"`，`stroke` 为 `--room-gold-soft`（`rgb(255, 224, 175)`）、`stroke-width: 3px`、带 `drop-shadow`。
- Enter 跳到 `/topic/demo/v1`；Space 跳到 `/topic/demo/v1?seat=sv1`。
- 0.7x / 1x / 1.4x / 1.6x / 2x：聚焦扇区 outline 仍为 none，页面无横向溢出，相邻扇区命中点仍返回相邻扇区自身。
- 中心入口 `<g>` 用 Tab 聚焦：`:focus-visible` 命中、`outline: none`，圆圈描边为 `--room-gold` 2.5px 加外发光，仍是圆形而不是方框。

截图：`before-mouse-click-sector.png`（修复前，金色矩形）、`before-mouse-click-center.png`（修复前，中心金色圆角方框）、`desktop-1280x800-after-click.png`、`desktop-1280x800-tab-focus.png`、`compass-after-click.png`、`compass-tab-focus.png`、`center-tab-focus.png`、`desktop-1280x800-zoom-0.7x.png`、`desktop-1280x800-zoom-2x.png`。

## 命令结果

| 命令                                                | 结果                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx vitest run`                                    | PASS，13 文件 / 125 用例（基线 120 + 新增 5）                                                                                                                                                                                                                                                                                   |
| `npm run check`                                     | typecheck PASS；lint / format 仍报 6 处错误，全部来自工作树里既有的未跟踪草稿 `frontend/tmp-repro.mjs`、`frontend/tmp-repro2.mjs`（`console` no-undef 与格式问题），按任务约束未改动。`npx eslint src scripts --max-warnings 0` 与 `npx prettier --check src/components/DiscussionNav scripts/verify-compass-focus.mjs` 均 PASS |
| `npm run build`                                     | PASS                                                                                                                                                                                                                                                                                                                            |
| `VERIFY_ROUTES="/,/topic/demo" npm run verify:page` | PASS（仅 `/api` 502 WARN，后端未联调）                                                                                                                                                                                                                                                                                          |
| `node scripts/verify-compass-focus.mjs`             | PASS 41/41                                                                                                                                                                                                                                                                                                                      |

## 剩余风险

- 只验证了 Chromium（Chrome 158）。Firefox/Safari 对 SVG `outline: auto` 的绘制方式不同，本次只在 Chrome 上取证；`outline: none` 的声明与浏览器无关，但未逐浏览器复测。
- 缩放 1.5 不是可达状态：缩放按钮步长 0.2、区间 [0.7, 2]，本次用 1.4 / 1.6 夹住测。
- 2 倍缩放时放大的罗盘会盖住下方的「＋」按钮（鼠标点不到，键盘 Enter 仍可用）。这是既有的布局行为，与本 issue 无关，本次未改。
- 未验证触屏与窄屏抽屉下的罗盘焦点表现。
