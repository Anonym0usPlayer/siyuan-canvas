/* @vitest-environment jsdom */

import { mount } from "@vue/test-utils"
import { describe, expect, it, vi } from "vitest"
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

/** 点进某一块里的某一行，返回该行的编辑框（其余行是渲染态，没有 textarea）。 */
async function clickLine(
  wrapper: Awaited<ReturnType<typeof mountEditor>>,
  blockIndex: number,
  lineIndex: number,
) {
  const block = wrapper.findAll('[data-testid="canvas-markdown-block"]')[blockIndex]
  if (!block.find("textarea").exists()) {
    await block.trigger("click")
  }
  await block.findAll(".canvas-markdown-editor__line")[lineIndex].trigger("pointerdown")
  await nextTick()
  return wrapper.find("textarea")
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

  it("Enter 在光标处拆块，光标落在新块开头", async () => {
    const wrapper = await mountEditor("前半后半")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    const textarea = wrapper.find("textarea")
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(2, 2)
    await textarea.trigger("keydown", { key: "Enter" })

    const blocks = wrapper.findAll('[data-testid="canvas-markdown-block"]')
    expect(blocks).toHaveLength(2)
    expect(blocks[0].text()).toContain("前半")
    const next = (wrapper.find("textarea").element as HTMLTextAreaElement)
    expect(next.value).toBe("后半")
    expect(next.selectionStart).toBe(0)
    wrapper.unmount()
  })

  it("连续回车不会堆出多个空块", async () => {
    const wrapper = await mountEditor("甲乙")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    const textarea = wrapper.find("textarea")
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(2, 2)
    await textarea.trigger("keydown", { key: "Enter" })
    await wrapper.find("textarea").trigger("keydown", { key: "Enter" })
    await wrapper.find("textarea").trigger("keydown", { key: "Enter" })
    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(2)
    wrapper.unmount()
  })

  it("Shift 点另一块时切到整卡并选中跨块区间", async () => {
    const wrapper = await mountEditor("甲\n\n乙\n\n丙")
    const blocks = wrapper.findAll('[data-testid="canvas-markdown-block"]')
    await blocks[0].trigger("click")
    const shiftPointerDown = new MouseEvent("pointerdown", { bubbles: true, cancelable: true })
    Object.defineProperty(shiftPointerDown, "shiftKey", { value: true })
    blocks[1].element.dispatchEvent(shiftPointerDown)
    await nextTick()
    await nextTick()

    const source = wrapper.find("textarea")
    expect(source.classes()).toContain("canvas-markdown-editor__source")
    const element = source.element as HTMLTextAreaElement
    expect(element.value).toBe("甲\n\n乙\n\n丙")
    // 光标默认在首块末尾（偏移 1），Shift 点第二块 → 选中 [1, 3)
    expect(element.selectionStart).toBe(1)
    expect(element.selectionEnd).toBe(3)
    wrapper.unmount()
  })

  it("粘贴多段内容按空行拆成多个块", async () => {
    const wrapper = await mountEditor("甲\n\n丁")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    const textarea = wrapper.find("textarea").element as HTMLTextAreaElement
    textarea.setSelectionRange(1, 1)

    const event = new Event("paste", { bubbles: true, cancelable: true })
    Object.defineProperty(event, "clipboardData", {
      value: { getData: () => "乙段\n\n丙段" },
    })
    textarea.dispatchEvent(event)
    await nextTick()

    const blocks = wrapper.findAll('[data-testid="canvas-markdown-block"]')
    expect(blocks).toHaveLength(3)
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["甲乙段\n\n丙段\n\n丁"])
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).value).toBe("丙段")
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

  it("方向键跨块：块尾↓跳到下一块开头", async () => {
    const wrapper = await mountEditor("甲\n\n乙\n\n丙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    const textarea = wrapper.find("textarea").element as HTMLTextAreaElement
    textarea.setSelectionRange(1, 1)
    await wrapper.find("textarea").trigger("keydown", { key: "ArrowDown" })
    await nextTick()
    await nextTick()
    const next = wrapper.find("textarea").element as HTMLTextAreaElement
    expect(next.value).toBe("乙")
    expect(next.selectionStart).toBe(0)
    wrapper.unmount()
  })

  it("方向键跨块：块首↑跳到上一块末尾", async () => {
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

  it("方向键跨块：行首←与行尾→跳到相邻块", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    let textarea = wrapper.find("textarea").element as HTMLTextAreaElement
    textarea.setSelectionRange(1, 1)
    await wrapper.find("textarea").trigger("keydown", { key: "ArrowRight" })
    await nextTick()
    await nextTick()
    textarea = wrapper.find("textarea").element as HTMLTextAreaElement
    expect([textarea.value, textarea.selectionStart]).toEqual(["乙", 0])

    await wrapper.find("textarea").trigger("keydown", { key: "ArrowLeft" })
    await nextTick()
    await nextTick()
    textarea = wrapper.find("textarea").element as HTMLTextAreaElement
    expect([textarea.value, textarea.selectionStart]).toEqual(["甲", 1])
    wrapper.unmount()
  })

  it("方向键跨块：多行块内↓落到下一行，块首↑不吞事件", async () => {
    const wrapper = await mountEditor("甲一\n甲二\n甲三\n\n乙")
    let textarea = await clickLine(wrapper, 0, 0)
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(2, 2)
    await textarea.trigger("keydown", { key: "ArrowDown" })
    await nextTick()
    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(2)
    // 同一时刻只有一个编辑框，活动行切到第二行
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).value).toBe("甲二")

    textarea = await clickLine(wrapper, 0, 0)
    const area = textarea.element as HTMLTextAreaElement
    area.focus()
    area.setSelectionRange(0, 0)
    const event = new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true })
    area.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    wrapper.unmount()
  })

  it("只有当前行是编辑框，其余行按预览渲染（标记不显示）", async () => {
    const wrapper = await mountEditor("- 甲\n- 乙")
    await clickLine(wrapper, 0, 0)
    const block = wrapper.findAll('[data-testid="canvas-markdown-block"]')[0]
    expect(block.findAll("textarea")).toHaveLength(1)
    const rendered = block.findAll(".canvas-markdown-editor__line-render")
    expect(rendered).toHaveLength(1)
    expect(rendered[0].text()).toBe("- 乙")
    wrapper.unmount()
  })

  it("点另一行切换活动行，编辑框换成那一行", async () => {
    const wrapper = await mountEditor("甲一\n甲二")
    await clickLine(wrapper, 0, 0)
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).value).toBe("甲一")
    await clickLine(wrapper, 0, 1)
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).value).toBe("甲二")
    wrapper.unmount()
  })

  it("会话内拆过块后 Esc 仍能整体放弃并还原块结构", async () => {
    let model = "甲\n\n乙"
    let wrapper: ReturnType<typeof mount>
    wrapper = mount(CanvasMarkdownEditor, {
      attachTo: document.body,
      props: {
        modelValue: model,
        render: renderBlock,
        "onUpdate:modelValue": (value: string) => {
          model = value
          void wrapper.setProps({ modelValue: value })
        },
      },
    })
    await nextTick()
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    const textarea = wrapper.find("textarea")
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(1, 1)
    await textarea.trigger("keydown", { key: "Enter" })
    const paste = new Event("paste", { bubbles: true, cancelable: true })
    Object.defineProperty(paste, "clipboardData", { value: { getData: () => "丙\n\n丁" } })
    wrapper.find("textarea").element.dispatchEvent(paste)
    await nextTick()
    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(4)
    expect(model).toBe("甲\n\n丙\n\n丁\n\n乙")

    await wrapper.find("textarea").trigger("keydown", { key: "Escape" })
    await nextTick()
    const blocks = wrapper.findAll('[data-testid="canvas-markdown-block"]')
    expect(blocks).toHaveLength(2)
    expect(blocks.map((block) => block.text())).toEqual(["甲", "乙"])
    expect(wrapper.find("textarea").exists()).toBe(false)
    expect(model).toBe("甲\n\n乙")
    wrapper.unmount()
  })

  it("块内链接单击进入编辑，Ctrl/Cmd+单击才放行跳转", async () => {
    const render = (markdown: string) => markdown.includes("链接")
      ? '<p><a href="https://example.com" target="_blank" rel="noopener">链接</a></p>'
      : `<p>${markdown}</p>`
    const wrapper = mount(CanvasMarkdownEditor, {
      attachTo: document.body,
      props: { modelValue: "[链接](https://example.com)", render },
    })
    await nextTick()

    const blocked = new MouseEvent("click", { bubbles: true, cancelable: true })
    wrapper.find("a").element.dispatchEvent(blocked)
    await nextTick()
    expect(blocked.defaultPrevented).toBe(true)
    expect(wrapper.find("textarea").exists()).toBe(true)
    wrapper.unmount()

    const second = mount(CanvasMarkdownEditor, {
      attachTo: document.body,
      props: { modelValue: "[链接](https://example.com)", render },
    })
    await nextTick()
    const allowed = new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true })
    second.find("a").element.dispatchEvent(allowed)
    await nextTick()
    expect(allowed.defaultPrevented).toBe(false)
    expect(second.find("textarea").exists()).toBe(false)
    second.unmount()
  })

  it("代码围栏块编辑态使用等宽样式", async () => {
    const wrapper = await mountEditor("```\ncode\n```")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    expect(wrapper.find("textarea").classes()).toContain("canvas-markdown-editor__textarea--code")
    wrapper.unmount()
  })

  it("点卡片空白处自动在末尾续写新块", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    await wrapper.find('[data-testid="canvas-markdown-editor"]').trigger("click")
    await nextTick()
    const blocks = wrapper.findAll('[data-testid="canvas-markdown-block"]')
    expect(blocks).toHaveLength(3)
    const textarea = wrapper.find("textarea")
    expect(textarea.exists()).toBe(true)
    expect((textarea.element as HTMLTextAreaElement).value).toBe("")
    wrapper.unmount()
  })

  it("编辑态不再显示快捷键提示条", async () => {
    const wrapper = await mountEditor("甲")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    expect(wrapper.find('[data-testid="canvas-markdown-editor-hint"]').exists()).toBe(false)
    expect(wrapper.find(".canvas-markdown-editor__hint").exists()).toBe(false)
    wrapper.unmount()
  })

  it("按 Ctrl+E 切到源码模式且不退出编辑", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    await wrapper.find("textarea").trigger("keydown", { key: "e", ctrlKey: true })
    await nextTick()
    expect(wrapper.find(".canvas-markdown-editor__source").exists()).toBe(true)
    expect((wrapper.find(".canvas-markdown-editor__source").element as HTMLTextAreaElement).value).toBe("甲\n\n乙")
    expect(wrapper.emitted("finish")).toBeUndefined()
    wrapper.unmount()
  })

  it("源码模式按 Ctrl+E 回到原来那块继续编辑", async () => {
    const wrapper = await mountEditor("甲\n\n乙\n\n丙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[1].trigger("click")
    await wrapper.find("textarea").trigger("keydown", { key: "e", ctrlKey: true })
    await nextTick()
    expect(wrapper.find(".canvas-markdown-editor__source").exists()).toBe(true)
    await wrapper.find(".canvas-markdown-editor__source").trigger("keydown", { key: "e", ctrlKey: true })
    await nextTick()
    await nextTick()
    const textarea = wrapper.find("textarea")
    expect(textarea.exists()).toBe(true)
    expect((textarea.element as HTMLTextAreaElement).value).toBe("乙")
    expect(wrapper.emitted("finish")).toBeUndefined()
    wrapper.unmount()
  })

  it("源码模式下点卡片空白不会退出编辑", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    await wrapper.find("textarea").trigger("keydown", { key: "e", ctrlKey: true })
    await nextTick()
    await wrapper.find('[data-testid="canvas-markdown-editor"]').trigger("pointerdown")
    await nextTick()
    expect(wrapper.find(".canvas-markdown-editor__source").exists()).toBe(true)
    expect(wrapper.emitted("finish")).toBeUndefined()
    wrapper.unmount()
  })

  it("Tab 给列表项加四个空格缩进", async () => {
    const wrapper = await mountEditor("- 甲\n- 乙")
    const textarea = await clickLine(wrapper, 0, 0)
    const el = textarea.element as HTMLTextAreaElement
    el.focus()
    el.setSelectionRange(2, 2)
    await textarea.trigger("keydown", { key: "Tab" })
    await nextTick()
    await nextTick()
    // 缩进收进行模型：正文不再带 4 个空格，位移由行级 margin 表现
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).value).toBe("- 甲")
    expect((wrapper.findAll(".canvas-markdown-editor__line")[0].element as HTMLElement).style.marginLeft).toBe("22px")
    await wrapper.find("textarea").trigger("blur")
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["    - 甲\n- 乙"])
    wrapper.unmount()
  })

  it("Shift+Tab 把嵌套列表项退回一级", async () => {
    const wrapper = await mountEditor("  - 甲\n- 乙")
    const textarea = await clickLine(wrapper, 0, 0)
    ;(textarea.element as HTMLTextAreaElement).focus()
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(4, 4)
    await textarea.trigger("keydown", { key: "Tab", shiftKey: true })
    await nextTick()
    await nextTick()
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).value).toBe("- 甲")
    expect((wrapper.findAll(".canvas-markdown-editor__line")[0].element as HTMLElement).style.marginLeft).toBe("")
    await wrapper.find("textarea").trigger("blur")
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["- 甲\n- 乙"])
    wrapper.unmount()
  })

  it("Tab 在普通段落里不改内容，也不让焦点跳走", async () => {
    const wrapper = await mountEditor("甲段\n\n乙段")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    const textarea = wrapper.find("textarea")
    const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })
    textarea.element.dispatchEvent(event)
    await nextTick()
    expect(event.defaultPrevented).toBe(true)
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).value).toBe("甲段")
    wrapper.unmount()
  })

  it("Tab 在代码块内插入两个空格", async () => {
    const wrapper = await mountEditor("```\ncode\n```")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    const textarea = wrapper.find("textarea")
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(0, 0)
    await textarea.trigger("keydown", { key: "Tab" })
    await nextTick()
    await nextTick()
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).value).toBe("    code")
    wrapper.unmount()
  })

  it("块首退格把两块合并成一块", async () => {
    const wrapper = await mountEditor("甲段\n\n乙段")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[1].trigger("click")
    const textarea = wrapper.find("textarea")
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(0, 0)
    await textarea.trigger("keydown", { key: "Backspace" })
    await nextTick()
    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(1)
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["甲段乙段"])
    const merged = wrapper.find("textarea").element as HTMLTextAreaElement
    expect(merged.value).toBe("甲段乙段")
    expect(merged.selectionStart).toBe(2)
    wrapper.unmount()
  })

  it("块尾 Delete 把下一块并入当前块", async () => {
    const wrapper = await mountEditor("甲段\n\n乙段\n\n丙段")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[1].trigger("click")
    const textarea = wrapper.find("textarea")
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(2, 2)
    await textarea.trigger("keydown", { key: "Delete" })
    await nextTick()
    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(2)
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["甲段\n\n乙段丙段"])
    const merged = wrapper.find("textarea").element as HTMLTextAreaElement
    expect(merged.value).toBe("乙段丙段")
    expect(merged.selectionStart).toBe(2)
    wrapper.unmount()
  })

  it("块中间退格仍是普通删字符，不跨块合并", async () => {
    const wrapper = await mountEditor("甲段\n\n乙段")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[1].trigger("click")
    const textarea = wrapper.find("textarea")
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(1, 1)
    await textarea.trigger("keydown", { key: "Backspace" })
    await nextTick()
    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(2)
    expect(wrapper.emitted("update:modelValue")).toBeUndefined()
    wrapper.unmount()
  })

  it("编辑态按块的类型套上渲染态排版，单行只占一行", async () => {
    const cases: Array<[string, string]> = [
      ["## 二级标题", "canvas-markdown-editor__textarea--h2"],
      ["> 引用内容", "canvas-markdown-editor__textarea--quote"],
      ["- 列表项", "canvas-markdown-editor__textarea--list"],
      ["1. 有序项", "canvas-markdown-editor__textarea--ordered"],
    ]
    for (const [markdown, expected] of cases) {
      const wrapper = await mountEditor(markdown)
      await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
      const textarea = wrapper.find("textarea")
      expect(textarea.classes()).toContain(expected)
      expect(textarea.attributes("rows")).toBe("1")
      wrapper.unmount()
    }
  })

  it("普通段落不带标题/列表类，行高仍为 1.6", async () => {
    const wrapper = await mountEditor("普通一段文字")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    const classes = wrapper.find("textarea").classes()
    expect(classes.some((name) => name.includes("--h") || name.includes("--list") || name.includes("--quote"))).toBe(false)
    wrapper.unmount()
  })

  it("代码块编辑只显示围栏内内容，提交后原样补回围栏", async () => {
    const wrapper = await mountEditor("```js\nconst a = 1\n```")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    const textarea = wrapper.find("textarea")
    expect((textarea.element as HTMLTextAreaElement).value).toBe("const a = 1")

    await textarea.setValue("const a = 2")
    await textarea.trigger("blur")
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["```js\nconst a = 2\n```"])
    wrapper.unmount()
  })

  it("代码块内输入多行时围栏仍只有一对", async () => {
    const wrapper = await mountEditor("```\nline1\n```")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    const textarea = wrapper.find("textarea")
    await textarea.setValue("line1\nline2")
    await textarea.trigger("blur")
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["```\nline1\nline2\n```"])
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
  it("按 Ctrl+E 后变成一份完整 Markdown 源码", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    await wrapper.find("textarea").trigger("keydown", { key: "e", ctrlKey: true })

    const source = wrapper.find(".canvas-markdown-editor__source")
    expect(source.exists()).toBe(true)
    expect((source.element as HTMLTextAreaElement).value).toBe("甲\n\n乙")
    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(0)
    wrapper.unmount()
  })

  it("整卡编辑后失焦提交整份内容", async () => {
    const wrapper = await mountEditor("甲\n\n乙")
    await wrapper.findAll('[data-testid="canvas-markdown-block"]')[0].trigger("click")
    await wrapper.find("textarea").trigger("keydown", { key: "e", ctrlKey: true })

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
    await wrapper.find("textarea").trigger("keydown", { key: "e", ctrlKey: true })
    const source = wrapper.find(".canvas-markdown-editor__source")
    await source.setValue("改坏了")
    await source.trigger("keydown", { key: "Escape" })

    expect(wrapper.find(".canvas-markdown-editor__source").exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(2)
    expect(wrapper.emitted("update:modelValue")).toBeUndefined()
    wrapper.unmount()
  })
})

