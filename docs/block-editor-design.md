# 卡片分块编辑器优化设计方案

> 目标：编辑态与预览态**零视觉偏差**，像 Typora 一样「看得见 Markdown 源码，同时又是渲染后的版式」。
> 现状实现文件：`src/components/canvas/CanvasMarkdownEditor.vue`（1135 行）、`src/canvas/markdown-blocks.ts`（214 行）。

## 1. 结论摘要

| 层 | 问题 | 结论 |
| --- | --- | --- |
| 现象层 | 同一块内同级列表项缩进不一致（见反馈截图） | 直接原因：`text-indent` 是**块级首行属性**，只对 textarea 的第一行生效 |
| 架构层 | 一个 `<textarea>` 承载多行、多种行类型 | 单一控件只能有一套字体/缩进/行高，**结构上无法与渲染态对齐** |
| 方案层 | 继续用 CSS 魔数补偿标记宽度 | 治标；标记宽度随字号/字体/位数变化，永远补不完 |
| 推荐 | 分两阶段：先「行级化」止血，再换 CodeMirror 6 内核根治 | 阶段 1 约 1 天，阶段 2 约 3–5 天 |

## 2. 现状架构

```
Canvas 卡片（一个节点）
└─ CanvasMarkdownEditor
   ├─ localBlocks = splitMarkdownBlocks(markdown)   // 按空行切块
   ├─ 每个 block：
   │    ├─ 非编辑块 → props.render(markdown) 显示 HTML（与预览完全同一套渲染器）
   │    └─ 编辑块   → <textarea v-model="draft">，块级 CSS 类按「整块」语法类型决定
   └─ 整卡源码模式（Ctrl+E / 双击 Ctrl+A / Shift 跨块选择）→ 单个大 textarea
```

关键事实：

- 块的边界 = **空行**（`splitMarkdownBlocks`）。一个块可以是 1 行，也可以是「列表首项 + 若干续行」。
- 编辑态与渲染态的间距、字号由两套常量镜像：渲染侧 SCSS + 编辑侧 `markdownBlockSpacing()`（`markdown-blocks.ts`）。
- 编辑态标记（`# `、`- `、`- [ ] `、`1. `）**必须作为字符存在**，因为 textarea 里用户要能改。

## 3. 问题审计

### P1 同一块内多行缩进只对首行生效（必现，用户截图现象）

```scss
.canvas-markdown-editor .canvas-markdown-editor__textarea--list,
.canvas-markdown-editor .canvas-markdown-editor__textarea--ordered {
  padding-left: 22px;
  text-indent: -1em;   /* ← 只作用于第一行 */
}
```

`text-indent` 只影响段落首行。块里有 3 个列表项时：

- 第 1 行：起点 22 − 14 = 8px（标记在 8，文字在 22）✅ 与渲染一致
- 第 2、3 行：起点 22px（标记在 22，文字在 36）❌ 比渲染右移 14px

行数越多、层级越深，错位越明显。**这正是截图里同级三项越往下越往右的原因**（不是数据里有多余空格）。

### P2 一个 textarea 无法承载多种行类型

块可以是 `- 甲\n- 乙`，也可以是 `## 标题\n正文`、`> 引用\n> 续行`、围栏代码。textarea 只有一个 `font-size`、一个 `line-height`、一个 `padding`，块级 class 只能按「主导语法」选一种，混排块必然有一半是错的。

### P3 标记占位与渲染态结构不同

| 行类型 | 编辑态占位 | 渲染态 | 偏差来源 |
| --- | --- | --- | --- |
| 标题 | `# ` ≈ 12.6px | 无 | 文字整体右移；`h1`–`h6` 字号不同，偏移量随字号变 |
| 无序列表 | `- ` ≈ 14px | `::marker` 在 li 外 | 靠 `text-indent` 补偿，见 P1 |
| 任务列表 | `- [ ] ` ≈ 18px | 复选框 22px 外挂 | 只能用 `em` 近似 |
| 有序列表 | `9. ` / `10. ` 宽度不同 | 数字在 li 外 | `text-indent: -1em` 固定 1em，两位数起错位 |
| 引用 | `> ` ≈ 8px | 左边框 + 内边距 | 缩放字体时 `em` 补偿失准 |

补偿值全部是手写魔数，任何字体、字号、缩放变化都会漂。

### P4 结构信息被写进字符串

- Enter 续写列表：把 `"  - "` 直接拼进文本（`insertBlockAfterCurrent`）。
- Tab/Shift+Tab：`adjustIndentation` 增删 2/4 个空格。
- 判断「同级/下级」只能靠数空格：2 空格还是 4 空格、`\t` 字符、奇数缩进都没有结构校验。

### P5 整卡源码模式是逃生舱

跨块选择、整卡全选、跨块删除都必须切到「单 textarea」模式，带来：滚动位置丢失、撤销栈断裂、光标位置靠 `lastEditingIndex` 猜。

### P6 输入法处理是经验性补丁

