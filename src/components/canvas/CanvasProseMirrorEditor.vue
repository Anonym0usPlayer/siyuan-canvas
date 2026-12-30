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
import { canvasMarkdownSchema, docToMarkdown, markdownToDoc } from "../../canvas/prosemirror-markdown"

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
const isEmpty = ref(props.modelValue.trim() === "")
let view: EditorView | null = null
let mounted = false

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
  view?.focus()
}

/** 聚焦并把光标放到文末，避免开始编辑时内容被插到文档开头。 */
function focusAtEnd() {
  if (!view) {
    return
  }
  const position = TextSelection.near(view.state.doc.resolve(view.state.doc.content.size), -1)
  view.dispatch(view.state.tr.setSelection(position))
  view.focus()
}

function selectAll() {
  if (!view) {
    return
  }
  const selection = AllSelection.create(view.state.doc)
  view.dispatch(view.state.tr.setSelection(selection))
}

function setMarkdown(markdown: string) {
  if (!view) {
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
  return view ? docToMarkdown(view.state.doc) : props.modelValue
}

onMounted(() => {
  if (!host.value) {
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
  <div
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
