/* @vitest-environment jsdom */

import { mount } from "@vue/test-utils"
import { describe, expect, it } from "vitest"
import { nextTick } from "vue"

import CanvasMarkdownEditor from "@/components/canvas/CanvasMarkdownEditor.vue"

function renderBlock(markdown: string): string {
  return `<p>${markdown}</p>`
}

async function mountEditor(markdown: string) {
  const wrapper = mount(CanvasMarkdownEditor, {
    attachTo: document.body,
    props: {
      modelValue: markdown,
      render: renderBlock,
    },
  })
  await nextTick()
  return wrapper
}

describe("CanvasMarkdownEditor", () => {
  it("按块渲染 Markdown", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    const blocks = wrapper.findAll('[data-testid="canvas-markdown-block"]')
    expect(blocks).toHaveLength(2)
    expect(blocks[0].text()).toContain("甲")
    wrapper.unmount()
  })

  it("点击块进入源码编辑，失焦提交并回写 Markdown", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    const textarea = wrapper.find("textarea")
    expect(textarea.exists()).toBe(true)
    expect((textarea.element as HTMLTextAreaElement).value).toBe("甲")

    await textarea.setValue("甲改")
    await textarea.trigger("blur")

    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["甲改\n\n乙"])
    wrapper.unmount()
  })

  it("块间切换：点另一块后 blur 直接切过去", async () => {
    const wrapper = await mountEditor("甲\n\n乙\n\n丙")
    const blocks = wrapper.findAll('[data-testid="canvas-markdown-block"]')
    await blocks[0].trigger("click")
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).value).toBe("甲")

    await blocks[1].trigger("pointerdown")
    await wrapper.find("textarea").trigger("blur")
    expect(wrapper.findAll("textarea")).toHaveLength(1)
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).value).toBe("乙")
    expect(wrapper.emitted("finish")).toBeUndefined()
    wrapper.unmount()
  })

  it("点内边距退出编辑并交回父级", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    await wrapper.trigger("pointerdown")
    await wrapper.find("textarea").trigger("blur")
    expect(wrapper.emitted("finish")).toHaveLength(1)
    wrapper.unmount()
  })

  it("方向键跨块：块尾按下跳块首", async () => {
    const wrapper = await mountEditor("甲\n\n乙\n\n丙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    const textarea = wrapper.find("textarea").element as HTMLTextAreaElement
    textarea.setSelectionRange(1, 1)
    await wrapper.find("textarea").trigger("keydown", { key: "ArrowDown" })
    await nextTick()
    await nextTick()
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).value).toBe("乙")
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).selectionStart).toBe(0)
    wrapper.unmount()
  })

  it("方向键跨块：块首上按跳到上一块末尾", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[1].trigger("click")
    const textarea = wrapper.find("textarea").element as HTMLTextAreaElement
    textarea.setSelectionRange(0, 0)
    await wrapper.find("textarea").trigger("keydown", { key: "ArrowUp" })
    await nextTick()
    await nextTick()
    const next = wrapper.find("textarea").element as HTMLTextAreaElement
    expect(next.value).toBe("甲")
    expect(next.selectionStart).toBe(1)
    wrapper.unmount()
  })

  it("多行块内部按方向键不跨块", async () => {
    const wrapper = await mountEditor("甲一\n甲二\n甲三\n\n乙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    const textarea = wrapper.find("textarea").element as HTMLTextAreaElement
    textarea.setSelectionRange(4, 4)
    await wrapper.find("textarea").trigger("keydown", { key: "ArrowDown" })
    await nextTick()
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).value).toContain("甲二\n甲三")
    wrapper.unmount()
  })

  it("Escape 放弃修改且不发事件", async () => {
    const wrapper = await mountEditor("甲")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    await wrapper.find("textarea").setValue("改了")
    await wrapper.find("textarea").trigger("keydown", { key: "Escape" })

    expect(wrapper.emitted("update:modelValue")).toBeUndefined()
    wrapper.unmount()
  })

  it("Enter 拆出新块", async () => {
    const wrapper = await mountEditor("甲")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    const textarea = wrapper.find("textarea")
    await textarea.setValue("甲")
    await textarea.trigger("keydown", { key: "Enter" })

    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(2)
    expect(wrapper.findAll("textarea")).toHaveLength(1)
    wrapper.unmount()
  })

  it("空文档显示占位并可开始输入", async () => {
    const wrapper = await mountEditor("")
    const empty = wrapper.find(".canvas-markdown-editor__empty")
    expect(empty.exists()).toBe(true)
    await empty.trigger("click")
    expect(wrapper.find("textarea").exists()).toBe(true)
    wrapper.unmount()
  })
})

describe("CanvasMarkdownEditor 整卡编辑", () => {
  it("点“整卡编辑”后变成一份完整 Markdown 源码", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    await wrapper.find(".canvas-markdown-editor__mode").trigger("click")

    const source = wrapper.find(".canvas-markdown-editor__source")
    expect(source.exists()).toBe(true)
    expect((source.element as HTMLTextAreaElement).value).toBe("甲\n\n乙")
    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(0)
    wrapper.unmount()
  })

  it("整卡编辑后失焦提交整份内容", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    await wrapper.find(".canvas-markdown-editor__mode").trigger("click")

    const source = wrapper.find(".canvas-markdown-editor__source")
    await source.setValue("甲改\n\n乙改\n\n丙")
    await source.trigger("blur")

    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["甲改\n\n乙改\n\n丙"])
    expect(wrapper.emitted("finish")).toHaveLength(1)
    wrapper.unmount()
  })

  it("块内连续两次 Ctrl+A 升级为整卡全选", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    const textarea = wrapper.find("textarea")
    await textarea.trigger("keydown", { key: "a", ctrlKey: true })
    await textarea.trigger("keydown", { key: "a", ctrlKey: true })

    expect(wrapper.find(".canvas-markdown-editor__source").exists()).toBe(true)
    wrapper.unmount()
  })

  it("整卡编辑下 Escape 回到分块且舍弃改动", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    await wrapper.find(".canvas-markdown-editor__mode").trigger("click")
    const source = wrapper.find(".canvas-markdown-editor__source")
    await source.setValue("改坏了")
    await source.trigger("keydown", { key: "Escape" })

    expect(wrapper.find(".canvas-markdown-editor__source").exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(2)
    expect(wrapper.emitted("update:modelValue")).toBeUndefined()
    wrapper.unmount()
  })
})
