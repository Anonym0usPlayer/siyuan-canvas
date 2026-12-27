<template>
  <div
    ref="treeRef"
    class="workspace-tree"
    role="tree"
    @dragover.prevent
    @drop.prevent="$emit('root-drop', $event)"
    @keydown="handleKeyDown"
  >
    <WorkspaceTreeNodeView
      v-for="node in workspaceDocuments"
      :key="node.path"
      :node="node"
      :expanded-folders="expandedFolders"
      :current-file-path="currentFilePath"
      :drag-over-folder-path="dragOverFolderPath"
      :delete-title="deleteTitle"
      :rename-title="renameTitle"
      :copy-title="copyTitle"
      :focused-path="focusedPath"
      :default-tab-path="defaultTabPath"
      @toggle-folder="$emit('toggle-folder', $event)"
      @open-file="$emit('open-file', $event)"
      @delete-document="$emit('delete-document', $event)"
      @rename-document="$emit('rename-document', $event)"
      @copy-document="$emit('copy-document', $event)"
      @context-menu="forwardContextMenu"
      @folder-drag-over="$emit('folder-drag-over', $event)"
      @folder-drag-enter="forwardFolderDragEnter"
      @folder-drag-leave="forwardFolderDragLeave"
      @folder-drop="forwardFolderDrop"
      @file-drag-start="forwardFileDragStart"
      @drag-end="$emit('drag-end')"
      @update-focused-path="focusedPath = $event"
    />
  </div>
</template>

<script lang="ts">
export default { name: 'CanvasWorkspaceTree' }
</script>

<script setup lang="ts">
import {
  defineComponent,
  h,
  type PropType,
  ref,
  computed,
} from 'vue'
import type { WorkspaceTreeNode } from '@/canvas/use-canvas-editor-workspace-tree'
import { CanvasIcon } from '@/components/canvas/canvas-icon'

const props = defineProps<{
  workspaceDocuments: WorkspaceTreeNode[]
  expandedFolders: Set<string>
  currentFilePath: string
  dragOverFolderPath: string | null
  deleteTitle: string
  renameTitle?: string
  copyTitle?: string
}>()

const emit = defineEmits<{
  (e: 'toggle-folder', path: string): void
  (e: 'open-file', path: string): void
  (e: 'delete-document', path: string): void
  (e: 'rename-document', path: string): void
  (e: 'copy-document', path: string): void
  (e: 'context-menu', event: MouseEvent, path: string, type: 'file' | 'folder'): void
  (e: 'root-drop', event: DragEvent): void
  (e: 'folder-drag-over', event: DragEvent): void
  (e: 'folder-drag-enter', event: DragEvent, path: string): void
  (e: 'folder-drag-leave', event: DragEvent, path: string): void
  (e: 'folder-drop', event: DragEvent, path: string): void
  (e: 'file-drag-start', event: DragEvent, path: string): void
  (e: 'drag-end'): void
}>()

function forwardContextMenu(event: MouseEvent, path: string, type: 'file' | 'folder') {
  emit('context-menu', event, path, type)
}

function forwardFolderDragEnter(event: DragEvent, path: string) {
  emit('folder-drag-enter', event, path)
}

function forwardFolderDragLeave(event: DragEvent, path: string) {
  emit('folder-drag-leave', event, path)
}

function forwardFolderDrop(event: DragEvent, path: string) {
  emit('folder-drop', event, path)
}

function forwardFileDragStart(event: DragEvent, path: string) {
  emit('file-drag-start', event, path)
}

const treeRef = ref<HTMLElement | null>(null)
const focusedPath = ref<string | null>(null)

const defaultTabPath = computed(() => {
  if (props.currentFilePath) {
    return props.currentFilePath
  }
  return props.workspaceDocuments[0]?.path || null
})

function getVisibleItems() {
  if (!treeRef.value) return []
  return Array.from(
    treeRef.value.querySelectorAll('.workspace-tree__folder-header, .workspace-tree__file-open')
  ) as HTMLElement[]
}

function getParentFolderHeader(el: HTMLElement) {
  const childrenContainer = el.closest('.workspace-tree__folder-children')
  if (!childrenContainer) return null
  const parentFolder = childrenContainer.closest('.workspace-tree__folder')
  if (!parentFolder) return null
  return parentFolder.querySelector('.workspace-tree__folder-header') as HTMLElement | null
}

