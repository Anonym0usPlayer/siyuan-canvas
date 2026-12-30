<template>
  <div
    class="canvas-shell inspector canvas-dock"
    style="height: 100%; min-height: 0; display: flex; flex-direction: column; overflow: hidden;"
    @pointerdown.capture.stop
    @click="sortDropdownOpen = false; closeContextMenu()"
  >
    <div class="block__icons canvas-dock__header">
      <div class="block__logo fn__flex-1 canvas-dock__logo" :title="t('canvasHelper')">
        <span class="fn__ellipsis">{{ t('canvasHelper') }}</span>
      </div>
      <div class="canvas-dock__actions" role="group" :aria-label="t('canvasHelper')">
        <button
          class="block__icon block__icon--show ariaLabel canvas-dock__action"
          :aria-label="t('inspectorNewCanvas')"
          :title="t('inspectorNewCanvas')"
          type="button"
          @click="() => handleCreateCanvas()"
        >
          <CanvasIcon name="new-canvas" :size="16" />
        </button>
        <button
          class="block__icon block__icon--show ariaLabel canvas-dock__action"
          :aria-label="t('inspectorNewFolder')"
          :title="t('inspectorNewFolder')"
          type="button"
          @click="handleCreateFolder"
        >
          <CanvasIcon name="new-folder" :size="16" />
        </button>
        <button
          class="block__icon block__icon--show ariaLabel canvas-dock__action"
          :class="{ 'canvas-dock__action--active': sortDropdownOpen }"
          :aria-label="t('inspectorSort')"
          :title="t('inspectorSort')"
          type="button"
          @click.stop="sortDropdownOpen = !sortDropdownOpen"
        >
          <CanvasIcon name="sort" :size="16" />
        </button>
        <button
          class="block__icon block__icon--show ariaLabel canvas-dock__action"
          :aria-label="allFoldersExpanded ? t('inspectorCollapseAll') : t('inspectorExpandAll')"
          :title="allFoldersExpanded ? t('inspectorCollapseAll') : t('inspectorExpandAll')"
          type="button"
          @click="handleToggleAllFolders"
        >
          <CanvasIcon :name="allFoldersExpanded ? 'collapse-all' : 'expand-all'" :size="16" />
        </button>
        <button
          class="block__icon block__icon--show ariaLabel canvas-dock__action"
          :aria-label="t('selectionToolbarRefresh')"
          :title="t('selectionToolbarRefresh')"
          type="button"
          @click="handleRefreshWorkspace"
        >
          <CanvasIcon name="refresh" :size="16" />
        </button>
      </div>

      <div
        v-if="sortDropdownOpen"
        class="canvas-dock__sort-menu"
        role="menu"
        @click.stop
      >
        <div class="canvas-dock__sort-group">
          <button
            class="canvas-dock__sort-item"
            :class="{ 'canvas-dock__sort-item--active': workspaceSortField === 'name' }"
            role="menuitemradio"
            :aria-checked="workspaceSortField === 'name'"
            type="button"
            @click="handleSetWorkspaceSortField('name')"
          >
            {{ t('inspectorSortByName') }}
          </button>
          <button
            class="canvas-dock__sort-item"
            :class="{ 'canvas-dock__sort-item--active': workspaceSortField === 'updated' }"
            role="menuitemradio"
            :aria-checked="workspaceSortField === 'updated'"
            type="button"
            @click="handleSetWorkspaceSortField('updated')"
          >
            {{ t('inspectorSortByUpdated') }}
          </button>
          <button
            class="canvas-dock__sort-item"
            :class="{ 'canvas-dock__sort-item--active': workspaceSortField === 'created' }"
            role="menuitemradio"
            :aria-checked="workspaceSortField === 'created'"
            type="button"
            @click="handleSetWorkspaceSortField('created')"
          >
            {{ t('inspectorSortByCreated') }}
          </button>
        </div>
        <div class="canvas-dock__sort-divider" />
        <div class="canvas-dock__sort-group">
          <button
            class="canvas-dock__sort-item"
            :class="{ 'canvas-dock__sort-item--active': workspaceSortDirection === 'asc' }"
            role="menuitemradio"
            :aria-checked="workspaceSortDirection === 'asc'"
            type="button"
            @click="handleSetWorkspaceSortDirection('asc')"
          >
            {{ t('inspectorSortAsc') }}
          </button>
          <button
            class="canvas-dock__sort-item"
            :class="{ 'canvas-dock__sort-item--active': workspaceSortDirection === 'desc' }"
            role="menuitemradio"
            :aria-checked="workspaceSortDirection === 'desc'"
            type="button"
            @click="handleSetWorkspaceSortDirection('desc')"
          >
            {{ t('inspectorSortDesc') }}
          </button>
        </div>
      </div>
    </div>

    <div class="canvas-dock__body">
      <CanvasWorkspaceTree
        v-if="workspaceDocuments.length"
        :workspace-documents="workspaceDocuments"
        :expanded-folders="workspaceExpandedFolders"
        :current-file-path="activeEditorFilePath"
        :drag-over-folder-path="dragOverFolderPath"
        :delete-title="t('selectionToolbarDelete')"
        :rename-title="t('contextMenuRename')"
        :copy-title="t('contextMenuCopy')"
        @toggle-folder="handleToggleFolder"
        @open-file="handleOpenFile"
        @delete-document="handleDeleteDocument"
        @rename-document="handleRenameDocument"
        @copy-document="handleCopyDocument"
        @context-menu="onContextMenu"
        @root-drop="onRootDrop"
        @folder-drag-over="onFolderDragOver"
        @folder-drag-enter="onFolderDragEnter"
        @folder-drag-leave="onFolderDragLeave"
        @folder-drop="onFolderDrop"
        @file-drag-start="onFileDragStart"
        @drag-end="onDragEnd"
      />
      <div v-else-if="showFirstRunGuide" class="canvas-dock__guide">
        <div class="canvas-dock__guide-title">{{ t('canvasGuideTitle') }}</div>
        <p class="canvas-dock__guide-desc">{{ t('canvasGuideDescription') }}</p>
        <div class="canvas-dock__guide-actions">
          <button class="b3-button b3-button--outline" type="button" @click="() => handleCreateCanvas()">
            {{ t('canvasGuideCreate') }}
          </button>
          <button class="b3-button b3-button--text" type="button" @click="handleGuideAi">
            {{ t('canvasGuideAi') }}
          </button>
        </div>
        <button class="canvas-dock__guide-dismiss" type="button" @click="dismissFirstRunGuide">
          {{ t('canvasGuideDismiss') }}
        </button>
      </div>
    </div>

    <!-- 右键菜单 -->
    <Teleport to="body">
      <div
        v-if="contextMenuVisible"
        class="workspace-context-menu"
        role="menu"
        :style="{ left: contextMenuX + 'px', top: contextMenuY + 'px', zIndex: 99999 }"
        @click.stop
      >
        <button
          class="workspace-context-menu__item"
          role="menuitem"
          type="button"
          @click="contextMenuRename"
        >
          <CanvasIcon class="workspace-context-menu__icon" name="edit" :size="14" />
          {{ t('contextMenuRename') }}
        </button>
        <button
          class="workspace-context-menu__item"
          role="menuitem"
          type="button"
          @click="contextMenuOpenInExplorer"
        >
          <CanvasIcon class="workspace-context-menu__icon" name="folder-open" :size="14" />
          {{ t('contextMenuOpenInExplorer') }}
        </button>
        <button
          v-if="contextMenuType === 'file'"
          class="workspace-context-menu__item"
          role="menuitem"
          type="button"
          @click="contextMenuCopy"
        >
          <CanvasIcon class="workspace-context-menu__icon" name="copy" :size="14" />
          {{ t('contextMenuCopy') }}
        </button>
        <button
          v-if="contextMenuType === 'file'"
          class="workspace-context-menu__item"
          role="menuitem"
          type="button"
          @click="contextMenuCopyPath"
        >
          <CanvasIcon class="workspace-context-menu__icon" name="copy-path" :size="14" />
          {{ t('contextMenuCopyPath') }}
        </button>
        <template v-if="contextMenuType === 'folder'">
          <button
            class="workspace-context-menu__item"
            role="menuitem"
            type="button"
            @click="contextMenuNewSubfolder"
          >
            <CanvasIcon class="workspace-context-menu__icon" name="new-folder" :size="14" />
            {{ t('contextMenuNewSubfolder') }}
          </button>
          <button
            class="workspace-context-menu__item"
            role="menuitem"
            type="button"
            @click="contextMenuNewDocument"
          >
            <CanvasIcon class="workspace-context-menu__icon" name="new-canvas" :size="14" />
            {{ t('contextMenuNewDocument') }}
          </button>
        </template>
        <div class="workspace-context-menu__divider" />
        <button
          class="workspace-context-menu__item workspace-context-menu__item--danger"
          role="menuitem"
          type="button"
          @click="contextMenuDelete"
        >
          <CanvasIcon class="workspace-context-menu__icon" name="delete" :size="14" />
          {{ t('contextMenuDelete') }}
        </button>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import type { Plugin } from "siyuan"
