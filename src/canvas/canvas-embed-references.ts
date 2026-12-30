import {
  escapeMarkdownImageAlt,
  escapeMarkdownImageTitle,
  escapeMarkdownLinkText,
  CANVAS_PATH_ATTR,
} from "@/canvas/canvas-embed-insert"
import {
  getBlockKramdown,
  setBlockAttrs,
  sql,
  updateBlock,
} from "@/api"

export interface CanvasPathMapping {
  newPath: string
  oldPath: string
}

export interface CanvasReferenceRewriteDeps {
  getBlockKramdown: (id: string) => Promise<{ kramdown?: string } | undefined>
  setBlockAttrs: (id: string, attrs: Record<string, string>) => Promise<unknown>
  sql: (stmt: string) => Promise<any[]>
  updateBlock: (markdown: string, id: string) => Promise<unknown>
}

export interface CanvasReferenceRewriteResult {
  failed: number
  updated: number
}

const defaultDeps: CanvasReferenceRewriteDeps = {
  getBlockKramdown: async (id: string) => {
    const res = await getBlockKramdown(id)
    return { kramdown: (res as { kramdown?: string } | undefined)?.kramdown }
  },
  setBlockAttrs: (id, attrs) => setBlockAttrs(id, attrs),
  sql: stmt => sql(stmt),
  updateBlock: (markdown, id) => updateBlock("markdown", markdown, id),
}

function canvasBaseName(path: string): string {
  return (path.replace(/^.*\//, "") || path).replace(/\.canvas$/i, "")
}

function canvasFileName(path: string): string {
  return path.replace(/^.*\//, "") || path
}

/**
 * 从块的 IAL 里取出 `custom-canvas-path` 的值，支持单/双引号与无引号三种写法。
 */
export function parseCanvasPathAttr(ial: string): string[] {
  if (!ial || !ial.includes(CANVAS_PATH_ATTR)) return []
  const regex = new RegExp(`${CANVAS_PATH_ATTR}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s}]+))`, "g")
  const paths: string[] = []
  for (const match of ial.matchAll(regex)) {
    const value = match[1] ?? match[2] ?? match[3] ?? ""
    if (value) paths.push(value)
  }
  return paths
}

/**
 * 把块 Markdown（kramdown）里对旧画布路径的引用替换成新路径。
 *
 * 除了链接 href 与 IAL 属性，还会同步图片 alt、图片 title、链接文字里的文件名，
 * 避免重命名后文档里仍显示旧文件名。
 */
export function rewriteCanvasReferenceKramdown(
  kramdown: string,
  mapping: CanvasPathMapping,
): string {
  const { newPath, oldPath } = mapping
  let next = kramdown ?? ""

  if (oldPath && oldPath !== newPath) {
    const oldTitle = canvasBaseName(oldPath)
    const newTitle = canvasBaseName(newPath)
    const oldFileName = canvasFileName(oldPath)
    const newFileName = canvasFileName(newPath)

    if (next.includes(oldPath)) {
      next = next.split(oldPath).join(newPath)
    }

    // 图片块：![alt](assets/x.svg "title")
    if (next.includes(`![`)) {
      const oldAlt = escapeMarkdownImageAlt(oldTitle)
      const newAlt = escapeMarkdownImageAlt(newTitle)
      if (oldAlt && oldAlt !== newAlt) {
        next = next.split(`![${oldAlt}](`).join(`![${newAlt}](`)
      }
      const oldImageTitle = escapeMarkdownImageTitle(oldTitle)
      const newImageTitle = escapeMarkdownImageTitle(newTitle)
      if (oldImageTitle && oldImageTitle !== newImageTitle) {
        next = next.split(`"${oldImageTitle}")`).join(`"${newImageTitle}")`)
      }
    }

    // 链接块：[文件名.canvas](path)
    const oldLinkText = escapeMarkdownLinkText(oldFileName)
    const newLinkText = escapeMarkdownLinkText(newFileName)
    if (oldLinkText && oldLinkText !== newLinkText) {
      next = next.split(`[${oldLinkText}](`).join(`[${newLinkText}](`)
    }
  }

  return next
}

/**
 * 画布文件（或目录）改名/移动后，修复文档里内嵌画布块的路径属性，
 * 让原有引用继续指向新文件，而不是静默失效。
 */
export async function rewriteCanvasReferences(
  mappings: readonly CanvasPathMapping[],
  deps: CanvasReferenceRewriteDeps = defaultDeps,
): Promise<CanvasReferenceRewriteResult> {
  const effective = mappings.filter(entry => entry.oldPath && entry.newPath && entry.oldPath !== entry.newPath)
  if (effective.length === 0) return { failed: 0, updated: 0 }

  const byOldPath = new Map(effective.map(entry => [entry.oldPath, entry]))

  let rows: any[] = []
  try {
    rows = await deps.sql(
      `SELECT id, ial FROM blocks WHERE ial LIKE '%${CANVAS_PATH_ATTR}%'`,
    )
  } catch {
    return { failed: 0, updated: 0 }
  }

  let updated = 0
  let failed = 0
  for (const row of rows ?? []) {
    const id = String(row?.id ?? "")
    if (!id) continue
    const paths = parseCanvasPathAttr(String(row?.ial ?? ""))
    const mapping = paths.map(path => byOldPath.get(path)).find(Boolean)
    if (!mapping) continue

    try {
      const res = await deps.getBlockKramdown(id)
      const kramdown = res?.kramdown ?? ""
      const nextKramdown = rewriteCanvasReferenceKramdown(kramdown, mapping)
      if (nextKramdown !== kramdown) {
        await deps.updateBlock(nextKramdown, id)
      }
      await deps.setBlockAttrs(id, { [CANVAS_PATH_ATTR]: mapping.newPath })
      updated += 1
    } catch {
      failed += 1
    }
  }

  return { failed, updated }
}
