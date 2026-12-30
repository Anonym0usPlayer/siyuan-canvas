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
const textareaRef = ref<HTMLTextAreaElement>()
const rootRef = ref<HTMLElement>()
// 点到组件内另一块时会先触发 textarea 失焦再触发 click，用它区分"切块"和"离开编辑器"
let pendingInnerPointer = false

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
  textareaRef.value = element instanceof HTMLTextAreaElement ? element : undefined
}

function autoSizeTextarea(element: HTMLTextAreaElement) {
  element.style.height = "auto"
  element.style.height = `${element.scrollHeight}px`
}

function focusTextarea() {
  void nextTick(() => {
    const element = textareaRef.value
    if (!element) {
      return
    }
    autoSizeTextarea(element)
    element.focus()
    element.setSelectionRange(element.value.length, element.value.length)
  })
}

function emitValue(blocks: string[]) {
  const value = joinMarkdownBlocks(blocks)
  if (value !== props.modelValue) {
    emit("update:modelValue", value)
  }
}

function startEdit(index: number) {
  if (editingIndex.value === index) {
    return
  }
  if (editingIndex.value >= 0) {
    commitBlock()
  }
  editingIndex.value = index
  draft.value = localBlocks.value[index] ?? ""
  pendingInnerPointer = false
  focusTextarea()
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

function handleKeydown(event: KeyboardEvent) {
  if (event.isComposing) {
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
  pendingInnerPointer = false
  commitBlock()
  if (!switchingBlock) {
    emit("finish")
  }
}

function handleRootPointerDown(event: PointerEvent) {
  const target = event.target as Node | null
  if (target && textareaRef.value?.contains(target)) {
    return
  }
  pendingInnerPointer = true
  event.stopPropagation()
}

function focus() {
  if (localBlocks.value.length === 0) {
    startEdit(0)
    return
  }
  startEdit(0)
}

function selectAll() {
  startEdit(0)
  void nextTick(() => {
    textareaRef.value?.select()
  })
}

defineExpose({ focus, selectAll })
</script>

<template>
  <div
    ref="rootRef"
    class="canvas-markdown-editor"
    data-testid="canvas-markdown-editor"
    @pointerdown="handleRootPointerDown"
  >
    <template v-if="localBlocks.length === 0">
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
        tabindex="-1"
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
  height: 100%;
  overflow: auto;
  display: flex;
  flex-direction: column;
  color: var(--canvas-text);
  line-height: 1.6;
}

.canvas-markdown-editor__block {
  border-radius: 4px;
  cursor: text;
  padding: 1px 2px;
}

.canvas-markdown-editor__block:hover {
  background: var(--b3-theme-surface-lighter);
}

.canvas-markdown-editor__block--editing:hover {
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
  border: 0;
  outline: 0;
  padding: 1px 2px;
  resize: none;
  overflow: hidden;
  background: color-mix(in srgb, var(--b3-theme-primary) 8%, transparent);
  border-radius: 4px;
  color: var(--canvas-text);
  font: inherit;
  line-height: 1.6;
  white-space: pre-wrap;
  box-sizing: border-box;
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