import { showMessage as siyuanShowMessage } from "siyuan"
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
} from "vue"
import {
  putFile as siyuanPutFile,
  readDir as siyuanReadDir,
  removeFile as siyuanRemoveFile,
} from "@/api"
import { openConfirmDialog } from "@/canvas/confirm-dialog"
import { openTextInputDialog } from "@/canvas/text-input-dialog"
import { createCanvasEditorWorkspaceTree } from "@/canvas/use-canvas-editor-workspace-tree"
import { createWorkspaceTreeAutoRefresh } from "@/canvas/workspace-tree-refresh"
import { useCanvasWorkspaceContextMenu } from "@/components/canvas/use-canvas-workspace-context-menu"
import { CanvasIcon } from "@/components/canvas/canvas-icon"
import CanvasWorkspaceTree from "@/components/canvas/CanvasWorkspaceTree.vue"
import { createCanvasI18n } from "@/i18n/canvas"

const props = defineProps<{
  plugin: Plugin
}>()

const t = createCanvasI18n((props.plugin as any).i18n)

const sortDropdownOpen = ref(false)

// 活跃画布状态绑定（仅用于高亮当前编辑文件）
const activeEditor = computed(() => (props.plugin as any)?.activeEditor?.value ?? null)
const activeEditorFilePath = computed(() => activeEditor.value?.state?.filePath ?? "")

