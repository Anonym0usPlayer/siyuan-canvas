<template>
  <div
    ref="canvasShellRef"
    class="canvas-shell"
    data-testid="canvas-shell"
    @dragstart.capture="handleShellCaptureDragStart"
    @dragover.capture="handleShellCaptureDragOver"
  >
    <div
      class="canvas-command-bar"
      data-testid="canvas-command-bar"
      role="toolbar"
      aria-orientation="vertical"
      @pointerdown.stop
      @click.stop
    >
      <div
        class="canvas-command-group"
        data-testid="canvas-command-group-primary"
      >
        <button
          class="canvas-command-trigger"
          data-testid="canvas-command-palette-trigger"
          :aria-label="t('commandPaletteOpen')"
          :data-tooltip="t('commandPaletteOpen')"
          type="button"
          @pointerdown.stop
          @click.stop="commandPaletteOpen = true"
        >
          <CanvasIcon
            name="search"
            :size="18"
          />
        </button>
        <button
          class="canvas-command-trigger"
          data-testid="canvas-command-settings"
          :aria-label="t('toolbarSettings')"
          :data-tooltip="t('toolbarSettings')"
          type="button"
          @pointerdown.stop
          @click.stop="editor.openSettings()"
        >
          <CanvasIcon
            name="settings"
            :size="18"
          />
        </button>
      </div>
      <div
        class="canvas-command-group"
        data-testid="canvas-command-group-viewport"
      >
        <button
          class="canvas-command-trigger"
          data-testid="canvas-command-zoom-in"
          :aria-label="t('toolbarZoomIn')"
          :data-tooltip="t('toolbarZoomIn')"
          type="button"
          @pointerdown.stop
          @click.stop="editor.zoomIn()"
        >
          <CanvasIcon
            name="zoom-in"
            :size="18"
          />
        </button>
        <button
          class="canvas-command-trigger"
          data-testid="canvas-command-zoom-actual"
          :aria-label="t('toolbarZoomActual')"
          :data-tooltip="t('toolbarZoomActual')"
          type="button"
          @pointerdown.stop
          @click.stop="editor.zoomToActualSize()"
        >
          <CanvasIcon
            name="reset-viewport"
            :size="18"
          />
        </button>
        <button
          class="canvas-command-trigger"
          data-testid="canvas-command-zoom-fit"
          :aria-label="t('toolbarZoomFit')"
          :data-tooltip="t('toolbarZoomFit')"
          type="button"
          @pointerdown.stop
          @click.stop="editor.zoomToFit()"
        >
          <CanvasIcon
            name="fit-view"
            :size="18"
          />
        </button>
        <button
          class="canvas-command-trigger"
          data-testid="canvas-command-zoom-out"
          :aria-label="t('toolbarZoomOut')"
          :data-tooltip="t('toolbarZoomOut')"
          type="button"
          @pointerdown.stop
          @click.stop="editor.zoomOut()"
        >
          <CanvasIcon
            name="zoom-out"
            :size="18"
          />
        </button>
      </div>
      <div
        class="canvas-command-group"
        data-testid="canvas-command-group-history"
      >
        <button
          class="canvas-command-trigger"
          data-testid="canvas-command-undo"
          :aria-label="t('toolbarUndo')"
          :data-tooltip="t('toolbarUndo')"
          type="button"
          :disabled="editor.readonly || !editor.canUndo"
          @pointerdown.stop
          @click.stop="editor.undo()"
        >
          <CanvasIcon
            name="undo"
            :size="18"
          />
        </button>
        <button
          class="canvas-command-trigger"
          data-testid="canvas-command-redo"
          :aria-label="t('toolbarRedo')"
          :data-tooltip="t('toolbarRedo')"
          type="button"
          :disabled="editor.readonly || !editor.canRedo"
          @pointerdown.stop
          @click.stop="editor.redo()"
        >
          <CanvasIcon
            name="redo"
            :size="18"
          />
        </button>
      </div>
      <div
        class="canvas-command-group"
        data-testid="canvas-command-group-help"
      >
        <button
          class="canvas-command-trigger"
          data-testid="canvas-command-help"
          :aria-label="t('toolbarHelp')"
          :data-tooltip="t('toolbarHelp')"
          type="button"
          @pointerdown.stop
          @click.stop="showHelpDialog()"
        >
          <CanvasIcon
            name="help"
            :size="18"
          />
        </button>
      </div>
    </div>

    <div
      class="workspace workspace--inspector-collapsed"
    >
      <section
        ref="stageRef"
        class="stage"
        :class="{
          'stage--readonly': editor.readonly,
          'stage--presentation-mask': editor.presentation.isActive && plugin.getCanvasSettings().presentationStyle === 'mask'
        }"
        :style="{
          '--canvas-grid-dot-size': `${editor.viewport.scale}px`,
          '--canvas-grid-offset-x': `${editor.viewport.x}px`,
          '--canvas-grid-offset-y': `${editor.viewport.y}px`,
          '--canvas-grid-size': `${CANVAS_GRID_UNIT * editor.viewport.scale}px`,
          '--presentation-mask-opacity': (plugin.getCanvasSettings?.()?.presentationMaskOpacity ?? 60) / 100
        }"
        @pointerdown="handleStagePointerDown"
        @dblclick="handleStageDoubleClick"
        @paste="handleStagePaste"
        @wheel="editor.handleStageWheel"
        @contextmenu.prevent
        @dragover="editor.handleStageDragOver"
        @dragenter.prevent
        @drop.prevent="editor.handleStageDrop"
      >
        <div
          v-if="editor.state.conflict"
          class="conflict-banner"
          role="alert"
          data-testid="conflict-banner"
        >
          <div class="conflict-banner__body">
            <strong class="conflict-banner__title">{{ t('conflictBannerTitle') }}</strong>
            <span class="conflict-banner__description">{{ t('conflictBannerDescription') }}</span>
          </div>
          <div class="conflict-banner__actions">
            <button
              class="conflict-banner__button"
              type="button"
              @click="editor.loadConflictVersion"
            >
              {{ t('conflictBannerLoadDisk') }}
            </button>
            <button
              class="conflict-banner__button conflict-banner__button--primary"
              type="button"
              @click="editor.overwriteConflictVersion"
            >
              {{ t('conflictBannerOverwrite') }}
            </button>
          </div>
        </div>
        <div
          class="stage__world"
          :class="{
            'canvas-presentation-active': editor.presentation.isActive && plugin.getCanvasSettings().presentationStyle === 'mask'
          }"
          :style="{
            height: `${editor.board.height}px`,
            transform: `translate(${editor.viewport.x}px, ${editor.viewport.y}px) scale(${editor.viewport.scale})`,
            width: `${editor.board.width}px`,
          }"
        >
          <svg
            class="stage__edges"
            :height="editor.board.height"
            :viewBox="`0 0 ${editor.board.width} ${editor.board.height}`"
            :width="editor.board.width"
          >
            <defs>
              <marker
                id="canvas-edge-arrow"
                markerHeight="14"
                markerUnits="userSpaceOnUse"
                markerWidth="14"
                orient="auto"
                refX="11"
                refY="7"
                viewBox="0 0 14 14"
              >
                <path
                  d="M 1.5 1.5 L 12 7 L 1.5 12.5 L 4.75 7 z"
                  fill="currentColor"
                />
              </marker>
              <marker
                id="canvas-edge-arrow-end"
                markerHeight="14"
                markerUnits="userSpaceOnUse"
                markerWidth="14"
                orient="auto"
                refX="11"
                refY="7"
                viewBox="0 0 14 14"
              >
                <path
                  d="M 1.5 1.5 L 12 7 L 1.5 12.5 L 4.75 7 z"
                  fill="currentColor"
                />
              </marker>
              <marker
                id="canvas-edge-arrow-start"
                markerHeight="14"
                markerUnits="userSpaceOnUse"
                markerWidth="14"
                orient="auto-start-reverse"
                refX="11"
                refY="7"
                viewBox="0 0 14 14"
              >
                <path
                  d="M 1.5 1.5 L 12 7 L 1.5 12.5 L 4.75 7 z"
                  fill="currentColor"
                />
              </marker>
            </defs>
            <g
              v-for="edge in editor.state.document.edges"
              :key="`path-${edge.id}`"
            >
              <path
                class="stage__edge"
                :class="{
                  'stage__edge--selected': editor.state.selectedEdgeId === edge.id,
                  'stage__edge--related': editor.isRelatedEdge?.(edge.id) ?? false,
                }"
                :d="editor.getEdgePath(edge)"
                fill="none"
                :marker-start="resolveEdgeStartMarker(edge.startArrow ?? false)"
                :marker-end="resolveEdgeEndMarker(edge.endArrow ?? true)"
                stroke="#6b7280"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2.5"
                :style="getEdgeStrokeStyle(edge)"
                @click.stop="editor.selectEdge(edge.id)"
              />
            </g>
            <path
              v-if="editor.connectionDraft.visible"
              class="stage__edge stage__edge--draft"
              :d="editor.getConnectionDraftPath()"
              fill="none"
              marker-end="url(#canvas-edge-arrow)"
              stroke="#3b82f6"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2.5"
            />
            <path
              v-if="editor.edgeReconnectDraft.visible"
              class="stage__edge stage__edge--draft"
              data-testid="edge-reconnect-draft"
              :d="editor.getEdgeReconnectDraftPath()"
              fill="none"
              :marker-start="editor.edgeReconnectDraft.endpoint === 'from' ? 'url(#canvas-edge-arrow-start)' : undefined"
              :marker-end="editor.edgeReconnectDraft.endpoint === 'to' ? 'url(#canvas-edge-arrow-end)' : undefined"
              stroke="#3b82f6"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2.5"
            />
            <g
              v-for="edge in editor.state.document.edges"
              :key="`label-${edge.id}`"
            >
              <text
                v-if="edge.label"
                class="stage__edge-label"
                :class="{ 'stage__edge-label--related': editor.isRelatedEdge?.(edge.id) ?? false }"
                :x="editor.getEdgeLabelPosition(edge).x"
                :y="editor.getEdgeLabelPosition(edge).y"
                :style="getEdgeLabelStyle(edge)"
                @click.stop="editor.selectEdge(edge.id)"
              >
                {{ edge.label }}
              </text>
            </g>
          </svg>

          <svg
            v-if="editor.alignmentGuides.visible"
            class="stage__alignment-guides"
            :height="editor.board.height"
            :viewBox="`0 0 ${editor.board.width} ${editor.board.height}`"
            :width="editor.board.width"
          >
            <line
              v-for="guide in editor.alignmentGuides.guides"
              :key="`${guide.axis}-${guide.kind}-${guide.position}`"
              class="stage__alignment-guide"
              :data-testid="`alignment-guide-${guide.axis}`"
              :x1="guide.axis === 'x' ? guide.position - editor.board.left : 0"
              :x2="guide.axis === 'x' ? guide.position - editor.board.left : editor.board.width"
              :y1="guide.axis === 'y' ? guide.position - editor.board.top : 0"
              :y2="guide.axis === 'y' ? guide.position - editor.board.top : editor.board.height"
            />
          </svg>

          <article
            v-for="node in editor.displayNodes"
            :key="node.id"
            class="canvas-node"
            :data-canvas-node-id="node.id"
            :data-canvas-node-type="node.type"
            :class="[
              `canvas-node--${node.type}`,
              {
                'canvas-node--search-current': hasCanvasCurrentSearchMatch(node.id),
                'canvas-node--search-match': hasCanvasSearchMatch(node.id),
                'canvas-node--selected': editor.state.selectedNodeIds.includes(node.id),
                'canvas-node--neighbor-highlight': editor.isRelatedNode?.(node.id) ?? false,
                'canvas-node--no-header': !showNodeHeader,
                'canvas-node--presentation-current': editor.presentation.currentNodeId === node.id,
                'canvas-node--presentation-history': editor.presentation.pathHistory.includes(node.id),
                'canvas-node--presentation-next': editor.presentation.availableNextNodes.includes(node.id),
                'canvas-node--group-collapsed': node.type === 'group' && node.collapsed,
              },
            ]"
            :style="getCanvasNodeStyle(node)"
            draggable="false"
            @pointerdown.stop="handleNodePointerDown(node, $event)"
            @mousedown.stop
            @click.stop="handleNodeClick(node, $event)"
            @dblclick.stop="handleNodeDoubleClick(node)"
            @wheel.passive="handleNodeWheel($event)"
            @mouseenter="handleNodeMouseEnter(node.id)"
            @mouseleave="handleNodeMouseLeave(node.id)"
            @dragstart.stop.prevent="handleNodeDragStart"
          >
            <header
              v-if="node.type !== 'group' && showNodeHeader"
              class="canvas-node__header"
              data-drag-handle="true"
              draggable="false"
            >
              <CanvasIcon
                class="canvas-node__header-icon"
                :name="getNodeHeaderIconName(node)"
                :size="14"
              />
              <span class="canvas-node__header-title" draggable="false">{{ getNodeHeaderTitle(node) }}</span>
              <a
                v-if="node.type === 'link' && node.url"
                class="canvas-node__header-action"
                :href="node.url"
                target="_blank"
                rel="noopener noreferrer"
                :title="t('linkCardOpenInBrowser')"
                @click.stop
                @pointerdown.stop
              >↗</a>
            </header>
            <div
              v-if="node.type !== 'group' || !node.collapsed"
              class="canvas-node__body"
              :class="{ 'canvas-node__body--selectable': node.type === 'text' || node.type === 'link' }"
            >
              <template v-if="shouldRenderNodeContent(node)">
                <template v-if="node.type === 'text'">
                <textarea
                  v-if="editingNodeId === node.id"
                  :ref="setEditingTextareaRef"
                  v-model="editingMarkdown"
                  class="canvas-node__editor"
                  @blur="commitTextNodeEditing"
                  @keydown="handleMarkdownEditorKeydown"
                />
                <div
                  v-else
                  v-native-render
                  class="canvas-node__content markdown-preview"
                  data-canvas-field="text"
                  v-html="renderCanvasTextNodeContent(node)"
                />
              </template>
              <template v-else-if="node.type === 'file'">
                <div v-native-render data-canvas-field="note">
                  <CanvasFileCard
                    :canvas-thumbnail-view-box="getCanvasThumbnailViewBox(editor.getFileNodePreview(node).thumbnail)"
                    :document-preview-html="getFileCardDocumentPreviewHtml(node)"
                    :image-src="getFileCardImageSource(node)"
                    :node="node"
                    :preview="editor.getFileNodePreview(node)"
                    :show-detail="shouldShowFileCardDetail(node)"
                    :show-helper="shouldShowFileCardHelper(node)"
                    :show-headline="shouldShowFileCardHeadline(node)"
                    :tooltip="getFileCardTooltip(node)"
                    @image-error="handleFileCardImageError"
                    @preview-image-error="handleFileCardPreviewImageError"
                  />
                </div>
              </template>
              <template v-else-if="node.type === 'link'">
                <textarea
                  v-if="editingNodeId === node.id"
                  :ref="setEditingTextareaRef"
                  v-model="editingMarkdown"
                  class="canvas-node__editor"
                  @blur="commitTextNodeEditing"
                />
                <div
                  v-else
                  class="link-card"
                >
                  <div class="link-card__iframe-wrapper">
                    <iframe
                      :key="getLinkIframeKey(node)"
                      :src="getLinkNodeUrl(node)"
                      class="link-card__iframe"
                      :class="{ 'link-card__iframe--bilibili': isBilibiliLinkNode(node) }"
                      :style="getLinkIframeStyle(node)"
                      width="100%"
                      height="100%"
                      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation"
                      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                      loading="lazy"
                      @error="onLinkIframeError(node.id)"
                    />
                    <!-- 未选中时遮罩拦截 iframe 抢焦点；选中后才允许直接交互 -->
                    <div
                      v-if="!editor.state.selectedNodeIds.includes(node.id)"
                      class="link-card__shield"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </template>
              <template v-else-if="node.type === 'query'">
                <!-- 编辑状态：SQL 输入表单 -->
                <div
                  v-if="editingNodeId === node.id"
                  class="canvas-node__query-editor"
                  @pointerdown.stop
                >
                  <label class="query-editor__label">
                    <span>SQL 语句</span>
                    <textarea
                      v-model="editingQuerySql"
                      class="query-editor__textarea"
                      placeholder="SELECT * FROM blocks WHERE ..."
                      @keydown.stop
                    />
                  </label>
                  <div class="query-editor__row">
                    <label class="query-editor__input-group">
                      <span>自动刷新 (秒, 0代表手动)</span>
                      <input
                        v-model.number="editingQueryInterval"
                        type="number"
                        min="0"
                        class="query-editor__input"
                        @keydown.stop
                      />
                    </label>
                    <label class="query-editor__input-group">
                      <span>最大结果数</span>
                      <input
                        v-model.number="editingQueryMaxResults"
                        type="number"
                        min="1"
                        class="query-editor__input"
                        @keydown.stop
                      />
                    </label>
                  </div>
                  <div class="query-editor__buttons">
                    <button
                      class="query-editor__btn query-editor__btn--cancel"
                      type="button"
                      @click.stop="cancelQueryEditing"
                    >
                      取消
                    </button>
                    <button
                      class="query-editor__btn query-editor__btn--save"
                      type="button"
                      @click.stop="saveQueryEditing(node)"
                    >
                      保存
                    </button>
                  </div>
                </div>

                <!-- 正常展示状态 -->
                <div v-else class="canvas-node__query-view">
                  <header class="canvas-node__query-header">
                    <div class="query-header__left">
                      <CanvasIcon
                        class="query-header__icon"
                        name="search"
                        :size="14"
                      />
                      <span class="query-header__title">SQL 查询结果</span>
                      <span
                        v-if="queryResultsMap[node.id]"
                        class="query-header__count-badge"
                        title="查询结果数量"
                      >
                        {{ queryResultsMap[node.id].length }}
                      </span>
                      <span
                        v-if="node.refreshInterval && node.refreshInterval > 0"
                        class="query-header__badge"
                        title="已启用定时自动刷新"
                      >
                        ⏱️ {{ node.refreshInterval }}s
                      </span>
                    </div>
                    <div class="query-header__right">
                      <button
                        class="query-header__btn"
                        title="立即刷新"
                        type="button"
                        :disabled="queryLoadingMap[node.id]"
                        @click.stop="fetchQueryResult(node)"
                        @pointerdown.stop
                      >
                        <CanvasIcon
                          class="query-header__btn-icon"
                          :class="{ 'query-header__btn-icon--rotating': queryLoadingMap[node.id] }"
                          name="refresh"
                          :size="12"
                        />
                      </button>
                      <button
                        class="query-header__btn"
                        title="编辑 SQL"
                        type="button"
                        @click.stop="startQueryEditing(node)"
                        @pointerdown.stop
                      >
                        <CanvasIcon
                          class="query-header__btn-icon"
                          name="edit"
                          :size="12"
                        />
                      </button>
                    </div>
                  </header>
                  
                  <div class="canvas-node__query-content">
                    <!-- Loading 状态 -->
                    <div v-if="queryLoadingMap[node.id] && (!queryResultsMap[node.id] || !queryResultsMap[node.id].length)" class="query-status-info">
                      <div class="query-loading-spinner" />
                      <span>正在执行 SQL 查询...</span>
                    </div>

                    <!-- 错误状态 -->
                    <div v-else-if="queryErrorsMap[node.id]" class="query-error-info">
                      <span class="query-error-title">SQL 执行失败:</span>
                      <span class="query-error-msg">{{ queryErrorsMap[node.id] }}</span>
                    </div>

                    <!-- 空结果状态 -->
                    <div v-else-if="!queryResultsMap[node.id] || !queryResultsMap[node.id].length" class="query-status-info">
                      <span>无符合条件的查询结果</span>
                    </div>

                    <!-- 正常结果列表 -->
                    <div v-else class="query-results-list">
                      <div
                        v-for="(block, idx) in queryResultsMap[node.id]"
                        :key="block.id"
                        class="query-result-item"
                        draggable="true"
                        @pointerdown.stop
                        @dragstart="handleQueryResultDragStart($event, block.id, node.id)"
                      >
                        <div class="query-result-item__index-wrapper">
                          <div class="query-result-item__index">{{ idx + 1 }}</div>
                          <span
                            class="query-result-item__badge"
                            :class="block.type === 'd' ? 'query-result-item__badge--doc' : 'query-result-item__badge--block'"
                          >
                            {{ block.type === 'd' ? '文档' : '块' }}
                          </span>
                        </div>
                        <div class="query-result-item__body markdown-preview" v-html="block.renderedHtml" />
                      </div>
                    </div>
                  </div>
                </div>
              </template>
              <template v-else />
            </template>
            <div v-else class="canvas-node__content-skeleton" aria-hidden="true" />
          </div>
            <template v-if="node.type === 'group'">
              <div v-if="node.collapsed" class="canvas-node__group-collapsed-header" @dblclick.stop="editor.toggleGroupCollapse(node.id)">
                <CanvasIcon
                  class="canvas-node__group-collapsed-icon"
                  name="group"
                  :size="16"
                />
                <span class="canvas-node__group-collapsed-label">{{ node.label || '未命名群组' }}</span>
                <span class="canvas-node__group-collapsed-badge">{{ node.collapsedNodes?.length || 0 }}</span>
              </div>
              <template v-else>
                <textarea
                  v-if="editingNodeId === node.id"
                  :ref="setEditingTextareaRef"
                  v-model="editingMarkdown"
                  class="canvas-node__group-label canvas-node__group-label-editor"
                  @blur="commitTextNodeEditing"
                />
                <div
                  v-else
                  class="canvas-node__group-label"
                  data-canvas-field="label"
                  :style="getCanvasNodeContentStyle(node)"
                >
                  <span v-html="renderCanvasGroupLabel(node)" />
                </div>
              </template>
            </template>
            <template v-if="shouldRenderNodeHandles(node)">
              <button
                v-for="side in editor.sides"
                :key="`anchor-${node.id}-${side}`"
                class="canvas-node__anchor"
                :class="[
                  `canvas-node__anchor--${side}`,
                  { 'canvas-node__anchor--active': editor.isConnectionTarget(node.id, side) },
                ]"
                :data-testid="`node-anchor-${side}`"
                type="button"
                @pointerdown.stop.prevent="editor.startConnectionDrag(node, side, $event)"
              />
              <button
                v-for="segment in NODE_RESIZE_SEGMENTS"
                :key="`resize-${node.id}-${segment.id}`"
                class="canvas-node__resize-handle"
                :class="`canvas-node__resize-handle--${segment.id}`"
                :data-testid="`node-resize-${segment.id}`"
                type="button"
                @pointerdown.stop.prevent="editor.startResize(node, segment.side, $event)"
              />
              <button
                class="canvas-node__resize-corner"
                data-testid="node-resize-corner"
                type="button"
                @pointerdown.stop.prevent="editor.startCornerResize(node, $event)"
              >
                <svg class="resize-grip-icon" viewBox="0 0 10 10" width="10" height="10">
                  <path d="M8 2 L2 8 M9 5 L5 9 M9 8 L8 9" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" fill="none" />
                </svg>
              </button>
            </template>
          </article>

          <svg
            class="stage__edges stage__edges--interactive"
            data-canvas-png-export-ignore="true"
            :height="editor.board.height"
            :viewBox="`0 0 ${editor.board.width} ${editor.board.height}`"
            :width="editor.board.width"
          >
            <g
              v-for="edge in editor.state.document.edges"
              :key="`interactive-${edge.id}`"
            >
              <path
                class="stage__edge stage__edge--overlay"
                :class="{
                  'stage__edge--hovered': hoveredEdgeId === edge.id,
                  'stage__edge--selected': editor.state.selectedEdgeId === edge.id,
                  'stage__edge--related': editor.isRelatedEdge?.(edge.id) ?? false,
                  'stage__edge--visible': hoveredEdgeId === edge.id || editor.state.selectedEdgeId === edge.id || Boolean(editor.isRelatedEdge?.(edge.id)),
                  'stage__edge--presentation-path': editor.presentation.isActive && presentationPathNodeIds.includes(edge.fromNode) && presentationPathNodeIds.includes(edge.toNode) && presentationPathNodeIds.indexOf(edge.fromNode) < presentationPathNodeIds.indexOf(edge.toNode),
                  'stage__edge--presentation-next': editor.presentation.isActive && editor.presentation.currentNodeId === edge.fromNode && editor.presentation.availableNextNodes.includes(edge.toNode)
                }"
                :d="editor.getEdgePath(edge)"
                fill="none"
                :marker-start="resolveEdgeStartMarker(edge.startArrow ?? false)"
                :marker-end="resolveEdgeEndMarker(edge.endArrow ?? true)"
                :style="getEdgeStrokeStyle(edge)"
                :data-testid="`edge-overlay-${edge.id}`"
              />
              <path
                class="stage__edge stage__edge--hit-area"
                :d="editor.getEdgePath(edge)"
                fill="none"
                :data-testid="`edge-hit-area-${edge.id}`"
                @mouseenter="setHoveredEdge(edge.id)"
                @mouseleave="clearHoveredEdge(edge.id)"
                @pointerdown.stop
                @click.stop="handleEdgeClick(edge.id)"
              />
            </g>
          </svg>
        </div>

        <div
          v-if="editor.selectionBox.visible"
          class="stage__selection-box"
          :style="{
            height: `${editor.selectionBox.height}px`,
            left: `${editor.selectionBox.x}px`,
            top: `${editor.selectionBox.y}px`,
            width: `${editor.selectionBox.width}px`,
          }"
          data-testid="selection-box"
        />

        <button
          v-if="editor.selectedEdgeHandlePositions"
          class="edge-endpoint-handle"
          data-testid="edge-endpoint-from"
          type="button"
          :style="{
            left: `${editor.selectedEdgeHandlePositions.from.x}px`,
            top: `${editor.selectedEdgeHandlePositions.from.y}px`,
          }"
          @pointerdown.stop.prevent="editor.startEdgeEndpointDrag('from', $event)"
        />

        <button
          v-if="editor.selectedEdgeHandlePositions"
          class="edge-endpoint-handle"
          data-testid="edge-endpoint-to"
          type="button"
          :style="{
            left: `${editor.selectedEdgeHandlePositions.to.x}px`,
            top: `${editor.selectedEdgeHandlePositions.to.y}px`,
          }"
          @pointerdown.stop.prevent="editor.startEdgeEndpointDrag('to', $event)"
        />

        <div
          v-if="editor.edgeToolbar.visible && !editor.readonly"
          :ref="setEdgeToolbarRef"
          class="edge-toolbar selection-toolbar"
          :class="[
            `selection-toolbar--${editor.edgeToolbar.placement}`,
            `selection-toolbar--${selectionToolbarThemeMode}`,
          ]"
          :style="{
            left: `${editor.edgeToolbar.x}px`,
            top: `${editor.edgeToolbar.y}px`,
          }"
          data-testid="edge-toolbar"
          @click.stop
          @pointerdown.stop
        >
          <button
            class="selection-toolbar__button"
            data-testid="edge-toolbar-delete"
            :aria-label="SELECTION_TOOLBAR_TOOLTIPS.delete"
            :data-tooltip="SELECTION_TOOLBAR_TOOLTIPS.delete"
            type="button"
            @click.stop="editor.deleteSelection"
          >
              <CanvasIcon class="selection-toolbar__icon" name="delete" />
          </button>
          <div class="selection-toolbar__menu">
            <button
              class="selection-toolbar__button"
              :class="{ 'selection-toolbar__button--active': editor.edgeToolbarPopover === 'color' }"
              data-testid="edge-toolbar-color"
              :aria-label="SELECTION_TOOLBAR_TOOLTIPS.color"
              :data-tooltip="SELECTION_TOOLBAR_TOOLTIPS.color"
              type="button"
              @click.stop="editor.toggleEdgePopover('color')"
            >
              <CanvasIcon class="selection-toolbar__icon" name="color" />
            </button>
            <div
              v-if="editor.edgeToolbarPopover === 'color'"
              class="selection-toolbar__popover selection-toolbar__popover--colors"
              role="menu"
              data-testid="edge-color-palette"
              @click.stop
              @pointerdown.stop
            >
              <button
                v-for="color in editor.edgeColorOptions"
                :key="`edge-color-${color}`"
                class="selection-toolbar__swatch"
                :class="{ 'selection-toolbar__swatch--active': activeEdgeColor === color }"
                :data-testid="`edge-color-${color}`"
                :style="getSelectionColorStyle(color)"
                :aria-label="`${t('selectionToolbarColor')} ${color}`"
                :aria-pressed="activeEdgeColor === color"
                type="button"
                @click.stop="editor.applyEdgeColor(color)"
              />
              <button
                class="selection-toolbar__swatch selection-toolbar__swatch--clear"
                :class="{ 'selection-toolbar__swatch--active': activeEdgeColor === CLEAR_SELECTION_COLOR }"
                data-testid="edge-color-clear"
                :style="getSelectionColorStyle(CLEAR_SELECTION_COLOR)"
                :aria-label="t('selectionToolbarClearColor')"
                :aria-pressed="activeEdgeColor === CLEAR_SELECTION_COLOR"
                :title="t('selectionToolbarClearColor')"
                type="button"
                @click.stop="editor.applyEdgeColor(CLEAR_SELECTION_COLOR)"
              />
              <button
                v-if="lastCustomColor"
                class="selection-toolbar__swatch"
                :class="{ 'selection-toolbar__swatch--active': activeEdgeColor === lastCustomColor }"
                data-testid="edge-color-custom-last"
                :style="getSelectionColorStyle(lastCustomColor)"
                :aria-label="t('selectionToolbarLastCustomColor') || '最近自定义颜色'"
                :aria-pressed="activeEdgeColor === lastCustomColor"
                type="button"
                @click.stop="editor.applyEdgeColor(lastCustomColor)"
              />
              <button
                v-else
                class="selection-toolbar__swatch selection-toolbar__swatch--custom-empty"
                data-testid="edge-color-custom-empty"
                :aria-label="t('selectionToolbarCustomColorEmpty') || '未设置自定义颜色'"
                type="button"
                @click.stop="triggerCustomColorPicker('edge', $event)"
              >
                +
              </button>
              <button
                class="selection-toolbar__swatch selection-toolbar__swatch--picker"
                data-testid="edge-color-picker"
                :aria-label="t('selectionToolbarCustomColorPicker') || '自定义选色器'"
                type="button"
                @click.stop="triggerCustomColorPicker('edge', $event)"
              />
            </div>
          </div>
          <button
            class="selection-toolbar__button"
            data-testid="edge-toolbar-center"
            :aria-label="SELECTION_TOOLBAR_TOOLTIPS.center"
            :data-tooltip="SELECTION_TOOLBAR_TOOLTIPS.center"
            type="button"
            @click.stop="editor.centerEdgeInViewport"
          >
            <CanvasIcon class="selection-toolbar__icon" name="focus" />
          </button>
          <div
            class="selection-toolbar__menu"
            data-testid="edge-toolbar-direction"
          >
            <button
              class="selection-toolbar__button"
              :class="{ 'selection-toolbar__button--active': editor.edgeToolbarPopover === 'direction' }"
              data-testid="edge-toolbar-direction-trigger"
              type="button"
              :aria-label="t('edgeToolbarDirection')"
              :data-tooltip="t('edgeToolbarDirection')"
              @click.stop="editor.toggleEdgePopover('direction')"
            >
              <CanvasIcon class="selection-toolbar__icon" name="edge-direction" />
            </button>
            <div
              v-if="editor.edgeToolbarPopover === 'direction'"
              class="selection-toolbar__popover selection-toolbar__popover--layout"
              role="menu"
              data-testid="edge-direction-menu"
              @click.stop
              @pointerdown.stop
            >
              <button
                class="selection-toolbar__menu-button"
                :class="{ 'selection-toolbar__menu-button--active': editor.selectedEdgeDirectionMode === 'none' }"
                data-testid="edge-toolbar-direction-none"
                type="button"
                @click.stop="editor.updateSelectedEdgeDirection('none')"
              >
                <CanvasIcon
                  class="selection-toolbar__menu-icon"
                  :name="EDGE_DIRECTION_ICON_NAMES.none"
                />
                {{ t("edgeDirectionNone") }}
              </button>
              <button
                class="selection-toolbar__menu-button"
                :class="{ 'selection-toolbar__menu-button--active': editor.selectedEdgeDirectionMode === 'single' }"
                data-testid="edge-toolbar-direction-single"
                type="button"
                @click.stop="editor.updateSelectedEdgeDirection('single')"
              >
                <CanvasIcon
                  class="selection-toolbar__menu-icon"
                  :name="EDGE_DIRECTION_ICON_NAMES.single"
                />
                {{ t("edgeDirectionSingle") }}
              </button>
              <button
                class="selection-toolbar__menu-button"
                :class="{ 'selection-toolbar__menu-button--active': editor.selectedEdgeDirectionMode === 'both' }"
                data-testid="edge-toolbar-direction-both"
                type="button"
                @click.stop="editor.updateSelectedEdgeDirection('both')"
              >
                <CanvasIcon
                  class="selection-toolbar__menu-icon"
                  :name="EDGE_DIRECTION_ICON_NAMES.both"
                />
                {{ t("edgeDirectionBoth") }}
              </button>
            </div>
          </div>
          <button
            class="selection-toolbar__button"
            data-testid="edge-toolbar-edit-label"
            :aria-label="t('edgeToolbarEditLabel')"
            :data-tooltip="t('edgeToolbarEditLabel')"
            type="button"
            @click.stop="editor.startEdgeLabelEditing"
          >
            <CanvasIcon class="selection-toolbar__icon" name="edge-label" />
          </button>
        </div>

        <input
          v-if="editor.editingEdgeLabelId && editor.edgeLabelEditorPosition"
          ref="edgeLabelInputRef"
          :value="editor.edgeLabelDraft"
          class="edge-label-editor"
          data-testid="edge-label-editor"
          :style="{
            left: `${editor.edgeLabelEditorPosition.x}px`,
            top: `${editor.edgeLabelEditorPosition.y}px`,
          }"
          @blur="editor.submitEdgeLabelEditing"
          @input="editor.updateEditingEdgeLabel(valueFromEvent($event))"
          @keydown="handleEdgeLabelEditorKeydown"
        >

        <div
          v-if="editor.bottomToolbarVisible && !editor.readonly"
          class="bottom-toolbar"
          data-testid="bottom-toolbar"
          :style="{
            '--selection-toolbar-tooltip-bg': 'var(--canvas-floating-tooltip-bg)',
            '--selection-toolbar-tooltip-border': 'var(--canvas-floating-border)',
            '--selection-toolbar-tooltip-text': 'var(--canvas-floating-tooltip-text)',
          }"
          @click.stop
          @pointerdown.stop
        >
          <button
            class="bottom-toolbar__button"
            data-testid="bottom-toolbar-text"
            :aria-label="t('bottomToolbarText')"
            :data-tooltip="t('bottomToolbarText')"
            type="button"
            @click.stop="editor.addNode('text')"
          >
            <CanvasIcon
              class="bottom-toolbar__icon"
              name="text"
              :size="20"
            />
          </button>
          <button
            class="bottom-toolbar__button"
            data-testid="bottom-toolbar-file"
            :aria-label="t('bottomToolbarFile')"
            :data-tooltip="t('bottomToolbarFile')"
            type="button"
            @click.stop="editor.openFilePickerDialog"
          >
            <CanvasIcon
              class="bottom-toolbar__icon"
              name="file"
              :size="20"
            />
          </button>
          <button
            class="bottom-toolbar__button"
            data-testid="bottom-toolbar-group"
            :aria-label="t('bottomToolbarGroup')"
            :data-tooltip="t('bottomToolbarGroup')"
            type="button"
            @click.stop="editor.addNode('group')"
          >
            <CanvasIcon
              class="bottom-toolbar__icon"
              name="group"
              :size="20"
            />
          </button>
          <button
            v-if="isAiBuildButtonVisible"
            class="bottom-toolbar__button"
            data-testid="bottom-toolbar-ai-build"
            :aria-label="t('bottomToolbarAiBuild')"
            :data-tooltip="t('bottomToolbarAiBuild')"
            type="button"
            :disabled="isAiBuilding"
            @click.stop="handleAiBuild"
          >
            <CanvasIcon
              class="bottom-toolbar__icon"
              :class="{ 'bottom-toolbar__icon--busy': isAiBuilding }"
              name="ai-build"
              :size="20"
            />
          </button>
        </div>

        <div
          v-if="editor.selectionToolbar.visible && !editor.readonly && !editingNodeId"
          :ref="setSelectionToolbarRef"
          class="selection-toolbar"
          :class="[
            `selection-toolbar--${editor.selectionToolbar.placement}`,
            `selection-toolbar--${selectionToolbarThemeMode}`,
          ]"
          :data-theme-mode="selectionToolbarThemeMode"
          :style="{
            left: `${editor.selectionToolbar.x}px`,
            top: `${editor.selectionToolbar.y}px`,
          }"
          data-testid="selection-toolbar"
          @click.stop
          @pointerdown.stop
        >
          <button
            v-if="canPlayPresentation"
            class="selection-toolbar__button"
            data-testid="selection-toolbar-play"
            :aria-label="t('selectionToolbarPlay')"
            :data-tooltip="t('selectionToolbarPlay')"
            type="button"
            @click.stop="editor.presentation.start(editor.state.selectedNodeIds[0])"
          >
            <CanvasIcon
              class="selection-toolbar__icon"
              name="play"
            />
          </button>

          <button
            class="selection-toolbar__button"
            data-testid="selection-toolbar-delete"
            :aria-label="SELECTION_TOOLBAR_TOOLTIPS.delete"
            :data-tooltip="SELECTION_TOOLBAR_TOOLTIPS.delete"
            type="button"
            @click.stop="editor.deleteSelection"
          >
            <CanvasIcon
              class="selection-toolbar__icon"
              name="delete"
            />
          </button>
          <div class="selection-toolbar__menu">
            <button
              class="selection-toolbar__button"
              :class="{ 'selection-toolbar__button--active': editor.selectionToolbarPopover === 'color' }"
              :aria-label="SELECTION_TOOLBAR_TOOLTIPS.color"
              :data-tooltip="SELECTION_TOOLBAR_TOOLTIPS.color"
              :aria-haspopup="'menu'"
              :aria-expanded="editor.selectionToolbarPopover === 'color'"
              data-testid="selection-toolbar-color"
              type="button"
              @click.stop="editor.toggleSelectionPopover('color')"
            >
              <CanvasIcon
                class="selection-toolbar__icon"
                name="color"
              />
            </button>
            <div
              v-if="editor.selectionToolbarPopover === 'color'"
              class="selection-toolbar__popover selection-toolbar__popover--colors"
              role="menu"
              data-testid="selection-color-palette"
              @click.stop
              @pointerdown.stop
            >
              <button
                v-for="color in editor.selectionColors"
                :key="color"
                class="selection-toolbar__swatch"
                :class="{ 'selection-toolbar__swatch--active': activeSelectionColor === color }"
                :data-testid="`selection-color-${color}`"
                :style="getSelectionColorStyle(color)"
                :aria-label="`${t('selectionToolbarColor')} ${color}`"
                :aria-pressed="activeSelectionColor === color"
                type="button"
                @click.stop="editor.applySelectionColor(color)"
              />
              <button
                class="selection-toolbar__swatch selection-toolbar__swatch--clear"
                :class="{ 'selection-toolbar__swatch--active': activeSelectionColor === CLEAR_SELECTION_COLOR }"
                data-testid="selection-color-clear"
                :style="getSelectionColorStyle(CLEAR_SELECTION_COLOR)"
                :aria-label="t('selectionToolbarClearColor')"
                :aria-pressed="activeSelectionColor === CLEAR_SELECTION_COLOR"
                :title="t('selectionToolbarClearColor')"
                type="button"
                @click.stop="editor.applySelectionColor(CLEAR_SELECTION_COLOR)"
              />
              <button
                v-if="lastCustomColor"
                class="selection-toolbar__swatch"
                :class="{ 'selection-toolbar__swatch--active': activeSelectionColor === lastCustomColor }"
                data-testid="selection-color-custom-last"
                :style="getSelectionColorStyle(lastCustomColor)"
                :aria-label="t('selectionToolbarLastCustomColor') || '最近自定义颜色'"
                :aria-pressed="activeSelectionColor === lastCustomColor"
                type="button"
                @click.stop="editor.applySelectionColor(lastCustomColor)"
              />
              <button
                v-else
                class="selection-toolbar__swatch selection-toolbar__swatch--custom-empty"
                data-testid="selection-color-custom-empty"
                :aria-label="t('selectionToolbarCustomColorEmpty') || '未设置自定义颜色'"
                type="button"
                @click.stop="triggerCustomColorPicker('selection', $event)"
              >
                +
              </button>
              <button
                class="selection-toolbar__swatch selection-toolbar__swatch--picker"
                data-testid="selection-color-picker"
                :aria-label="t('selectionToolbarCustomColorPicker') || '自定义选色器'"
                type="button"
                @click.stop="triggerCustomColorPicker('selection', $event)"
              />
            </div>
          </div>
          <button
            class="selection-toolbar__button"
            data-testid="selection-toolbar-center"
            :aria-label="SELECTION_TOOLBAR_TOOLTIPS.center"
            :data-tooltip="SELECTION_TOOLBAR_TOOLTIPS.center"
            type="button"
            @click.stop="editor.centerSelectionInViewport"
          >
            <CanvasIcon
              class="selection-toolbar__icon"
              name="focus"
            />
          </button>
          <button
            v-if="isAiSearchButtonVisible"
            class="selection-toolbar__button"
            :class="{ 'selection-toolbar__button--loading': isAiSearching }"
            data-testid="selection-toolbar-ai-search"
            :aria-label="t('selectionToolbarAiSearch') || 'AI 探索'"
            :data-tooltip="t('selectionToolbarAiSearch') || 'AI 探索'"
            type="button"
            :disabled="isAiSearching"
            @click.stop="handleAiSearch"
          >
            <CanvasIcon
              v-if="!isAiSearching"
              class="selection-toolbar__icon"
              name="ai-search"
            />
            <CanvasIcon
              v-else
              class="selection-toolbar__icon"
              name="loading-spinner"
            />
          </button>
          <button
            v-if="canSprout"
            class="selection-toolbar__button"
            :class="{ 'selection-toolbar__button--active': editor.selectionToolbarPopover === 'sprout' }"
            data-testid="selection-toolbar-sprout"
            :aria-label="t('selectionToolbarSprout')"
            :data-tooltip="t('selectionToolbarSprout')"
            type="button"
            @click.stop="handleSproutClick"
          >
            <CanvasIcon
              class="selection-toolbar__icon"
              name="sprout"
            />
          </button>
          <button
            v-if="editor.canConvertSelectionToDocument && editor.selectedNodeCount === 1"
            class="selection-toolbar__button"
            data-testid="selection-toolbar-convert"
            :aria-label="SELECTION_TOOLBAR_TOOLTIPS.convert"
            :data-tooltip="SELECTION_TOOLBAR_TOOLTIPS.convert"
            type="button"
            @click.stop="editor.convertSelectionToDocument"
          >
            <CanvasIcon
              class="selection-toolbar__icon"
              name="convert"
            />
          </button>
          <button
            v-if="editor.selectedNodeCount === 1 && editor.selectedNode"
            class="selection-toolbar__button"
            data-testid="selection-toolbar-edit"
            :aria-label="SELECTION_TOOLBAR_TOOLTIPS.edit"
            :data-tooltip="SELECTION_TOOLBAR_TOOLTIPS.edit"
            type="button"
            @click.stop="handleToolbarEdit"
          >
            <CanvasIcon
              class="selection-toolbar__icon"
              name="edit"
            />
          </button>
          <template v-else-if="editor.selectedNodeCount > 1">
            <button
              v-if="editor.canConvertSelectionToDocument"
              class="selection-toolbar__button"
              data-testid="selection-toolbar-convert"
              :aria-label="SELECTION_TOOLBAR_TOOLTIPS.convert"
              :data-tooltip="SELECTION_TOOLBAR_TOOLTIPS.convert"
              type="button"
              @click.stop="editor.convertSelectionToDocument"
            >
              <CanvasIcon
                class="selection-toolbar__icon"
                name="convert"
              />
            </button>

            <div class="selection-toolbar__menu">
              <button
                class="selection-toolbar__button"
                :class="{ 'selection-toolbar__button--active': editor.selectionToolbarPopover === 'layout' }"
                :aria-label="SELECTION_TOOLBAR_TOOLTIPS.align"
                :data-tooltip="SELECTION_TOOLBAR_TOOLTIPS.align"
                :aria-haspopup="'menu'"
                :aria-expanded="editor.selectionToolbarPopover === 'layout'"
                data-testid="selection-toolbar-align"
                type="button"
                @click.stop="editor.toggleSelectionPopover('layout')"
              >
                <CanvasIcon
                  class="selection-toolbar__icon"
                  name="align"
                />
              </button>
              <div
                v-if="editor.selectionToolbarPopover === 'layout'"
                class="selection-toolbar__popover selection-toolbar__popover--layout"
                role="menu"
                data-testid="selection-layout-menu"
                @click.stop
                @pointerdown.stop
              >
                <button
                  v-for="layoutAction in editor.selectionLayoutActions"
                  :key="layoutAction.action"
                  class="selection-toolbar__menu-button"
                  :data-testid="`selection-layout-action-${layoutAction.action}`"
                  :data-tooltip="layoutAction.label"
                  type="button"
                  @click.stop="editor.applySelectionLayout(layoutAction.action)"
                >
                  <CanvasIcon
                    class="selection-toolbar__menu-icon"
                    :name="SELECTION_LAYOUT_ICON_NAMES[layoutAction.action]"
                  />
                  {{ layoutAction.label }}
                </button>
              </div>
            </div>
          </template>
          <div class="selection-toolbar__menu">
            <button
              class="selection-toolbar__button"
              :class="{ 'selection-toolbar__button--active': editor.selectionToolbarPopover === 'more' }"
              :aria-label="SELECTION_TOOLBAR_TOOLTIPS.more"
              :data-tooltip="SELECTION_TOOLBAR_TOOLTIPS.more"
              :aria-haspopup="'menu'"
              :aria-expanded="editor.selectionToolbarPopover === 'more'"
              data-testid="selection-toolbar-more"
              type="button"
              @click.stop="editor.toggleSelectionPopover('more')"
            >
              <CanvasIcon
                class="selection-toolbar__icon"
                name="more"
              />
            </button>
            <div
              v-if="editor.selectionToolbarPopover === 'more'"
              class="selection-toolbar__popover selection-toolbar__popover--more"
              role="menu"
              data-testid="selection-more-menu"
              @click.stop
              @pointerdown.stop
            >
              <button
                class="selection-toolbar__menu-button"
                data-testid="selection-more-duplicate"
                type="button"
                @click.stop="editor.duplicateSelection(); editor.closeSelectionPopover()"
              >
                <CanvasIcon
                  class="selection-toolbar__menu-icon"
                  name="copy"
                />
                {{ SELECTION_TOOLBAR_TOOLTIPS.duplicate }}
              </button>
              <button
                v-if="editor.canConvertSelectionToDocument"
                class="selection-toolbar__menu-button"
                data-testid="selection-more-convert"
                type="button"
                @click.stop="editor.convertSelectionToDocument(); editor.closeSelectionPopover()"
              >
                <CanvasIcon
                  class="selection-toolbar__menu-icon"
                  name="convert"
                />
                {{ SELECTION_TOOLBAR_TOOLTIPS.convert }}
              </button>
              <button
                v-if="editor.canConvertSelectionToText"
                class="selection-toolbar__menu-button"
                data-testid="selection-more-convert-to-text"
                type="button"
                @click.stop="editor.convertSelectionToText(); editor.closeSelectionPopover()"
              >
                <CanvasIcon
                  class="selection-toolbar__menu-icon"
                  name="convert-to-text"
                />
                {{ SELECTION_TOOLBAR_TOOLTIPS.convertToText }}
              </button>
              <button
                v-if="editor.selectedNodeCount > 1"
                class="selection-toolbar__menu-button"
                data-testid="selection-more-create-group"
                type="button"
                @click.stop="editor.createGroupFromSelection(); editor.closeSelectionPopover()"
              >
                <CanvasIcon
                  class="selection-toolbar__menu-icon"
                  name="group"
                />
                {{ SELECTION_TOOLBAR_TOOLTIPS.createGroup }}
              </button>
              <button
                v-if="selectedSingleGroupNode"
                class="selection-toolbar__menu-button"
                data-testid="selection-more-toggle-group-collapse"
                type="button"
                @click.stop="editor.toggleGroupCollapse(selectedSingleGroupNode.id); editor.closeSelectionPopover()"
              >
                <CanvasIcon
                  class="selection-toolbar__menu-icon"
                  :name="selectedSingleGroupNode.collapsed ? 'unfold' : 'fold'"
                />
                {{ selectedSingleGroupNode.collapsed ? '展开群组' : '折叠群组' }}
              </button>
              <button
                v-if="editor.canRefreshSelectedSiyuanNode"
                class="selection-toolbar__menu-button"
                data-testid="selection-more-refresh"
                type="button"
                @click.stop="editor.refreshSelectedSiyuanNode(); editor.closeSelectionPopover()"
              >
                <CanvasIcon
                  class="selection-toolbar__menu-icon"
                  name="refresh"
                />
                {{ SELECTION_TOOLBAR_TOOLTIPS.refresh }}
              </button>
              <button
                v-if="editor.canRelayoutConnectedNodes"
                class="selection-toolbar__menu-button"
                data-testid="selection-more-relayout"
                type="button"
                @click.stop="editor.relayoutConnectedNodes(); editor.closeSelectionPopover()"
              >
                <CanvasIcon
                  class="selection-toolbar__menu-icon"
                  name="relayout"
                />
                {{ SELECTION_TOOLBAR_TOOLTIPS.relayout }}
              </button>
              <button
                v-if="editor.canDecomposeSelectedDocument"
                class="selection-toolbar__menu-button"
                data-testid="selection-more-decompose"
                type="button"
                @click.stop="editor.decomposeSelectedDocument(); editor.closeSelectionPopover()"
              >
                <CanvasIcon
                  class="selection-toolbar__menu-icon"
                  name="decompose"
                />
                {{ SELECTION_TOOLBAR_TOOLTIPS.decompose }}
              </button>
            </div>
          </div>
        </div>

        <div
          v-if="editor.selectionToolbarPopover === 'sprout'"
          class="selection-toolbar__popover selection-toolbar__popover--sprout"
          :style="sproutPopoverStyle"
          @click.stop
          @pointerdown.stop
          @wheel.passive.stop
        >
          <div class="sprout-popover__title">
            <span>{{ t('sproutTitle') }}</span>
          </div>
          <div v-if="editor.sproutLoading" class="sprout-popover__loading">
            <div class="sprout-spinner"></div>
            <span>{{ t('sproutLoading') }}</span>
          </div>
          <div v-else-if="sproutRelations.inlinks.length === 0 && sproutRelations.outlinks.length === 0 && sproutRelations.children.length === 0" class="sprout-popover__empty">
            <span>{{ t('sproutNoLinks') }}</span>
          </div>
          <div v-else class="sprout-popover__body">
            <!-- 入链分组 -->
            <div v-if="sproutRelations.inlinks.length > 0" class="sprout-popover__group">
              <div class="sprout-popover__group-header" @click="toggleSproutGroupExpand('inlinks')">
                <span class="sprout-group-title">
                  <CanvasIcon
                    class="sprout-chevron"
                    :class="{ 'sprout-chevron--expanded': sproutGroupsExpanded.inlinks }"
                    name="chevron-right"
                  />
                  {{ t('sproutInlinks') }} ({{ sproutRelations.inlinks.length }})
                </span>
                <div class="sprout-group-actions" @click.stop>
                  <span @click="editor.setAllSproutItemsSelected('inlinks', true)">{{ t('sproutSelectAll') }}</span>
                  <span @click="editor.setAllSproutItemsSelected('inlinks', false)">{{ t('sproutDeselectAll') }}</span>
                </div>
              </div>
              <div v-show="sproutGroupsExpanded.inlinks" class="sprout-popover__list">
                <label
                  v-for="item in sproutRelations.inlinks"
                  :key="item.id"
                  class="sprout-popover__item"
                >
                  <input
                    type="checkbox"
                    :checked="item.checked"
                    @change="editor.toggleSproutItemSelect('inlinks', item.id)"
                  />
                  <span class="sprout-item-title" :title="item.title">{{ item.title }}</span>
                </label>
              </div>
            </div>

            <!-- 出链分组 -->
            <div v-if="sproutRelations.outlinks.length > 0" class="sprout-popover__group">
              <div class="sprout-popover__group-header" @click="toggleSproutGroupExpand('outlinks')">
                <span class="sprout-group-title">
                  <CanvasIcon
                    class="sprout-chevron"
                    :class="{ 'sprout-chevron--expanded': sproutGroupsExpanded.outlinks }"
                    name="chevron-right"
                  />
                  {{ t('sproutOutlinks') }} ({{ sproutRelations.outlinks.length }})
                </span>
                <div class="sprout-group-actions" @click.stop>
                  <span @click="editor.setAllSproutItemsSelected('outlinks', true)">{{ t('sproutSelectAll') }}</span>
                  <span @click="editor.setAllSproutItemsSelected('outlinks', false)">{{ t('sproutDeselectAll') }}</span>
                </div>
              </div>
              <div v-show="sproutGroupsExpanded.outlinks" class="sprout-popover__list">
                <label
                  v-for="item in sproutRelations.outlinks"
                  :key="item.id"
                  class="sprout-popover__item"
                >
                  <input
                    type="checkbox"
                    :checked="item.checked"
                    @change="editor.toggleSproutItemSelect('outlinks', item.id)"
                  />
                  <span class="sprout-item-title" :title="item.title">{{ item.title }}</span>
                </label>
              </div>
            </div>

            <!-- 子文档分组 -->
            <div v-if="sproutRelations.children.length > 0" class="sprout-popover__group">
              <div class="sprout-popover__group-header" @click="toggleSproutGroupExpand('children')">
                <span class="sprout-group-title">
                  <CanvasIcon
                    class="sprout-chevron"
                    :class="{ 'sprout-chevron--expanded': sproutGroupsExpanded.children }"
                    name="chevron-right"
                  />
                  {{ t('sproutChildDocs') }} ({{ sproutRelations.children.length }})
                </span>
                <div class="sprout-group-actions" @click.stop>
                  <span @click="editor.setAllSproutItemsSelected('children', true)">{{ t('sproutSelectAll') }}</span>
                  <span @click="editor.setAllSproutItemsSelected('children', false)">{{ t('sproutDeselectAll') }}</span>
                </div>
              </div>
              <div v-show="sproutGroupsExpanded.children" class="sprout-popover__list">
                <label
                  v-for="item in sproutRelations.children"
                  :key="item.id"
                  class="sprout-popover__item"
                >
                  <input
                    type="checkbox"
                    :checked="item.checked"
                    @change="editor.toggleSproutItemSelect('children', item.id)"
                  />
                  <span class="sprout-item-title" :title="item.title">{{ item.title }}</span>
                </label>
              </div>
            </div>

            <!-- 大数量限额提示 -->
            <div
              v-if="sproutRelations.inlinks.length > 10 || sproutRelations.outlinks.length > 10 || sproutRelations.children.length > 10"
              class="sprout-popover__limit-warning"
            >
              {{ t('sproutLimitWarning') }}
            </div>
          </div>
          <div v-if="!editor.sproutLoading && (sproutRelations.inlinks.length > 0 || sproutRelations.outlinks.length > 0 || sproutRelations.children.length > 0)" class="sprout-popover__footer">
            <button type="button" class="sprout-btn--cancel" @click="editor.closeSelectionPopover">{{ t('dialogCancel') }}</button>
            <button type="button" class="sprout-btn--primary" @click="editor.executeSprout">{{ t('sproutConfirm') }}</button>
          </div>
        </div>

        <CanvasMinimap
          v-if="showCanvasThumbnails"
          :editor="editor"
        />

        <button
          type="button"
          class="canvas-zoom-indicator"
          :title="t('toolbarZoomActual')"
          :aria-label="t('toolbarZoomActual')"
          data-testid="zoom-indicator"
          @click="editor.zoomToActualSize()"
        >
          {{ Math.round((editor.viewport?.scale ?? 1) * 100) }}%
        </button>

        <div
          v-if="editor.isRelayouting"
          class="canvas-relayout-overlay"
          data-testid="relayout-overlay"
        >
          <div class="canvas-relayout-spinner" />
          <span class="canvas-relayout-text">{{ t('relayoutComputing') }}</span>
        </div>

        <CanvasPngExportDialog
          :visible="pngExportDialogVisible"
          :loading="pngExportLoading"
          v-model:png-export-range="pngExportRange"
          v-model:png-export-background-mode="pngExportBackgroundMode"
          v-model:png-export-custom-color="pngExportCustomColor"
          :t="t"
          @close="closePngExportDialog"
          @confirm="confirmPngExport"
        />

        <div
          v-if="editor.filePickerDialog.visible"
          class="canvas-dialog-backdrop"
          data-testid="file-picker-dialog"
          @click.self="editor.closeFilePickerDialog"
        >
          <div
            class="canvas-dialog"
            @wheel.passive.stop
          >
            <div class="canvas-dialog__header">
              <h2>{{ t("filePickerDialogTitle") }}</h2>
            </div>
            <label class="canvas-dialog__field">
              <span>{{ t("filePickerSearchLabel") }}</span>
              <input
                ref="filePickerInputRef"
                :value="editor.filePickerDialog.query"
                class="canvas-dialog__control"
                @input="editor.updateFilePickerQuery(valueFromEvent($event))"
                @keydown="onFilePickerKeyDown"
              >
            </label>
            <div ref="filePickerOptionsRef" class="canvas-node-picker__options">
              <template v-for="group in getFilePickerGroups()" :key="group.kind">
                <div class="canvas-node-picker__group-header">{{ getFilePickerGroupLabel(group.kind) }}</div>
                <button
                  v-for="result in group.items"
                  :key="`file-picker-${result.kind}-${result.path}`"
                  :class="['canvas-node-picker__option', { 'canvas-node-picker__option--active': getFilePickerFlatIndex(result) === filePickerActiveIndex }]"
                  :data-testid="`file-picker-option-${result.kind}`"
                  type="button"
                  @click="editor.selectFilePickerResult(result)"
                  @mouseenter="filePickerActiveIndex = getFilePickerFlatIndex(result)"
                >
                  <span class="canvas-node-picker__option-kind">{{ getFilePickerKindLabel(result.kind) }}</span>
                  <strong v-html="highlightText(result.title, editor.filePickerDialog.query)" />
                  <span v-html="highlightText(result.subtitle, editor.filePickerDialog.query)" />
                </button>
              </template>
            </div>
          </div>
        </div>
      </section>

    </div>

    <CanvasCommandPalette
      :open="commandPaletteOpen"
      :editor="editor"
      :t="t"
      :export-png="openPngExportDialog"
      :show-help="showHelpDialog"
      :build-with-ai="isAiBuildButtonVisible ? handleAiBuild : undefined"
      @close="commandPaletteOpen = false"
    />

    <CanvasPresentationController :editor="editor" />

    <input
      ref="fileInputRef"
      accept=".canvas,application/json"
      class="visually-hidden"
      type="file"
      @change="handleImport"
    >
    <input
      ref="customColorInputRef"
      type="color"
      :style="customColorInputStyle"
      @change="onCustomColorChange"
    >
  </div>
