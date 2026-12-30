<script setup lang="ts">
import { computed, nextTick, onUpdated, ref, watch } from "vue"

import { joinMarkdownBlocks, markdownBlockSpacing, resolveBlockEnterAction, splitMarkdownBlocks } from "@/canvas/markdown-blocks"
import {
  continuationMarker,
  fromAbsoluteOffset,
  indentPixel,
  isEmptyMarkerLine,
  replaceLineText,
  splitDraftLines,
  toAbsoluteOffset,
  type MarkdownLine,
} from "@/canvas/markdown-lines"

const props = withDefaults(defineProps<{
  modelValue: string
  render: (markdown: string) => string
  placeholder?: string
}>(), {
  placeholder: "",
})

const emit = defineEmits<{
  "update:modelValue": [value: string]
  "finish": []
}>()

const localBlocks = ref<string[]>([])
const editingIndex = ref(-1)
const draft = ref("")
// blocks：逐块渲染、点哪块改哪块；source：整卡一份源码，可 Ctrl+A 整体选中
const mode = ref<"blocks" | "source">("blocks")
const sourceDraft = ref("")
const sourceRef = ref<HTMLTextAreaElement>()
const rootRef = ref<HTMLElement>()
// 点到组件内另一块时会先触发 textarea 失焦再触发 click，用它区分"切块"和"离开编辑器"
let pendingInnerPointer = false
let pendingBlockIndex = -1
// 本次编辑会话开始时的块快照：Esc 放弃时整体还原（包括中途拆/合并过的块）
let sessionSnapshot: string[] | null = null
let lastFinishAt = 0
// 从整卡切回分块时回到原来那块，而不是让用户重新点一次
let lastEditingIndex = 0
// 代码块编辑时只显示围栏内的内容，围栏本身不渲染，留在文本框里会让块高多出两行
const editingFence = ref<{ fence: string; info: string } | null>(null)
const editingCodeBlock = computed(
  () => editingFence.value !== null || /^\s*(`{3,}|~{3,})/.test(draft.value),
)

function parseFenceBlock(source: string): { fence: string; info: string; body: string } | null {
  const lines = source.split("\n")
  if (lines.length < 2) {
    return null
  }
  const open = /^\s*(`{3,}|~{3,})(.*)$/u.exec(lines[0] ?? "")
  if (!open) {
    return null
  }
  const fence = open[1]
  const info = (open[2] ?? "").trim()
  let end = lines.length - 1
  while (end > 0 && (lines[end] ?? "").trim() === "") {
    end -= 1
  }
  if ((lines[end] ?? "").trim() !== fence) {
    return null
  }
  return { fence, info, body: lines.slice(1, end).join("\n") }
}
// 逐行渲染：每行自己的语法类型决定字号/缩进，避免"整块一个 textarea"时
// 一块里混排行只能套一种样式、以及 text-indent 只对首行生效的问题。
const draftLines = computed(() => splitDraftLines(draft.value, { forceCode: editingCodeBlock.value }))
// 一行一个 textarea；用「活节点集合 + data-line-index」定位，
// 因为卸载旧块时 Vue 会先给 ref 传 null，按 index 存 Map 会把新节点一起删掉。
const lineNodes = new Set<HTMLTextAreaElement>()
const activeLine = ref(0)

function setLineRef(element: unknown, index: number) {
  if (element instanceof HTMLTextAreaElement) {
    element.dataset.lineIndex = String(index)
    lineNodes.add(element)
  }
}

function pruneLineNodes() {
  for (const node of lineNodes) {
    if (!node.isConnected) {
      lineNodes.delete(node)
    }
  }
}

function lineNode(index: number): HTMLTextAreaElement | undefined {
  pruneLineNodes()
  for (const node of lineNodes) {
    if (node.dataset.lineIndex === String(index)) {
      return node
    }
  }
  return undefined
}

function firstLineNode(): HTMLTextAreaElement | undefined {
  pruneLineNodes()
  return [...lineNodes][0]
}

function lineClass(line: MarkdownLine): string[] {
  switch (line.kind) {
    case "h1":
    case "h2":
    case "h3":
    case "h4":
    case "h5":
    case "h6":
      return [`canvas-markdown-editor__textarea--${line.kind}`]
    case "quote":
      return ["canvas-markdown-editor__textarea--quote"]
    case "ordered":
      return ["canvas-markdown-editor__textarea--ordered"]
    case "task":
      return ["canvas-markdown-editor__textarea--task"]
    case "list":
      return ["canvas-markdown-editor__textarea--list"]
    case "code":
      return ["canvas-markdown-editor__textarea--code"]
    default:
      return []
  }
}

function lineStyle(line: MarkdownLine) {
  const offset = indentPixel(line.indent)
  return offset > 0 ? { marginLeft: `${offset}px` } : undefined
}

function lineIndexOf(element: HTMLTextAreaElement | undefined): number {
  return element ? Number(element.dataset.lineIndex ?? activeLine.value) : activeLine.value
}

/** 当前光标在整段块源码里的绝对偏移（不含跨块）。 */
function caretAbsolute(element = currentTextarea()): number {
  if (!element) {
    return draft.value.length
  }
  return toAbsoluteOffset(draft.value, lineIndexOf(element), element.selectionStart ?? 0)
}

function selectionAbsolute(element = currentTextarea()): { start: number; end: number } {
  const caret = caretAbsolute(element)
  if (!element) {
    return { start: caret, end: caret }
  }
  const delta = (element.selectionEnd ?? 0) - (element.selectionStart ?? 0)
  return { start: caret, end: caret + delta }
}

// 编辑态块间距按渲染口径走：标题后 8px、同类列表项之间 0，其余 10px
const blockSpacing = computed(() => markdownBlockSpacing(localBlocks.value))

function blockSpacingClass(index: number): string {
  const spacing = blockSpacing.value[index]
  if (spacing === "tight") {
    return "canvas-markdown-editor__block--tight"
  }
  if (spacing === "after-heading") {
    return "canvas-markdown-editor__block--after-heading"
  }
  return ""
}

