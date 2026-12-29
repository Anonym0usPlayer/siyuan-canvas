import { describe, expect, it } from 'vitest'
import {
  AI_BUILD_COLUMN_GAP,
  AI_BUILD_DEFAULT_NODE_HEIGHT,
  AI_BUILD_DEFAULT_NODE_WIDTH,
  AI_BUILD_MAX_NODES,
  AI_BUILD_ROW_GAP,
  aiBuildCardText,
  buildAiBuildPrompts,
  layoutAiBuildGraph,
  normalizeAiBuildGraph,
} from '@/canvas/ai-build-helper'

describe('normalizeAiBuildGraph', () => {
  it('保留合法树结构并生成父子连线', () => {
    const graph = normalizeAiBuildGraph({
      nodes: [
        { id: 'n1', title: '根主题', detail: '概述', parentId: '' },
        { id: 'n2', title: '分支一', detail: '要点一', parentId: 'n1' },
        { id: 'n3', title: '分支二', detail: '要点二', parentId: 'n1' },
      ],
    })

    expect(graph.nodes.map(node => node.id)).toEqual(['n1', 'n2', 'n3'])
    expect(graph.edges).toEqual([
      { from: 'n1', to: 'n2', label: '' },
      { from: 'n1', to: 'n3', label: '' },
    ])
  })

  it('补齐缺失 id 并去重重复 id', () => {
    const graph = normalizeAiBuildGraph([
      { title: 'A', parentId: '' },
      { id: 'n1', title: 'B', parentId: '' },
      { id: 'n1', title: 'C', parentId: '' },
    ])

    const ids = graph.nodes.map(node => node.id)
    expect(new Set(ids).size).toBe(3)
    expect(graph.nodes.map(node => node.title)).toEqual(['A', 'B', 'C'])
  })

  it('丢弃悬空 parentId 与自引用', () => {
    const graph = normalizeAiBuildGraph({
      nodes: [
        { id: 'n1', title: '根', parentId: 'missing' },
        { id: 'n2', title: '自引用', parentId: 'n2' },
      ],
    })

    expect(graph.edges).toEqual([])
    expect(graph.nodes.every(node => node.parentId === '')).toBe(true)
  })

  it('成环时断开环而不是丢节点', () => {
    const graph = normalizeAiBuildGraph({
      nodes: [
        { id: 'n1', title: 'A', parentId: 'n2' },
        { id: 'n2', title: 'B', parentId: 'n1' },
      ],
    })

    expect(graph.nodes).toHaveLength(2)
    expect(graph.edges.length).toBe(1)
  })

  it('把只有正文的卡片拆成标题与说明', () => {
    const graph = normalizeAiBuildGraph({
      cards: [{ content: '### 首行标题\n这里是说明文字' }],
    })

    expect(graph.nodes[0]).toMatchObject({ title: '首行标题', detail: '这里是说明文字' })
  })

  it('当卡片只有一段文字时用首行作为标题', () => {
    const graph = normalizeAiBuildGraph([{ content: '没有标题的正文' }])

    expect(graph.nodes[0].title).toBe('没有标题的正文')
    expect(graph.nodes[0].detail).toBe('')
  })

  it('截断超量节点', () => {
    const nodes = Array.from({ length: AI_BUILD_MAX_NODES + 10 }, (_, index) => ({
      id: `n${index + 1}`,
      title: `节点 ${index + 1}`,
      parentId: index === 0 ? '' : 'n1',
    }))

    expect(normalizeAiBuildGraph({ nodes }).nodes).toHaveLength(AI_BUILD_MAX_NODES)
  })

  it('合并模型额外给出的显式连线并去重', () => {
    const graph = normalizeAiBuildGraph({
      nodes: [
        { id: 'n1', title: '根', parentId: '' },
        { id: 'n2', title: '子', parentId: 'n1' },
      ],
      edges: [
        { from: 'n1', to: 'n2' },
        { from: 'n1', to: 'n2', label: '重复' },
        { from: 'n2', to: 'n1', label: '回流' },
      ],
    })

    expect(graph.edges).toEqual([
      { from: 'n1', to: 'n2', label: '' },
      { from: 'n2', to: 'n1', label: '回流' },
    ])
  })

  it('无有效节点时返回空图', () => {
    expect(normalizeAiBuildGraph(null)).toEqual({ nodes: [], edges: [] })
    expect(normalizeAiBuildGraph({ nodes: [] })).toEqual({ nodes: [], edges: [] })
  })
})

