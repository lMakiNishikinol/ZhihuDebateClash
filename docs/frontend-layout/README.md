# 页面版式参考

## 这个目录是什么

- **页面版式色块图**：[roundtable-wireframe.html](./roundtable-wireframe.html)，用浏览器直接打开即可。
- 内容：入场、观点总览、观点关系三屏的骨架与信息层级，不含视觉细节。

## 为什么不是 Figma

需求讨论时希望先在 Figma 里用斑驳色块标一版版式，再照着写代码。实际开工时 Figma 链路不可用：

- 远程 `https://mcp.figma.com/mcp` 需要 OAuth 授权，会话拿不到；
- 本地 Figma Dev Mode MCP（`127.0.0.1:3845`）没有监听。

为了不阻塞开发，先按同一套色块结构在仓库内落一版。等 Figma MCP 可用时，把 HTML 里的三屏一比一搬进画布即可，版式本身不需要重新设计。

## 和正式实现的关系

正式页面在 `frontend/src/components/TopicWorkspace/`：左圆桌场景 + 右面板，与色块图一一对应。
色块图里的示意颜色只用于沟通，不代表最终配色；正式配色统一在 `frontend/src/styles/globals.css` 的 CSS 变量里。