// 整卡/分块互相切换时是程序性失焦，不应提交并退出编辑
let switchingMode = false
// 连续两次 Ctrl+A 才升级为整卡全选，避免影响块内普通全选
let lastSelectAllAt = 0
// 输入法组合态：中文/日文确认候选词的那个 Enter 不能当成拆块
const composing = ref(false)
let compositionEndedAt = 0

function handleCompositionStart() {
  composing.value = true
}

function handleCompositionEnd() {
  composing.value = false
  compositionEndedAt = Date.now()
}

function isImePending(event: KeyboardEvent): boolean {
  // 部分浏览器在组合态下只把 keyCode 报成 229，isComposing 仍是 false
  return event.isComposing || composing.value || event.keyCode === 229 || Date.now() - compositionEndedAt < 80
}

watch(
  () => props.modelValue,
  (value) => {
    // 编辑中不覆盖本地块，避免失焦竞争把正在输入的内容冲掉
    if (editingIndex.value >= 0) {
      return
    }
    localBlocks.value = splitMarkdownBlocks(value)
  },
  { immediate: true },
)

function blockHtml(markdown: string): string {
  return props.render(markdown)
}

/** 一行 Markdown 的源码：缩进 + 标记 + 正文。 */
function lineMarkdown(line: MarkdownLine): string {
  return `${" ".repeat(line.indent)}${line.text}`
}

/** 非当前行直接走预览渲染，标记（#、-、1.、>）由渲染器吃掉，编辑态看起来就是预览态。 */
function renderLineHtml(line: MarkdownLine): string {
  return props.render(lineMarkdown(line))
}

/** 行首标记长度：把渲染后正文里的字符偏移换算回源码偏移时要用。 */
const LINE_MARKER_PATTERN = /^(?:#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+|>\s+)/

function lineMarkerLength(text: string): number {
  const matched = LINE_MARKER_PATTERN.exec(text)
  return matched ? matched[0].length : 0
}

/** 点击渲染出来的那一行时，用点击坐标换算出正文里的字符偏移。 */
function caretOffsetFromPoint(lineElement: HTMLElement, x: number, y: number): number | null {
  const doc = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null }
  const range = doc.caretRangeFromPoint?.(x, y)
  if (!range || !lineElement.contains(range.startContainer)) {
    return null
  }
  let total = 0
  const walker = document.createTreeWalker(lineElement, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    if (node === range.startContainer) {
      return total + range.startOffset
    }
    total += node.data.length
  }
  return null
}

/** 取当前仍挂在文档里的行文本框：优先焦点所在的那一行。 */
function currentTextarea(): HTMLTextAreaElement | undefined {
  const focused = document.activeElement
  if (focused instanceof HTMLTextAreaElement && rootRef.value?.contains(focused)) {
    return focused
  }
  const node = lineNode(activeLine.value)
  if (node?.isConnected) {
    return node
  }
  const found = rootRef.value?.querySelector("textarea.canvas-markdown-editor__textarea")
  return found instanceof HTMLTextAreaElement ? found : undefined
}

function autoSizeTextarea(element: HTMLTextAreaElement) {
  element.style.height = "auto"
  element.style.height = `${element.scrollHeight}px`
}

function autoSizeSource(element: HTMLTextAreaElement) {
  element.style.height = "auto"
  element.style.height = `${element.scrollHeight}px`
}

/** 逐行文本框各自算高度；行内换行后也要重算。 */
function autoSizeLines() {
  pruneLineNodes()
  for (const node of lineNodes) {
    autoSizeTextarea(node)
  }
}

// 程序性改写 draft 后要落的光标位置：等 DOM 更新完再应用，
// 否则浏览器会把光标抛到行尾（value 重设的默认行为）。
let pendingCaret: number | null = null

onUpdated(() => {
  if (pendingCaret === null || editingIndex.value < 0) {
    return
  }
  const target = pendingCaret
  pendingCaret = null
  const position = fromAbsoluteOffset(draft.value, target)
  // 当前行换了：先让 Vue 把那一行换回 textarea，再落光标
  if (activeLine.value !== position.index) {
    activeLine.value = position.index
    pendingCaret = target
    return
  }
  const element = lineNode(position.index)
  if (!element?.isConnected) {
    return
  }
  element.focus()
  element.setSelectionRange(position.offset, position.offset)
  autoSizeTextarea(element)
})

/** 把光标放到块源码里的绝对偏移处（会自动落到对应行）。 */
function focusTextarea(caret?: number | "start" | "end", index = editingIndex.value) {
  const target = caret === "start" ? 0 : caret === "end" || caret === undefined ? draft.value.length : caret
  pendingCaret = target
  const initial = fromAbsoluteOffset(draft.value, target)
  activeLine.value = initial.index
  void nextTick(() => {
    const target = caret === "start" ? 0 : caret === "end" || caret === undefined ? draft.value.length : caret
    const position = fromAbsoluteOffset(draft.value, target)
    activeLine.value = position.index
    const element = lineNode(position.index) ?? firstLineNode()
    if (!element) {
      return
    }
    autoSizeTextarea(element)
    element.focus()
    activeLine.value = position.index
    element.setSelectionRange(position.offset, position.offset)

    // 切块时同一次渲染可能重建控件，nextTick 拿到的可能是旧节点；
    // 下一帧确认焦点，仍停留在目标块时才补聚焦，避免抢走用户点击的焦点。
    requestAnimationFrame(() => {
      if (editingIndex.value !== index) {
        return
      }
      const current = lineNode(position.index)
      if (!current?.isConnected) {
        return
      }
      // 程序性改写 draft 会让 DOM 值重设、光标跳到末尾，这里再纠正一次
      if (document.activeElement !== current) {
        current.focus()
      }
      current.setSelectionRange(position.offset, position.offset)
    })
  })
}

watch(draft, () => {
  if (editingIndex.value < 0) {
    return
  }
  void nextTick(autoSizeLines)
})

