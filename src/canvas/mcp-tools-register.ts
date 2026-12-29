/**
 * 把 Canvas 插件的 MCP 工具注册进思源。
 *
 * 背景：思源的 MCP 工具面（`kernel/mcp/tools`）由内核 Go 代码持有，插件 API 没有
 * 注册内核工具的入口。插件能复用的官方通道是「外部 MCP 服务器」：
 * 在 `conf.ai.mcp.servers` 里登记一个 stdio 服务器，内核拉起它之后
 * 内置智能体与思源自身的 MCP 服务都能使用它的工具。
 *
 * 因此这里做三件事：
 * 1. 拼出指向插件内 `mcp/start.*` 启动脚本的 stdio 服务器条目；
 * 2. 读取当前 AI 配置段（管理员请求不做脱敏），把条目合并进去；
 * 3. 调用 `/api/setting/setAI` 提交，内核会异步重连 MCP 服务器。
 */

import { fetchSyncPost } from "siyuan"

export const CANVAS_MCP_SERVER_ID = "6a7c1e58-9f2b-5c3d-a4e1-8b7d2c6f0a19"
export const CANVAS_MCP_SERVER_NAME = "Canvas"

const POSIX_LAUNCHER = "mcp/start.sh"
const WINDOWS_LAUNCHER = "mcp/start.cmd"
const SERVER_SCRIPT = "mcp/server.mjs"

export interface CanvasMcpServerEntry {
  id: string
  name: string
  enabled: boolean
  type: "stdio"
  command: string
  args: string[]
  inheritEnv: string[]
  env: Record<string, string>
  timeout: number
}

export interface CanvasMcpRegistrationContext {
  /** 插件名，用于定位 `data/plugins/<name>` */
  pluginName: string
  /** 工作空间绝对路径 */
  workspaceDir: string
  /** 用于选择启动脚本，默认从 navigator 推断 */
  platform?: CanvasMcpPlatform
}

export type CanvasMcpPlatform = "windows" | "posix"

export interface CanvasMcpRegistrationResult {
  ok: boolean
  message: string
  server?: CanvasMcpServerEntry
  servers?: unknown[]
}

export function detectCanvasMcpPlatform(navigatorLike?: { userAgent?: string, platform?: string }): CanvasMcpPlatform {
  const source = navigatorLike
    ?? (typeof navigator === "undefined" ? undefined : navigator)
  const text = `${source?.userAgent || ""} ${source?.platform || ""}`.toLowerCase()
  return text.includes("win") ? "windows" : "posix"
}

function trimTrailingSeparators(value: string): string {
  return value.replace(/[\\/]+$/, "")
}

export function canvasMcpDataDir(workspaceDir: string, platform: CanvasMcpPlatform = "posix"): string {
  const root = trimTrailingSeparators(String(workspaceDir || ""))
  const separator = platform === "windows" ? "\\" : "/"
  return `${root}${separator}data`
}

export function canvasMcpPluginDir(context: CanvasMcpRegistrationContext): string {
  const platform = context.platform ?? detectCanvasMcpPlatform()
  const separator = platform === "windows" ? "\\" : "/"
  return `${canvasMcpDataDir(context.workspaceDir, platform)}${separator}plugins${separator}${context.pluginName}`
}

export function buildCanvasMcpServerEntry(context: CanvasMcpRegistrationContext): CanvasMcpServerEntry {
  const platform = context.platform ?? detectCanvasMcpPlatform()
  const pluginDir = canvasMcpPluginDir(context)
  const dataDir = canvasMcpDataDir(context.workspaceDir, platform)
  if (platform === "windows") {
    return {
      id: CANVAS_MCP_SERVER_ID,
      name: CANVAS_MCP_SERVER_NAME,
      enabled: true,
      type: "stdio",
      command: "cmd",
      args: ["/c", `${pluginDir}\\${WINDOWS_LAUNCHER.replace(/\//g, "\\")}`],
      inheritEnv: ["USERPROFILE", "PATH", "TEMP"],
      env: { SIYUAN_CANVAS_DATA_DIR: dataDir },
      timeout: 30,
    }
  }
  return {
    id: CANVAS_MCP_SERVER_ID,
    name: CANVAS_MCP_SERVER_NAME,
    enabled: true,
    type: "stdio",
    command: "/bin/sh",
    args: [`${pluginDir}/${POSIX_LAUNCHER}`],
    inheritEnv: ["HOME", "PATH"],
    env: { SIYUAN_CANVAS_DATA_DIR: dataDir },
    timeout: 30,
  }
}

export function canvasMcpServerScriptPath(context: CanvasMcpRegistrationContext): string {
  const platform = context.platform ?? detectCanvasMcpPlatform()
  const separator = platform === "windows" ? "\\" : "/"
  return `${canvasMcpPluginDir(context)}${separator}${SERVER_SCRIPT.replace(/\//g, separator)}`
}

