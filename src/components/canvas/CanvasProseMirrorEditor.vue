<script setup lang="ts">
import type { MarkType } from "prosemirror-model"
import { baseKeymap, toggleMark } from "prosemirror-commands"
import { history, redo, undo } from "prosemirror-history"
import { InputRule, inputRules, textblockTypeInputRule, wrappingInputRule } from "prosemirror-inputrules"
import { keymap } from "prosemirror-keymap"
import { liftListItem, splitListItem } from "prosemirror-schema-list"
import { AllSelection, EditorState, TextSelection } from "prosemirror-state"
import { EditorView } from "prosemirror-view"
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import {
  canvasMarkdownSchema,
  docToMarkdown,
  findUnsupportedMarkdownSyntax,
  markdownToDoc,
} from "../../canvas/prosemirror-markdown"

defineOptions({ name: "CanvasProseMirrorEditor" })

const props = defineProps<{
  modelValue: string
  placeholder?: string
}>()

const emit = defineEmits<{
  (event: "update:modelValue", value: string): void
  (event: "finish"): void
}>()

const host = ref<HTMLDivElement | null>(null)
const sourceRef = ref<HTMLTextAreaElement | null>(null)
const isEmpty = ref(props.modelValue.trim() === "")
let view: EditorView | null = null
let mounted = false

/**
 * 表格、任务列表、脚注、删除线、块级 HTML 这些 GFM 语法在 CommonMark schema 里没有对应节点，
 * 在富文本里重新序列化会被破坏，因此这类卡片退回纯文本源码编辑，保证一个字符都不改写。
 */
const unsupportedSyntax = ref(findUnsupportedMarkdownSyntax(props.modelValue))
const sourceMode = ref(unsupportedSyntax.value.length > 0)
const sourceText = ref(props.modelValue)
const sourceHint = computed(() => {
  const lang = document.documentElement.getAttribute("lang") || ""
  return lang.toLowerCase().startsWith("en")
    ? "Source mode: this card uses syntax the rich-text editor cannot preserve (table / task list / footnote / strikethrough / HTML)."
    : "源码模式：该卡片含表格、任务列表、脚注、删除线或 HTML，富文本编辑会破坏语法。"
})

const placeholderText = computed(() => props.placeholder || "")

/** 把 `**加粗**`、`*斜体*`、`` `代码` `` 这类行内标记在输完收尾符号时直接转成标记。 */
function markInputRule(pattern: RegExp, markType: MarkType): InputRule {
  return new InputRule(pattern, (state, match, start, end) => {
    const text = match[1]
    if (!text) {
      return null
    }
    return state.tr.replaceRangeWith(start, end, canvasMarkdownSchema.text(text, [markType.create()]))
  })
}