function handleKeyDown(event: KeyboardEvent) {
  const activeEl = document.activeElement as HTMLElement
  if (!activeEl) return

  const items = getVisibleItems()
  const idx = items.indexOf(activeEl)
  if (idx === -1) return

  let handled = false

  switch (event.key) {
    case 'ArrowDown':
      if (idx + 1 < items.length) {
        items[idx + 1].focus()
        handled = true
      }
      break
    case 'ArrowUp':
      if (idx - 1 >= 0) {
        items[idx - 1].focus()
        handled = true
      }
      break
    case 'ArrowRight':
      if (activeEl.classList.contains('workspace-tree__folder-header')) {
        const isExpanded = activeEl.getAttribute('aria-expanded') === 'true'
        if (!isExpanded) {
          activeEl.click()
        } else if (idx + 1 < items.length) {
          items[idx + 1].focus()
        }
        handled = true
      }
      break
    case 'ArrowLeft':
      if (activeEl.classList.contains('workspace-tree__folder-header')) {
        const isExpanded = activeEl.getAttribute('aria-expanded') === 'true'
        if (isExpanded) {
          activeEl.click()
        } else {
          const parentHeader = getParentFolderHeader(activeEl)
          if (parentHeader) {
            parentHeader.focus()
          }
        }
        handled = true
      } else if (activeEl.classList.contains('workspace-tree__file-open')) {
        const parentHeader = getParentFolderHeader(activeEl)
        if (parentHeader) {
          parentHeader.focus()
        }
        handled = true
      }
      break
    case 'Home':
      if (items.length > 0) {
        items[0].focus()
        handled = true
      }
      break
    case 'End':
      if (items.length > 0) {
        items[items.length - 1].focus()
        handled = true
      }
      break
  }

  if (handled) {
    event.preventDefault()
  }
}