`isImePending()` 用 `event.keyCode === 229` + 80ms 时间窗兜底，中文输入法不同版本行为不一致。

### P7 性能

`autoSizeTextarea()` 每次按键 `style.height = auto` → 读 `scrollHeight` → 写高度，强制同步重排；块多、行多时有输入抖动风险。

### P8 测试是行为快照

`tests/canvas-markdown-editor.test.ts` 44 例断言「按 X 后字符串 = Y」，没有「编辑态与预览态结构/几何一致」的约束，所以 P1 这类几何问题测试全绿。

## 4. 方案对比

| 方案 | 做法 | 解决 | 不解决 | 工作量 | 风险 |
| --- | --- | --- | --- | --- | --- |
| A 继续补 CSS | 给每类块加更精细的 padding/indent | 部分 P1 | P1(多行)、P2、P3 位数 | 0.5 天 | 低，但会持续返工 |
| B 行级化（轻量重构） | 每个 block 内按行拆成独立行控件，逐行套 class | P1、P2、P4、P6 部分 | P3（标记仍占位） | 1–2 天 | 中低 |
| C textarea + mirror 覆盖层 | textarea 透明文字，下层镜像绘制样式 | P1、P2 | 隐藏标记后光标错位（除非保留占位） | 2 天 | 中，几何对齐脆弱 |
| D contenteditable + 标记 span（Typora 模型） | 行级 div + marker span，非焦点行隐藏标记 | 全部 | —— | 3–5 天 | **高**（IME/撤销/选区自研） |
| E CodeMirror 6 + decoration | 换编辑器内核，`replace` decoration 隐藏标记、`line` decoration 套行样式 | 全部 | —— | 3–5 天 | 中（成熟库兜住输入/撤销/IME） |

**推荐：阶段 1 用 B 止血，阶段 2 用 E 根治。** 不建议 C（几何脆弱），不建议 D（重写输入法、撤销、选区，风险高于收益）。

## 5. 阶段 1：行级化（1–2 天，低风险）

### 5.1 数据模型

```
localBlocks: string[]              // 保持现状，块仍是「空行分隔」
                  ↓ splitBlockLines()
localLines: { text, kind, indent }[]   // 每行自己的语法类型
```

新增 `src/canvas/markdown-lines.ts`：

```ts
export type MarkdownLineKind = "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "list" | "ordered" | "task" | "quote" | "code" | "text"
export interface MarkdownLine { text: string; kind: MarkdownLineKind; indent: number }
export function splitBlockLines(block: string): MarkdownLine[]
export function joinBlockLines(lines: MarkdownLine[]): string
export function reindentLine(line: MarkdownLine, delta: 1 | -1): MarkdownLine
```

### 5.2 组件改造

- 模板：`v-for="line in localLines"` → 每行一个 `<textarea rows="1">`（或 `<div contenteditable>`，见 5.4），`:class="lineClass(line)"` 只带**该行**的 `--h1`/`--list`/`--quote`/`--task` 类。
- 每行的行内偏移由 `indent` 生成内联样式 `--line-indent: {indent * 4}ch`，不再依赖 `text-indent`。
- Enter：在**行**上操作（按光标拆行），不再拼 `"  - "` 字符串；列表续写由 `line.kind` 决定插入什么标记。
- Tab/Shift+Tab：改 `indent` 字段并重建文本，缩进单位固定 4 空格（与 CommonMark 嵌套一致）。
- 删除 `insertBlockAfterCurrent`、`adjustIndentation`、`mergeAdjacentBlock` 里的字符串拼接分支，改为行模型操作。

### 5.3 几何对齐规则

| 行类型 | 编辑态 | 渲染态 | 对齐方式 |
| --- | --- | --- | --- |
| 列表 | `padding-left: 8px` + 行首 `- ` 占位 | 文字列 22px | `8 + 14 = 22` ✅（不再用 `text-indent`，每行天然一致） |
| 有序 | 同上，标记宽度用等宽字体 `ch` 计算 | 文字列 22px | `padding-left: calc(22px - {digits}ch - 1ch)` |
| 任务 | `padding-left: 8px`，`[ ]` 用等宽渲染 | 复选框外挂 | 视觉近似，接受 ≤2px |
| 标题 | 保留标记，文字整体右移 | 无标记 | 阶段 1 接受偏差，阶段 2 消除 |
| 引用 | `padding-left: 8px` | 左边框 3px + 10px | 近似 |

阶段 1 后，**同一块内所有同级行左边缘一致**，切块不再跳动；标记宽度导致的 ≤14px 右移在阶段 2 消除。

### 5.4 行控件选型

- 首选 `<textarea rows="1">`：IME、撤销、选区全部原生，改动最小。
- 若行数很多（>50）导致 DOM 过重，改为「一个 textarea 覆盖整个块 + 行级 mirror」——但这会退回方案 C 的几何问题，因此**不做**，改为限制单块行数（超过 50 行时提示拆分）。

