import { describe, expect, it } from 'vitest'
import {
  AI_BUILD_COLUMN_GAP,
  AI_BUILD_DEFAULT_NODE_HEIGHT,
  AI_BUILD_DEFAULT_NODE_WIDTH,
  AI_BUILD_GROUP_PADDING,
  AI_BUILD_MAX_DEPTH,
  AI_BUILD_MAX_NODES,
  AI_BUILD_NODE_MAX_HEIGHT,
  AI_BUILD_ROW_GAP,
  aiBuildCardText,
  buildAiBuildPrompts,
  estimateAiBuildNodeHeight,
  layoutAiBuildGraph,
  normalizeAiBuildGraph,
  validateAiBuildGraph,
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

    // 同一对节点的重复连线只保留一条，但显式给出的标签会补到父子连线上。
    expect(graph.edges).toEqual([
      { from: 'n1', to: 'n2', label: '重复' },
      { from: 'n2', to: 'n1', label: '回流' },
    ])
  })

  it('无有效节点时返回空图', () => {
    expect(normalizeAiBuildGraph(null)).toEqual({ nodes: [], edges: [], groups: [] })
    expect(normalizeAiBuildGraph({ nodes: [] })).toEqual({ nodes: [], edges: [], groups: [] })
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
    const layout = layoutAiBuildGraph(graph, { originX: 110, originY: 220 })
    const byId = new Map(layout.placements.map(item => [item.id, item]))

    expect(byId.get('n1')).toMatchObject({ x: 110, width: AI_BUILD_DEFAULT_NODE_WIDTH, height: AI_BUILD_DEFAULT_NODE_HEIGHT })
    expect(byId.get('n2')!.x).toBe(110 + AI_BUILD_DEFAULT_NODE_WIDTH + AI_BUILD_COLUMN_GAP)
    expect(byId.get('n3')!.x).toBe(byId.get('n2')!.x)
    expect(byId.get('n4')!.x).toBe(110 + (AI_BUILD_DEFAULT_NODE_WIDTH + AI_BUILD_COLUMN_GAP) * 2)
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
    expect(layoutAiBuildGraph({ nodes: [], edges: [], groups: [] }, { originX: 10, originY: 20 }))
      .toEqual({ placements: [], groups: [], width: 0, height: 0 })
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

    // 坐标会吸附到 22px 网格（420 → 418），尺寸与间距保持调用方给的值
    expect(byId.get('n2')).toMatchObject({ width: 320, height: 180 })
    expect(Math.abs(byId.get('n2')!.x - 420)).toBeLessThanOrEqual(11)
    expect(Math.abs(byId.get('n3')!.y - byId.get('n2')!.y - 200)).toBeLessThanOrEqual(22)
  })
})

  it('卡片坐标全部落在 22px 网格上', () => {
    const tree = normalizeAiBuildGraph({
      nodes: [
        { id: 'g1', title: '根', parentId: '' },
        { id: 'g2', title: '子一', parentId: 'g1' },
        { id: 'g3', title: '子二', parentId: 'g1' },
      ],
    })
    const layout = layoutAiBuildGraph(tree, { originX: 107, originY: 213 })
    for (const item of [...layout.placements, ...layout.groups]) {
      expect(item.x % 22).toBe(0)
      expect(item.y % 22).toBe(0)
    }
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

describe('normalizeAiBuildGraph 扩展字段', () => {
  const baseNodes = [
    { id: 'n1', title: '根', parentId: '' },
    { id: 'n2', title: '子一', parentId: 'n1' },
    { id: 'n3', title: '子二', parentId: 'n1' },
  ]

  it('保留强调色并支持颜色别名', () => {
    const graph = normalizeAiBuildGraph({
      nodes: [
        { ...baseNodes[0], color: 'blue' },
        { ...baseNodes[1], color: 4 },
        { ...baseNodes[2], color: '9' },
      ],
    })

    expect(graph.nodes[0].color).toBe('5')
    expect(graph.nodes[1].color).toBe('4')
    expect(graph.nodes[2].color).toBeUndefined()
  })

  it('保留连线方向并丢弃非法方向', () => {
    const graph = normalizeAiBuildGraph({
      nodes: baseNodes,
      edges: [
        { from: 'n1', to: 'n2', label: '关联', toSide: 'left' },
        { from: 'n3', to: 'n2', toSide: 'diagonal' },
      ],
    })

    const byPair = new Map(graph.edges.map(edge => [`${edge.from}->${edge.to}`, edge]))
    expect(byPair.get('n1->n2')).toEqual({ from: 'n1', to: 'n2', label: '关联', toSide: 'left' })
    // 非法方向被丢弃，其余字段照常保留
    expect(byPair.get('n3->n2')).toEqual({ from: 'n3', to: 'n2', label: '' })
  })

  it('解析分组并丢弃未知成员与过小的分组', () => {
    const graph = normalizeAiBuildGraph({
      nodes: baseNodes,
      groups: [
        { label: '上半区', nodeIds: ['n2', 'n3'] },
        { label: '无效', nodeIds: ['n3', 'ghost'] },
      ],
    })

    expect(graph.groups).toEqual([{ label: '上半区', memberIds: ['n2', 'n3'] }])
  })
})

describe('estimateAiBuildNodeHeight', () => {
  it('空说明正好等于默认高度', () => {
    expect(estimateAiBuildNodeHeight({ detail: '' })).toBe(AI_BUILD_DEFAULT_NODE_HEIGHT)
    expect(estimateAiBuildNodeHeight({ detail: '短说明' })).toBe(AI_BUILD_DEFAULT_NODE_HEIGHT)
  })

  it('长说明自动加高并受上限约束', () => {
    const medium = estimateAiBuildNodeHeight({ detail: '要点'.repeat(40) })
    expect(medium).toBeGreaterThan(AI_BUILD_DEFAULT_NODE_HEIGHT)
    expect(medium).toBeLessThanOrEqual(AI_BUILD_NODE_MAX_HEIGHT)
    expect(estimateAiBuildNodeHeight({ detail: '长'.repeat(2000) })).toBe(AI_BUILD_NODE_MAX_HEIGHT)
  })
})

describe('layoutAiBuildGraph 高度与分组', () => {
  it('自动高度下同列按各自高度堆叠', () => {
    const graph = normalizeAiBuildGraph({
      nodes: [
        { id: 'n1', title: '根', detail: '', parentId: '' },
        { id: 'n2', title: '子一', detail: '这是一段用来撑高卡片的说明'.repeat(5), parentId: 'n1' },
        { id: 'n3', title: '子二', detail: '', parentId: 'n1' },
      ],
    })
    const layout = layoutAiBuildGraph(graph, { originX: 0, originY: 0 })
    const byId = new Map(layout.placements.map(item => [item.id, item]))

    expect(byId.get('n2')!.height).toBeGreaterThan(AI_BUILD_DEFAULT_NODE_HEIGHT)
    expect(byId.get('n3')!.y - byId.get('n2')!.y).toBe(byId.get('n2')!.height + AI_BUILD_ROW_GAP)
  })

  it('radial 模式把根放中心、同层分支等距环绕', () => {
    const graph = normalizeAiBuildGraph({
      nodes: [
        { id: 'n1', title: '根', parentId: '' },
        { id: 'n2', title: '子一', parentId: 'n1' },
        { id: 'n3', title: '子二', parentId: 'n1' },
        { id: 'n4', title: '子三', parentId: 'n1' },
      ],
    })
    const layout = layoutAiBuildGraph(graph, { originX: 0, originY: 0, mode: 'radial' })
    const byId = new Map(layout.placements.map(item => [item.id, item]))

    const root = byId.get('n1')!
    const centerX = root.x + root.width / 2
    const centerY = root.y + root.height / 2
    const distances = ['n2', 'n3', 'n4'].map((id) => {
      const item = byId.get(id)!
      return Math.hypot(item.x + item.width / 2 - centerX, item.y + item.height / 2 - centerY)
    })

    expect(distances.every(distance => distance > root.width / 2)).toBe(true)
    // 吸附到 22px 网格后半径只允许有不到一格的误差
    expect(Math.max(...distances) - Math.min(...distances)).toBeLessThanOrEqual(22)
    expect(layout.groups).toEqual([])
  })

  it('分组框包住全部成员并留出内边距', () => {
    const graph = normalizeAiBuildGraph({
      nodes: [
        { id: 'n1', title: '根', parentId: '' },
        { id: 'n2', title: '子一', parentId: 'n1' },
        { id: 'n3', title: '子二', parentId: 'n1' },
      ],
      groups: [{ label: '一组', nodeIds: ['n2', 'n3'] }],
    })
    const layout = layoutAiBuildGraph(graph, { originX: 0, originY: 0 })
    const byId = new Map(layout.placements.map(item => [item.id, item]))

    expect(layout.groups).toHaveLength(1)
    const box = layout.groups[0]
    expect(box.label).toBe('一组')

    const members = box.memberIds.map(id => byId.get(id)!)
    for (const member of members) {
      expect(box.x).toBeLessThanOrEqual(member.x)
      expect(box.y).toBeLessThanOrEqual(member.y)
      expect(box.x + box.width).toBeGreaterThanOrEqual(member.x + member.width)
      expect(box.y + box.height).toBeGreaterThanOrEqual(member.y + member.height)
    }
    const minX = Math.min(...members.map(member => member.x))
    expect(box.x).toBe(minX - AI_BUILD_GROUP_PADDING)
  })
})

describe('validateAiBuildGraph', () => {
  it('空图报 error', () => {
    const issues = validateAiBuildGraph({ nodes: [], edges: [], groups: [] })

    expect(issues).toEqual([{ code: 'empty', level: 'error', message: '没有生成任何节点', fixable: true }])
  })

  it('合法树结构没有 error 级问题', () => {
    const graph = normalizeAiBuildGraph({
      nodes: [
        { id: 'n1', title: '根', parentId: '' },
        { id: 'n2', title: '子一', parentId: 'n1' },
        { id: 'n3', title: '子二', parentId: 'n1' },
      ],
    })

    expect(validateAiBuildGraph(graph).filter(issue => issue.level === 'error')).toEqual([])
  })

  it('指出悬空 parentId、未知分组成员与未知连线端点', () => {
    const issues = validateAiBuildGraph({
      nodes: [
        { id: 'n1', title: '根', detail: '', parentId: '' },
        { id: 'n2', title: '子', detail: '', parentId: 'ghost' },
      ],
      edges: [{ from: 'n1', to: 'ghost', label: '' }],
      groups: [{ label: '一组', memberIds: ['n1', 'ghost'] }],
    })
    const codes = issues.map(issue => issue.code)

    expect(codes).toContain('dangling-parent')
    expect(codes).toContain('group-unknown-member')
    expect(codes).toContain('edge-unknown-node')
  })

  it('层级超过上限时给出可自修的告警', () => {
    const nodes = Array.from({ length: AI_BUILD_MAX_DEPTH + 2 }, (_, index) => ({
      id: `n${index + 1}`,
      title: `层 ${index + 1}`,
      parentId: index === 0 ? '' : `n${index}`,
    }))
    const graph = normalizeAiBuildGraph({ nodes })
    const issues = validateAiBuildGraph(graph)

    expect(issues.some(issue => issue.code === 'too-deep' && issue.fixable)).toBe(true)
  })
})