</template>

<script setup lang="ts">
import type { Plugin } from "siyuan"
import { showMessage } from "siyuan"
import { sql } from "@/api"
import type { CanvasQueryNode } from "@/canvas/types"
import { createQueryNodeRuntime } from "@/canvas/query-node-runtime"
import type {
  CanvasPngExportBackgroundMode,
  CanvasPngExportRange,
} from "@/canvas/png-export"

import {
  computed,
  isRef,
  nextTick,
  onActivated,
  onDeactivated,
  onBeforeUnmount,
  onMounted,
  ref,
  unref,
  watch,
} from "vue"
import type { CanvasTabBootstrap } from "@/main"
import { CANVAS_GRID_UNIT } from "@/canvas/grid"
import { useCanvasEditor } from "@/canvas/use-canvas-editor"
import {
  CanvasIcon,
} from "@/components/canvas/canvas-icon"
import type { CanvasIconName } from "@/components/canvas/canvas-icon"
import {
  EDGE_DIRECTION_ICON_NAMES,
  SELECTION_LAYOUT_ICON_NAMES,
  createSelectionToolbarTooltips,
} from "@/components/canvas/canvas-selection-toolbar-icon"
import CanvasCommandPalette from "@/components/canvas/CanvasCommandPalette.vue"
import { openHelpDialog } from "@/canvas/help-dialog"
import CanvasFileCard from "@/components/canvas/CanvasFileCard.vue"
import CanvasMinimap from "@/components/canvas/CanvasMinimap.vue"
import CanvasPresentationController from "@/components/canvas/CanvasPresentationController.vue"
import CanvasPngExportDialog from "@/components/canvas/CanvasPngExportDialog.vue"
import {
  CLEAR_SELECTION_COLOR,
  getCanvasNodeContentStyle as resolveCanvasNodeContentStyle,
  getCanvasNodeStyle as buildCanvasNodeStyle,
  getSelectionColorStyle as resolveSelectionColorStyle,
  selectionColorStyles,
} from "@/components/canvas/canvas-workspace-display"
import { useCanvasWorkspaceBehavior } from "@/components/canvas/use-canvas-workspace-behavior"
import { createCanvasI18n } from "@/i18n/canvas"
import type {
  CanvasEdge,
  CanvasNode,
  CanvasSide,
} from "@/canvas/types"
import {
  markCanvasSearchTextRanges,
  renderCanvasSearchMarkedText,
  type CanvasSearchDecoration,
} from "@/canvas/search-bridge"
import {
  applyFilePreviewImageOverrides,
  getFilePreviewImageCandidates,
  getNextFilePreviewImageSource,
} from "@/canvas/file-preview-fallbacks"
import type { CanvasFilePickerOption } from "@/canvas/file-picker-dialog"
import { applyMarkdownIndent } from "@/canvas/markdown-indent"
import { getVideoEmbedUrl } from "@/canvas/markdown-preview"
import { triggerNativeProtyleRender } from "@/canvas/protyle-native-render"
import { collectUpstreamContext, requestAiSearch } from "@/canvas/ai-search-helper"
import { aiBuildCardText, layoutAiBuildGraph, requestAiBuild } from "@/canvas/ai-build-helper"
import { openAiSearchPromptDialog } from "@/canvas/ai-search-prompt-dialog"
import { canvasAiConfigFromSettings, resolveCanvasAiConfig, tryResolveCanvasAiConfig } from "@/canvas/ai-protocol"
import { findNonOverlappingPosition } from "@/canvas/node-overlap"
import { createCanvasNode, createCanvasEdge, getCanvasSelectionBounds } from "@/canvas/document"
import {
  computeViewportVisibleBounds,
  isNodeInViewportBounds,
} from "@/canvas/viewport-culling"

