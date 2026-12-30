<template>
  <div
    class="file-card"
    :title="tooltip"
  >
    <span class="file-card__badge">
      {{ preview.badge }}
    </span>
    <div
      v-if="preview.kind === 'canvas' && preview.thumbnail"
      class="file-card__canvas-preview"
    >
      <svg
        class="file-card__thumbnail"
        :viewBox="canvasThumbnailViewBox"
        preserveAspectRatio="xMidYMid meet"
      >
        <path
          v-for="(edge, edgeIndex) in preview.thumbnail.edges || []"
          :key="`thumbnail-edge-${node.id}-${edgeIndex}`"
          class="file-card__thumbnail-edge"
          :d="`M ${edge.fromX} ${edge.fromY} L ${edge.toX} ${edge.toY}`"
        />
        <rect
          v-for="(thumbnailNode, thumbnailIndex) in preview.thumbnail.nodes || []"
          :key="`thumbnail-node-${node.id}-${thumbnailIndex}`"
          class="file-card__thumbnail-node"
          rx="16"
          :height="thumbnailNode.height"
          :width="thumbnailNode.width"
          :x="thumbnailNode.x"
          :y="thumbnailNode.y"
        />
      </svg>
    </div>
    <img
      v-if="imageSrc"
      :src="imageSrc"
      alt=""
      class="file-card__image"
      @error="emit('image-error', node)"
    >
    <div
      v-if="showHeadline"
      class="canvas-node__title"
    >
      {{ preview.headline }}
    </div>
    <div
      v-if="showDetail"
      class="canvas-node__meta"
    >
      {{ preview.detail }}
    </div>
    <div
      v-if="['block', 'document'].includes(preview.kind) && documentPreviewHtml"
      ref="documentPreviewRef"
      class="file-card__document-preview markdown-preview protyle-wysiwyg"
      v-html="documentPreviewHtml"
      @error.capture="emit('preview-image-error', node, $event)"
    />
    <div
      v-if="showHelper"
      class="file-card__helper"
    >
      {{ preview.helper }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUpdated, ref, watch } from 'vue'
import type { CanvasFileTargetPreview } from '@/canvas/file-target-preview'
import { triggerNativeProtyleRender } from '@/canvas/protyle-native-render'
import type { CanvasFileNode } from '@/canvas/types'

const props = withDefaults(defineProps<{
  canvasThumbnailViewBox?: string
  documentPreviewHtml: string
  imageSrc?: string
  node: CanvasFileNode
  preview: CanvasFileTargetPreview
  showDetail: boolean
  showHelper?: boolean
  showHeadline: boolean
  tooltip?: string
}>(), {
  showHelper: true,
})

const emit = defineEmits<{
  'image-error': [node: CanvasFileNode]
  'preview-image-error': [node: CanvasFileNode, event: Event]
}>()

const documentPreviewRef = ref<HTMLElement | null>(null)

function scheduleNativeRender() {
  void nextTick(() => {
    triggerNativeProtyleRender(documentPreviewRef.value)
  })
}

onMounted(() => {
  scheduleNativeRender()
})

onUpdated(() => {
  scheduleNativeRender()
})

watch(() => props.documentPreviewHtml, () => {
  scheduleNativeRender()
})
</script>

<style scoped lang="scss">
.file-card {
  display: grid;
  gap: 8px;
}

.file-card:has(.file-card__image) {
  height: 100%;
  grid-template-rows: auto minmax(0, 1fr);
}

.file-card:has(.file-card__canvas-preview) {
  height: 100%;
  grid-template-rows: auto minmax(0, 1fr);
}

.file-card:has(.file-card__document-preview) {
  height: 100%;
  grid-template-rows: auto auto minmax(0, 1fr);
}

.file-card__badge {
  justify-self: start;
  border-radius: 999px;
  background: var(--canvas-accent-soft);
  color: var(--canvas-text);
  padding: 4px 8px;
  font-size: 11px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.file-card__image {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 0;
  object-fit: contain;
  border-radius: 12px;
  border: 1px solid var(--canvas-border);
  background: var(--canvas-surface);
}

.file-card__canvas-preview {
  height: 100%;
  min-height: 132px;
  overflow: hidden;
  border-radius: 12px;
  border: 1px solid var(--canvas-border);
  background:
    linear-gradient(180deg, rgba(53, 103, 214, 0.08), rgba(15, 23, 42, 0.02)),
    var(--canvas-surface);
}

.file-card__thumbnail {
  display: block;
  width: 100%;
  height: 100%;
}

.file-card__thumbnail-edge {
  fill: none;
  stroke: rgba(53, 103, 214, 0.58);
  stroke-linecap: round;
  stroke-width: 10px;
}

.file-card__thumbnail-node {
  fill: rgba(255, 255, 255, 0.88);
  stroke: rgba(15, 23, 42, 0.12);
  stroke-width: 4px;
}

.file-card__document-preview {
  margin-top: 2px;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}

.file-card__helper {
  font-size: 12px;
  color: var(--canvas-text-muted);
}

.canvas-node__title {
  font-weight: 600;
  line-height: 1.4;
  word-break: break-word;
}

.canvas-node__meta {
  margin-top: 8px;
  font-size: 12px;
  color: var(--canvas-text-muted);
  word-break: break-all;
}
</style>