const WorkspaceTreeNodeView = defineComponent({
  name: 'WorkspaceTreeNodeView',
  props: {
    node: {
      required: true,
      type: Object as PropType<WorkspaceTreeNode>,
    },
    expandedFolders: {
      required: true,
      type: Object as PropType<Set<string>>,
    },
    currentFilePath: {
      required: true,
      type: String,
    },
    dragOverFolderPath: {
      default: null,
      type: String as PropType<string | null>,
    },
    deleteTitle: {
      required: true,
      type: String,
    },
    renameTitle: {
      required: false,
      default: '',
      type: String,
    },
    copyTitle: {
      required: false,
      default: '',
      type: String,
    },
    focusedPath: {
      required: false,
      default: null,
      type: [String, Object] as PropType<string | null>,
    },
    defaultTabPath: {
      required: false,
      default: null,
      type: [String, Object] as PropType<string | null>,
    },
  },
  emits: [
    'toggle-folder',
    'open-file',
    'delete-document',
    'rename-document',
    'copy-document',
    'context-menu',
    'folder-drag-over',
    'folder-drag-enter',
    'folder-drag-leave',
    'folder-drop',
    'file-drag-start',
    'drag-end',
    'update-focused-path',
  ],
  setup(nodeProps, { emit }) {
    const isFocusable = computed(() => {
      if (nodeProps.focusedPath) {
        return nodeProps.focusedPath === nodeProps.node.path
      }
      return nodeProps.defaultTabPath === nodeProps.node.path
    })
    const tabIndex = computed(() => isFocusable.value ? 0 : -1)

    function renderFolder(node: Extract<WorkspaceTreeNode, { type: 'folder' }>) {
      const expanded = nodeProps.expandedFolders.has(node.path)

      return h('div', {
        class: 'workspace-tree__folder',
        role: 'treeitem',
        'aria-expanded': expanded,
      }, [
        h('button', {
          class: [
            'workspace-tree__folder-header',
            'b3-list-item',
            'b3-list-item--narrow',
            { 'workspace-tree__folder-header--drop-target': nodeProps.dragOverFolderPath === node.path },
          ],
          type: 'button',
          title: node.path,
          'aria-expanded': expanded,
          tabindex: tabIndex.value,
          onClick: () => emit('toggle-folder', node.path),
          onFocus: () => emit('update-focused-path', node.path),
          onContextmenu: (event: MouseEvent) => {
            event.preventDefault()
            emit('context-menu', event, node.path, 'folder')
          },
          onDragover: (event: DragEvent) => {
            event.preventDefault()
            emit('folder-drag-over', event)
          },
          onDragenter: (event: DragEvent) => {
            event.preventDefault()
            emit('folder-drag-enter', event, node.path)
          },
          onDragleave: (event: DragEvent) => emit('folder-drag-leave', event, node.path),
          onDrop: (event: DragEvent) => {
            event.preventDefault()
            emit('folder-drop', event, node.path)
          },
        }, [
          h(CanvasIcon, {
            class: [
              'workspace-tree__chevron',
              { 'workspace-tree__chevron--expanded': expanded },
            ],
            name: 'chevron-right',
            size: 12,
          }),
          h('span', { class: 'workspace-tree__name b3-list-item__text fn__ellipsis' }, node.name),
        ]),
        expanded
          ? h('div', {
              class: 'workspace-tree__folder-children',
              role: 'group',
            }, node.children.map(child => h(WorkspaceTreeNodeView, {
              key: child.path,
              node: child,
              expandedFolders: nodeProps.expandedFolders,
              currentFilePath: nodeProps.currentFilePath,
              dragOverFolderPath: nodeProps.dragOverFolderPath,
              deleteTitle: nodeProps.deleteTitle,
              renameTitle: nodeProps.renameTitle,
              copyTitle: nodeProps.copyTitle,
              focusedPath: nodeProps.focusedPath,
              defaultTabPath: nodeProps.defaultTabPath,
              onToggleFolder: (path: string) => emit('toggle-folder', path),
              onOpenFile: (path: string) => emit('open-file', path),
              onDeleteDocument: (path: string) => emit('delete-document', path),
              onRenameDocument: (path: string) => emit('rename-document', path),
              onCopyDocument: (path: string) => emit('copy-document', path),
              onContextMenu: (event: MouseEvent, path: string, type: 'file' | 'folder') => emit('context-menu', event, path, type),
              onFolderDragOver: (event: DragEvent) => emit('folder-drag-over', event),
              onFolderDragEnter: (event: DragEvent, path: string) => emit('folder-drag-enter', event, path),
              onFolderDragLeave: (event: DragEvent, path: string) => emit('folder-drag-leave', event, path),
              onFolderDrop: (event: DragEvent, path: string) => emit('folder-drop', event, path),
              onFileDragStart: (event: DragEvent, path: string) => emit('file-drag-start', event, path),
              onDragEnd: () => emit('drag-end'),
              onUpdateFocusedPath: (path: string) => emit('update-focused-path', path),
            })))
          : null,
      ])
    }

    function renderFile(node: Extract<WorkspaceTreeNode, { type: 'file' }>) {
      const active = node.path === nodeProps.currentFilePath

      return h('div', {
        class: [
          'workspace-tree__file',
          'b3-list-item',
          'b3-list-item--narrow',
          'b3-list-item--hide-action',
          { 'workspace-tree__file--active': active },
        ],
        draggable: 'true',
        title: node.path,
        role: 'treeitem',
        'aria-current': active ? 'page' : undefined,
        onContextmenu: (event: MouseEvent) => {
          event.preventDefault()
          emit('context-menu', event, node.path, 'file')
        },
        onDragstart: (event: DragEvent) => emit('file-drag-start', event, node.path),
        onDragend: () => emit('drag-end'),
      }, [
        h('button', {
          class: 'workspace-tree__file-open b3-list-item__text fn__ellipsis',
          type: 'button',
          tabindex: tabIndex.value,
          onClick: () => emit('open-file', node.path),
          onFocus: () => emit('update-focused-path', node.path),
        }, [
          h('span', { class: 'workspace-tree__name' }, node.name),
        ]),
        h('button', {
          class: 'workspace-tree__file-action b3-list-item__action',
          type: 'button',
          'aria-label': nodeProps.renameTitle,
          title: nodeProps.renameTitle,
          tabindex: -1,
          onClick: (event: MouseEvent) => {
            event.stopPropagation()
            emit('rename-document', node.path)
          },
        }, [
          h(CanvasIcon, { name: 'edit', size: 14 }),
        ]),
        h('button', {
          class: 'workspace-tree__file-action b3-list-item__action',
          type: 'button',
          'aria-label': nodeProps.copyTitle,
          title: nodeProps.copyTitle,
          tabindex: -1,
          onClick: (event: MouseEvent) => {
            event.stopPropagation()
            emit('copy-document', node.path)
          },
        }, [
          h(CanvasIcon, { name: 'copy', size: 14 }),
        ]),
        h('button', {
          class: 'workspace-tree__file-delete b3-list-item__action',
          type: 'button',
          'aria-label': nodeProps.deleteTitle,
          title: nodeProps.deleteTitle,
          tabindex: -1,
          onClick: (event: MouseEvent) => {
            event.stopPropagation()
            emit('delete-document', node.path)
          },
        }, [
          h(CanvasIcon, { name: 'delete', size: 14 }),
        ]),
      ])
    }

    return () => {
      return nodeProps.node.type === 'folder'
        ? renderFolder(nodeProps.node)
        : renderFile(nodeProps.node)
    }
  },
})