const vNativeRender = {
  mounted(el: HTMLElement) {
    triggerNativeProtyleRender(el)
  },
  updated(el: HTMLElement) {
    triggerNativeProtyleRender(el)
  },
}

const props = defineProps<{
  bootstrap: CanvasTabBootstrap
  plugin: Plugin
  setTitle: (title: string) => void
}>()

const t = createCanvasI18n((props.plugin as Plugin & { i18n?: Record<string, string> }).i18n)
const editor = useCanvasEditor(props.plugin, props.bootstrap, props.setTitle)

const bindEditorToPlugin = () => {
  if (props.plugin && (props.plugin as any).activeEditor) {
    (props.plugin as any).activeEditor.value = editor
  }
}

const unbindEditorFromPlugin = () => {
  if (props.plugin && (props.plugin as any).activeEditor && (props.plugin as any).activeEditor.value === editor) {
    (props.plugin as any).activeEditor.value = null
  }
}

onMounted(bindEditorToPlugin)
onActivated(bindEditorToPlugin)
onBeforeUnmount(unbindEditorFromPlugin)
onDeactivated(unbindEditorFromPlugin)
const fileInputRef = isRef(editor.fileInputRef)
  ? editor.fileInputRef
  : ref<HTMLInputElement>()

watch(fileInputRef, (el) => {
  if (isRef(editor.fileInputRef) && editor.fileInputRef !== fileInputRef) {
    editor.fileInputRef.value = el
  }
})
const stageRef = editor.stageRef ?? ref<HTMLElement>()
const SELECTION_TOOLBAR_TOOLTIPS = createSelectionToolbarTooltips(t)
const {
  activeSelectionColor,
  canvasShellRef,
  commitTextNodeEditing,
  editingMarkdown,
  editingNodeId,
  handleImport,
  handleNodeDoubleClick,
  handleToolbarEdit,
  selectionToolbarThemeMode,
  setEdgeToolbarRef,
  setEditingTextareaRef,
  setSelectionToolbarRef,
} = useCanvasWorkspaceBehavior(editor, {
  onStartQueryEditing: (node) => {
    startQueryEditing(node as Parameters<typeof startQueryEditing>[0])
  },
})
const edgeLabelInputRef = ref<HTMLInputElement>()
const fileCardImageOverrides = ref<Record<string, string>>({})
const fileCardPreviewImageOverrides = ref<Record<string, Record<string, string>>>({})
const fileCardImageBlobUrls = ref<Record<string, string>>({})
const textMarkdownImageBlobUrls = ref<Record<string, string>>({})
const hoveredEdgeId = ref("")
const hoveredNodeId = ref("")