// === 1. 工作区文档树统一宿主管理 ===
const workspaceTree = (props.plugin as any)?.getOrCreateWorkspaceTree
  ? (props.plugin as any).getOrCreateWorkspaceTree()
  : ((props.plugin as any)?.workspaceTree ?? createCanvasEditorWorkspaceTree({
      readDir: siyuanReadDir,
      putFile: siyuanPutFile,
      removeFile: siyuanRemoveFile,
      showMessage: siyuanShowMessage,
      getSettings: () => (props.plugin as any)?.getCanvasSettings?.() ?? {},
      plugin: props.plugin as any,
      onFilePathUpdate: (path: string) => {
        if (activeEditor.value?.state) {
          activeEditor.value.state.filePath = path
        }
      },
      refreshRecentFiles: () => {},
      promptText: openTextInputDialog,
      confirm: openConfirmDialog,
      labels: {
        copyTitle: t("selectionToolbarCopy") || "复制",
        deleteCanvasTitle: t("selectionToolbarDelete") || "删除画布",
        deleteFolderTitle: t("contextMenuDelete") || "删除文件夹",
        dialogCancel: t("dialogCancel") || "取消",
        dialogConfirm: t("dialogConfirm") || "确认",
        folderNameTitle: t("inspectorNewFolder") || "新建文件夹",
        renameFolderTitle: t("contextMenuRename") || "重命名文件夹",
        renameTitle: t("contextMenuRename") || "重命名",
        unableToSaveMessage: t("unableToSave") || "无法保存",
        untitledCanvas: t("untitledCanvas") || "未命名画布.canvas",
      },
    }))

// 确保存储至插件实例，使后续打开的编辑器能共享同一文档树实例
if (props.plugin && !(props.plugin as any).workspaceTree) {
  (props.plugin as any).workspaceTree = workspaceTree
}

// === 2. 状态映射 ===
const workspaceDocuments = computed(() => workspaceTree.workspaceDocuments.value)

