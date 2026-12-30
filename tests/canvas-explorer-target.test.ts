import { describe, expect, it } from "vitest"
import { resolveExplorerTarget } from "@/canvas/explorer-target"

describe("resolveExplorerTarget", () => {
  it("macOS / Linux 工作区用正斜杠拼接，不再转成反斜杠", () => {
    const target = resolveExplorerTarget("/Users/Lord/Vault/笔记", "教学体系/课程.canvas")
    expect(target).toEqual({
      directoryPath: "/Users/Lord/Vault/笔记/教学体系",
      itemPath: "/Users/Lord/Vault/笔记/教学体系/课程.canvas",
    })
  })

  it("工作区根目录下的文件，所在目录就是工作区", () => {
    const target = resolveExplorerTarget("/Users/Lord/Vault/笔记", "学习地图.canvas")
    expect(target).toEqual({
      directoryPath: "/Users/Lord/Vault/笔记",
      itemPath: "/Users/Lord/Vault/笔记/学习地图.canvas",
    })
  })

  it("Windows 工作区用反斜杠拼接", () => {
    const target = resolveExplorerTarget("D:\\MyVault", "教学体系/课程.canvas")
    expect(target).toEqual({
      directoryPath: "D:\\MyVault\\教学体系",
      itemPath: "D:\\MyVault\\教学体系\\课程.canvas",
    })
  })

  it("Windows 盘符根目录不会拼出双反斜杠", () => {
    const target = resolveExplorerTarget("D:\\", "a.canvas")
    expect(target).toEqual({
      directoryPath: "D:\\",
      itemPath: "D:\\a.canvas",
    })
  })

  it("工作区与相对路径的多余分隔符会被裁掉", () => {
    const target = resolveExplorerTarget("/Users/Lord/Vault//笔记/", "/教学/课程.canvas/")
    expect(target).toEqual({
      directoryPath: "/Users/Lord/Vault/笔记/教学",
      itemPath: "/Users/Lord/Vault/笔记/教学/课程.canvas",
    })
  })

  it("相对路径为空或指向工作区根时返回工作区本身", () => {
    const target = resolveExplorerTarget("/Users/Lord/Vault/笔记", "/")
    expect(target).toEqual({
      directoryPath: "/Users/Lord/Vault/笔记",
      itemPath: "/Users/Lord/Vault/笔记",
    })
  })

  it("目录目标打开它自己，而不是上级目录", () => {
    const target = resolveExplorerTarget("/Users/Lord/Vault/笔记", "教学体系")
    expect(target).toEqual({
      directoryPath: "/Users/Lord/Vault/笔记/教学体系",
      itemPath: "/Users/Lord/Vault/笔记/教学体系",
    })
  })

  it("显式传入 kind 时以调用方判断为准", () => {
    const folder = resolveExplorerTarget("/Users/Lord/Vault/笔记", "奇怪的名字.canvas", { isFolder: true })
    expect(folder?.directoryPath).toBe("/Users/Lord/Vault/笔记/奇怪的名字.canvas")
    const file = resolveExplorerTarget("/Users/Lord/Vault/笔记", "无后缀文件", { isFolder: false })
    expect(file?.directoryPath).toBe("/Users/Lord/Vault/笔记")
  })

  it("工作区路径为空时返回 null", () => {
    expect(resolveExplorerTarget("", "a.canvas")).toBeNull()
    expect(resolveExplorerTarget("   ", "a.canvas")).toBeNull()
  })
})