function shouldRenderNodeHandles(node: CanvasNode): boolean {
  if (node.collapsed) {
    return false
  }
  // 节点总数较少（<= 20）时保持全量显示，保证小画布即时可见性与已有测试兼容
  if (editor.state.document.nodes.length <= 20) {
    return true
  }
  // 大规模节点场景下按需渲染：仅在选中、悬浮或连线目标候选时挂载把手
  return (
    editor.state.selectedNodeIds.includes(node.id) ||
    hoveredNodeId.value === node.id ||
    editor.isConnectionTarget(node.id, "top") ||
    editor.isConnectionTarget(node.id, "right") ||
    editor.isConnectionTarget(node.id, "bottom") ||
    editor.isConnectionTarget(node.id, "left")
  )
}

function handleNodeMouseEnter(nodeId: string) {
  hoveredNodeId.value = nodeId
}

function handleNodeMouseLeave(nodeId: string) {
  if (hoveredNodeId.value === nodeId) {
    hoveredNodeId.value = ""
  }
}

const viewportVisibleBounds = computed(() => {
  const stage = stageRef?.value
  if (!stage || stage.clientWidth <= 0 || stage.clientHeight <= 0) {
    return null
  }
  const board = unref(editor.board)
  const viewport = unref(editor.viewport)
  if (!board || !viewport) {
    return null
  }
  return computeViewportVisibleBounds(
    viewport,
    board,
    { clientWidth: stage.clientWidth, clientHeight: stage.clientHeight },
    400,
  )
})