/** 行控件输入：只把这一行的正文写回块源码，其余行原样保留。 */
function onLineInput(event: Event, index: number) {
  const element = event.target as HTMLTextAreaElement
  activeLine.value = index
  draft.value = replaceLineText(draft.value, index, element.value)
  autoSizeTextarea(element)
}

function emitValue(blocks: string[]) {
  const value = joinMarkdownBlocks(blocks)
  if (value !== props.modelValue) {
    emit("update:modelValue", value)
  }
}

function captureSession() {
  if (sessionSnapshot === null) {
    sessionSnapshot = [...localBlocks.value]
  }
}

function clearSession() {
  sessionSnapshot = null
}

function startEdit(index: number, caret?: "start" | "end") {
  if (editingIndex.value === index) {
    if (caret) {
      focusTextarea(caret, index)
    }
    return
  }
  if (editingIndex.value < 0) {
    captureSession()
  }
  if (editingIndex.value >= 0) {
    commitBlock()
  }
  editingIndex.value = index
  lastEditingIndex = index
  draft.value = localBlocks.value[index] ?? ""
  editingFence.value = null
  const fenceBlock = parseFenceBlock(draft.value)
  if (fenceBlock) {
    editingFence.value = { fence: fenceBlock.fence, info: fenceBlock.info }
    draft.value = fenceBlock.body
  }
  pendingInnerPointer = false
  pendingBlockIndex = -1
  focusTextarea(caret, index)
}

function commitBlock() {
  const index = editingIndex.value
  if (index < 0) {
    return
  }

  let text = draft.value.replace(/\s+$/u, "")
  if (editingFence.value) {
    const { fence, info } = editingFence.value
    text = `${fence}${info}\n${draft.value}\n${fence}`
    editingFence.value = null
  }
  const next = [...localBlocks.value]
  if (text.trim() === "") {
    if (index < next.length) {
      next.splice(index, 1)
    }
  } else if (index < next.length) {
    next[index] = text
  } else {
    next.push(text)
  }

  localBlocks.value = next
  editingIndex.value = -1
  draft.value = ""
  emitValue(next)
}

function cancelEdit() {
  editingIndex.value = -1
  draft.value = ""
  editingFence.value = null
  mode.value = "blocks"
  const snapshot = sessionSnapshot
  clearSession()
  lastFinishAt = Date.now()
  if (snapshot) {
    localBlocks.value = [...snapshot]
    emitValue(localBlocks.value)
  }
}

/** 切到整卡源码模式：所有块合并成一份 Markdown，可整体选中、整体替换。 */
/** 某个块在整份源码里的起始偏移，口径与 joinMarkdownBlocks 一致。 */
function blockStartOffset(index: number): number {
  let offset = 0
  for (let i = 0; i < localBlocks.value.length; i += 1) {
    if (i === index) {
      break
    }
    const text = (localBlocks.value[i] ?? "").replace(/\s+$/u, "")
    if (text.trim() === "") {
      continue
    }
    offset += text.length + 2
  }
  return offset
}

function enterSourceMode(options: {
  selectAll?: boolean
  range?: { fromIndex: number; caret: number; toIndex: number }
} = {}) {
  if (editingIndex.value < 0) {
    captureSession()
  }
  if (mode.value === "source") {
    if (options.selectAll) {
      sourceRef.value?.select()
    }
    return
  }
  commitBlock()
  sourceDraft.value = joinMarkdownBlocks(localBlocks.value)
  mode.value = "source"
  void nextTick(() => {
    const element = sourceRef.value
    if (!element) {
      return
    }
    autoSizeSource(element)
    element.focus()
    if (options.selectAll) {
      element.select()
      return
    }
    if (options.range) {
      const a = blockStartOffset(options.range.fromIndex) + options.range.caret
      const b = blockStartOffset(options.range.toIndex)
      const start = Math.max(0, Math.min(Math.min(a, b), element.value.length))
      const end = Math.max(0, Math.min(Math.max(a, b), element.value.length))
      element.setSelectionRange(start, end)
      return
    }
    element.setSelectionRange(element.value.length, element.value.length)
  })
}

/** 源码模式回写：按空行重新拆块，交回逐块模式渲染。 */
function commitSource() {
  localBlocks.value = splitMarkdownBlocks(sourceDraft.value)
  emitValue(localBlocks.value)
}

/** 点「分块编辑」：先提交源码，再回到刚才编辑的那个块继续写。 */
function switchToBlocks() {
  if (mode.value !== "source") {
    return
  }
  switchingMode = true
  commitSource()
  mode.value = "blocks"
  const index = Math.min(Math.max(lastEditingIndex, 0), Math.max(localBlocks.value.length - 1, 0))
  void nextTick(() => {
    switchingMode = false
    if (localBlocks.value.length === 0) {
      return
    }
    startEdit(index, "end")
  })
}

function handleSourceBlur() {
  if (switchingMode) {
    switchingMode = false
    return
  }
  if (mode.value !== "source") {
    return
  }
  commitSource()
  emit("finish")
}

function handleSourceKeydown(event: KeyboardEvent) {
  if (isImePending(event)) {
    return
  }
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault()
    finish()
    return
  }
  if (event.key === "Escape") {
    event.preventDefault()
    switchingMode = true
    sourceDraft.value = joinMarkdownBlocks(localBlocks.value)
    mode.value = "blocks"
    void nextTick(() => {
      switchingMode = false
    })
    return
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "e") {
    event.preventDefault()
    switchToBlocks()
  }
}

/** 在块内插入一个换行（代码围栏内、Shift+Enter 之外的 Enter 场景）。 */
function insertPlainNewline(start: number, end: number) {
  draft.value = draft.value.slice(0, start) + "\n" + draft.value.slice(end)
  focusTextarea(start + 1)
}

/** 把编辑区光标放到指定位置，并重新计算高度。 */
function restoreCaret(caret: number) {
  focusTextarea(caret)
}

