/**
 * Electron 桌面端能力探测。
 *
 * 思源桌面端主窗口的 webPreferences 为 `nodeIntegration: true`、`contextIsolation: false`，
 * 并在主进程启用了 `@electron/remote/main`，因此渲染进程里可以通过
 * `require("@electron/remote").require("electron").shell` 拿到主进程的 shell 模块。
 * 浏览器环境（手机端 / 网页端）没有 `window.require`，这里统一返回 null。
 */
export interface ElectronShellLike {
  openExternal?: (url: string) => Promise<void>
  openPath?: (path: string) => Promise<string>
  showItemInFolder?: (path: string) => void
}

export interface ElectronModuleLike {
  shell?: ElectronShellLike
  webUtils?: unknown
}

function getRequire(): ((moduleName: string) => any) | null {
  const requireFn = (window as any)?.require ?? (globalThis as any)?.require
  return typeof requireFn === 'function' ? requireFn : null
}

/** 取 Electron 主进程模块对象（含 shell / webUtils 等），拿不到时返回 null。 */
export function getElectronModule(): ElectronModuleLike | null {
  const requireFn = getRequire()
  if (!requireFn) return null

  try {
    const remote = requireFn('@electron/remote')
    const fromRemote = remote && typeof remote.require === 'function'
      ? remote.require('electron')
      : null
    if (fromRemote?.shell) return fromRemote as ElectronModuleLike
  } catch {
    // 未启用 remote（部分 Electron 版本），继续尝试直接 require
  }

  try {
    const electron = requireFn('electron')
    if (electron?.shell) return electron as ElectronModuleLike
  } catch {
    // 浏览器 / 无 node 集成环境
  }

  return null
}

/** 取 Electron shell 模块，浏览器环境返回 null。 */
export function getElectronShell(): ElectronShellLike | null {
  return getElectronModule()?.shell ?? null
}