function shouldRenderNodeContent(node: CanvasNode): boolean {
  // 1. 节点总数较少时（<= 20）保持全量渲染，兼顾小规模操作与已有单测兼容
  if (editor.state.document.nodes.length <= 20) {
    return true
  }
  // 2. 正在编辑的节点必须完整渲染
  if (editingNodeId.value === node.id) {
    return true
  }
  // 3. 当前被选中的节点必须完整渲染
  if (editor.state.selectedNodeIds.includes(node.id)) {
    return true
  }
  // 4. 当前搜索高亮命中的节点完整渲染
  if (hasCanvasSearchMatch(node.id)) {
    return true
  }
  // 5. 演示模式相关的节点完整渲染
  if (
    editor.presentation.isActive &&
    (editor.presentation.currentNodeId === node.id ||
      editor.presentation.availableNextNodes.includes(node.id))
  ) {
    return true
  }
  // 6. 若容器尺寸尚未初始化（如部分单测环境 clientWidth === 0），安全保底渲染
  const bounds = viewportVisibleBounds.value
  if (!bounds) {
    return true
  }
  // 7. AABB 碰撞检测视口裁剪
  return isNodeInViewportBounds(node, bounds)
}
const pngExportBackgroundMode = ref<CanvasPngExportBackgroundMode>("white")
const pngExportCustomColor = ref("#ffffff")
const pngExportDialogVisible = ref(false)
const pngExportLoading = ref(false)
const pngExportRange = ref<CanvasPngExportRange>("full")

const lastCustomColor = ref<string | null>(localStorage.getItem("siyuan-canvas-last-custom-color"))

function setLastCustomColor(color: string) {
  lastCustomColor.value = color
  localStorage.setItem("siyuan-canvas-last-custom-color", color)
}

// SQL 动态智能节点运行时
const {
  queryResultsMap,
  queryErrorsMap,
  queryLoadingMap,
  editingQuerySql,
  editingQueryInterval,
  editingQueryMaxResults,
  fetchQueryResult,
  startQueryEditing,
  cancelQueryEditing,
  saveQueryEditing,
  handleQueryResultDragStart,
  cleanup: cleanupQueryRuntime,
} = createQueryNodeRuntime({
  getNodes: () => editor.state.document.nodes,
  updateNodeField: editor.updateNodeField,
  updateNodeFields: editor.updateNodeFields,
  editingNodeId,
  renderMarkdown: editor.getRenderedMarkdown,
  processRenderedHtml: (html) => {
    for (const source of collectWorkspaceStorageImages(html)) {
      void loadTextMarkdownImageBlobUrl(source)
    }
    return applyTextMarkdownImageBlobUrls(html)
  },
  executeSql: sql,
  showMessage,
  t: (key) => t(key as any),
})

const isAiSearching = ref(false)

const isAiConfigured = computed(() => {
  const activeConfig = (props.plugin as any).activeAiConfig?.value
  const settings = editor.settings || {}
  return Boolean(tryResolveCanvasAiConfig(activeConfig) || tryResolveCanvasAiConfig(canvasAiConfigFromSettings(settings)))
})

const isAiSearchButtonVisible = computed(() => {
  if (!editor.settings?.enableAiSearch) {
    return false
  }
  if (!isAiConfigured.value) {
    return false
  }
  if (editor.state.selectedNodeIds.length !== 1) {
    return false
  }
  const selectedId = editor.state.selectedNodeIds[0]
  const node = editor.state.document.nodes.find((n) => n.id === selectedId)
  if (!node) {
    return false
  }
  return node.type === "text"
})

const isAiBuilding = ref(false)

const isAiBuildButtonVisible = computed(() => Boolean(editor.settings?.enableAiSearch) && isAiConfigured.value)

let aiSearchRunId = 0
let aiSearchAbortController: AbortController | null = null

function cancelActiveAiSearch() {
  aiSearchRunId++
  aiSearchAbortController?.abort()
  aiSearchAbortController = null
  isAiSearching.value = false
}

async function handleAiSearch() {
  if (isAiSearching.value) return

  const selectedId = editor.state.selectedNodeIds[0]
  if (!selectedId) return

  const targetNode = editor.state.document.nodes.find(n => n.id === selectedId)
  if (!targetNode || targetNode.type !== "text") return

  const sourceFilePath = editor.filePath
  const promptInput = await openAiSearchPromptDialog({
    title: t("aiSearchDialogTitle") || "AI 探索",
    hint: t("aiSearchDialogHint") || "请输入探索方向或具体要求（可选），直接确认将按默认规则发散：",
    placeholder: t("aiSearchDialogPlaceholder") || "例如：核心概念推演、潜在风险分析、下一步实施方案等...",
    confirmLabel: t("aiSearchDialogConfirm") || "开始探索",
    cancelLabel: t("aiSearchDialogCancel") || "取消",
  })

  // 用户点击取消或关闭窗口，中止本次探索
  if (promptInput === null) {
    return
  }

  if (editor.filePath !== sourceFilePath || !editor.state.document.nodes.some(n => n.id === selectedId)) {
    return
  }

  const runId = ++aiSearchRunId
  const abortController = new AbortController()
  aiSearchAbortController = abortController
  isAiSearching.value = true
  const loadingMsgId = showMessage(t("aiSearchLoading") || "正在为您进行 AI 探索，请稍候...", 0)

  try {
    // 1. 获取 API 配置（优先使用 API 旋钮接管配置，其次使用本地设置）
    const activeConfig = (props.plugin as any).activeAiConfig?.value
    let apiConfig
    try {
      apiConfig = tryResolveCanvasAiConfig(activeConfig) || resolveCanvasAiConfig(canvasAiConfigFromSettings(editor.settings || {}))
    }
    catch (err: any) {
      throw new Error(err?.message || t("aiSearchErrorConfig") || "大模型 API 未配置，请前往设置或启用 API 旋钮插件")
    }

    // 2. 收集上下文
    const maxDepth = editor.settings.aiSearchMaxDepth ?? 3
    const maxCards = editor.settings.aiSearchMaxCards ?? 10
    const { collected, relations, targetNode: collectedTarget } = await collectUpstreamContext(
      selectedId,
      editor.state.document.nodes,
      editor.state.document.edges,
      maxDepth,
      maxCards
    )

    if (!collectedTarget) {
      throw new Error("找不到当前选中节点的有效内容")
    }

    // 3. 发送大模型请求
    const cardCount = editor.settings.aiSearchCardCount ?? 3
    const richness = editor.settings.aiSearchContentRichness || "medium"

    const response = await requestAiSearch({
      collected,
      relations,
      targetNode: collectedTarget,
      apiConfig,
      richness,
      cardCount,
      customPrompt: promptInput,
      signal: abortController.signal,
    })

    if (runId !== aiSearchRunId || abortController.signal.aborted || editor.filePath !== sourceFilePath) {
      return
    }

    const latestTargetNode = editor.state.document.nodes.find(n => n.id === selectedId)
    if (!latestTargetNode) {
      return
    }

    // 4. 解析结果并进行排布生成
    const generatedCards = response.cards
    if (!generatedCards || generatedCards.length === 0) {
      throw new Error("模型未生成任何有效卡片")
    }

    const newNodes: CanvasNode[] = []
    const newEdges: CanvasEdge[] = []

    const gapX = 120 // 水平间距
    const gapY = 40  // 垂直间距
    
    // 新生文本卡片的标准宽高（适配三级标题 + 150字概要说明）
    const newCardWidth = 260
    const newCardHeight = 160

    const N = generatedCards.length
    // 计算相对垂直居中的初始 Y
    const startY = latestTargetNode.y + (latestTargetNode.height / 2) - ((N * newCardHeight + (N - 1) * gapY) / 2)
    const targetX = latestTargetNode.x + latestTargetNode.width + gapX

    const currentNodes = [...editor.state.document.nodes]

    for (let i = 0; i < N; i++) {
      const card = generatedCards[i]
      const childNode = createCanvasNode('text') as any
      childNode.text = card.content
      childNode.width = newCardWidth
      childNode.height = newCardHeight

      const initialY = startY + i * (newCardHeight + gapY)
      const position = findNonOverlappingPosition(
        targetX,
        initialY,
        newCardWidth,
        newCardHeight,
        currentNodes,
        newCardHeight + 20
      )

      childNode.x = position.x
      childNode.y = position.y

      newNodes.push(childNode)
      currentNodes.push(childNode) // 立即加入，用于下一个子节点的避障

      // 创建连线从当前选中节点右侧到新节点左侧
      const edge = createCanvasEdge(latestTargetNode.id, childNode.id) as any
      edge.fromSide = 'right'
      edge.toSide = 'left'
      newEdges.push(edge)
    }

    // 批量提交
    editor.commitDocument({
      ...editor.state.document,
      nodes: [...editor.state.document.nodes, ...newNodes],
      edges: [...editor.state.document.edges, ...newEdges],
    })

    // 选中第一个新生成的卡片
    if (newNodes.length > 0) {
      editor.state.selectNode(newNodes[0].id)
    }

    // 提示成功
    const completeText = "AI 探索已完成"
    showMessage(completeText, 3000, "info")
  } catch (err: any) {
    if (abortController.signal.aborted || err?.name === "AbortError") {
      return
    }
    console.error("[AI Search] Exploration failed:", err)
    const errText = t("aiSearchErrorRequest", { error: err.message || String(err) }) || `AI 探索发生错误: ${err.message || String(err)}`
    showMessage(errText, 5000, "error")
  } finally {
    if (aiSearchAbortController === abortController) {
      aiSearchAbortController = null
    }
    // 隐藏等待 Toast 
    if (loadingMsgId) {
      try {
        (loadingMsgId as any)?.remove()
      } catch (e) {
        // 防止由于版本或者环境不同报错
      }
    }
    if (runId === aiSearchRunId) {
      isAiSearching.value = false
    }
  }
}