function insertBlockAfterCurrent() {
  const index = editingIndex.value
  if (index < 0) {
    return
  }

  const selection = selectionAbsolute()
  const start = selection.start
  const end = selection.end
  const action = resolveBlockEnterAction(draft.value, start)

  // 代码围栏里按 Enter 只换行，否则会把代码块拆成两个块
  if (action.kind === "newline") {
    insertPlainNewline(start, end)
    return
  }

  // 列表/引用的续写留在同一块里，这样 Tab 缩进才能形成真正的多级列表
  if (action.kind === "continuation") {
    const tail = draft.value.slice(end).replace(/^\s+/u, "")
    const insert = `\n${action.prefix}`
    draft.value = `${draft.value.slice(0, start)}${insert}${tail}`
    restoreCaret(start + insert.length)
    return
  }

  // 空列表项/空引用行按 Enter：清掉标记并换到新的一段，用来退出列表
  if (action.kind === "exit-marker") {
    const value = draft.value
    const lineStart = value.lastIndexOf("\n", Math.max(start - 1, 0)) + 1
    const breakAt = value.indexOf("\n", start)
    const lineEnd = breakAt === -1 ? value.length : breakAt
    const head = value.slice(0, lineStart).replace(/\s+$/u, "")
    const tail = (breakAt === -1 ? "" : value.slice(breakAt + 1)).replace(/^\s+/u, "")

    // 块里只剩这个空标记时，原地退化成普通段落
    if (head === "" && tail === "") {
      draft.value = ""
      restoreCaret(0)
      return
    }

    const next = [...localBlocks.value]
    next[index] = head
    next.splice(index + 1, 0, tail)
    localBlocks.value = next
    editingIndex.value = index + 1
    draft.value = tail
    emitValue(next)
    focusTextarea(tail.length)
    return
  }

  const rawHead = draft.value.slice(0, start)
  const head = rawHead.replace(/\s+$/u, "")
  // 有选区时拆块要丢掉选中内容，否则被选文字会同时留在前后两块里
  const tail = draft.value.slice(end).replace(/^\s+/u, "")
  // 已经是一个空块时不再继续拆，避免连续回车堆出多个空行
  if (head === "" && tail === "") {
    return
  }

  const nextBlock = tail
  const next = [...localBlocks.value]
  next[index] = head
  next.splice(index + 1, 0, nextBlock)

  localBlocks.value = next
  editingIndex.value = index + 1
  draft.value = nextBlock
  emitValue(next)
  // 续写列表时把光标放到新标记之后，其余情况落在拆分位置
  focusTextarea(0)
}

function handleBlockClick(index: number, event?: MouseEvent) {
  const target = event?.target as HTMLElement | null
  // 块里渲染出来的链接：默认单击会直接跳到浏览器、还会抢走编辑机会。
  // 改为单击进入编辑，只有 Ctrl/Cmd+单击才放行真正的跳转。
  if (target?.closest("a[href]")) {
    if (event && (event.metaKey || event.ctrlKey)) {
      return
    }
    event?.preventDefault()
  }
  // 在预览态拖选文字时不进入编辑，否则选区会被 textarea 抢走、复制不了
  const selected = window.getSelection()?.toString() ?? ""
  if (selected.trim() !== "") {
    return
  }
  startEdit(index)
}

/** 编辑态下点另一行：先把活动行切过去（pointerdown 早于 blur，能挡住误退出）。 */
function handleLinesPointerDown(event: PointerEvent) {
  const target = event.target as HTMLElement | null
  const lineElement = target?.closest<HTMLElement>("[data-line-index]")
  if (!lineElement) {
    return
  }
  const lineIndex = Number(lineElement.dataset.lineIndex)
  if (!Number.isInteger(lineIndex) || lineIndex === activeLine.value) {
    return
  }
  const line = draftLines.value[lineIndex]
  const bodyOffset = caretOffsetFromPoint(lineElement, event.clientX, event.clientY)
  const caret = line && bodyOffset !== null
    ? Math.min(line.text.length, lineMarkerLength(line.text) + bodyOffset)
    : "end"
  focusLine(lineIndex, caret)
}

/** 点击卡片下方空白：在末尾续写一个新块（刚用点空隙退出编辑的同一手势不触发）。 */
function handleRootClick(event: MouseEvent) {
  if (mode.value !== "blocks" || editingIndex.value >= 0) {
    return
  }
  if (Date.now() - lastFinishAt < 300) {
    return
  }
  const target = event.target as HTMLElement | null
  if (!target || target.closest("[data-block-index]")) {
    return
  }
  if ((window.getSelection()?.toString() ?? "").trim() !== "") {
    return
  }
  if (localBlocks.value.length === 0) {
    startEdit(0)
    return
  }
  const index = localBlocks.value.length
  localBlocks.value = [...localBlocks.value, ""]
  startEdit(index)
}

/** 粘贴：多段内容按空行拆成多个块，单段内容就地插入。 */
function handlePaste(event: ClipboardEvent) {
  if (mode.value !== "blocks" || editingIndex.value < 0) {
    return
  }
  const text = event.clipboardData?.getData("text/plain") ?? ""
  if (text === "") {
    return
  }
  const index = editingIndex.value
  const selection = selectionAbsolute()
  const start = selection.start
  const end = selection.end
  const merged = draft.value.slice(0, start) + text + draft.value.slice(end)
  event.preventDefault()

  const pieces = merged.includes("\n\n") || merged.includes("\r\n\r\n")
    ? splitMarkdownBlocks(merged)
    : [merged]
  if (pieces.length <= 1) {
    draft.value = merged
    const caret = start + text.length
    void nextTick(() => {
      const target = currentTextarea()
      if (target) {
        autoSizeTextarea(target)
        target.setSelectionRange(caret, caret)
      }
    })
    return
  }

  const next = [...localBlocks.value]
  next.splice(index, 1, ...pieces)
  localBlocks.value = next
  editingIndex.value = index + pieces.length - 1
  draft.value = pieces[pieces.length - 1] ?? ""
  emitValue(next)
  focusTextarea(draft.value.length)
}