// 首次使用引导：目录为空且用户没有手动关掉时才显示，避免老用户被反复打扰
const firstRunGuideDismissed = ref<boolean>(
  Boolean((props.plugin as any)?.getCanvasUiState?.()?.firstRunGuideDismissed),
)
const showFirstRunGuide = computed(() => !firstRunGuideDismissed.value && workspaceDocuments.value.length === 0)
const dismissFirstRunGuide = async () => {
  firstRunGuideDismissed.value = true
  await (props.plugin as any)?.updateCanvasUiState?.({ firstRunGuideDismissed: true })
}
const handleGuideAi = async () => {
  const prompt = t("canvasGuideAiPrompt")
  try {
    await navigator.clipboard.writeText(prompt)
    siyuanShowMessage(t("canvasGuideAiCopied"), 4000, "info")
  }
  catch {
    // 剪贴板不可用时退化为直接把提示词显示出来
    siyuanShowMessage(prompt, 6000, "info")
  }
}
const workspaceExpandedFolders = computed(() => workspaceTree.expandedFolders.value)
const workspaceSortField = computed(() => workspaceTree.workspaceSortField.value)
const workspaceSortDirection = computed(() => workspaceTree.workspaceSortDirection.value)
const allFoldersExpanded = computed(() => workspaceTree.allFoldersExpanded.value)
const dragSourcePath = ref<string | null>(null)
const dragOverFolderPath = ref<string | null>(null)
let dragExpandTimer: any = null

// === 3. 操作事件 ===
const handleToggleFolder = (path: string) => {
  workspaceTree.toggleFolderExpand(path)
}

const handleOpenFile = (path: string) => {
  props.plugin.openCanvasTab({ path })
}

const handleDeleteDocument = (path: string) => {
  workspaceTree.deleteWorkspaceDocument(path)
}

const handleCreateCanvas = async (path?: unknown) => {
  const targetPath = typeof path === 'string' ? path : undefined
  await workspaceTree.createWorkspaceCanvas(targetPath)
}

const handleCreateFolder = async () => {
  await workspaceTree.createWorkspaceFolder()
}

const handleToggleAllFolders = () => {
  if (workspaceTree.allFoldersExpanded.value) {
    workspaceTree.collapseAllFolders()
  } else {
    workspaceTree.expandAllFolders()
  }
}

const handleSetWorkspaceSortField = (field: 'name' | 'updated' | 'created') => {
  workspaceTree.setWorkspaceSortField(field)
  sortDropdownOpen.value = false
}

const handleSetWorkspaceSortDirection = (direction: 'asc' | 'desc') => {
  workspaceTree.setWorkspaceSortDirection(direction)
  sortDropdownOpen.value = false
}

const handleRenameDocument = (path: string) => {
  workspaceTree.renameWorkspaceDocument(path)
}

const handleCopyDocument = (path: string) => {
  workspaceTree.copyWorkspaceDocument(path)
}

const handleRefreshWorkspace = () => {
  void workspaceTree.refreshWorkspaceDocuments()
}

// === 4. 右键菜单 ===
const contextMenuTreeActions = {
  copyWorkspaceDocument: (path: string) => workspaceTree.copyWorkspaceDocument(path),
  createWorkspaceFolder: (path?: string) => workspaceTree.createWorkspaceFolder(path),
  createWorkspaceCanvas: (path?: string) => workspaceTree.createWorkspaceCanvas(path),
  deleteWorkspaceDocument: (path: string) => workspaceTree.deleteWorkspaceDocument(path),
  deleteWorkspaceFolder: (path: string) => workspaceTree.deleteWorkspaceFolder(path),
  openInExplorer: (path: string) => workspaceTree.openInExplorer(path),
  renameWorkspaceDocument: (path: string) => workspaceTree.renameWorkspaceDocument(path),
  renameWorkspaceFolder: (path: string) => workspaceTree.renameWorkspaceFolder(path),
  newCanvas: (path?: string) => workspaceTree.createWorkspaceCanvas(path),
}