void props
</script>

<style>
/* 文档树沿用思源原生 b3-list 样式，视觉与 KMind Zen 侧栏保持一致 */
.workspace-tree {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.workspace-tree .workspace-tree__folder-header,
.workspace-tree .workspace-tree__file {
  box-sizing: border-box;
  min-height: 32px;
  height: auto;
  line-height: 20px;
  margin: 1px 6px;
  padding: 2px 4px 2px 8px;
  gap: 4px;
  border: 0;
  border-radius: var(--b3-border-radius, 6px);
  background: transparent;
  color: var(--b3-theme-on-background, var(--canvas-text));
  font-size: 13px;
  text-align: left;
  transition: background 0.15s ease, color 0.15s ease;
}

.workspace-tree .workspace-tree__folder-header:hover,
.workspace-tree .workspace-tree__file:hover {
  background: var(--b3-list-hover);
}

.workspace-tree__folder-header--drop-target {
  background: var(--b3-list-hover) !important;
  box-shadow: inset 2px 0 0 var(--b3-theme-primary, var(--canvas-accent));
}

.workspace-tree__folder-header:focus-visible,
.workspace-tree__file-open:focus-visible,
.workspace-tree__file-action:focus-visible {
  outline: 2px solid var(--b3-theme-primary-light, rgba(45, 55, 72, 0.28));
  outline-offset: -2px;
}

.workspace-tree__file[draggable="true"] {
  cursor: grab;
}

.workspace-tree__file[draggable="true"]:active {
  opacity: 0.5;
  cursor: grabbing;
}

.workspace-tree__chevron {
  flex-shrink: 0;
  color: var(--b3-theme-on-surface-light, var(--canvas-text-muted));
  transition: transform 0.15s ease;
}

.workspace-tree__chevron--expanded {
  transform: rotate(90deg);
}

.workspace-tree__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  line-height: 20px;
}

.workspace-tree__folder-children {
  display: flex;
  flex-direction: column;
  padding-left: 14px;
}

.workspace-tree .workspace-tree__file--active {
  background: var(--b3-list-focus, var(--b3-theme-primary-lightest, var(--b3-list-hover)));
}

.workspace-tree .workspace-tree__file--active .workspace-tree__name {
  color: var(--b3-theme-on-background, var(--canvas-text));
  font-weight: 600;
}

.workspace-tree .workspace-tree__file-open {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  word-break: normal;
}

.workspace-tree .workspace-tree__file .workspace-tree__file-action,
.workspace-tree .workspace-tree__file .workspace-tree__file-delete {
  display: none;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  margin-left: 2px;
  padding: 0;
  border: 0;
  border-radius: var(--b3-border-radius, 6px);
  background: transparent;
  color: var(--b3-theme-on-surface-light, var(--canvas-text-muted));
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.workspace-tree .workspace-tree__file:hover .workspace-tree__file-action,
.workspace-tree .workspace-tree__file:hover .workspace-tree__file-delete,
.workspace-tree .workspace-tree__file:focus-within .workspace-tree__file-action,
.workspace-tree .workspace-tree__file:focus-within .workspace-tree__file-delete,
.workspace-tree .workspace-tree__file--active .workspace-tree__file-action,
.workspace-tree .workspace-tree__file--active .workspace-tree__file-delete,
.workspace-tree .workspace-tree__file-action:focus-visible,
.workspace-tree .workspace-tree__file-delete:focus-visible {
  display: inline-flex;
}

.workspace-tree .workspace-tree__file-action:hover,
.workspace-tree .workspace-tree__file-action:focus-visible {
  background: var(--b3-list-icon-hover, rgba(148, 163, 184, 0.16));
  color: var(--b3-theme-on-background, var(--canvas-text));
}

.workspace-tree .workspace-tree__file-delete:hover,
.workspace-tree .workspace-tree__file-delete:focus-visible {
  background: var(--b3-card-error-background, var(--canvas-danger-soft));
  color: var(--b3-card-error-color, var(--b3-theme-error, var(--canvas-danger)));
}

@media (hover: none), (pointer: coarse) {
  .workspace-tree .workspace-tree__file .workspace-tree__file-action,
  .workspace-tree .workspace-tree__file .workspace-tree__file-delete {
    display: inline-flex;
    width: 28px;
    height: 28px;
  }
}
</style>
