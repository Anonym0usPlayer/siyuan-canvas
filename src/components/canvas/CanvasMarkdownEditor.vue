<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue"

import { joinMarkdownBlocks, resolveBlockEnterAction, splitMarkdownBlocks } from "@/canvas/markdown-blocks"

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
const textareaRef = ref<HTMLTextAreaElement>()
const rootRef = ref<HTMLElement>()
// 点到组件内另一块时会先触发 textarea 失焦再触发 click，用它区分"切块"和"离开编辑器"
let pendingInnerPointer = false
let pendingBlockIndex = -1
// 本次编辑会话开始时的块快照：Esc 放弃时整体还原（包括中途拆/合并过的块）
let sessionSnapshot: string[] | null = null
let lastFinishAt = 0
// 从整卡切回分块时回到原来那块，而不是让用户重新点一次
let lastEditingIndex = 0
const HINT_STORAGE_KEY = "siyuan-canvas-block-editor-hint-seen"
const hintDismissed = ref(false)
try {
  hintDismissed.value = localStorage.getItem(HINT_STORAGE_KEY) === "1"
}
catch {
  // localStorage 不可用时每次会话都显示提示
}
const hintText = computed(() => {
  const lang = typeof document === "undefined" ? "" : document.documentElement.lang
  return lang.startsWith("en")
    ? "Enter: new paragraph · Shift+Enter: line break · Ctrl/Cmd+E: whole card"
    : "Enter 分段 · Shift+Enter 换行 · Ctrl/Cmd+E 整卡编辑"
})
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
// 编辑态沿用渲染态的排版：标题/列表/引用的字号、行高、缩进都按渲染结果给，
// 否则同一个块在「源码文本框」和「渲染结果」之间高度不同，切块就会上下跳。
const editingBlockClass = computed(() => {
  const source = draft.value
  const heading = /^(#{1,6})\s/u.exec(source)
  if (heading) {
    return [`canvas-markdown-editor__textarea--h${heading[1].length}`]
  }
  if (/^\s*>\s?/u.test(source)) {
    return ["canvas-markdown-editor__textarea--quote"]
  }
  if (/^\s*\d+[.)]\s+/u.test(source)) {
    return ["canvas-markdown-editor__textarea--ordered"]
  }
  if (/^\s*[-*+]\s+/u.test(source)) {
    return ["canvas-markdown-editor__textarea--list"]
  }
  return []
})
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

function setTextareaRef(element: unknown) {
  if (!(element instanceof HTMLTextAreaElement)) {
    // 切块时旧 textarea 卸载会把 ref 置空，紧随其后才挂上新节点；
    // 这里忽略空值，由 currentTextarea 判断节点是否仍在文档里。
    return
  }
  textareaRef.value = element
}