const {
  closeContextMenu,
  contextMenuCopy,
  contextMenuCopyPath,
  contextMenuDelete,
  contextMenuNewDocument,
  contextMenuNewSubfolder,
  contextMenuOpenInExplorer,
  contextMenuRename,
  contextMenuType,
  contextMenuVisible,
  contextMenuX,
  contextMenuY,
  onContextMenu,
} = useCanvasWorkspaceContextMenu({
  copyPath: async (filePath) => {
    try {
      await navigator.clipboard.writeText(filePath)
    } catch (e) {
      console.error("Failed to copy path", e)
    }
  },
  editor: contextMenuTreeActions,
  showCopyPathSuccess: () => {
    siyuanShowMessage(t("selectionToolbarCopySuccess") || "已复制到剪贴板")
  },
})

function onContextMenuKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') closeContextMenu()
}

// 智能体等外部进程写入新画布后，内核会经由 ws-main 广播；据此自动刷新目录，
// 并辅以窗口回焦与保底轮询，避免拖拽排序过程中被刷新打断。
let workspaceTreeAutoRefresh: ReturnType<typeof createWorkspaceTreeAutoRefresh> | null = null

onMounted(() => {
  workspaceTree.refreshWorkspaceDocuments()
  document.addEventListener("click", closeContextMenu)
  document.addEventListener("keydown", onContextMenuKeydown)

  workspaceTreeAutoRefresh = createWorkspaceTreeAutoRefresh({
    onRefresh: () => workspaceTree.refreshWorkspaceDocuments(),
    eventBus: (props.plugin as any)?.eventBus,
    shouldRefresh: () => !dragSourcePath.value && !dragOverFolderPath.value,
  })
  workspaceTreeAutoRefresh.start()
})

onBeforeUnmount(() => {
  workspaceTreeAutoRefresh?.stop()
  workspaceTreeAutoRefresh = null
  document.removeEventListener("click", closeContextMenu)
  document.removeEventListener("keydown", onContextMenuKeydown)
  if (dragExpandTimer) {
    clearTimeout(dragExpandTimer)
    dragExpandTimer = null
  }
})

// === 5. 拖拽与放置事件 ===
const onFileDragStart = (event: DragEvent, filePath: string) => {
  if (!event.dataTransfer) return
  event.dataTransfer.effectAllowed = 'copyMove'
  event.dataTransfer.setData('text/plain', filePath)
  event.dataTransfer.setData('application/siyuan-workspace-file', filePath)
  dragSourcePath.value = filePath
}

const onFolderDragOver = (event: DragEvent) => {
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
}

const onFolderDragEnter = (event: DragEvent, folderPath: string) => {
  event.preventDefault()
  dragOverFolderPath.value = folderPath

  const expandedFoldersSet = workspaceTree.expandedFolders.value
  if (expandedFoldersSet && !expandedFoldersSet.has(folderPath)) {
    if (dragExpandTimer) clearTimeout(dragExpandTimer)
    dragExpandTimer = setTimeout(() => {
      workspaceTree.toggleFolderExpand(folderPath)
      dragExpandTimer = null
    }, 600)
  }
}

const onFolderDragLeave = (event: DragEvent, folderPath: string) => {
  const related = event.relatedTarget as HTMLElement | null
  if (related && (event.currentTarget as HTMLElement).contains(related)) return
  if (dragOverFolderPath.value === folderPath) {
    dragOverFolderPath.value = null
  }
  if (dragExpandTimer) {
    clearTimeout(dragExpandTimer)
    dragExpandTimer = null
  }
}

const onFolderDrop = async (event: DragEvent, folderPath: string) => {
  event.preventDefault()
  if (dragExpandTimer) {
    clearTimeout(dragExpandTimer)
    dragExpandTimer = null
  }
  dragOverFolderPath.value = null
  const sourcePath = event.dataTransfer?.getData('text/plain') || dragSourcePath.value
  if (!sourcePath) return
  dragSourcePath.value = null

  await workspaceTree.moveWorkspaceFile(sourcePath, folderPath)
}

const onRootDrop = async (event: DragEvent) => {
  event.preventDefault()
  const sourcePath = event.dataTransfer?.getData('text/plain') || dragSourcePath.value
  if (!sourcePath) return
  dragSourcePath.value = null

  const defaultDir = (props.plugin as any)?.getCanvasSettings?.()?.defaultCanvasDirectory ?? ""
  await workspaceTree.moveWorkspaceFile(sourcePath, defaultDir)
}

const onDragEnd = () => {
  dragSourcePath.value = null
  dragOverFolderPath.value = null
  if (dragExpandTimer) {
    clearTimeout(dragExpandTimer)
    dragExpandTimer = null
  }
}

