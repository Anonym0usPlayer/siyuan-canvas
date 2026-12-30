/* @vitest-environment jsdom */
import { mount } from "@vue/test-utils"
import { describe, expect, it } from "vitest"
import CanvasProseMirrorEditor from "@/components/canvas/CanvasProseMirrorEditor.vue"

async function mountEditor(modelValue: string) {
  const wrapper = mount(CanvasProseMirrorEditor, {
    props: { modelValue },
    attachTo: document.body,
  })
  await wrapper.vm.$nextTick()
  await wrapper.vm.$nextTick()
  return wrapper
}

describe("CanvasProseMirrorEditor 源码回退", () => {
  it("含表格的卡片用纯文本源码模式，不挂载富文本编辑区", async () => {
    const wrapper = await mountEditor("| A | B |\n| --- | --- |\n| 1 | 2 |")

    expect(wrapper.find(".canvas-prosemirror__source").exists()).toBe(true)
    expect(wrapper.find(".canvas-prosemirror__content").exists()).toBe(false)
    wrapper.unmount()
  })

  it("源码模式原样回写，不重新序列化", async () => {
    const original = "| A | B |\n| --- | --- |\n| 1 | 2 |\n\n- [ ] 待办"
    const wrapper = await mountEditor(original)
    const textarea = wrapper.find(".canvas-prosemirror__source")

    await textarea.setValue(`${original}\n\n补充一行`)
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([`${original}\n\n补充一行`])
    expect((wrapper.vm as unknown as { getMarkdown: () => string }).getMarkdown()).toBe(
      `${original}\n\n补充一行`,
    )
    wrapper.unmount()
  })

  it("Esc 结束编辑并交由父级提交", async () => {
    const wrapper = await mountEditor("- [ ] 待办")
    await wrapper.find(".canvas-prosemirror__source").trigger("keydown", { key: "Escape" })

    expect(wrapper.emitted("finish")).toHaveLength(1)
    wrapper.unmount()
  })

  it("普通 Markdown 仍走富文本编辑器", async () => {
    const wrapper = await mountEditor("## 标题\n\n正文 **加粗**")

    expect(wrapper.find(".canvas-prosemirror__content").exists()).toBe(true)
    expect(wrapper.find(".canvas-prosemirror__source").exists()).toBe(false)
    wrapper.unmount()
  })
})