/**
 * 上下左右跨块移动：把各块当成一篇连续文档，光标到边界时切到相邻块。
 * ↑ 首行 → 上一块末尾；↓ 末行 → 下一块开头；← 行首 / → 行尾 同理。
 * 块内换行、带修饰键、有选区时一律交给浏览器原生行为。
 */
function navigateAcrossBlocks(event: KeyboardEvent): boolean {
  if (event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) {
    return false
  }
  const element = currentTextarea()
  if (!element || editingIndex.value < 0) {
    return false
  }
  if (element.selectionStart !== element.selectionEnd) {
    return false
  }
  const lineIndex = lineIndexOf(element)
  const caret = element.selectionStart
  const value = element.value
  const lastLine = draftLines.value.length - 1

  if (event.key === "ArrowUp" && !value.slice(0, caret).includes("\n")) {
    if (lineIndex > 0) {
      event.preventDefault()
      focusLine(lineIndex - 1, "end")
      return true
    }
    if (editingIndex.value > 0) {
      event.preventDefault()
      startEdit(editingIndex.value - 1, "end")
      return true
    }
    return false
  }
  if (event.key === "ArrowDown" && !value.slice(caret).includes("\n")) {
    if (lineIndex < lastLine) {
      event.preventDefault()
      focusLine(lineIndex + 1, "start")
      return true
    }
    if (editingIndex.value < localBlocks.value.length - 1) {
      event.preventDefault()
      startEdit(editingIndex.value + 1, "start")
      return true
    }
    return false
  }
  if (event.key === "ArrowLeft" && caret === 0) {
    if (lineIndex > 0) {
      event.preventDefault()
      focusLine(lineIndex - 1, "end")
      return true
    }
    if (editingIndex.value > 0) {
      event.preventDefault()
      startEdit(editingIndex.value - 1, "end")
      return true
    }
    return false
  }
  if (event.key === "ArrowRight" && caret === value.length) {
    if (lineIndex < lastLine) {
      event.preventDefault()
      focusLine(lineIndex + 1, "start")
      return true
    }
    if (editingIndex.value < localBlocks.value.length - 1) {
      event.preventDefault()
      startEdit(editingIndex.value + 1, "start")
      return true
    }
    return false
  }
  return false
}

/** 光标落到同一块内的某一行。 */
function focusLine(index: number, caret: number | "start" | "end" = "end") {
  activeLine.value = index
  void nextTick(() => {
    const node = lineNode(index)
    if (!node?.isConnected) {
      return
    }
    autoSizeTextarea(node)
    node.focus()
    const offset = caret === "start" ? 0 : caret === "end" ? node.value.length : Math.min(caret, node.value.length)
    node.setSelectionRange(offset, offset)
  })
}

/** Tab / Shift+Tab：当前行按 4 个空格增减缩进，代码块内插入空格，其余情况吞掉按键避免焦点跳走。 */
function adjustIndentation(event: KeyboardEvent) {
  const element = currentTextarea()
  if (!element) {
    return
  }
  const lineIndex = lineIndexOf(element)
  const line = draftLines.value[lineIndex]
  if (!line) {
    return
  }
  const caret = element.selectionStart ?? 0

  if (editingCodeBlock.value) {
    if (event.shiftKey) {
      return
    }
    draft.value = `${element.value.slice(0, caret)}    ${element.value.slice(caret)}`
    focusTextarea(toAbsoluteOffset(draft.value, lineIndex, caret + 4))
    return
  }

  // 只有列表/引用这类有标记的行才谈缩进；普通段落 Tab 不改内容
  if (!["list", "ordered", "task", "quote"].includes(line.kind)) {
    return
  }

  const delta = event.shiftKey ? -4 : 4
  const nextIndent = Math.max(0, line.indent + delta)
  if (nextIndent === line.indent) {
    return
  }
  const raws = draft.value.split("\n")
  raws[lineIndex] = `${" ".repeat(nextIndent)}${line.text}`
  draft.value = raws.join("\n")
  const nextCaret = Math.max(0, Math.min(caret + (nextIndent - line.indent), line.text.length))
  focusTextarea(toAbsoluteOffset(draft.value, lineIndex, nextCaret))
}

function handleKeydown(event: KeyboardEvent) {
  if (isImePending(event)) {
    return
  }

  if (navigateAcrossBlocks(event)) {
    return
  }

  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault()
    finish()
    return
  }

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "e") {
    event.preventDefault()
    enterSourceMode()
    return
  }

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
    // 第一次 Ctrl+A 仍是块内全选；短时间内再按一次则升级为整卡全选
    const now = Date.now()
    if (now - lastSelectAllAt < 900) {
      event.preventDefault()
      lastSelectAllAt = 0
      enterSourceMode({ selectAll: true })
      return
    }
    lastSelectAllAt = now
    return
  }

  if (event.key === "Escape") {
    event.preventDefault()
    cancelEdit()
    return
  }

  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault()
    insertBlockAfterCurrent()
    return
  }

  if (event.key === "Tab") {
    event.preventDefault()
    adjustIndentation(event)
    return
  }

  const element = currentTextarea()
  const lineIndex = element ? lineIndexOf(element) : -1
  const line = lineIndex >= 0 ? draftLines.value[lineIndex] : undefined

  if (event.key === "Backspace" && element && line && element.selectionStart === 0 && element.selectionEnd === 0) {
    event.preventDefault()
    // 行首退格：先回退缩进，行内已无缩进再与上一行合并，块首则并到上一块
    if (line.indent > 0) {
      const raws = draft.value.split("\n")
      raws[lineIndex] = line.text
      draft.value = raws.join("\n")
      focusTextarea(toAbsoluteOffset(draft.value, lineIndex, 0))
      return
    }
    if (lineIndex > 0) {
      mergeLineWithPrevious(lineIndex)
      return
    }
    if (editingIndex.value > 0) {
      mergeAdjacentBlock("previous")
    }
    return
  }

  if (event.key === "Delete" && element && line && element.selectionStart === element.value.length && element.selectionEnd === element.value.length) {
    event.preventDefault()
    if (lineIndex < draftLines.value.length - 1) {
      mergeLineWithNext(lineIndex)
      return
    }
    mergeAdjacentBlock("next")
  }
}