function buildPlugins() {
  return [
    inputRules({
      rules: [
        textblockTypeInputRule(/^(#{1,6})\s$/, canvasMarkdownSchema.nodes.heading, (match) => ({
          level: match[1].length,
        })),
        textblockTypeInputRule(/^```$/, canvasMarkdownSchema.nodes.code_block),
        wrappingInputRule(/^\s*>\s$/, canvasMarkdownSchema.nodes.blockquote),
        wrappingInputRule(/^\s*([-+*])\s$/, canvasMarkdownSchema.nodes.bullet_list),
        wrappingInputRule(/^(\d+)\.\s$/, canvasMarkdownSchema.nodes.ordered_list, (match) => ({
          order: Number(match[1]),
        })),
        markInputRule(/\*\*([^*]+)\*\*$/, canvasMarkdownSchema.marks.strong),
        markInputRule(/(?<!\*)\*([^*]+)\*(?!\*)$/, canvasMarkdownSchema.marks.em),
        markInputRule(/`([^`]+)`$/, canvasMarkdownSchema.marks.code),
      ],
    }),
    keymap({
      Enter: splitListItem(canvasMarkdownSchema.nodes.list_item),
      "Shift-Tab": liftListItem(canvasMarkdownSchema.nodes.list_item),
      Escape: () => {
        emit("finish")
        return true
      },
      "Mod-b": toggleMark(canvasMarkdownSchema.marks.strong),
      "Mod-i": toggleMark(canvasMarkdownSchema.marks.em),
      "Mod-z": undo,
      "Shift-Mod-z": redo,
      "Mod-y": redo,
    }),
    keymap(baseKeymap),
    history(),
  ]
}

function emitChange() {
  if (!view) {
    return
  }
  const markdown = docToMarkdown(view.state.doc)
  isEmpty.value = markdown.trim() === ""
  emit("update:modelValue", markdown)
}

function handleDocumentBlur() {
  emit("finish")
}

function focus() {
  if (sourceMode.value) {
    sourceRef.value?.focus()
    return
  }
  view?.focus()
}

/** 聚焦并把光标放到文末，避免开始编辑时内容被插到文档开头。 */
function focusAtEnd() {
  if (sourceMode.value) {
    const element = sourceRef.value
    if (!element) {
      return
    }
    element.focus()
    element.setSelectionRange(element.value.length, element.value.length)
    return
  }
  if (!view) {
    return
  }
  const position = TextSelection.near(view.state.doc.resolve(view.state.doc.content.size), -1)
  view.dispatch(view.state.tr.setSelection(position))
  view.focus()
}

function selectAll() {
  if (sourceMode.value) {
    sourceRef.value?.select()
    return
  }
  if (!view) {
    return
  }
  const selection = AllSelection.create(view.state.doc)
  view.dispatch(view.state.tr.setSelection(selection))
}

function setMarkdown(markdown: string) {
  sourceText.value = markdown
  sourceMode.value = findUnsupportedMarkdownSyntax(markdown).length > 0
  if (sourceMode.value || !view) {
    isEmpty.value = markdown.trim() === ""
    emit("update:modelValue", markdown)
    return
  }
  const doc = markdownToDoc(markdown)
  view.updateState(
    EditorState.create({
      doc,
      plugins: view.state.plugins,
      selection: view.state.selection,
    }),
  )
  emitChange()
}

function finish() {
  emit("finish")
}

function getMarkdown() {
  if (sourceMode.value) {
    return sourceText.value
  }
  return view ? docToMarkdown(view.state.doc) : props.modelValue
}

function handleSourceInput(event: Event) {
  sourceText.value = (event.target as HTMLTextAreaElement).value
  isEmpty.value = sourceText.value.trim() === ""
  emit("update:modelValue", sourceText.value)
}

function handleSourceEscape() {
  emit("finish")
}

onMounted(() => {
  if (sourceMode.value || !host.value) {
    return
  }
  view = new EditorView(host.value, {
    state: EditorState.create({
      doc: markdownToDoc(props.modelValue),
      plugins: buildPlugins(),
    }),
    attributes: { class: "canvas-prosemirror__content", spellcheck: "false" },
    dispatchTransaction(transaction) {
      if (!view) {
        return
      }
      view.updateState(view.state.apply(transaction))
      if (transaction.docChanged) {
        emitChange()
      }
    },
  })
  view.dom.addEventListener("blur", handleDocumentBlur)
  mounted = true
})

onBeforeUnmount(() => {
  view?.dom.removeEventListener("blur", handleDocumentBlur)
  view?.destroy()
  view = null
})

watch(
  () => props.modelValue,
  (value) => {
    const reasons = findUnsupportedMarkdownSyntax(value)
    unsupportedSyntax.value = reasons
    if (reasons.length > 0) {
      sourceMode.value = true
      sourceText.value = value
      isEmpty.value = value.trim() === ""
      return
    }
    sourceMode.value = false
    if (!mounted || !view) {
      return
    }
    if (docToMarkdown(view.state.doc) === docToMarkdown(markdownToDoc(value))) {
      return
    }
    const doc = markdownToDoc(value)
    view.updateState(EditorState.create({ doc, plugins: view.state.plugins }))
    isEmpty.value = value.trim() === ""
  },
)

defineExpose({ focus, focusAtEnd, selectAll, setMarkdown, finish, getMarkdown })
</script>

<template>
  <div v-if="sourceMode" class="canvas-prosemirror canvas-prosemirror--source markdown-preview">
    <div class="canvas-prosemirror__hint">{{ sourceHint }}</div>
    <textarea
      ref="sourceRef"
      class="canvas-prosemirror__source"
      spellcheck="false"
      :value="sourceText"
      @input="handleSourceInput"
      @blur="handleDocumentBlur"
      @keydown.esc.stop.prevent="handleSourceEscape"
    />
  </div>
  <div
    v-else
    ref="host"
    class="canvas-prosemirror markdown-preview"
    :data-empty="isEmpty ? 'true' : 'false'"
    :data-placeholder="placeholderText"
  />
</template>

<style scoped lang="scss">
@use "./markdown-preview";

.canvas-prosemirror {
  position: relative;
  display: block;
  width: 100%;
  min-height: 100%;
  outline: none;
  cursor: text;

  &:deep(.canvas-prosemirror__content) {
    outline: none;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    caret-color: var(--b3-theme-primary, #4a7cf7);
  }

  &--source {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  &__hint {
    color: var(--b3-theme-on-surface-light, #8a8f99);
    font-size: 12px;
    line-height: 1.5;
  }

  &__source {
    flex: 1;
    width: 100%;
    min-height: 120px;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    line-height: inherit;
    outline: none;
    resize: none;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  &[data-empty="true"]::before {
    position: absolute;
    top: 0;
    inset-inline-start: 0;
    color: var(--b3-theme-on-surface-light, #8a8f99);
    content: attr(data-placeholder);
    pointer-events: none;
  }
}
</style>