## 6. 阶段 2：CodeMirror 6 内核（3–5 天，根治）

### 6.1 依赖

```
codemirror @codemirror/lang-markdown @codemirror/state @codemirror/view
@codemirror/commands @codemirror/language
```

预估包体：`dist/index.js` 700KB → 约 900KB（+200KB，gzip 后 +60KB 左右）。

### 6.2 decoration 设计

| decoration | 作用 |
| --- | --- |
| `Decoration.replace` | 光标不在该行时隐藏 `# `、`- `、`- [ ] `、`> `、`1. ` 等标记 → 文字列与渲染态完全重合 |
| `Decoration.line` | 按行套 `cm-h1`…`cm-quote` 类，复用 `markdown-preview.scss` 的字号/间距变量 |
| `Decoration.widget` | 任务项复选框、列表项目符号（用渲染态同款 `::marker`/checkbox） |
| `ViewPlugin` | 维护「当前光标行」，只在光标行显示标记（Typora 行为）；标记显隐不改变文档内容 |

### 6.3 与现有渲染器的关系

- `markdown-preview.ts` 继续负责**预览态**（`props.render`）与导出 PNG，保持不变。
- decoration 的样式来源统一改为 CSS 变量（`--md-h1-size`、`--md-line-height`、`--md-list-indent`），由 `markdown-preview.scss` 定义，避免双写常量（解决 P5/间距镜像问题）。
- 可选的收尾目标：编辑器与预览共用同一份 CSS，几何一致性由构造保证，而不是靠对数值。

### 6.4 可以删除的东西

- 整卡源码模式（`enterSourceMode`/`switchToBlocks`）→ CM6 天然支持跨行选择。
- `captureSession`/`sessionSnapshot`/`lastEditingIndex` 等光标补丁。
- `isImePending` 时间窗 hack（CM6 处理 composition）。
- `autoSizeTextarea`（CM6 自己管高度）。

### 6.5 对外接口保持不变

```ts
props: { modelValue: string; render: (md: string) => string; placeholder?: string }
emits: { "update:modelValue": [string]; finish: [] }
expose: { focus, selectAll, setMarkdown, finish }
```

`CanvasWorkspace.vue`、`use-canvas-workspace-behavior.ts` 的 `CanvasRichTextEditorHandle` 不需要改，替换组件实现即可 → 回滚成本低（保留旧组件文件，改一行 import）。

## 7. 测试与验证

| 层 | 用例 |
| --- | --- |
| 单元（新增） | `markdown-lines.ts`：拆行/合行、缩进增减、混合类型、围栏代码不拆 |
| 组件（迁移 44 例） | 现有行为用例全部保留，断言改为操作行模型（Enter 拆行、Tab 缩进、粘贴多段） |
| 几何一致性（关键新增） | 对同一 Markdown：分别挂载编辑态与预览态，比较 `getBoundingClientRect().left` 的**文字列**（首行标记后第一个字符的 x）与行高，容忍 ≤1px |
| 真机 | `/tmp/probe-*.mjs` 复用：截图对比 + `getComputedStyle` 断言字体/缩进；对比 `# 标题 / - 列表 / - [ ] 任务 / > 引用 / 围栏代码` 五类 |
| 回归 | 全量 `pnpm test`（当前 949 例）+ `pnpm build` + 部署 + 思源内实测切块不跳动 |

## 8. 风险与回滚

| 风险 | 应对 |
| --- | --- |
| 阶段 1 行控件数量变多，大块卡顿 | 单块行数上限提示；必要时虚拟化（只渲染可视行） |
| 阶段 2 包体 +200KB | 可接受（现状 700KB）；如需瘦身，按需引入 `@codemirror/lang-markdown` 子模块 |
| CM6 与 Vue 生命周期冲突 | 组件内 `onMounted/onBeforeUnmount` 管理 `EditorView`，`modelValue` watcher 做 diff 后再 `dispatch`（避免光标跳动） |
| 行为回归 | 阶段 2 保留旧组件 `CanvasMarkdownEditor.legacy.vue`，一行 import 可回滚；分支开发，验证通过再合并 |
| 数据兼容 | `.canvas` 文件格式不变，仅编辑器实现替换，无迁移 |

## 9. 排期建议

| 阶段 | 内容 | 工期 | 交付 |
| --- | --- | --- | --- |
| 1a | `markdown-lines.ts` + 行级模板 + Enter/Tab 行模型 | 1 天 | 同级行左边缘一致，截图问题消失 |
| 1b | 几何对齐（标记宽度表）+ 回归用例 | 0.5 天 | 切块无跳动，测试补齐 |
| 2a | CM6 接入 + decoration 隐藏标记 + 行样式 | 2 天 | 编辑态文字列与预览一致 |
| 2b | widget（复选框/项目符号）+ 删除逃生舱与光标补丁 | 1.5 天 | 跨行选择、整卡选择原生可用 |
| 2c | 真机验证 + 用例迁移 + 文档 | 1 天 | 全量测试通过，方案落地 |