/** 行首退格：把当前行并到上一行行尾。 */
function mergeLineWithPrevious(lineIndex: number) {
  const raws = draft.value.split("\n")
  const previous = raws[lineIndex - 1] ?? ""
  const current = (raws[lineIndex] ?? "").replace(/^[ \t]+/u, "")
  raws.splice(lineIndex - 1, 2, `${previous}${current}`)
  draft.value = raws.join("\n")
  focusTextarea(toAbsoluteOffset(draft.value, lineIndex - 1, previous.length))
}

/** 行尾 Delete：把下一行并到当前行行尾。 */
function mergeLineWithNext(lineIndex: number) {
  const raws = draft.value.split("\n")
  const current = raws[lineIndex] ?? ""
  const next = (raws[lineIndex + 1] ?? "").replace(/^[ \t]+/u, "")
  raws.splice(lineIndex, 2, `${current}${next}`)
  draft.value = raws.join("\n")
  focusTextarea(toAbsoluteOffset(draft.value, lineIndex, current.length))
}

/** 把相邻两块拼回一块：逐块渲染下，跨越块边界的删除只能靠模型层合并来模拟。 */
function mergeAdjacentBlock(direction: "previous" | "next") {
  const index = editingIndex.value
  if (index < 0) {
    return
  }
  const blocks = [...localBlocks.value]
  if (direction === "previous") {
    if (index === 0) {
      return
    }
    const head = (blocks[index - 1] ?? "").replace(/\s+$/u, "")
    const merged = `${head}${draft.value}`
    blocks.splice(index - 1, 2, merged)
    localBlocks.value = blocks
    editingIndex.value = index - 1
    draft.value = merged
    lastEditingIndex = editingIndex.value
    emitValue(blocks)
    focusTextarea(head.length)
    return
  }
  if (index >= blocks.length - 1) {
    return
  }
  const head = draft.value.replace(/\s+$/u, "")
  const tail = (blocks[index + 1] ?? "").replace(/^\s+/u, "")
  const merged = `${head}${tail}`
  blocks.splice(index, 2, merged)
  localBlocks.value = blocks
  draft.value = merged
  emitValue(blocks)
  focusTextarea(head.length)
}

function handleTextareaBlur(index: number, event?: FocusEvent) {
  // 切块时旧 textarea 被移除会补发一次 blur，此时 editingIndex 已指向新块，需忽略
  if (index !== editingIndex.value) {
    return
  }
  // 块内切到另一行时旧控件会被换掉并补发 blur，此时活动行已经指向新行，直接忽略
  const blurLine = (event?.target as HTMLElement | null)?.closest<HTMLElement>("[data-line-index]")
  if (blurLine && Number(blurLine.dataset.lineIndex) !== activeLine.value) {
    return
  }
  // 同一块内换行也会触发 blur，焦点仍留在编辑器里时不提交
  const next = event?.relatedTarget
  if (next instanceof HTMLElement && rootRef.value?.contains(next)) {
    return
  }
  const switchingBlock = pendingInnerPointer
  const nextIndex = pendingBlockIndex
  pendingInnerPointer = false
  pendingBlockIndex = -1
  commitBlock()
  if (!switchingBlock) {
    clearSession()
    lastFinishAt = Date.now()
    emit("finish")
    return
  }
  // blur 里直接切到 pointerdown 记下的目标块：此时重渲染已完成，不依赖 click 事件
  if (nextIndex >= 0 && nextIndex !== editingIndex.value) {
    startEdit(nextIndex)
  }
}

/** 从事件目标向上找到被点中的块索引，找不到返回 -1。 */
function findBlockIndex(target: Node | null): number {
  if (!(target instanceof HTMLElement)) {
    return -1
  }
  const block = target.closest<HTMLElement>("[data-block-index]")
  if (!block) {
    return -1
  }
  const index = Number(block.dataset.blockIndex)
  return Number.isInteger(index) && index >= 0 ? index : -1
}

function handleRootPointerDown(event: PointerEvent) {
  const target = event.target as Node | null
  if (target && (currentTextarea()?.contains(target) || sourceRef.value?.contains(target))) {
    return
  }
  event.stopPropagation()
  if (mode.value !== "blocks") {
    // 源码模式下点卡片空白：保持源码模式继续编辑，避免 textarea 失焦把整个编辑器关掉
    event.preventDefault()
    pendingInnerPointer = true
    void nextTick(() => sourceRef.value?.focus())
    return
  }
  const index = findBlockIndex(target)
  // Shift + 点另一块：跨块选择在逐块模式下做不到，直接切到整卡源码并选中跨块区间
  if (event.shiftKey && index >= 0 && editingIndex.value >= 0 && index !== editingIndex.value) {
    const element = currentTextarea()
    const caret = element ? element.selectionStart : draft.value.length
    const fromIndex = editingIndex.value
    event.stopPropagation()
    pendingInnerPointer = false
    enterSourceMode({ range: { fromIndex, caret, toIndex: index } })
    return
  }
  // 真实鼠标点块时，mousedown 的默认聚焦会让 textarea 失焦并触发重渲染，
  // 随后的 click 目标可能已被替换；这里只记下目标块，在 blur 里完成切换。
  pendingBlockIndex = index
  pendingInnerPointer = index >= 0
  // 点内边距或块与块之间的空隙时 pendingBlockIndex 为 -1，blur 时交回父级退出
}

function focus() {
  if (localBlocks.value.length === 0) {
    startEdit(0)
    return
  }
  startEdit(0)
}

function selectAll() {
  if (localBlocks.value.length === 0) {
    startEdit(0)
    void nextTick(() => {
      currentTextarea()?.select()
    })
    return
  }
  enterSourceMode({ selectAll: true })
}