</script>

<style scoped lang="scss" src="./canvas-workspace.scss"></style>

<style scoped lang="scss">
/* 侧边栏（dock）中移除氛围渐变，背景透明以继承主题面板自身绘制的背景色 */
.layout__dockl .canvas-shell,
.layout__dockr .canvas-shell,
.layout__dockt .canvas-shell,
.layout__dockb .canvas-shell {
  background: transparent;
}

/* dock 内采用与思源 / KMind 侧栏一致的原生标题栏与列表样式 */
.canvas-dock {
  padding: 0;
  gap: 0;
}

.layout__dockl .canvas-shell.canvas-dock,
.layout__dockr .canvas-shell.canvas-dock,
.layout__dockt .canvas-shell.canvas-dock,
.layout__dockb .canvas-shell.canvas-dock {
  --canvas-text: var(--b3-theme-on-background);
  --canvas-text-muted: var(--b3-theme-on-background-light, var(--b3-theme-on-surface-light));
  --canvas-inspector-bg: transparent;
  background: transparent;
  border-left: 0;
}

.canvas-dock__header {
  position: relative;
  gap: 4px;
  padding: 0 6px;
  border-bottom: 1px solid var(--b3-theme-surface-lighter, rgba(148, 163, 184, 0.18));
}

.canvas-dock__logo {
  min-width: 0;
  margin: 0 4px 0 2px;
  color: var(--b3-theme-on-background);
  font-size: 13px;
  font-weight: 600;
}

.canvas-dock__actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 2px;
}

.canvas-dock__action.block__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border-radius: var(--b3-border-radius, 6px);
  color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
  opacity: 1;
}

.canvas-dock__action.block__icon:hover {
  color: var(--b3-theme-on-background);
  background: var(--b3-list-icon-hover, var(--b3-list-hover));
}

.canvas-dock__action--active.block__icon {
  color: var(--b3-theme-on-background);
  background: var(--b3-list-icon-hover, var(--b3-list-hover));
}

.canvas-dock__body {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 6px 0 8px;
}

.canvas-dock__sort-menu {
  position: absolute;
  top: 100%;
  right: 8px;
  z-index: 100;
  min-width: 168px;
  padding: 4px 0;
  border: 1px solid var(--b3-border-color);
  border-radius: var(--b3-border-radius, 8px);
  background: var(--b3-theme-surface);
  box-shadow: var(--b3-dialog-shadow, 0 4px 16px rgba(0, 0, 0, 0.16));
}

.canvas-dock__sort-group {
  display: flex;
  flex-direction: column;
}

.canvas-dock__sort-divider {
  height: 1px;
  margin: 4px 0;
  background: var(--b3-border-color);
}

.canvas-dock__sort-item {
  display: flex;
  align-items: center;
  width: 100%;
  padding: 6px 12px;
  border: 0;
  background: transparent;
  color: var(--b3-theme-on-surface);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;

  &:hover {
    background: var(--b3-list-hover);
    color: var(--b3-theme-on-background);
  }

  &--active {
    color: var(--b3-theme-on-background);
    font-weight: 600;
  }
}
</style>

<style lang="scss">
.workspace-context-menu {
  position: fixed;
  z-index: 10000;
  min-width: 160px;
  padding: 4px 0;
  border: 1px solid var(--b3-border-color);
  border-radius: 8px;
  background: var(--b3-theme-surface);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.16);
}

.workspace-context-menu__item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: calc(100% - 8px);
  margin: 0 4px;
  padding: 7px 10px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--b3-theme-on-surface);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  box-sizing: border-box;

  &:hover {
    background: color-mix(in srgb, var(--b3-theme-on-surface) 8%, transparent);
  }

  &--danger {
    color: var(--b3-card-error-color, #c04f2a);

    &:hover {
      background: color-mix(in srgb, var(--b3-card-error-color, #c04f2a) 12%, transparent);
    }
  }
}

.workspace-context-menu__icon {
  width: 14px;
  height: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 14px;
  color: currentColor;
}

.workspace-context-menu__divider {
  height: 1px;
  margin: 4px;
  background: var(--b3-border-color);
}
</style>
