/* @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from "vitest"
import { pickWorkspacePath, resolveWorkspaceDirectory } from "@/canvas/workspace-directory"

describe("工作区路径解析", () => {
  afterEach(() => {
    delete (window as any).siyuan
  })

  it("优先使用渲染进程里的配置", async () => {
    ;(window as any).siyuan = { config: { system: { workspaceDir: "/Users/Lord/Vault/笔记" } } }
    const post = vi.fn()
    await expect(resolveWorkspaceDirectory({ post })).resolves.toBe("/Users/Lord/Vault/笔记")
    expect(post).not.toHaveBeenCalled()
  })

  it("渲染进程配置为空时读 getConf", async () => {
    const post = vi.fn(async (url: string) => {
      if (url === '/api/system/getConf') return { data: { conf: { system: { workspaceDir: 'D:\\MyVault' } } } }
      throw new Error('unexpected')
    })
    await expect(resolveWorkspaceDirectory({ post })).resolves.toBe('D:\\MyVault')
  })

  it("getConf 的 workspaceDir 为空时回退到 getWorkspaces", async () => {
    const post = vi.fn(async (url: string) => {
      if (url === '/api/system/getConf') return { data: { conf: { system: { workspaceDir: '' } } } }
      if (url === '/api/system/getWorkspaces') {
        return { data: [{ path: '/Users/Lord/Closed', closed: true }, { path: '/Users/Lord/Vault/笔记', closed: false }] }
      }
      throw new Error('unexpected')
    })
    await expect(resolveWorkspaceDirectory({ post })).resolves.toBe('/Users/Lord/Vault/笔记')
  })

  it("全部来源都失败时返回空字符串", async () => {
    const post = vi.fn(async () => {
      throw new Error('network down')
    })
    await expect(resolveWorkspaceDirectory({ post })).resolves.toBe('')
  })

  it("pickWorkspacePath 跳过已关闭的工作区", () => {
    expect(pickWorkspacePath([{ path: '/a', closed: true }, { path: '/b', closed: false }])).toBe('/b')
    expect(pickWorkspacePath([{ path: '/a', closed: true }])).toBe('/a')
    expect(pickWorkspacePath(null)).toBe('')
    expect(pickWorkspacePath([{ path: '  ' }])).toBe('')
  })
})
