/**
 * Canvas 画布技能（P1）的安装与卸载。
 *
 * 技能本身是一段 SKILL.md：告诉思源智能体「什么时候该画布、先发现 MCP 服务、
 * 按 build → validate → layout → write 的顺序调用 Canvas MCP 工具」。
 * 写入走内核自己的技能接口，启用状态写进 `ai.agent.skills.userEnabled`。
 */

import { fetchSyncPost } from "siyuan"
import { readCanvasAiSection, type CanvasAiSection } from "@/canvas/mcp-tools-register"

export const CANVAS_SKILL_NAME = "siyuan-canvas"

export interface CanvasSkillResult {
  ok: boolean
  message: string
}

export function buildCanvasSkillMarkdown(): string {
  return `---
name: ${CANVAS_SKILL_NAME}
description: 用 Canvas MCP 服务器创建、修改、排布思源的 .canvas 画布（思维导图/白板/流程图）。当用户要求画布、白板、思维导图、流程图、知识图谱，或提到 reorganize/rearrange a .canvas file 时使用。
---

# Canvas 画布技能

## 前置条件

本技能依赖 **Canvas MCP 服务器**（在「设置 → 插件 → Canvas → MCP 工具」中注册）。
工具名形如 \`mcp_Canvas_canvas_build\`。

如果当前会话的可用工具里没有这些名字，说明服务还没加载：
先调用 \`mcp\` 工具的 \`action:"list"\` 查看服务列表，找到 Canvas 服务，
再用 \`action:"load"\` 和该服务的 \`server\` 参数加载，下一轮就能看到画布工具。

## 工具

| 工具 | 用途 |
| --- | --- |
| \`canvas_list\` | 列出画布目录下的 .canvas 文件，可按目录和关键字过滤 |
| \`canvas_read\` | 读取画布的 nodes/edges，返回摘要 |
| \`canvas_validate\` | 校验结构：id 唯一、类型合法、边引用的节点存在 |
| \`canvas_build\` | 按 \`sections\`/\`links\`/\`columns\` 大纲生成画布 JSON |
| \`canvas_layout\` | 自动排布：分组内卡片按列流式排列，间距按卡片宽度自适应 |
| \`canvas_write\` | 写入（覆盖）画布文件，写入前会自动校验 |

## 标准流程

1. 需要新建时用 \`canvas_build\`，需要改造已有画布时先 \`canvas_read\`。
2. \`canvas_validate\` 确认没有结构错误。
3. \`canvas_layout\` 让卡片对齐、分组包住成员。
4. \`canvas_write\` 落盘，\`path\` 使用相对插件画布目录的路径，例如 \`/我的画布/项目.canvas\`（不要写到工作空间 data 根目录）。已经打开的画布会自动刷新，不需要用户手动重载。

## 卡片尺寸

- 默认按内容自适应：一句话的卡片会收成窄卡（约 132-330 宽、44 高），多行文本会按行数把高度撑开（每行 22px，一行 44、两行 66，最多 660，再长会先放宽到 484 宽），不要手动传 \`nodeWidth\`。
- 画布背景圆点间距就是 22px 一行高，卡片高度保持 22 的整数倍（44 起）、宽高也取 22 的倍数，卡片边框才会正好压在圆点上；坐标（\`x\`/\`y\`）同样写 22 的倍数，拖动与缩放也都按 22px 吸附，不要手写非整数倍的尺寸与坐标。
- 需要整张画布尺寸统一时，传 \`cardWidth\`（可选 \`cardHeight\`）或 \`uniform: true\`，所有卡片会同宽同高。
- 拆分要点让每张卡只说一件事，比塞进长句更好看。

## 约定

- 颜色只用 \`"1"\` 到 \`"6"\` 或留空，不要写其他值。
- 每条边必须有 \`fromNode\`/\`toNode\`，且指向已存在的节点 id。
- 分组是 \`type:"group"\` 的节点，成员由几何包含关系决定。
- 卡片标题尽量控制在 20 字以内，正文要点用短句；一条要点一张卡。
- 正文可以用 Markdown 排版：\`**粗体**\`、\`- 列表\`（嵌套子项缩进 4 个空格）、\`- [ ]\` / \`- [x]\` 任务列表（渲染成勾选框）、\`行内代码\`、\`> 引用\`、\`###\` 小标题；表格与脚注会破坏卡片排版，请拆成多张卡来表达。
- 用户用中文提问时，画布内容也保持中文。
`
}

