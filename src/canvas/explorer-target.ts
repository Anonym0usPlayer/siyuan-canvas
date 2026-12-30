/**
 * 把工作区内的相对路径解析成系统绝对路径，供「打开所在目录」使用。
 *
 * 关键点：分隔符必须跟着工作区目录本身走，不能在 macOS / Linux 上也拼成反斜杠，
 * 否则 `shell.openPath` 会拿到 `\Users\...` 这种非法路径而静默失败。
 */
export interface ExplorerTarget {
  /** 文件所在目录；用于 shell.openPath 兜底。 */
  directoryPath: string
  /** 目标本身（文件或目录），用于 shell.showItemInFolder 在文件管理器中定位。 */
  itemPath: string
}

function detectSeparator(workspaceDir: string): string {
  if (workspaceDir.includes('\\') || /^[a-zA-Z]:/.test(workspaceDir)) return '\\'
  return '/'
}

function collapseSeparators(value: string, separator: string): string {
  if (separator === '\\') {
    // 保留 UNC 前缀 \\server\\share
    const unc = value.startsWith('\\\\')
    const body = unc ? value.slice(2) : value
    return `${unc ? '\\\\' : ''}${body.replace(/\\{2,}/g, '\\')}`
  }
  return value.replace(/\/{2,}/g, '/')
}

function trimTrailingSeparators(value: string, separator: string): string {
  if (separator === '\\') {
    return /^[a-zA-Z]:\\$/.test(value) ? value : value.replace(/\\+$/, '')
  }
  return value === '/' ? value : value.replace(/\/+$/, '')
}

function trimLeadingSeparators(value: string, separator: string): string {
  return separator === '\\' ? value.replace(/^\\+/, '') : value.replace(/^\/+/, '')
}

function joinPath(base: string, relative: string, separator: string): string {
  const trimmedBase = trimTrailingSeparators(base, separator)
  if (!relative) return trimmedBase
  if (trimmedBase === '') return `${separator}${relative}`
  if (trimmedBase.endsWith(separator)) return `${trimmedBase}${relative}`
  return `${trimmedBase}${separator}${relative}`
}

function parentPath(absolutePath: string, separator: string): string {
  const index = absolutePath.lastIndexOf(separator)
  if (index <= 0) return absolutePath
  const parent = absolutePath.slice(0, index)
  // Windows 盘符根：'C:' 需要补成 'C:\'
  if (separator === '\\' && /^[a-zA-Z]:$/.test(parent)) return `${parent}\\`
  return parent
}

export interface ResolveExplorerTargetOptions {
  /** 右键目标是目录还是文件；缺省时按 `.canvas` 后缀推断。 */
  isFolder?: boolean
}

/**
 * @param workspaceDir 思源工作区绝对路径（conf.system.workspaceDir）
 * @param relativePath 工作区内的相对路径，如 `教学体系/课程.canvas`
 */
export function resolveExplorerTarget(
  workspaceDir: string,
  relativePath: string,
  options: ResolveExplorerTargetOptions = {},
): ExplorerTarget | null {
  const rawWorkspace = (workspaceDir || '').trim()
  if (!rawWorkspace) return null

  const separator = detectSeparator(rawWorkspace)
  const workspace = collapseSeparators(rawWorkspace, separator)
  const normalized = (relativePath || '').trim().replace(/[/\\]+/g, separator)
  const relative = trimTrailingSeparators(trimLeadingSeparators(normalized, separator), separator)

  const itemPath = joinPath(workspace, relative, separator)
  const isFolder = options.isFolder ?? !/\.canvas$/i.test(relative)
  return {
    // 目录目标打开它自己；文件目标打开它的上级目录
    directoryPath: isFolder ? itemPath : parentPath(itemPath, separator),
    itemPath,
  }
}
