<script setup lang="ts">
import { nextTick, ref, watch } from "vue"

import { joinMarkdownBlocks, splitMarkdownBlocks } from "@/canvas/markdown-blocks"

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
// 整卡/分块互相切换时是程序性失焦，不应提交并退出编辑
let switchingMode = false
// 连续两次 Ctrl+A 才升级为整卡全选，避免影响块内普通全选
let lastSelectAllAt = 0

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

let latestTextarea: HTMLTextAreaElement | undefined

function setTextareaRef(element: unknown) {
  if (element instanceof HTMLTextAreaElement) {
    latestTextarea = element
    textareaRef.value = element
  }
  // 忽略 null：切块时旧 textarea 卸载会把 ref 置空，紧接着新节点才挂上来，
  // 这里保留最近一次真实节点，由 resolveTextarea 判断是否仍在文档里。
}

/** 取当前仍在文档中的 textarea；ref 可能指向已卸载的旧节点。 */
function resolveTextarea(): HTMLTextAreaElement | undefined {
  if (latestTextarea?.isConnected) {
    return latestTextarea
  }
  const found = rootRef.value?.querySelector("textarea.canvas-markdown-editor__textarea")
  return found instanceof HTMLTextAreaElement ? found : undefined
}

function autoSizeTextarea(element: HTMLTextAreaElement) {
  element.style.height = "auto"
  element.style.height = `${element.scrollHeight}px`
}

function autoSizeSource(element: HTMLTextAreaElement) {
  element.style.height = `${Math.max(element.scrollHeight, 120)}px`
}

function focusTextarea(caret: "start" | "end" = "end", index = editingIndex.value) {
  void nextTick(() => {
    const element = resolveTextarea()
    if (!element) {
      return
    }
    autoSizeTextarea(element)
    element.focus()
    const offset = caret === "start" ? 0 : element.value.length
    element.setSelectionRange(offset, offset)

    // 切块时同一次渲染可能重建 textarea，nextTick 里拿到的是旧节点；
    // 下一帧再确认一次焦点，仍停留在目标块时才补聚焦，避免抢走用户的点击焦点。
    requestAnimationFrame(() => {
      if (editingIndex.value !== index) {
        return
      }
      const current = resolveTextarea()
      if (!current || document.activeElement === current) {
        return
      }
      current.focus()
      const position = caret === "start" ? 0 : current.value.length
      current.setSelectionRange(position, position)
    })
  })
}

function emitValue(blocks: string[]) {
  const value = joinMarkdownBlocks(blocks)
  if (value !== props.modelValue) {
    emit("update:modelValue", value)
  }
}

function startEdit(index: number, caret: "start" | "end" = "end") {
  if (editingIndex.value === index) {
    return
  }
  if (editingIndex.value >= 0) {
    commitBlock()
  }
  editingIndex.value = index
  draft.value = localBlocks.value[index] ?? ""
  pendingInnerPointer = false
  pendingBlockIndex = -1
  focusTextarea(caret, index)
}

function commitBlock() {
  const index = editingIndex.value
  if (index < 0) {
    return
  }

  const text = draft.value.replace(/\s+$/u, "")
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
}

/** 切到整卡源码模式：所有块合并成一份 Markdown，可整体选中、整体替换。 */
function enterSourceMode(options: { selectAll?: boolean } = {}) {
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
  if (event.isComposing) {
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

function insertBlockAfterCurrent() {
  const index = editingIndex.value
  if (index < 0) {
    return
  }

  const text = draft.value.replace(/\s+$/u, "")
  const next = [...localBlocks.value]
  if (index < next.length) {
    next[index] = text
  } else {
    next.push(text)
  }
  next.splice(index + 1, 0, "")

  localBlocks.value = next
  editingIndex.value = index + 1
  draft.value = ""
  emitValue(next)
  focusTextarea()
}

/**
 * 上下左右跨块移动：像一整篇文档那样，光标到行首/行尾时切到相邻块。
 * 只有单行块首/块尾、或多行块的首行/末行才会跳，块内换行仍交给浏览器。
 * 返回 true 表示已处理。
 */
function navigateAcrossBlocks(event: KeyboardEvent): boolean {
  if (event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) {
    return false
  }
  const element = resolveTextarea()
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
  if (event.isComposing) {
    return
  }

  if (navigateAcrossBlocks(event)) {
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

  if (event.key === "Backspace" && draft.value === "" && editingIndex.value > 0) {
    event.preventDefault()
    const index = editingIndex.value
    const next = [...localBlocks.value]
    const previous = next[index - 1] ?? ""
    next.splice(index, 1)
    localBlocks.value = next
    editingIndex.value = index - 1
    draft.value = previous
    emitValue(next)
    focusTextarea()
  }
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
  if (target && (resolveTextarea()?.contains(target) || sourceRef.value?.contains(target))) {
    return
  }
  event.stopPropagation()
  if (mode.value !== "blocks") {
    pendingInnerPointer = true
    return
  }
  const index = findBlockIndex(target)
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
      resolveTextarea()?.select()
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
  emit("finish")
}

defineExpose({ focus, selectAll, getMarkdown, finish, enterSourceMode, exitSourceMode })
</script>

<template>
  <div
    ref="rootRef"
    class="canvas-markdown-editor"
    data-testid="canvas-markdown-editor"
    @pointerdown="handleRootPointerDown"
  >
    <button
      v-if="mode === 'blocks' && editingIndex >= 0"
      class="canvas-markdown-editor__mode"
      type="button"
      tabindex="-1"
      title="整卡编辑（Ctrl/Cmd+E）"
      @pointerdown.stop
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
      @pointerdown.stop
      @click.stop="exitSourceMode()"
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
        @blur="handleTextareaBlur(0)"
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
        @click="startEdit(index)"
      >
        <textarea
          v-if="editingIndex === index"
          :ref="setTextareaRef"
          v-model="draft"
          class="canvas-markdown-editor__textarea"
          @blur="handleTextareaBlur(index)"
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
  </div>
</template>

<style scoped lang="scss">
@use "./markdown-preview";

.canvas-markdown-editor {
  position: relative;
  height: 100%;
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
.canvas-markdown-editor__mode {
  position: sticky;
  top: 0;
  z-index: 2;
  align-self: flex-end;
  margin-bottom: 4px;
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