async function handleAiBuild() {
  if (isAiBuilding.value) return

  const sourceFilePath = editor.filePath
  const topic = await openAiSearchPromptDialog({
    title: t("aiBuildDialogTitle") || "AI 构建画布",
    hint: t("aiBuildDialogHint") || "描述想要的画布主题，AI 会生成卡片与连线的完整结构：",
    placeholder: t("aiBuildDialogPlaceholder") || "例如：把「新项目立项」拆成目标、风险、里程碑三块...",
    confirmLabel: t("aiBuildDialogConfirm") || "开始构建",
    cancelLabel: t("aiSearchDialogCancel") || "取消",
    width: "560px",
  })

  if (topic === null) {
    return
  }

  if (!topic.trim()) {
    showMessage(t("aiBuildEmptyPrompt") || "请先输入画布主题", 3000, "warning")
    return
  }

  if (editor.filePath !== sourceFilePath) {
    return
  }

  isAiBuilding.value = true
  const loadingMsgId: any = showMessage(t("aiBuildLoading") || "正在用 AI 构建画布，请稍候...", 0)

  try {
    const activeConfig = (props.plugin as any).activeAiConfig?.value
    let apiConfig
    try {
      apiConfig = tryResolveCanvasAiConfig(activeConfig) || resolveCanvasAiConfig(canvasAiConfigFromSettings(editor.settings || {}))
    }
    catch (err: any) {
      throw new Error(err?.message || t("aiSearchErrorConfig") || "大模型 API 未配置，请前往设置或启用 API 旋钮插件")
    }

    const graph = await requestAiBuild({ topic, apiConfig, maxNodes: 12 })

    if (editor.filePath !== sourceFilePath) {
      return
    }

    const existingNodes = editor.state.document.nodes
    const contentBounds = getCanvasSelectionBounds(editor.state.document, existingNodes.map(node => node.id))
    const originX = contentBounds ? Math.round(contentBounds.x + contentBounds.width + 160) : 200
    const originY = contentBounds ? Math.round(contentBounds.y) : 200
    const layout = layoutAiBuildGraph(graph, { originX, originY })
    const placementById = new Map(layout.placements.map(placement => [placement.id, placement]))

    const nodeIdBySpecId = new Map<string, string>()
    const newNodes: CanvasNode[] = []

    for (const spec of graph.nodes) {
      const placement = placementById.get(spec.id)
      if (!placement) continue
      const card = createCanvasNode("text") as any
      card.text = aiBuildCardText(spec)
      card.width = placement.width
      card.height = placement.height
      card.x = placement.x
      card.y = placement.y
      if (spec.color) {
        card.color = spec.color
      }
      newNodes.push(card)
      nodeIdBySpecId.set(spec.id, card.id)
    }

    if (!newNodes.length) {
      throw new Error(t("aiBuildEmptyResult") || "模型没有生成任何卡片")
    }

    // 分组框要排在卡片之前，JSON Canvas 中先出现的节点在下层，否则会盖住卡片。
    const groupColors = ["2", "4", "5", "6", "3", "1"]
    const newGroupNodes: CanvasNode[] = layout.groups.map((box, index) => {
      const group = createCanvasNode("group") as any
      group.label = box.label
      group.x = box.x
      group.y = box.y
      group.width = box.width
      group.height = box.height
      group.color = groupColors[index % groupColors.length]
      return group
    })

    const newEdges: CanvasEdge[] = []
    for (const edge of graph.edges) {
      const fromNode = nodeIdBySpecId.get(edge.from)
      const toNode = nodeIdBySpecId.get(edge.to)
      if (!fromNode || !toNode) continue
      const canvasEdge = createCanvasEdge(fromNode, toNode) as any
      // 模型给了方向就用它的，否则保持「从右到左」的水平树习惯。
      canvasEdge.fromSide = edge.fromSide || "right"
      canvasEdge.toSide = edge.toSide || "left"
      if (edge.label) {
        canvasEdge.label = edge.label
      }
      newEdges.push(canvasEdge)
    }

    editor.commitDocument({
      ...editor.state.document,
      nodes: [...existingNodes, ...newGroupNodes, ...newNodes],
      edges: [...editor.state.document.edges, ...newEdges],
    })

    // 选中新生成的整张图并居中，避免用户还要自己平移寻找。
    editor.state.selectNode()
    for (const node of newNodes) {
      editor.state.selectNode(node.id, { additive: true })
    }
    void nextTick(() => editor.centerSelectionInViewport())

    const successText = t("aiBuildSuccess", { count: newNodes.length }) || `AI 已构建 ${newNodes.length} 个卡片`
    if (graph.issues?.length) {
      // 自修后仍有结构问题：结构已落库，只提示用户按需手动整理。
      showMessage(`${successText}；${graph.issues.length} 处结构待整理`, 4000, "warning")
    }
    else {
      showMessage(successText, 3000, "info")
    }
  }
  catch (err: any) {
    console.error("[AI Build] Build failed:", err)
    const errText = t("aiBuildErrorRequest", { error: err?.message || String(err) }) || `AI 构建失败: ${err?.message || String(err)}`
    showMessage(errText, 5000, "error")
  }
  finally {
    if (loadingMsgId) {
      try {
        (loadingMsgId as any)?.remove()
      }
      catch {
        // 不同思源版本 toast 句柄可能不存在
      }
    }
    isAiBuilding.value = false
  }
}

const customColorContext = ref<'selection' | 'edge' | null>(null)
const customColorInputRef = ref<HTMLInputElement | null>(null)
const customColorInputStyle = ref<Record<string, string>>({
  position: 'fixed',
  left: '0px',
  top: '0px',
  width: '0px',
  height: '0px',
  opacity: '0',
  pointerEvents: 'none',
  zIndex: '-1000',
})

function triggerCustomColorPicker(context: 'selection' | 'edge', event?: Event) {
  customColorContext.value = context
  if (event && event.currentTarget && customColorInputRef.value) {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    customColorInputStyle.value = {
      position: 'fixed',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: '1px',
      height: '1px',
      opacity: '0',
      pointerEvents: 'none',
      zIndex: '-1000',
    }
  }
  nextTick(() => {
    if (customColorInputRef.value) {
      customColorInputRef.value.value = lastCustomColor.value || '#3575f0'
      customColorInputRef.value.click()
    }
  })
}

function onCustomColorChange(event: Event) {
  const input = event.target as HTMLInputElement
  const selectedColor = input.value
  if (!selectedColor) return

  setLastCustomColor(selectedColor)

  if (customColorContext.value === 'selection') {
    editor.applySelectionColor(selectedColor)
  } else if (customColorContext.value === 'edge') {
    editor.applyEdgeColor(selectedColor)
  }
  customColorContext.value = null
}

const activeEdgeColor = computed(() => {
  return editor.state.selectedEdgeId && editor.selectedEdge
    ? (editor.selectedEdge.color || CLEAR_SELECTION_COLOR)
    : CLEAR_SELECTION_COLOR
})

const presentationPathNodeIds = computed(() => [
  ...editor.presentation.pathHistory,
  ...(editor.presentation.currentNodeId ? [editor.presentation.currentNodeId] : []),
])

const canPlayPresentation = computed(() => {
  if (editor.state.selectedNodeIds.length !== 1 || editor.state.selectedEdgeId) {
    return false
  }
  const nodeId = editor.state.selectedNodeIds[0]
  return Array.from(editor.state.document.edges.values()).some(e => {
    const hasEndArrow = e.endArrow !== false
    const hasStartArrow = e.startArrow === true
    const isUndirected = !hasEndArrow && !hasStartArrow
    
    const canGoToToNode = hasEndArrow || isUndirected
    const canGoToFromNode = hasStartArrow || isUndirected
    
    return (e.fromNode === nodeId && canGoToToNode) ||
           (e.toNode === nodeId && canGoToFromNode)
  })
})

const SIYUAN_ID_PATTERN = /^\d{14}-[a-z0-9]{7}$/i
function getSproutDocumentId(node: Extract<CanvasNode, { type: "file" }>) {
  if (SIYUAN_ID_PATTERN.test(node.file)) {
    return node.file
  }

  const resolved = editor.getResolvedFileNode(node)
  return resolved.kind === "document" ? resolved.id : null
}

const selectedSingleGroupNode = computed(() => {
  if (editor.selectedNodeCount !== 1) {
    return undefined
  }
  const node = editor.selectedNode
  return node && node.type === "group" ? node : undefined
})

const canSprout = computed(() => {
  if (editor.selectedNodeCount !== 1) {
    return false
  }
  const node = editor.selectedNode
  if (!node || node.type !== "file") {
    return false
  }
  return SIYUAN_ID_PATTERN.test(node.file) || editor.getFileNodePreview(node).kind === "document"
})

function handleSproutClick() {
  if (editor.selectionToolbarPopover === "sprout") {
    editor.toggleSelectionPopover("sprout")
  } else {
    editor.toggleSelectionPopover("sprout")
    const docId = editor.selectedNode?.type === "file" ? getSproutDocumentId(editor.selectedNode) : null
    if (docId) {
      void editor.loadSproutRelations(docId)
    }
  }
}

const sproutGroupsExpanded = ref({
  inlinks: true,
  outlinks: true,
  children: true,
})

function toggleSproutGroupExpand(group: "inlinks" | "outlinks" | "children") {
  sproutGroupsExpanded.value[group] = !sproutGroupsExpanded.value[group]
}

const sproutRelations = computed(() => {
  return editor.sproutRelations || { inlinks: [], outlinks: [], children: [] }
})

const sproutPopoverStyle = computed(() => {
  const bounds = editor.selectionBounds
  const viewport = editor.viewport
  const board = editor.board
  if (!bounds || !board) {
    return { display: "none" }
  }

  // 计算节点在画布面板上的像素坐标与大小
  const rect = {
    x: (bounds.x - board.left) * viewport.scale + viewport.x,
    y: (bounds.y - board.top) * viewport.scale + viewport.y,
    width: bounds.width * viewport.scale,
    height: bounds.height * viewport.scale,
  }

  // 菜单的高度和宽度
  const popoverWidth = 300
  const popoverHeight = 350

  // 计算居中位置
  const left = rect.x + rect.width / 2 - popoverWidth / 2
  const top = rect.y + rect.height / 2 - popoverHeight / 2

  const style = {
    position: "absolute" as const,
    left: `${Math.round(left)}px`,
    top: `${Math.round(top)}px`,
    width: `${popoverWidth}px`,
    height: `${popoverHeight}px`,
    zIndex: 1000,
  }
  return style
})
const settingsRevision = ref(0)
const MAX_IMAGE_BLOB_CACHE_ENTRIES = 128
const fileCardImageBlobUrlLoads = new Set<string>()
const textMarkdownImageBlobUrlLoads = new Set<string>()
let workspaceUnmounted = false

function setBoundedBlobUrlCache(
  cacheRef: { value: Record<string, string> },
  source: string,
  blobUrl: string,
) {
  if (workspaceUnmounted) {
    URL.revokeObjectURL(blobUrl)
    return
  }

  const next = { ...cacheRef.value }
  if (next[source] && next[source] !== blobUrl) {
    URL.revokeObjectURL(next[source])
  }
  delete next[source]
  next[source] = blobUrl

  const keys = Object.keys(next)
  while (keys.length > MAX_IMAGE_BLOB_CACHE_ENTRIES) {
    const oldestKey = keys.shift()
    if (oldestKey) {
      URL.revokeObjectURL(next[oldestKey])
      delete next[oldestKey]
    }
  }
  cacheRef.value = next
}

function revokeAllBlobUrls() {
  for (const blobUrl of Object.values(fileCardImageBlobUrls.value)) {
    URL.revokeObjectURL(blobUrl)
  }
  for (const blobUrl of Object.values(textMarkdownImageBlobUrls.value)) {
    URL.revokeObjectURL(blobUrl)
  }
  fileCardImageBlobUrls.value = {}
  textMarkdownImageBlobUrls.value = {}
}