export function findCanvasMcpServer(servers: unknown): CanvasMcpServerEntry | undefined {
  if (!Array.isArray(servers)) {
    return undefined
  }
  return servers.find((server) => {
    if (!server || typeof server !== "object") {
      return false
    }
    const candidate = server as Partial<CanvasMcpServerEntry>
    return candidate.id === CANVAS_MCP_SERVER_ID || candidate.name === CANVAS_MCP_SERVER_NAME
  }) as CanvasMcpServerEntry | undefined
}

export interface CanvasAiSection {
  mcp?: {
    servers?: CanvasMcpServerEntry[]
    exposurePolicy?: unknown
    [key: string]: unknown
  }
  [key: string]: unknown
}

function unwrap<T>(response: any): T | null {
  if (!response || typeof response !== "object") {
    return null
  }
  const code = (response as { code?: number }).code
  if (typeof code === "number" && code !== 0) {
    return null
  }
  return ((response as { data?: T }).data ?? null) as T | null
}

export async function readCanvasAiSection(): Promise<CanvasAiSection | null> {
  const response = await fetchSyncPost("/api/setting/getSection", { namespace: "ai" })
  const payload = unwrap<{ conf?: { ai?: CanvasAiSection } }>(response)
  const ai = payload?.conf?.ai
  return ai && typeof ai === "object" ? ai : null
}

function withServer(ai: CanvasAiSection, entry: CanvasMcpServerEntry): CanvasAiSection {
  const mcp = ai.mcp && typeof ai.mcp === "object" ? ai.mcp : {}
  const existing = Array.isArray(mcp.servers) ? mcp.servers : []
  const filtered = existing.filter((server) => {
    const candidate = server as Partial<CanvasMcpServerEntry>
    return candidate?.id !== entry.id && candidate?.name !== entry.name
  })
  return { ...ai, mcp: { ...mcp, servers: [...filtered, entry] } }
}

function withoutServer(ai: CanvasAiSection): CanvasAiSection {
  const mcp = ai.mcp && typeof ai.mcp === "object" ? ai.mcp : {}
  const existing = Array.isArray(mcp.servers) ? mcp.servers : []
  const filtered = existing.filter((server) => {
    const candidate = server as Partial<CanvasMcpServerEntry>
    return candidate?.id !== CANVAS_MCP_SERVER_ID && candidate?.name !== CANVAS_MCP_SERVER_NAME
  })
  return { ...ai, mcp: { ...mcp, servers: filtered } }
}

async function submitAiSection(ai: CanvasAiSection): Promise<{ ok: boolean, message: string }> {
  const response = await fetchSyncPost("/api/setting/setAI", ai)
  const code = (response as { code?: number } | null)?.code
  if (typeof code !== "number") {
    return { ok: false, message: "思源没有返回可用的设置响应" }
  }
  if (code !== 0) {
    const msg = (response as { msg?: string }).msg || "未知错误"
    return { ok: false, message: `保存 AI 设置失败：${msg}` }
  }
  return { ok: true, message: "" }
}

export async function registerCanvasMcpTools(context: CanvasMcpRegistrationContext): Promise<CanvasMcpRegistrationResult> {
  const entry = buildCanvasMcpServerEntry(context)
  const ai = await readCanvasAiSection()
  if (!ai) {
    return { ok: false, message: "读取思源 AI 配置失败，无法注册 MCP 工具" }
  }
  const submitted = await submitAiSection(withServer(ai, entry))
  if (!submitted.ok) {
    return { ok: false, message: submitted.message, server: entry }
  }
  const verification = await readCanvasAiSection()
  const server = findCanvasMcpServer(verification?.mcp?.servers)
  if (!server) {
    return {
      ok: false,
      message: "设置已提交，但未在 AI 配置中找到 Canvas MCP 服务器（可能处于内置模型策略模式）",
      server: entry,
    }
  }
  return {
    ok: true,
    message: `已注册 ${CANVAS_MCP_SERVER_NAME} MCP 服务器，内核会自动连接`,
    server,
    servers: verification?.mcp?.servers,
  }
}

export async function unregisterCanvasMcpTools(context: CanvasMcpRegistrationContext): Promise<CanvasMcpRegistrationResult> {
  const ai = await readCanvasAiSection()
  if (!ai) {
    return { ok: false, message: "读取思源 AI 配置失败，无法移除 MCP 工具" }
  }
  if (!findCanvasMcpServer(ai.mcp?.servers)) {
    return { ok: true, message: "Canvas MCP 服务器未注册" }
  }
  const submitted = await submitAiSection(withoutServer(ai))
  if (!submitted.ok) {
    return { ok: false, message: submitted.message }
  }
  const verification = await readCanvasAiSection()
  if (findCanvasMcpServer(verification?.mcp?.servers)) {
    return { ok: false, message: "移除后配置仍包含 Canvas MCP 服务器，请手动检查 设置 → AI → MCP" }
  }
  void context
  return { ok: true, message: "已从思源移除 Canvas MCP 服务器" }
}
