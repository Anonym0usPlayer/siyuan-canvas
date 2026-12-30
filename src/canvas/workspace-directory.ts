import { fetchSyncPost } from "siyuan"

/**
 * 解析当前思源工作区的绝对路径。
 *
 * 不同版本 / 不同运行模式（本地内核、远程内核、工作区配置被隐藏）下
 * `/api/system/getConf` 的 `system.workspaceDir` 可能为空字符串，
 * 此时依次回退到渲染进程里的配置和工作区列表接口。
 */
export interface WorkspaceDirectorySources {
  /** 渲染进程里 SiYuan 前端的配置对象（window.siyuan.config）。 */
  rendererConfig?: { system?: { workspaceDir?: string } }
  post?: (url: string, payload?: Record<string, unknown>) => Promise<any>
}

function firstNonEmpty(...values: Array<string | undefined | null>): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

/** 从 getWorkspaces 的返回值里取第一个未关闭的工作区路径。 */
export function pickWorkspacePath(workspaces: unknown): string {
  if (!Array.isArray(workspaces)) return ''
  const opened = workspaces.find((item: any) => item && typeof item.path === 'string' && !item.closed)
  const fallback = workspaces.find((item: any) => item && typeof item.path === 'string')
  return firstNonEmpty((opened as any)?.path, (fallback as any)?.path)
}

export async function resolveWorkspaceDirectory(sources: WorkspaceDirectorySources = {}): Promise<string> {
  const config = sources.rendererConfig ?? (window as any)?.siyuan?.config
  const fromRenderer = config?.system?.workspaceDir
  if (firstNonEmpty(fromRenderer)) return firstNonEmpty(fromRenderer)

  const post = sources.post ?? (fetchSyncPost as unknown as WorkspaceDirectorySources['post'])

  try {
    const conf = await post?.('/api/system/getConf', {})
    const fromConf = conf?.data?.conf?.system?.workspaceDir
    if (firstNonEmpty(fromConf)) return firstNonEmpty(fromConf)
  } catch {
    // 继续尝试工作区列表
  }

  try {
    const workspaces = await post?.('/api/system/getWorkspaces', {})
    return pickWorkspacePath(workspaces?.data)
  } catch {
    return ''
  }
}
