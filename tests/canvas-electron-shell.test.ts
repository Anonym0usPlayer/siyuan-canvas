/* @vitest-environment jsdom */

import { afterEach, describe, expect, it } from "vitest"
import { getElectronModule, getElectronShell } from "@/canvas/electron-shell"

describe("electron shell 探测", () => {
  afterEach(() => {
    delete (window as any).require
    delete (globalThis as any).require
  })

  it("浏览器环境没有 require 时返回 null", () => {
    expect(getElectronModule()).toBeNull()
    expect(getElectronShell()).toBeNull()
  })

  it("通过 @electron/remote 取到主进程 shell", () => {
    const shell = { showItemInFolder: () => undefined }
    ;(window as any).require = (name: string) => {
      if (name === '@electron/remote') {
        return { require: (mod: string) => (mod === 'electron' ? { shell } : null) }
      }
      throw new Error(`unexpected module: ${name}`)
    }
    expect(getElectronShell()).toBe(shell)
  })

  it("remote 不可用时回退到直接 require('electron')", () => {
    const shell = { openPath: async () => '' }
    ;(window as any).require = (name: string) => {
      if (name === '@electron/remote') throw new Error('remote disabled')
      if (name === 'electron') return { shell }
      throw new Error(`unexpected module: ${name}`)
    }
    expect(getElectronShell()).toBe(shell)
  })

  it("两种来源都拿不到 shell 时返回 null", () => {
    ;(window as any).require = (name: string) => {
      if (name === '@electron/remote') return { require: () => ({}) }
      return {}
    }
    expect(getElectronShell()).toBeNull()
  })
})