function unwrap<T>(response: any): { ok: boolean, msg: string, data: T | null } {
  const code = (response as { code?: number } | null)?.code
  const msg = (response as { msg?: string } | null)?.msg || ""
  if (typeof code !== "number") {
    return { ok: false, msg: "思源没有返回可用的响应", data: null }
  }
  if (code !== 0) {
    return { ok: false, msg: msg || "未知错误", data: null }
  }
  return { ok: true, msg: "", data: ((response as { data?: T }).data ?? null) as T | null }
}

/**
 * 判断技能是否已安装。
 *
 * 注意：画布技能写在工作空间的技能目录（`data/storage/ai/agent/skills`），
 * 对应 `/api/ai/agent/lsSkills`；`lsUserSkills` 只列 `~/.agents/skills`，
 * 用它会永远判定为未安装。
 */
export async function isCanvasSkillInstalled(): Promise<boolean> {
  try {
    const response = await fetchSyncPost("/api/ai/agent/lsSkills", {})
    const result = unwrap<Array<{ name?: string }>>(response)
    if (!result.ok || !Array.isArray(result.data)) {
      return false
    }
    return result.data.some((skill) => skill?.name === CANVAS_SKILL_NAME)
  }
  catch {
    return false
  }
}

/** 技能是否已在 `ai.agent.skills.userEnabled` 中启用。 */
export async function isCanvasSkillEnabled(): Promise<boolean> {
  try {
    const ai = await readCanvasAiSection()
    const skills = (ai?.agent as Record<string, any> | undefined)?.skills
    const enabled = Array.isArray(skills?.userEnabled) ? skills.userEnabled : []
    return enabled.includes(CANVAS_SKILL_NAME)
  }
  catch {
    return false
  }
}

/** 已安装但未启用时，单独把它加进启用列表。 */
export async function enableCanvasSkill(): Promise<CanvasSkillResult> {
  try {
    const result = await setSkillEnabled(true)
    return result.ok ? { ok: true, message: "已启用 Canvas 画布技能" } : result
  }
  catch (error) {
    return { ok: false, message: String((error as Error)?.message || error) }
  }
}

function withSkillEnabled(ai: CanvasAiSection, enabled: boolean): CanvasAiSection {
  const agent = (ai.agent && typeof ai.agent === "object" ? ai.agent : {}) as Record<string, any>
  const skills = (agent.skills && typeof agent.skills === "object" ? agent.skills : {}) as Record<string, any>
  const current: string[] = Array.isArray(skills.userEnabled)
    ? skills.userEnabled.filter((name: unknown) => typeof name === "string")
    : []
  const next = enabled
    ? Array.from(new Set([...current, CANVAS_SKILL_NAME]))
    : current.filter((name) => name !== CANVAS_SKILL_NAME)
  return { ...ai, agent: { ...agent, skills: { ...skills, userEnabled: next } } }
}

async function setSkillEnabled(enabled: boolean): Promise<CanvasSkillResult> {
  const ai = await readCanvasAiSection()
  if (!ai) {
    return { ok: false, message: "读取思源 AI 配置失败" }
  }
  const response = await fetchSyncPost("/api/setting/setAI", withSkillEnabled(ai, enabled))
  const result = unwrap<unknown>(response)
  if (!result.ok) {
    return { ok: false, message: `更新技能启用状态失败：${result.msg}` }
  }
  return { ok: true, message: "" }
}

export async function installCanvasSkill(): Promise<CanvasSkillResult> {
  try {
    const response = await fetchSyncPost("/api/ai/agent/saveSkill", {
      name: CANVAS_SKILL_NAME,
      content: buildCanvasSkillMarkdown(),
    })
    const saved = unwrap<null>(response)
    if (!saved.ok) {
      return { ok: false, message: `写入技能失败：${saved.msg}` }
    }
    const enabled = await setSkillEnabled(true)
    if (!enabled.ok) {
      return { ok: true, message: "技能已写入，但自动启用失败，请在 设置 → AI → 技能 中手动启用" }
    }
    return { ok: true, message: "已安装并启用 Canvas 画布技能" }
  }
  catch (error) {
    return { ok: false, message: String((error as Error)?.message || error) }
  }
}

export async function removeCanvasSkill(): Promise<CanvasSkillResult> {
  try {
    const response = await fetchSyncPost("/api/ai/agent/removeSkill", { name: CANVAS_SKILL_NAME })
    const removed = unwrap<null>(response)
    if (!removed.ok) {
      return { ok: false, message: `移除技能失败：${removed.msg}` }
    }
    await setSkillEnabled(false)
    return { ok: true, message: "已移除 Canvas 画布技能" }
  }
  catch (error) {
    return { ok: false, message: String((error as Error)?.message || error) }
  }
}