/** 取当前仍挂在文档里的 textarea；ref 可能指向已被卸载的旧节点。 */
function currentTextarea(): HTMLTextAreaElement | undefined {
  const node = textareaRef.value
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

function focusTextarea(caret?: number | "start" | "end", index = editingIndex.value) {
  void nextTick(() => {
    const element = currentTextarea()
    if (!element) {
      return
    }
    autoSizeTextarea(element)
    autoSizeTextarea(element)
    element.focus()
    const position = caret === "start" ? 0 : caret === "end" || caret === undefined ? element.value.length : caret
    element.setSelectionRange(position, position)

    // 切块时同一次渲染可能重建 textarea，nextTick 拿到的可能是旧节点；
    // 下一帧确认焦点，仍停留在目标块时才补聚焦，避免抢走用户点击的焦点。
    requestAnimationFrame(() => {
      if (editingIndex.value !== index) {
        return
      }
      const current = currentTextarea()
      if (!current || document.activeElement === current) {
        return
      }
      current.focus()
      const offset = caret === "start" ? 0 : caret === "end" || caret === undefined ? current.value.length : caret
      current.setSelectionRange(offset, offset)
    })
  })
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

function exitSourceMode() {
  commitSource()
  switchingMode = true
  mode.value = "blocks"
  void nextTick(() => {
    switchingMode = false
  })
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
    exitSourceMode()
  }
}

/** 在块内插入一个换行（代码围栏内、Shift+Enter 之外的 Enter 场景）。 */
function insertPlainNewline(start: number, end: number) {
  draft.value = draft.value.slice(0, start) + "\n" + draft.value.slice(end)
  const caret = start + 1
  void nextTick(() => {
    const target = currentTextarea()
    if (!target) {
      return
    }
    autoSizeTextarea(target)
    target.setSelectionRange(caret, caret)
  })
}

/** 把编辑区光标放到指定位置，并重新计算高度。 */
function restoreCaret(caret: number) {
  void nextTick(() => {
    const target = currentTextarea()
    if (!target) {
      return
    }
    autoSizeTextarea(target)
    target.setSelectionRange(caret, caret)
  })
}

function insertBlockAfterCurrent() {
  const index = editingIndex.value
  if (index < 0) {
    return
  }

  const element = currentTextarea()
  const start = element ? element.selectionStart : draft.value.length
  const end = element ? element.selectionEnd : draft.value.length
  const action = resolveBlockEnterAction(draft.value, start)

  // 代码围栏里按 Enter 只换行，否则会把代码块拆成两个块
  if (action.kind === "newline") {
    insertPlainNewline(start, end)
    return
  }

  // 空列表项/空引用行按 Enter：清掉标记退出结构
  if (action.kind === "exit-marker") {
    if (action.remaining.trim() === "") {
      const next = [...localBlocks.value]
      next.splice(index, 1)
      localBlocks.value = next
      editingIndex.value = -1
      draft.value = ""
      emitValue(next)
      return
    }
    draft.value = action.remaining
    restoreCaret(action.remaining.length)
    return
  }

  const rawHead = draft.value.slice(0, start)
  const head = rawHead.replace(/\s+$/u, "")
  // 有选区时拆块要丢掉选中内容，否则被选文字会同时留在前后两块里
  const tail = draft.value.slice(end).replace(/^\s+/u, "")
  // 已经是一个空块时不再继续拆，避免连续回车堆出多个空行
  if (head === "" && tail === "" && action.kind !== "continuation") {
    return
  }

  const nextBlock = action.kind === "continuation" && tail === "" ? action.prefix : tail
  const next = [...localBlocks.value]
  next[index] = head
  next.splice(index + 1, 0, nextBlock)

  localBlocks.value = next
  editingIndex.value = index + 1
  draft.value = nextBlock
  emitValue(next)
  // 续写列表时把光标放到新标记之后，其余情况落在拆分位置
  focusTextarea(action.kind === "continuation" && tail === "" ? nextBlock.length : 0)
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

/** 点击卡片下方空白：在末尾续写一个新块（刚用点空隙退出编辑的同一手势不触发）。 */
function handleRootClick(event: MouseEvent) {
  if (mode.value !== "blocks" || editingIndex.value >= 0) {
    return
  }
  if (Date.now() - lastFinishAt < 300) {
    return
  }
  const target = event.target as HTMLElement | null
  if (!target || target.closest("[data-block-index]") || target.closest(".canvas-markdown-editor__mode") || target.closest(".canvas-markdown-editor__hint")) {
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

function dismissHint() {
  hintDismissed.value = true
  try {
    localStorage.setItem(HINT_STORAGE_KEY, "1")
  }
  catch {
    // ignore
  }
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
  const element = currentTextarea()
  const start = element ? element.selectionStart : draft.value.length
  const end = element ? element.selectionEnd : draft.value.length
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
  const caret = element.selectionStart
  const value = element.value

  let target = -1
  let nextCaret: "start" | "end" = "start"
  if (event.key === "ArrowUp" && !value.slice(0, caret).includes("\n")) {
    target = editingIndex.value - 1
    nextCaret = "end"
  } else if (event.key === "ArrowDown" && !value.slice(caret).includes("\n")) {
    target = editingIndex.value + 1
    nextCaret = "start"
  } else if (event.key === "ArrowLeft" && caret === 0) {
    target = editingIndex.value - 1
    nextCaret = "end"
  } else if (event.key === "ArrowRight" && caret === value.length) {
    target = editingIndex.value + 1
    nextCaret = "start"
  }

  if (target < 0 || target >= localBlocks.value.length) {
    return false
  }
  event.preventDefault()
  startEdit(target, nextCaret)
  return true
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

  if (event.key === "Backspace" && editingIndex.value > 0) {
    const element = event.target as HTMLTextAreaElement
    // 只在光标紧贴块首时合并；块内有选区或光标在中间都交给浏览器原生删除
    if (element.selectionStart === 0 && element.selectionEnd === 0) {
      event.preventDefault()
      mergeAdjacentBlock("previous")
      return
    }
  }

  if (event.key === "Delete" && editingIndex.value >= 0) {
    const element = event.target as HTMLTextAreaElement
    if (element.selectionStart === draft.value.length && element.selectionEnd === draft.value.length) {
      event.preventDefault()
      mergeAdjacentBlock("next")
    }
  }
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

function handleTextareaBlur(index: number) {
  // 切块时旧 textarea 被移除会补发一次 blur，此时 editingIndex 已指向新块，需忽略
  if (index !== editingIndex.value) {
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

defineExpose({ focus, selectAll, getMarkdown, finish, enterSourceMode, exitSourceMode, switchToBlocks })
</script>

<template>
  <div
    ref="rootRef"
    class="canvas-markdown-editor"
    data-testid="canvas-markdown-editor"
    @pointerdown="handleRootPointerDown"
    @click="handleRootClick"
  >
    <button
      v-if="mode === 'blocks' && editingIndex >= 0"
      class="canvas-markdown-editor__mode"
      type="button"
      tabindex="-1"
      title="整卡编辑（Ctrl/Cmd+E）"
      @pointerdown.stop.prevent="enterSourceMode()"
      @click.stop="enterSourceMode()"
    >
      整卡编辑
    </button>
    <button
      v-else-if="mode === 'source'"
      class="canvas-markdown-editor__mode"
      type="button"
      tabindex="-1"
      title="回到分块编辑（Ctrl/Cmd+E）"
      @pointerdown.stop.prevent="switchToBlocks()"
      @click.stop="switchToBlocks()"
    >
      分块编辑
    </button>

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
      <textarea
        v-if="editingIndex === 0"
        :ref="setTextareaRef"
        v-model="draft"
        class="canvas-markdown-editor__textarea"
        :class="[editingBlockClass, { 'canvas-markdown-editor__textarea--code': editingCodeBlock }]"
        rows="1"
        spellcheck="false"
        :placeholder="placeholder || '输入内容'"
        @blur="handleTextareaBlur(0)"
        @compositionstart="handleCompositionStart"
        @compositionend="handleCompositionEnd"
        @paste="handlePaste"
        @input="autoSizeTextarea(($event.target as HTMLTextAreaElement))"
        @keydown="handleKeydown"
      />
    </template>

    <template v-else>
      <div
        v-for="(block, index) in localBlocks"
        :key="index"
        class="canvas-markdown-editor__block"
        :class="{ 'canvas-markdown-editor__block--editing': editingIndex === index }"
        data-testid="canvas-markdown-block"
        :data-block-index="index"
        @click="handleBlockClick(index, $event)"
      >
        <textarea
          v-if="editingIndex === index"
          :ref="setTextareaRef"
          v-model="draft"
          class="canvas-markdown-editor__textarea"
          :class="[editingBlockClass, { 'canvas-markdown-editor__textarea--code': editingCodeBlock }]"
          rows="1"
          spellcheck="false"
          @blur="handleTextareaBlur(index)"
          @compositionstart="handleCompositionStart"
          @compositionend="handleCompositionEnd"
          @paste="handlePaste"
          @input="autoSizeTextarea(($event.target as HTMLTextAreaElement))"
          @keydown="handleKeydown"
        />
        <div
          v-else
          class="canvas-markdown-editor__rendered markdown-preview"
          v-html="blockHtml(block)"
        />
      </div>
    </template>
    <div
      v-if="mode === 'blocks' && editingIndex >= 0 && !hintDismissed"
      class="canvas-markdown-editor__hint"
      data-testid="canvas-markdown-editor-hint"
    >
      <span class="canvas-markdown-editor__hint-text">{{ hintText }}</span>
      <button
        class="canvas-markdown-editor__hint-close"
        type="button"
        tabindex="-1"
        aria-label="关闭提示"
        @pointerdown.stop
        @click.stop="dismissHint"
      >
        ×
      </button>
    </div>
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
  line-height: 1.6;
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

/* 悬停只做很轻的提示，避免整段变色 */
.canvas-markdown-editor__block:hover {
  background: color-mix(in srgb, var(--b3-theme-surface-lighter) 45%, transparent);
}

.canvas-markdown-editor__block--editing:hover,
.canvas-markdown-editor__block--editing {
  background: transparent;
}

.canvas-markdown-editor__rendered {
  min-height: 1.6em;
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
.canvas-markdown-editor .canvas-markdown-editor__textarea--list,
.canvas-markdown-editor .canvas-markdown-editor__textarea--ordered {
  padding-left: 22px;
  line-height: 1.886;
}

/* 思源主题对全局 textarea 设了带 !important 的字体，这里必须更高权重才能生效 */
/* 渲染态的代码块有 pre 内边距和独立底色，编辑态照抄，避免切换时整块高度变化 */
.canvas-markdown-editor .canvas-markdown-editor__textarea--code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace !important;
  font-size: 12px !important;
  line-height: 22.4px;
  tab-size: 2;
  padding: 10px;
  border-radius: 10px;
  background: var(--canvas-code-bg);
}

/* 提示条绝对定位在卡片右下角，不参与正文排版，切块时不会把卡片顶高 */
/* 快捷键提示放在卡片左下角，给右下角的模式按钮让位 */
.canvas-markdown-editor__hint {
  position: absolute;
  left: 0;
  bottom: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 4px;
  max-width: calc(100% - 76px);
  padding: 1px 2px 1px 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--b3-theme-background, #ffffff) 82%, transparent);
  font-size: 11px;
  line-height: 1.5;
  color: var(--b3-theme-on-surface-light, color-mix(in srgb, var(--canvas-text) 55%, transparent));
  user-select: none;
  pointer-events: none;
}

.canvas-markdown-editor__hint-close {
  pointer-events: auto;
}

.canvas-markdown-editor__hint-text {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.canvas-markdown-editor__hint-close {
  border: 0;
  background: transparent;
  padding: 0 2px;
  font-size: 13px;
  line-height: 1;
  color: inherit;
  cursor: pointer;
  opacity: 0.7;
}

.canvas-markdown-editor__hint-close:hover {
  opacity: 1;
}

.canvas-markdown-editor__textarea {
  display: block;
  width: 100%;
  min-height: 1.6em;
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
  line-height: 1.6;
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
.canvas-markdown-editor__mode {
  position: absolute;
  right: 0;
  bottom: 0;
  z-index: 3;
  padding: 1px 6px;
  border: 1px solid var(--b3-border-color);
  border-radius: 4px;
  background: var(--b3-theme-background);
  color: var(--b3-theme-on-surface-variant, var(--canvas-text));
  font-size: 11px;
  line-height: 1.6;
  cursor: pointer;
  opacity: 0.75;
}

.canvas-markdown-editor__mode:hover {
  opacity: 1;
  color: var(--b3-theme-primary);
}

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