function getMarkdown(): string {
  return mode.value === "source" ? sourceDraft.value : joinMarkdownBlocks(localBlocks.value)
}

function finish() {
  if (mode.value === "source") {
    commitSource()
  }
  else {
    commitBlock()
  }
  clearSession()
  lastFinishAt = Date.now()
  emit("finish")
}

defineExpose({ focus, selectAll, getMarkdown, finish, enterSourceMode, switchToBlocks })
</script>

<template>
  <div
    ref="rootRef"
    class="canvas-markdown-editor"
    data-testid="canvas-markdown-editor"
    @pointerdown="handleRootPointerDown"
    @click="handleRootClick"
  >
    <textarea
      v-if="mode === 'source'"
      ref="sourceRef"
      v-model="sourceDraft"
      class="canvas-markdown-editor__source"
      spellcheck="false"
      @blur="handleSourceBlur"
      @compositionstart="handleCompositionStart"
      @compositionend="handleCompositionEnd"
      @input="autoSizeSource(($event.target as HTMLTextAreaElement))"
      @keydown="handleSourceKeydown"
    />

    <template v-else-if="localBlocks.length === 0">
      <button
        class="canvas-markdown-editor__empty"
        type="button"
        tabindex="-1"
        @click="startEdit(0)"
      >
        {{ placeholder || "点击输入" }}
      </button>
      <div v-if="editingIndex === 0" class="canvas-markdown-editor__lines" @pointerdown="handleLinesPointerDown">
        <div
          v-for="(line, lineIndex) in draftLines"
          :key="lineIndex"
          class="canvas-markdown-editor__line"
          :class="`canvas-markdown-editor__line--${line.kind}`"
          :style="lineStyle(line)"
          :data-line-index="lineIndex"
        >
          <textarea
            v-if="lineIndex === activeLine"
            :ref="(element) => setLineRef(element, lineIndex)"
            :value="line.text"
            class="canvas-markdown-editor__textarea"
            :class="lineClass(line)"
            rows="1"
            spellcheck="false"
            :placeholder="lineIndex === 0 ? (placeholder || '输入内容') : ''"
            @focus="activeLine = lineIndex"
            @blur="handleTextareaBlur(0, $event)"
            @compositionstart="handleCompositionStart"
            @compositionend="handleCompositionEnd"
            @paste="handlePaste"
            @input="onLineInput($event, lineIndex)"
            @keydown="handleKeydown"
          />
          <div
            v-else
            class="canvas-markdown-editor__line-render markdown-preview"
            v-html="renderLineHtml(line)"
          />
        </div>
      </div>
    </template>

    <template v-else>
      <div
        v-for="(block, index) in localBlocks"
        :key="index"
        class="canvas-markdown-editor__block"
        :class="[blockSpacingClass(index), { 'canvas-markdown-editor__block--editing': editingIndex === index }]"
        data-testid="canvas-markdown-block"
        :data-block-index="index"
        @click="handleBlockClick(index, $event)"
      >
        <div
          v-if="editingIndex === index"
          class="canvas-markdown-editor__lines"
          :class="{ 'canvas-markdown-editor__lines--code': editingCodeBlock }"
          @pointerdown="handleLinesPointerDown"
        >
          <div
            v-for="(line, lineIndex) in draftLines"
            :key="lineIndex"
            class="canvas-markdown-editor__line"
            :class="`canvas-markdown-editor__line--${line.kind}`"
            :style="lineStyle(line)"
            :data-line-index="lineIndex"
          >
            <textarea
              v-if="editingCodeBlock || lineIndex === activeLine"
              :ref="(element) => setLineRef(element, lineIndex)"
              :value="line.text"
              class="canvas-markdown-editor__textarea"
              :class="lineClass(line)"
              rows="1"
              spellcheck="false"
              @focus="activeLine = lineIndex"
              @blur="handleTextareaBlur(index, $event)"
              @compositionstart="handleCompositionStart"
              @compositionend="handleCompositionEnd"
              @paste="handlePaste"
              @input="onLineInput($event, lineIndex)"
              @keydown="handleKeydown"
            />
            <div
              v-else
              class="canvas-markdown-editor__line-render markdown-preview"
              v-html="renderLineHtml(line)"
            />
          </div>
        </div>
        <div
          v-else
          class="canvas-markdown-editor__rendered markdown-preview"
          v-html="blockHtml(block)"
        />
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">

.canvas-markdown-editor {
  position: relative;
  height: 100%;
  /* 底部留出模式按钮和快捷键提示的位置，正文不会压到按钮下面 */
  padding-bottom: 24px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  color: var(--canvas-text);
  /* 渲染态一行是 22px，1.6em 会多出 0.4px，块一多就累计成可见偏移 */
  line-height: 22px;
}

/* 卡内边距由外层卡片负责，这里不额外留白，保证编辑态与展示态文字对齐 */
.canvas-markdown-editor__block {
  border-radius: 3px;
  cursor: text;
  padding: 0;
  margin: 0;
}

/* 与展示态 .markdown-preview 里 p/p 的 10px 间距保持一致 */
.canvas-markdown-editor__block + .canvas-markdown-editor__block {
  margin-top: 10px;
}

/* 标题下面渲染态只有 8px 间距 */
.canvas-markdown-editor__block + .canvas-markdown-editor__block--after-heading {
  margin-top: 8px;
}

/* 渲染态会把相邻的同类列表项并成一个列表，编辑态也就不留缝 */
.canvas-markdown-editor__block + .canvas-markdown-editor__block--tight {
  margin-top: 0;
}

/* 悬停只做很轻的提示，避免整段变色 */
.canvas-markdown-editor__block:hover {
  background: color-mix(in srgb, var(--b3-theme-surface-lighter) 45%, transparent);
}

.canvas-markdown-editor__block--editing:hover,
.canvas-markdown-editor__block--editing {
  background: transparent;
}

.canvas-markdown-editor__rendered {
  min-height: 22px;
  white-space: normal;
}