function isWorkspaceStorageImageSource(source: string): boolean {
  return /^\/data\/storage\/.+\.(?:avif|bmp|gif|jpe?g|png|svg|webp)(?:$|[?#])/i.test(source.trim())
}

async function loadTextMarkdownImageBlobUrl(source: string) {
  if (textMarkdownImageBlobUrls.value[source] || textMarkdownImageBlobUrlLoads.has(source)) {
    return
  }

  const requestFilePath = editor.filePath
  textMarkdownImageBlobUrlLoads.add(source)
  try {
    const response = await fetch("/api/file/getFile", {
      body: JSON.stringify({ path: source }),
      headers: {
        "Content-Type": "application/json",
      },
      method: "POST",
    })
    if (!response.ok || workspaceUnmounted || editor.filePath !== requestFilePath) {
      return
    }

    const blobUrl = URL.createObjectURL(await response.blob())
    if (workspaceUnmounted || editor.filePath !== requestFilePath) {
      URL.revokeObjectURL(blobUrl)
      return
    }
    setBoundedBlobUrlCache(textMarkdownImageBlobUrls, source, blobUrl)
  } catch (error) {
    console.warn("[siyuan-canvas] unable to load text markdown image:", source, error)
  } finally {
    textMarkdownImageBlobUrlLoads.delete(source)
  }
}

async function loadFileCardImageBlobUrl(source: string) {
  if (fileCardImageBlobUrls.value[source] || fileCardImageBlobUrlLoads.has(source)) {
    return
  }

  const requestFilePath = editor.filePath
  fileCardImageBlobUrlLoads.add(source)
  try {
    const response = await fetch("/api/file/getFile", {
      body: JSON.stringify({ path: source }),
      headers: {
        "Content-Type": "application/json",
      },
      method: "POST",
    })
    if (!response.ok || workspaceUnmounted || editor.filePath !== requestFilePath) {
      return
    }

    const blobUrl = URL.createObjectURL(await response.blob())
    if (workspaceUnmounted || editor.filePath !== requestFilePath) {
      URL.revokeObjectURL(blobUrl)
      return
    }
    setBoundedBlobUrlCache(fileCardImageBlobUrls, source, blobUrl)
  } catch (error) {
    console.warn("[siyuan-canvas] unable to load file card image:", source, error)
  } finally {
    fileCardImageBlobUrlLoads.delete(source)
  }
}

function collectWorkspaceStorageImages(html: string): string[] {
  const sources = new Set<string>()
  html.replace(/<img\b[^>]*\bsrc=(["'])([^"']+)\1/gi, (_match, _quote: string, source: string) => {
    if (isWorkspaceStorageImageSource(source)) {
      sources.add(source)
    }
    return _match
  })
  return [...sources]
}

function applyTextMarkdownImageBlobUrls(html: string): string {
  return html.replace(
    /(<img\b[^>]*\bsrc=(["']))([^"']+)(\2)/gi,
    (match, prefix: string, _quote: string, source: string, suffix: string) => {
      const blobUrl = textMarkdownImageBlobUrls.value[source]
      return blobUrl ? `${prefix}${blobUrl}${suffix}` : match
    },
  )
}

const showCanvasThumbnails = computed(() => {
  settingsRevision.value
  return editor.getPluginSettings().showCanvasThumbnails
})

const showNodeHeader = computed(() => {
  settingsRevision.value
  return editor.getPluginSettings().showNodeHeader
})

function handleCanvasSettingsChanged() {
  settingsRevision.value += 1
}

onMounted(() => {
  window.addEventListener("siyuan-canvas-settings-changed", handleCanvasSettingsChanged)
})

watch(
  () => editor.filePath,
  (nextPath, prevPath) => {
    if (nextPath !== prevPath) {
      cancelActiveAiSearch()
      revokeAllBlobUrls()
    }
  },
)

onBeforeUnmount(() => {
  workspaceUnmounted = true
  cancelActiveAiSearch()
  revokeAllBlobUrls()
  window.removeEventListener("siyuan-canvas-settings-changed", handleCanvasSettingsChanged)
  cleanupQueryRuntime()
})

function closePngExportDialog() {
  pngExportDialogVisible.value = false
}

async function confirmPngExport() {
  pngExportLoading.value = true
  try {
    await editor.exportCanvasPng({
      background: {
        color: pngExportCustomColor.value,
        mode: pngExportBackgroundMode.value,
      },
      range: pngExportRange.value,
    })
  } finally {
    pngExportLoading.value = false
    closePngExportDialog()
  }
}

onBeforeUnmount(() => {
  editor.setModalOverlayOpen?.(false)
  window.removeEventListener("keydown", handleGlobalKeydown, true)
})

// Ctrl/Cmd + K 打开命令面板；Escape 按弹出层优先级自顶向下关闭，阻止底层画布快捷键误触
const commandPaletteOpen = ref(false)
watch(
  () => commandPaletteOpen.value || pngExportDialogVisible.value,
  (isOpen) => {
    editor.setModalOverlayOpen?.(isOpen)
  },
)

function handleGlobalKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k") {
    event.preventDefault()
    event.stopPropagation()
    commandPaletteOpen.value = true
    return
  }

  if (event.key !== "Escape") {
    return
  }

  if (commandPaletteOpen.value) {
    event.preventDefault()
    event.stopPropagation()
    commandPaletteOpen.value = false
    return
  }

  if (pngExportDialogVisible.value) {
    event.preventDefault()
    event.stopPropagation()
    if (!pngExportLoading.value) {
      closePngExportDialog()
    }
    return
  }

  if (editor.filePickerDialog.visible) {
    event.preventDefault()
    event.stopPropagation()
    editor.closeFilePickerDialog()
    return
  }
}

// 文件选择器键盘导航
const filePickerInputRef = ref<HTMLInputElement>()
const filePickerOptionsRef = ref<HTMLElement>()
const filePickerActiveIndex = ref(0)

function getFilePickerFlatResults() {
  const groups = getFilePickerGroups()
  return groups.flatMap((g) => g.items)
}

function getFilePickerFlatIndex(result: CanvasFilePickerOption): number {
  return getFilePickerFlatResults().indexOf(result)
}

function filePickerScrollActiveIntoView() {
  void nextTick(() => {
    const container = filePickerOptionsRef.value
    if (!container) return
    const active = container.querySelector<HTMLElement>(".canvas-node-picker__option--active")
    if (active && typeof active.scrollIntoView === "function") {
      active.scrollIntoView({ block: "nearest" })
    }
  })
}

function onFilePickerKeyDown(event: KeyboardEvent) {
  const total = getFilePickerFlatResults().length
  if (event.key === "Escape") {
    event.preventDefault()
    editor.closeFilePickerDialog()
    return
  }
  if (event.key === "ArrowDown") {
    event.preventDefault()
    filePickerActiveIndex.value = total > 0 ? (filePickerActiveIndex.value + 1) % total : 0
    filePickerScrollActiveIntoView()
    return
  }
  if (event.key === "ArrowUp") {
    event.preventDefault()
    filePickerActiveIndex.value = total > 0 ? (filePickerActiveIndex.value - 1 + total) % total : 0
    filePickerScrollActiveIntoView()
    return
  }
  if (event.key === "Enter") {
    event.preventDefault()
    const target = getFilePickerFlatResults()[filePickerActiveIndex.value]
    if (target) {
      editor.selectFilePickerResult(target)
    }
  }
}

watch(() => editor.filePickerDialog.visible, (visible) => {
  if (visible) {
    filePickerActiveIndex.value = 0
    void nextTick(() => filePickerInputRef.value?.focus())
  }
})

watch(() => editor.filePickerDialog.query, () => {
  filePickerActiveIndex.value = 0
})

onMounted(() => {
  window.addEventListener("keydown", handleGlobalKeydown, true)
})
const NODE_RESIZE_SEGMENTS: Array<{ id: string, side: CanvasSide }> = [
  { id: "top-left", side: "top" },
  { id: "top-right", side: "top" },
  { id: "right-top", side: "right" },
  { id: "right-bottom", side: "right" },
  { id: "bottom-left", side: "bottom" },
  { id: "bottom-right", side: "bottom" },
  { id: "left-top", side: "left" },
  { id: "left-bottom", side: "left" },
]

function valueFromEvent(event: Event): string {
  return (event.target as HTMLInputElement).value
}

function handleStagePointerDown(event: PointerEvent) {
  if (editor.presentation.isActive) {
    editor.startPan(event)
    return
  }
  commitTextNodeEditing()
  editor.activateCanvasSurface()
  editor.startPan(event)
}

function handleStageDoubleClick(event: MouseEvent) {
  if (editor.presentation.isActive) return
  const rect = stageRef.value?.getBoundingClientRect()
  if (!rect) return
  const stageX = event.clientX - rect.left
  const stageY = event.clientY - rect.top
  const canvasX = (stageX - editor.viewport.x) / editor.viewport.scale + editor.board.left
  const canvasY = (stageY - editor.viewport.y) / editor.viewport.scale + editor.board.top
  editor.addNodeAtPosition('text', canvasX, canvasY)
}

function handleStagePaste(event: ClipboardEvent) {
  const file = [...(event.clipboardData?.files || [])].find((candidate) => candidate.type.startsWith("image/"))
  if (!file) {
    return
  }

  event.preventDefault()
  void editor.handleClipboardImagePaste(file)
}

function handleNodePointerDown(node: CanvasNode, event: PointerEvent) {
  if (editor.presentation.isActive) {
    return // Prevent normal dragging/selection logic during presentation
  }
  editor.activateCanvasSurface()
  editor.handleNodePointerDown(node, event)
}

function handleShellCaptureDragStart(event: DragEvent) {
  const target = event.target as HTMLElement | null
  // 放行 SQL 查询结果项的内部拖拽创建卡片行为
  if (target?.closest?.(".query-result-item[draggable='true']")) {
    return
  }
  // 坚决阻止任何内部卡片或文字的原生拖拽穿透到思源全局 window
  event.preventDefault()
  event.stopPropagation()
}

function handleShellCaptureDragOver(event: DragEvent) {
  // 若非操作系统外部文件拖入，阻止 dragover 冒泡穿透触发思源宿主的分屏指示
  if (!event.dataTransfer?.types.includes("Files")) {
    event.stopPropagation()
  }
}

function handleNodeDragStart(event: DragEvent) {
  // 允许 SQL 查询结果项的特定拖拽；阻止其他卡片内容的原生 HTML5 拖拽，避免冒泡干扰卡片移动与穿透至思源分屏宿主
  const target = event.target as HTMLElement | null
  if (target?.closest?.(".query-result-item[draggable='true']")) {
    return
  }
  event.preventDefault()
  event.stopPropagation()
}

function handleNodeClick(node: CanvasNode, event: MouseEvent) {
  if (editor.presentation.isActive) {
    if (editor.presentation.availableNextNodes.includes(node.id)) {
      editor.presentation.selectBranch(node.id)
    } else {
      editor.presentation.goTo(node.id)
    }
    return
  }
  editor.activateCanvasSurface()
  editor.selectNode(node.id, event)
}

function onLinkIframeError(nodeId: string) {
  const iframe = document.querySelector(`[data-node-id="${nodeId}"] .link-card__iframe`) as HTMLIFrameElement | null
  if (iframe) {
    iframe.style.display = "none"
    const fallback = document.createElement("div")
    fallback.className = "link-card__fallback"
    fallback.textContent = t("linkCardFallback")
    iframe.parentElement?.appendChild(fallback)
  }
}

function findScrollableAncestor(
  target: HTMLElement | null,
  horizontal: boolean,
): HTMLElement | null {
  let current: HTMLElement | null = target
  while (current && !current.classList?.contains("canvas-node")) {
    if (
      current.matches?.(
        ".canvas-node__body, .canvas-node__editor, .markdown-preview pre, .file-card__document-preview, .canvas-node__query-content, textarea",
      )
    ) {
      const viewportSize = horizontal ? current.clientWidth : current.clientHeight
      const contentSize = horizontal ? current.scrollWidth : current.scrollHeight
      if (contentSize > viewportSize) {
        return current
      }
    }
    current = current.parentElement
  }
  return null
}

function handleNodeWheel(event: WheelEvent) {
  // 修饰键按住时属于画布缩放意图（如 Ctrl+滚轮），不拦截
  if (event.ctrlKey || event.metaKey) return
  const target = event.target as HTMLElement | null
  if (!target) return

  // 按主轴判断是否存在可滚动的卡片内容区域
  const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY)
  const scrollable = findScrollableAncestor(target, horizontal)
  if (!scrollable) return

  // 卡片内容可滚动时，滚轮事件（包括滚动到顶部或底部边界后）全部阻止冒泡，避免触发整体界面缩放
  event.stopPropagation()
}

function handleEdgeClick(edgeId: string) {
  editor.activateCanvasSurface()
  editor.selectEdge(edgeId)
}

function setHoveredEdge(edgeId: string) {
  hoveredEdgeId.value = edgeId
}

function clearHoveredEdge(edgeId: string) {
  if (hoveredEdgeId.value === edgeId) {
    hoveredEdgeId.value = ""
  }
}

function openPngExportDialog() {
  pngExportDialogVisible.value = true
}

function showHelpDialog() {
  const shortcuts = [
    { key: t("helpShortcutDoubleClick"), action: t("helpActionDoubleClick") },
    { key: t("helpShortcutDoubleClickStage"), action: t("helpActionDoubleClickStage") },
    { key: t("helpShortcutEscape"), action: t("helpActionEscape") },
    { key: t("helpShortcutDelete"), action: t("helpActionDelete") },
    { key: t("helpShortcutCtrlA"), action: t("helpActionCtrlA") },
    { key: t("helpShortcutCtrlS"), action: t("helpActionCtrlS") },
    { key: t("helpShortcutUndo"), action: t("helpActionUndo") },
    { key: t("helpShortcutRedo"), action: t("helpActionRedo") },
    { key: t("helpShortcutDuplicate"), action: t("helpActionDuplicate") },
    { key: t("helpShortcutZoomIn"), action: t("helpActionZoomIn") },
    { key: t("helpShortcutZoomOut"), action: t("helpActionZoomOut") },
    { key: t("helpShortcutZoomActual"), action: t("helpActionZoomActual") },
    { key: t("helpShortcutZoomFit"), action: t("helpActionZoomFit") },
    { key: t("helpShortcutCommandPalette"), action: t("helpActionCommandPalette") },
    { key: t("helpShortcutDoubleBracket"), action: t("helpActionDoubleBracket") },
    { key: t("helpShortcutTab"), action: t("helpActionTab") },
    { key: t("helpShortcutEnter"), action: t("helpActionEnter") },
    { key: t("helpShortcutWheel"), action: t("helpActionWheel") },
    { key: t("helpShortcutDrag"), action: t("helpActionDrag") },
    { key: t("helpShortcutDragSecondary"), action: t("helpActionDragSecondary") },
    { key: t("helpShortcutDragNode"), action: t("helpActionDragNode") },
    { key: t("helpShortcutDragAnchor"), action: t("helpActionDragAnchor") },
    { key: t("helpShortcutBlockEnter"), action: t("helpActionBlockEnter") },
    { key: t("helpShortcutBlockShiftEnter"), action: t("helpActionBlockShiftEnter") },
    { key: t("helpShortcutBlockEscape"), action: t("helpActionBlockEscape") },
    { key: t("helpShortcutBlockShiftClick"), action: t("helpActionBlockShiftClick") },
  ]
  openHelpDialog(t("helpDialogTitle"), shortcuts)
}

function getSelectionColorStyle(color: string) {
  return resolveSelectionColorStyle(color, editor.currentColorStyles)
}

function resolveEdgeStartMarker(enabled?: boolean) {
  return enabled ? "url(#canvas-edge-arrow-start)" : undefined
}

function resolveEdgeEndMarker(enabled?: boolean) {
  return enabled ? "url(#canvas-edge-arrow-end)" : undefined
}

function getEdgeStrokeStyle(edge: CanvasEdge) {
  const styles = editor.currentColorStyles ?? selectionColorStyles
  const colorStyle = edge.color ? styles[edge.color] : undefined
  return colorStyle ? { color: colorStyle.border, stroke: colorStyle.border } : undefined
}

function getEdgeLabelStyle(edge: CanvasEdge) {
  const styles = editor.currentColorStyles ?? selectionColorStyles
  const colorStyle = edge.color ? styles[edge.color] : undefined
  return colorStyle ? { fill: colorStyle.border } : undefined
}

function getCanvasNodeStyle(node: CanvasNode) {
  return buildCanvasNodeStyle(node, editor.getNodeStyle(node), {
    presentationMaskActive: editor.presentation.isActive && props.plugin.getCanvasSettings().presentationStyle === 'mask',
    selected: editor.state.selectedNodeIds.includes(node.id),
    themeMode: selectionToolbarThemeMode.value,
  }, editor.currentColorStyles)
}

function getCanvasNodeContentStyle(node: CanvasNode) {
  return resolveCanvasNodeContentStyle(node, editor.currentColorStyles)
}

function hasCanvasSearchMatch(nodeId: string) {
  return (editor.searchDecorations ?? []).some(decoration => decoration.targetId.startsWith(`node:${nodeId}:`))
}

function hasCanvasCurrentSearchMatch(nodeId: string) {
  return (editor.searchDecorations ?? []).some(decoration =>
    decoration.current && decoration.targetId.startsWith(`node:${nodeId}:`),
  )
}

function getCanvasTargetDecorations(targetId: string): CanvasSearchDecoration[] {
  return (editor.searchDecorations ?? []).filter(decoration => decoration.targetId === targetId)
}

function renderCanvasGroupLabel(node: CanvasNode) {
  const label = node.type === "group"
    ? node.label || t("nodeDefaultGroupLabel")
    : ""
  return renderCanvasSearchMarkedText(label, getCanvasTargetDecorations(`node:${node.id}:label`))
}

function renderCanvasMarkdownHtml(markdown: string) {
  const html = editor.getRenderedMarkdown(markdown)
  if (!html.includes("/data/storage/")) {
    return html
  }
  for (const source of collectWorkspaceStorageImages(html)) {
    void loadTextMarkdownImageBlobUrl(source)
  }
  return applyTextMarkdownImageBlobUrls(html)
}

function renderCanvasTextNodeContent(node: CanvasNode) {
  if (node.type !== "text") {
    return ""
  }

  const decorations = getCanvasTargetDecorations(`node:${node.id}:text`)
  const markdown = decorations.length
    ? markCanvasSearchTextRanges(node.text, decorations)
    : node.text
  return renderCanvasMarkdownHtml(markdown)
}

/** 编辑态 textarea：Tab 增加行首缩进，Shift+Tab 取消缩进。 */
function handleMarkdownEditorKeydown(event: KeyboardEvent) {
  if (event.key !== "Tab" || event.isComposing) {
    return
  }
  const target = event.target
  if (!(target instanceof HTMLTextAreaElement)) {
    return
  }
  event.preventDefault()
  const result = applyMarkdownIndent(target, event.shiftKey)
  if (!result) {
    return
  }
  editingMarkdown.value = result.value
  void nextTick(() => {
    target.setSelectionRange(result.start, result.end)
  })
}

function getLinkNodeUrl(node: CanvasNode): string {
  if (node.type !== "link" || !node.url) {
    return ""
  }
  const videoInfo = getVideoEmbedUrl(node.url)
  return videoInfo ? videoInfo.embedUrl : node.url
}

function getLinkIframeKey(node: CanvasNode): string {
  if (node.type !== "link" || !node.url) {
    return node.id
  }
  const videoInfo = getVideoEmbedUrl(node.url)
  if (videoInfo?.type === "bilibili") {
    return `${node.id}:${node.width}x${node.height}:${videoInfo.embedUrl}`
  }
  return `${node.id}:${videoInfo?.embedUrl ?? node.url}`
}

function isBilibiliLinkNode(node: CanvasNode): boolean {
  return node.type === "link" && !!node.url && getVideoEmbedUrl(node.url)?.type === "bilibili"
}

function getLinkIframeStyle(node: CanvasNode): Record<string, string> | undefined {
  if (!isBilibiliLinkNode(node)) {
    return undefined
  }

  const headerHeight = showNodeHeader.value ? 35 : 0
  const viewportWidth = Math.max(1, node.width)
  const viewportHeight = Math.max(1, node.height - headerHeight)
  const playerHeight = Math.max(1, viewportWidth * 9 / 16)
  const scaleY = viewportHeight / playerHeight

  return {
    height: `${playerHeight}px`,
    left: '0',
    top: '0',
    transform: `scaleY(${scaleY})`,
    transformOrigin: 'left top',
    width: `${viewportWidth}px`,
  }
}

/**
 * 节点 header 上显示的类型图标。文本/文件/链接三类节点 header 的图标视觉锚点
 * 来自 canvas-icon 字典，与底部 toolbar 添加按钮保持一致。
 */
function getNodeHeaderIconName(node: CanvasNode): CanvasIconName {
  if (node.type === "text") return "text"
  if (node.type === "file") return "canvas-file"
  if (node.type === "link") return "open"
  return "text"
}

/**
 * 节点 header 上显示的标题。优先使用节点已有元数据，最后退化到节点类型默认文案。
 */
function getNodeHeaderTitle(node: CanvasNode): string {
  if (node.type === "text") {
    const firstLine = (node.text || "").split("\n").find((line) => line.trim().length > 0) ?? ""
    const title = firstLine.trim().replace(/^#{1,6}\s+/, "").trim()
    return title.slice(0, 60) || t("nodeKindText")
  }
  if (node.type === "file") {
    return editor.getNodeTitle?.(node)
      || (node.file ? node.file.split("/").pop() || node.file : t("toolbarFile"))
  }
  if (node.type === "link") {
    if (!node.url) return t("nodeKindExternalLink")
    try {
      return new URL(node.url).hostname || node.url
    } catch {
      return node.url
    }
  }
  return ""
}

function getFileCardImageSource(node: CanvasNode): string | undefined {
  if (node.type !== "file") {
    return undefined
  }

  const preview = editor.getFileNodePreview(node)
  if (preview.kind !== "image" || !preview.imageSrc) {
    return undefined
  }

  if (isWorkspaceStorageImageSource(preview.imageSrc)) {
    const blobUrl = fileCardImageBlobUrls.value[preview.imageSrc]
    if (blobUrl) {
      return blobUrl
    }
    void loadFileCardImageBlobUrl(preview.imageSrc)
  }

  const candidates = getFilePreviewImageCandidates(preview.imageSrc)
  const override = fileCardImageOverrides.value[node.id]
  return override && candidates.includes(override) ? override : candidates[0]
}

function shouldShowFileCardHeadline(node: CanvasNode) {
  if (node.type !== "file") {
    return false
  }

  return !["block", "image"].includes(editor.getFileNodePreview(node).kind)
}

function shouldShowFileCardDetail(node: CanvasNode) {
  if (node.type !== "file") {
    return false
  }

  const kind = editor.getFileNodePreview(node).kind
  return !["block", "document", "image"].includes(kind)
}

function shouldShowFileCardHelper(node: CanvasNode) {
  if (node.type !== "file") {
    return false
  }

  return !["block", "document", "image"].includes(editor.getFileNodePreview(node).kind)
}

function getFileCardTooltip(node: CanvasNode): string | undefined {
  if (node.type !== "file") {
    return undefined
  }

  return editor.getFileNodePreview(node).detail || undefined
}

function getFileCardDocumentPreviewHtml(node: CanvasNode): string {
  if (node.type !== "file") {
    return ""
  }

  const preview = editor.getFileNodePreview(node)
  const previewHtml = preview.previewHtml || ""
  const overrides = fileCardPreviewImageOverrides.value[node.id]
  return applyFilePreviewImageOverrides(previewHtml, overrides)
}

function handleFileCardImageError(node: CanvasNode) {
  if (node.type !== "file") {
    return
  }

  const preview = editor.getFileNodePreview(node)
  if (!preview.imageSrc) {
    return
  }

  const currentSource = getFileCardImageSource(node)
  const nextSource = getNextFilePreviewImageSource(preview.imageSrc, currentSource)

  if (!nextSource) {
    return
  }

  fileCardImageOverrides.value = {
    ...fileCardImageOverrides.value,
    [node.id]: nextSource,
  }
}

function handleFileCardPreviewImageError(node: CanvasNode, event: Event) {
  if (node.type !== "file") {
    return
  }

  const target = event.target
  if (!(target instanceof HTMLImageElement)) {
    return
  }

  const currentSource = target.getAttribute("src")?.trim()
  if (!currentSource) {
    return
  }

  const storedCandidates = target.dataset.canvasImageCandidates
  const candidates = storedCandidates
    ? JSON.parse(storedCandidates) as string[]
    : getFilePreviewImageCandidates(currentSource)
  const currentIndex = Number.parseInt(target.dataset.canvasImageCandidateIndex || "", 10)
  const resolvedIndex = Number.isNaN(currentIndex)
    ? candidates.indexOf(currentSource)
    : currentIndex
  const nextSource = candidates[resolvedIndex + 1]

  if (!nextSource || nextSource === currentSource) {
    return
  }

  target.dataset.canvasImageCandidates = JSON.stringify(candidates)
  target.dataset.canvasImageCandidateIndex = String(resolvedIndex + 1)
  target.setAttribute("src", nextSource)

  fileCardPreviewImageOverrides.value = {
    ...fileCardPreviewImageOverrides.value,
    [node.id]: {
      ...(fileCardPreviewImageOverrides.value[node.id] || {}),
      [candidates[0] || currentSource]: nextSource,
    },
  }
}

type FilePickerKind = "block" | "canvas" | "document" | "image" | "query"

function getFilePickerGroups() {
  const g = editor.filePickerDialog.groups
  const candidates: Array<{ kind: FilePickerKind, items: any[] }> = []

  const queryText = editor.filePickerDialog.query.trim()
  if (/^\s*select\s/i.test(queryText)) {
    candidates.push({
      kind: "query" as FilePickerKind,
      items: [{
        kind: "query" as const,
        path: "new-query-node",
        title: t("createQueryNodeWithSql"),
        subtitle: queryText,
      }]
    })
  }

  candidates.push(
    { kind: "document" as FilePickerKind, items: g.documents },
    { kind: "canvas" as FilePickerKind, items: g.canvases },
    { kind: "block" as FilePickerKind, items: g.blocks },
    { kind: "image" as FilePickerKind, items: g.images }
  )
  return candidates.filter((group) => group.items.length > 0)
}

function getFilePickerGroupLabel(kind: FilePickerKind): string {
  if (kind === "query") return t("filePickerGroupQueries" as any)
  return t(`filePickerGroup${kind.charAt(0).toUpperCase()}${kind.slice(1)}s` as any)
}

function getFilePickerKindLabel(kind: FilePickerKind): string {
  switch (kind) {
    case "block":
      return "Block"
    case "canvas":
      return "Canvas"
    case "document":
      return "Document"
    case "image":
      return "Image"
    case "query":
      return "SQL"
    default:
      return kind
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
}

function highlightText(text: string, query: string): string {
  if (!query) return escapeHtml(text)
  const escaped = escapeHtml(text)
  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const regex = new RegExp(`(${escapedQuery})`, "gi")
  return escaped.replace(regex, "<mark>$1</mark>")
}

function getCanvasThumbnailViewBox(thumbnail?: {
  edges: Array<{ fromX: number, fromY: number, toX: number, toY: number }>
  nodes: Array<{ height: number, width: number, x: number, y: number }>
}) {
  if (!thumbnail || thumbnail.nodes.length === 0) {
    return "0 0 100 64"
  }

  const nodeMinX = Math.min(...thumbnail.nodes.map((node) => node.x))
  const nodeMinY = Math.min(...thumbnail.nodes.map((node) => node.y))
  const nodeMaxX = Math.max(...thumbnail.nodes.map((node) => node.x + node.width))
  const nodeMaxY = Math.max(...thumbnail.nodes.map((node) => node.y + node.height))
  const edgePoints = thumbnail.edges.flatMap((edge) => [
    { x: edge.fromX, y: edge.fromY },
    { x: edge.toX, y: edge.toY },
  ])
  const edgeMinX = edgePoints.length > 0 ? Math.min(...edgePoints.map((point) => point.x)) : nodeMinX
  const edgeMinY = edgePoints.length > 0 ? Math.min(...edgePoints.map((point) => point.y)) : nodeMinY
  const edgeMaxX = edgePoints.length > 0 ? Math.max(...edgePoints.map((point) => point.x)) : nodeMaxX
  const edgeMaxY = edgePoints.length > 0 ? Math.max(...edgePoints.map((point) => point.y)) : nodeMaxY
  const minX = Math.min(nodeMinX, edgeMinX)
  const minY = Math.min(nodeMinY, edgeMinY)
  const maxX = Math.max(nodeMaxX, edgeMaxX)
  const maxY = Math.max(nodeMaxY, edgeMaxY)
  const padding = 24

  return `${minX - padding} ${minY - padding} ${Math.max(maxX - minX + padding * 2, 1)} ${Math.max(maxY - minY + padding * 2, 1)}`
}

function handleEdgeLabelEditorKeydown(event: KeyboardEvent) {
  if (event.key === "Enter") {
    event.preventDefault()
    editor.submitEdgeLabelEditing()
    return
  }

  if (event.key === "Escape") {
    event.preventDefault()
    editor.cancelEdgeLabelEditing()
  }
}

watch(
  () => editor.editingEdgeLabelId,
  async () => {
    if (!editor.editingEdgeLabelId) {
      return
    }

    await nextTick()
    edgeLabelInputRef.value?.focus()
    edgeLabelInputRef.value?.select()
  },
)
</script>

<style scoped lang="scss" src="./canvas-workspace.scss"></style>


<style lang="scss">
.canvas-relayout-overlay {
  position: absolute;
  inset: 0;
  z-index: 100;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: color-mix(in srgb, var(--b3-theme-background, #fff) 60%, transparent);
  pointer-events: all;
  cursor: wait;
}

.canvas-relayout-spinner {
  width: 32px;
  height: 32px;
  border: 3px solid color-mix(in srgb, var(--b3-theme-primary, #5b8ff9) 25%, transparent);
  border-top-color: var(--b3-theme-primary, #5b8ff9);
  border-radius: 50%;
  animation: canvas-relayout-spin 0.8s linear infinite;
}

.canvas-relayout-text {
  font-size: 13px;
  color: var(--b3-theme-on-surface, #333);
}

@keyframes canvas-relayout-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>

<style lang="scss" src="./canvas-refresh-notice.scss"></style>
