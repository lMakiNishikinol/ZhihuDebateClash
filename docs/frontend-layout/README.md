# 原型与还原依据

## 唯一的原型文件

[`pmp-prototype.html`](./pmp-prototype.html) —— PM 交付的《交锋_飞书嵌入兼容版.html》，319 KB。
它是**打包后的单文件应用**：三个页面各放在一个 `iframe[srcdoc]` 里，页面内容（含论证地图的 SVG）由 JS 在运行时生成，直接读源码看不到版式，必须用浏览器渲染。

三页：

| 页面 | 作用 | 前端是否实现 |
| --- | --- | --- |
| 1 主流程图（泳道） | 用户 / 页面 / AI 与后端 / 知乎接口 四条泳道，P0 主线与异常分支 | 不需要（流程图） |
| 2 首页（输入问题） | 标题 + 一句话说明 + 输入框 +「生成论证图」+ 热榜争议问题 | 是，`/` |
| 3 论证树页（地图 + 当前一步） | 返回首页 + 命题 + 中心命题 + 论证地图 + 三列理由 | 是，`/topic/:topicId` |

## 抽出来的规格（可以直接对着改）

`proto-src/` 是渲染后用浏览器抽出的**原始规格**，比截图可靠：

| 文件 | 内容 |
| --- | --- |
| [`2-home.body.html`](./proto-src/2-home.body.html) | 首页的 DOM 与全部内联样式（字号、间距、边框、圆角） |
| [`3-argument-tree.body.html`](./proto-src/3-argument-tree.body.html) | 论证页的 DOM、卡片结构与内联样式 |
| [`3-argument-tree.svg`](./proto-src/3-argument-tree.svg) | 论证地图的完整 SVG：`viewBox 0 0 640 300`、每个圆的坐标、每条贝塞尔的端点 |
| [`*.meta.json`](./proto-src) | 每页的文字与 SVG 尺寸 |

配色（取自原型计算样式，已收进 `frontend/src/styles/globals.css` 的变量）：

| 用途 | 原型值 | 变量 |
| --- | --- | --- |
| 页面底色 | `#F7F6F2` | `--background` |
| 卡片 / 表头 | `#FFFFFF` | `--card` |
| 分隔线 | `#D9D6CE` | `--border` |
| 正文 | `#1B1B1B` | `--foreground` |
| 次要文字 | `#5A5A5A` | `--muted-foreground` |
| 输入框描边 | `#8C887D` | `--input` |
| 链接 / 正方 | `#1A5FD0` | `--link` / `--stance-pro` |
| 反方 | `#B4520A` | `--stance-con` |
| 视情况 | `#5A5A5A` | `--stance-neutral` |

## 重新抽取（原型更新时）

```powershell
cd frontend
# 渲染三页并截图
node scripts/shot-prototype.mjs ..\docs\frontend-layout\pmp-prototype.html ..\docs\frontend-layout\prototype-shots
# 抽 iframe 源码与内联 SVG
node scripts/extract-prototype.mjs ..\docs\frontend-layout\pmp-prototype.html ..\docs\frontend-layout\proto-src
```

`extract-prototype.mjs` 导出的 `*.html` 是 `iframe` 的完整 `srcdoc`；
`3-argument-tree.svg` 需要再从中单独取出（脚本已把 `svg-dump.json` 留给页面级检查）。

## 和原型不一致的地方（有意为之，均已写进代码注释）

1. **立场圆半径**：原型 `r=26`，因为它的立场名是两个汉字（应该 / 不应该）。真实数据是 3–4 个汉字，所以放大到 `r=30`，连线端点相应从 164/216 收到 160/220。
2. **立场名不做正反方判定**：原型写「应该考研（正方）」。后端只给观点名、不给极性，所以表头直接用观点名，配色按归纳顺序排；页面上写明「不代表预设的正反方」。
3. **理由卡片右下角**：原型是「评分」。我们没有给理由打分的数据，换成「依据充分度 N%」，并注明它不是正确率。
4. **「对理由的回应」**：原型画了虚线空心圆。后端不返回反驳关系，所以不画，并在图下说明本次没有该数据。
5. **页脚**：原型没有页脚；仓库的完工检查要求页面有 `footer`，因此保留一行「AI 归纳、不代表知乎全部观点」的声明。