/* 编辑态与渲染态排版对齐：字号、行高、缩进取渲染规则里的值。
   块内的渲染元素是 .markdown-preview 的首/末子元素，内外边距被清零，这里同样不留白。 */
.canvas-markdown-editor .canvas-markdown-editor__textarea--h1,
.canvas-markdown-editor .canvas-markdown-editor__textarea--h2,
.canvas-markdown-editor .canvas-markdown-editor__textarea--h3,
.canvas-markdown-editor .canvas-markdown-editor__textarea--h4,
.canvas-markdown-editor .canvas-markdown-editor__textarea--h5,
.canvas-markdown-editor .canvas-markdown-editor__textarea--h6 {
  min-height: 0 !important;
}

.canvas-markdown-editor .canvas-markdown-editor__textarea--h1 {
  font-size: 1.55em !important;
  font-weight: 700;
  line-height: 1.3;
}

.canvas-markdown-editor .canvas-markdown-editor__textarea--h2 {
  font-size: 1.35em !important;
  font-weight: 600;
  line-height: 1.3;
}

.canvas-markdown-editor .canvas-markdown-editor__textarea--h3 {
  font-size: 1.18em !important;
  font-weight: 600;
  line-height: 1.35;
}

.canvas-markdown-editor .canvas-markdown-editor__textarea--h4 {
  font-size: 1.06em !important;
  font-weight: 600;
  line-height: 1.4;
}

.canvas-markdown-editor .canvas-markdown-editor__textarea--h5 {
  font-size: 0.98em !important;
  font-weight: 600;
  line-height: 1.4;
}

.canvas-markdown-editor .canvas-markdown-editor__textarea--h6 {
  font-size: 0.9em !important;
  font-weight: 600;
  line-height: 1.4;
  color: var(--canvas-text-muted, var(--canvas-text));
}

.canvas-markdown-editor .canvas-markdown-editor__textarea--quote {
  border-left: 3px solid var(--canvas-border-strong);
  border-radius: 0 3px 3px 0;
  padding-left: 10px;
  color: var(--canvas-text-muted);
}

/* 渲染态每个 li 之间还有 4px 间距，编辑态把这段间距折进行高，块高才一致 */
/* 逐行渲染后 text-indent 就只作用在这一行上，悬挂缩进才真正等于渲染态：
   标记落在项目符号位置（22px），正文回到 36px 文字列，和渲染态的 li 左边界一致 */
.canvas-markdown-editor .canvas-markdown-editor__textarea--list,
.canvas-markdown-editor .canvas-markdown-editor__textarea--ordered,
.canvas-markdown-editor .canvas-markdown-editor__textarea--task {
  padding-left: 36px;
  text-indent: -1em;
  line-height: 22px;
}

/* 勾选项的标记是 `- [ ] `，比普通项目符号宽约 16px，补足宽度后正文才落在 36px */
.canvas-markdown-editor .canvas-markdown-editor__textarea--task {
  padding-left: 54px;
  text-indent: -2.2em;
}

.canvas-markdown-editor__lines {
  display: flex;
  flex-direction: column;
}

.canvas-markdown-editor__lines--code {
  padding: 10px;
  border-radius: 10px;
  background: var(--canvas-code-bg);
}

.canvas-markdown-editor__line {
  display: block;
}

/* 非当前行走预览渲染：块级元素的外边距会撑乱行距，这里统一清零，位置交给行容器 */
/* v-html 内容不带 scoped 标记，必须用 :deep 才能压住渲染器自带的外边距 */
.canvas-markdown-editor__line-render :deep(> *) {
  margin-top: 0;
  margin-bottom: 0;
}

.canvas-markdown-editor__line-render :deep(> * > li) {
  margin-top: 0;
  margin-bottom: 0;
}

.canvas-markdown-editor__line-render :deep(> ul),
.canvas-markdown-editor__line-render :deep(> ol) {
  padding-left: 22px;
}

/* 渲染态 li 自带 4px 下间距，行容器补上同样的间距，逐项位置才对得上 */
.canvas-markdown-editor__line--list,
.canvas-markdown-editor__line--ordered,
.canvas-markdown-editor__line--task {
  margin-bottom: 4px;
}

/* 思源主题对全局 textarea 设了带 !important 的字体，这里必须更高权重才能生效 */
/* 渲染态的代码块有 pre 内边距和独立底色，编辑态照抄，避免切换时整块高度变化 */
.canvas-markdown-editor .canvas-markdown-editor__textarea--code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace !important;
  font-size: 12px !important;
  line-height: 22.4px;
  tab-size: 2;
  background: transparent;
}

.canvas-markdown-editor__textarea {
  display: block;
  width: 100%;
  min-height: 22px;
  margin: 0;
  border: 0;
  outline: 0;
  padding: 0;
  resize: none;
  overflow: hidden;
  background: color-mix(in srgb, var(--b3-theme-primary) 6%, transparent);
  border-radius: 3px;
  color: var(--canvas-text);
  font: inherit;
  line-height: 22px;
  white-space: pre-wrap;
  box-sizing: border-box;
}

.canvas-markdown-editor__source {
  display: block;
  width: 100%;
  min-height: 100%;
  flex: 1;
  margin: 0;
  border: 0;
  outline: 0;
  padding: 0;
  resize: none;
  overflow: hidden;
  background: transparent;
  color: var(--canvas-text);
  font: inherit;
  line-height: 1.6;
  white-space: pre-wrap;
  box-sizing: border-box;
}

/* 编辑态右上角的小切换按钮，平时不出现 */
/* 整卡/分区切换放在卡片右下角 */
.canvas-markdown-editor__empty {
  width: 100%;
  min-height: 2.4em;
  border: 1px dashed var(--b3-border-color);
  border-radius: 4px;
  background: transparent;
  color: var(--b3-theme-on-surface-variant, var(--canvas-text));
  font: inherit;
  text-align: left;
  padding: 4px 6px;
  cursor: text;
}
</style>