describe('layoutAiBuildGraph', () => {
  const graph = normalizeAiBuildGraph({
    nodes: [
      { id: 'n1', title: '根', parentId: '' },
      { id: 'n2', title: '子一', parentId: 'n1' },
      { id: 'n3', title: '子二', parentId: 'n1' },
      { id: 'n4', title: '孙', parentId: 'n2' },
    ],
  })

  it('按深度分列、同列按行堆叠', () => {
    const layout = layoutAiBuildGraph(graph, { originX: 100, originY: 200 })
    const byId = new Map(layout.placements.map(item => [item.id, item]))

    expect(byId.get('n1')).toMatchObject({ x: 100, width: AI_BUILD_DEFAULT_NODE_WIDTH, height: AI_BUILD_DEFAULT_NODE_HEIGHT })
    expect(byId.get('n2')!.x).toBe(100 + AI_BUILD_DEFAULT_NODE_WIDTH + AI_BUILD_COLUMN_GAP)
    expect(byId.get('n3')!.x).toBe(byId.get('n2')!.x)
    expect(byId.get('n4')!.x).toBe(100 + (AI_BUILD_DEFAULT_NODE_WIDTH + AI_BUILD_COLUMN_GAP) * 2)
    expect(byId.get('n3')!.y - byId.get('n2')!.y).toBe(AI_BUILD_DEFAULT_NODE_HEIGHT + AI_BUILD_ROW_GAP)
  })

  it('每列整体在最大列高度内垂直居中', () => {
    const layout = layoutAiBuildGraph(graph, { originX: 0, originY: 0 })
    const byId = new Map(layout.placements.map(item => [item.id, item]))

    // 第一列只有根节点（1 行），第三列只有孙节点（1 行），应向下偏移
    const singleRowOffset = (2 * AI_BUILD_DEFAULT_NODE_HEIGHT + AI_BUILD_ROW_GAP - AI_BUILD_DEFAULT_NODE_HEIGHT) / 2
    expect(byId.get('n1')!.y).toBe(singleRowOffset)
    expect(byId.get('n2')!.y).toBe(0)
    expect(byId.get('n4')!.y).toBe(singleRowOffset)
    expect(layout.height).toBe(2 * AI_BUILD_DEFAULT_NODE_HEIGHT + AI_BUILD_ROW_GAP)
  })

  it('多根节点都落在第一列', () => {
    const forest = normalizeAiBuildGraph([
      { id: 'a', title: 'A', parentId: '' },
      { id: 'b', title: 'B', parentId: '' },
    ])
    const layout = layoutAiBuildGraph(forest, { originX: 0, originY: 0 })

    expect(layout.placements.map(item => item.x)).toEqual([0, 0])
    expect(layout.width).toBe(AI_BUILD_DEFAULT_NODE_WIDTH)
  })

  it('空图返回零尺寸', () => {
    expect(layoutAiBuildGraph({ nodes: [], edges: [] }, { originX: 10, originY: 20 }))
      .toEqual({ placements: [], width: 0, height: 0 })
  })

  it('支持自定义卡片尺寸与间距', () => {
    const layout = layoutAiBuildGraph(graph, {
      originX: 0,
      originY: 0,
      nodeWidth: 320,
      nodeHeight: 180,
      columnGap: 100,
      rowGap: 20,
    })
    const byId = new Map(layout.placements.map(item => [item.id, item]))

    expect(byId.get('n2')).toMatchObject({ x: 420, width: 320, height: 180 })
    expect(byId.get('n3')!.y - byId.get('n2')!.y).toBe(200)
  })
})

describe('aiBuildCardText', () => {
  it('拼接三级标题与说明', () => {
    expect(aiBuildCardText({ title: '主题', detail: '说明' })).toBe('### 主题\n\n说明')
  })

  it('没有说明时只输出标题', () => {
    expect(aiBuildCardText({ title: '主题', detail: '  ' })).toBe('### 主题')
  })
})

describe('buildAiBuildPrompts', () => {
  it('把主题与节点上限写进提示词', () => {
    const { system, user } = buildAiBuildPrompts({ topic: '季度复盘', maxNodes: 8 })

    expect(user).toContain('季度复盘')
    expect(user).toContain('8')
    expect(system).toContain('JSON')
    expect(system).toContain('parentId')
  })

  it('英文主题使用英文输出约束', () => {
    const { system } = buildAiBuildPrompts({ topic: 'Roadmap', language: 'en' })

    expect(system).toContain('English')
  })

  it('节点上限被夹在合法区间内', () => {
    expect(buildAiBuildPrompts({ topic: 'x', maxNodes: 1 }).user).toContain('3')
    expect(buildAiBuildPrompts({ topic: 'x', maxNodes: 999 }).user).toContain(String(AI_BUILD_MAX_NODES))
  })
})