describe("CanvasMarkdownEditor 输入体验", () => {
  it("输入法组合中的 Enter 不拆块", async () => {
    const wrapper = await mountEditor("甲乙")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    const textarea = wrapper.find("textarea")
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(1, 1)
    await textarea.trigger("keydown", { key: "Enter", isComposing: true })

    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(1)
    wrapper.unmount()
  })

  it("列表项回车在同一块里续写下一项，便于用 Tab 建多级列表", async () => {
    const wrapper = await mountEditor("- 甲")
    const textarea = await clickLine(wrapper, 0, 0)
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(4, 4)
    await textarea.trigger("keydown", { key: "Enter" })

    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(1)
    expect((wrapper.find("textarea").element as HTMLTextAreaElement).value).toBe("- ")
    wrapper.unmount()
  })

  it("空列表项再回车退出列表，落到新的普通段落", async () => {
    const wrapper = await mountEditor("- 甲")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    const textarea = wrapper.find("textarea")
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(4, 4)
    await textarea.trigger("keydown", { key: "Enter" })
    await nextTick()
    await wrapper.find("textarea").trigger("keydown", { key: "Enter" })
    await nextTick()

    const blocks = wrapper.findAll('[data-testid="canvas-markdown-block"]')
    expect(blocks).toHaveLength(2)
    expect(blocks[0].text()).toContain("甲")
    const next = wrapper.find("textarea").element as HTMLTextAreaElement
    expect(next.value).toBe("")
    wrapper.unmount()
  })

  it("代码围栏内回车只换行", async () => {
    const wrapper = await mountEditor("```\ncode")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    const textarea = wrapper.find("textarea")
    const value = (textarea.element as HTMLTextAreaElement).value
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(value.length, value.length)
    await textarea.trigger("keydown", { key: "Enter" })

    expect(wrapper.findAll('[data-testid="canvas-markdown-block"]')).toHaveLength(1)
    const lines = wrapper.findAll("textarea").map((node) => (node.element as HTMLTextAreaElement).value)
    expect(lines).toEqual(["```", "code", ""])
    wrapper.unmount()
  })

  it("Ctrl+Enter 提交并退出编辑", async () => {
    const wrapper = await mountEditor("甲")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")
    const textarea = wrapper.find("textarea")
    await textarea.setValue("甲改")
    await textarea.trigger("keydown", { key: "Enter", ctrlKey: true })

    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["甲改"])
    expect(wrapper.emitted("finish")).toHaveLength(1)
    wrapper.unmount()
  })

  it("预览态拖选文字时不进入编辑", async () => {
    const spy = vi.spyOn(window, "getSelection").mockReturnValue({ toString: () => "甲" } as unknown as Selection)
    const wrapper = await mountEditor("甲")
    await wrapper.find('[data-testid="canvas-markdown-block"]').trigger("click")

    expect(wrapper.find("textarea").exists()).toBe(false)
    spy.mockRestore()
    wrapper.unmount()
  })
})
