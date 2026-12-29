# Canvas —— 一个兼容 Obsidian Canvas 的思源笔记插件

**简体中文** · [English](README.md)

[![版本](https://img.shields.io/badge/version-1.5.5-2ea44f)](CHANGELOG.md)
[![思源版本](https://img.shields.io/badge/SiYuan-%E2%89%A52.10.14-3b82f6)](https://github.com/siyuan-note/siyuan)
[![许可证](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![JSON Canvas](https://img.shields.io/badge/format-JSON_Canvas-8b5cf6)](https://github.com/obsidianmd/jsoncanvas)

> 画布无界，思考有方。拆解、关联、汇聚，打破边界连节点，汇聚思路成蓝图。

在思源笔记里直接打开、编辑和创建 Obsidian `.canvas` 画布文件。底层是开放的
[JSON Canvas](https://github.com/obsidianmd/jsoncanvas) 格式，同一个文件在思源和 Obsidian 之间来回流转，不用转换、不做格式绑架、也不必在两个笔记软件之间反复横跳。

![Canvas 工作区](https://raw.githubusercontent.com/famotime/siyuan-canvas/main/assets/image-20260501190639-s2lebrh.png)

<video controls="controls" src="https://raw.githubusercontent.com/famotime/siyuan-canvas/main/assets/4月22日1-20260422214002-iw8j5j0.mp4"></video>

## 楔子

其实我不常用画布功能，只是手头有一些别人分享的 Obsidian Canvas 文档，初衷是直接在思源里打开阅读，而不必重回 Obsidian。说到底还是对"All-in-One"有执念：既然已经大费周章迁移到思源，就希望所有笔记都汇合在一处，所有操作都在一个工作台完成，不当来回切换的多持用户。

研究之后发现 Obsidian 已经把 `.canvas` 格式开放了，解析与互通就会简单得多。于是大干几天，"Canvas"诞生了。后来它长成了一个比"能看"多得多的东西：能编辑、能演示、能接 AI、能嵌进文档里。

## 亮点

- **原生思源体验** —— 侧栏 Dock 面板集成文档树与属性检视器，可从文档树或系统文件管理器把 `.canvas` 直接拖进画布，也能把实时画布预览嵌进普通文档。
- **目录自动同步** —— Dock 文档树会自动跟随工作区变化刷新：智能体生成的画布、别的工具写入的文件都会即时出现，拖拽排序时不被打断。
- **跟得上思考速度的编辑** —— 静默自动保存、撤销重做、多选排版工具、对齐辅助线、小地图，以及让大画布依然顺滑的视口裁剪。
- **画布不是一张静态截图** —— 卡片可渲染 Markdown、Mermaid 流程图、ECharts 图表或实时 SQL 查询结果，还能扩散关系图、交由大模型探索。
- **演示模式** —— 录制播放路径，把网状的知识图谱按线性逻辑一步步讲给观众听。
- **与 Obsidian 双向兼容** —— 保存时原样保留规范之外的未知字段，连线、分组、颜色、锚点方向都能完整往返。

## 功能

### 四类卡片

| 卡片 | 用途 | 举例 |
| --- | --- | --- |
| **文本** | 写下想法、笔记、备注 | 支持标题、列表、代码块、引用等 Markdown 语法 |
| **笔记** | 关联思源中的文档、块、图片素材或嵌套画布 | 双击跳转到对应内容 |
| **链接** | 放置网页地址 | 参考资料、外部文档的入口 |
| **分组** | 将相关卡片归类分组 | 按主题、阶段或优先级分组 |

- 文本卡片支持 GFM Markdown，并渲染 **Mermaid** 流程图与 **ECharts** 图表。
- 笔记卡片能识别思源文档、块 ID、工作区图片与嵌套 `.canvas`，双击在新标签页打开，并显示自动生成的缩略预览。
- 从剪贴板粘贴图片即可生成笔记卡片。
- 文件卡片可一键"转为文档"，变成真正的思源文档。

### 连线与关系

- 从卡片四边的锚点拖拽即可创建连线。
- 连线支持文字标签、箭头方向（无箭头 / 单向 / 双向）与颜色。
- 选中连线后可拖拽端点重新连接，或直接拖到空白处删除。
- 可选开启"选中节点高亮关联关系"，单选卡片时自动高亮其直接相连的连线、标签与相邻卡片，便于理清局部脉络。

![连线与标签](https://raw.githubusercontent.com/famotime/siyuan-canvas/main/assets/image-20260501191812-6nsesw1.png)

### 排版与布局

选中多个卡片后，浮动工具栏提供：

- **对齐** —— 左 / 水平居中 / 右 / 上 / 垂直居中 / 下
- **排列** —— 横排、纵排、网格（自动计算列数）
- **等距分布** —— 水平 / 垂直方向均匀分布
- **拉伸对齐** —— 水平 / 垂直方向铺满选区
- **调整层次** —— 置顶、置底、上移、下移
- **分组 / 取消分组**，分组支持折叠与展开
- `Ctrl` 拖拽复制卡片，`Ctrl + Shift` 拖拽沿水平或竖直方向复制
- 可选的拖拽对齐辅助线与吸附、画布小地图、支持自定义 HEX 与最近颜色的选色器

![排版工具](https://raw.githubusercontent.com/famotime/siyuan-canvas/main/assets/image-20260501190246-cbut0pi.png)

### 会生长的内容

- **动态查询卡片** —— 绑定 SQL 查询，实时渲染命中的文档与块，还能把结果拖出来变成新卡片。
- **扩散** —— 从笔记卡片一键扩散出链文档、入链文档或子文档关系图。
- **AI 探索** —— 结合卡片内容与前序连线构成的上下文，交给大模型下钻、发散或推演关联问题，自动在画布上排布新卡片与连线。默认直接复用思源 AI 设置里已经配好的模型供应商，可直接选择某个供应商，或"跟随编辑器 / 智能体默认模型"，无需另配 API Key；也支持直连 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages、Gemini，并可与 *API Switcher* 插件共享配置。
- **自动生成 Canvas** —— 联动"文档助手"插件，从文档关键内容或 AI 摘要生成 `.canvas`。
- **AI 构建** —— 在底部工具栏点「AI 构建」，描述一个主题，模型直接产出整张画布：卡片分层或放射排布、父子连线自动连好，还能按主题圈出分组、给关键节点上强调色。结构有问题时会先自动自修一轮。适合从零起一张思维画布，而不是在已有卡片上继续发散。

### 演示模式

- **路径录制** —— 按讲解顺序添加卡片，之后可继续录制、回退截断或重新编排。
- **播放** —— 缩放居中或暗色遮罩两种视觉效果，遮罩透明度可调，突出当前卡片。
- **自动播放** —— 按可配置间隔自动切换，可选强制 100% 缩放。

### 与思源深度联动

- **侧栏 Dock** —— 原生侧栏面板浏览 `.canvas` 文件，属性检视器编辑选中的卡片或连线。
- **文档内嵌预览** —— 输入 `/` 选择「Canvas：插入 Canvas 预览」，或按 `Ctrl+Shift+Alt+C`，可在"预览块"与"画布链接"之间切换；画布保存后预览会自动刷新。
- **拖拽导入** —— 从文档树把 `.canvas` 拖进画布生成预览卡片，也可从系统文件管理器拖入任何本地文件，非画布文件可调用系统默认程序打开。
- **导出** —— 导出整张画布或当前视口为 PNG，背景可选白色、透明或自定义颜色。

### AI 与画布 MCP 工具

插件随包带一个独立的 **MCP 服务器**（`mcp/`），把画布读写能力开放给思源自己的智能体——不是另起一套聊天窗口，而是让「设置 → AI」里已有的智能体直接会画布。

- **自动注册** —— 插件加载时把自己登记进「设置 → AI → MCP」，服务器名 `Canvas`；也可在「设置 → Canvas → AI 服务 → MCP 工具」手动注册或移除。
- **六个工具** —— `canvas_list`（列出画布目录下的画布）、`canvas_read`、`canvas_validate`、`canvas_build`（按大纲生成）、`canvas_layout`（自动排布）、`canvas_write`。
- **画布技能** —— 「AI 服务 → 画布技能」可一键安装/移除一段 SKILL.md，让智能体在需要画布时自动加载并按 build → validate → layout → write 的流程工作。
- **只碰工作区文件** —— 工具直接读写插件画布目录（默认 `data/storage/petal/siyuan-canvas`）下的 `.canvas`，相对路径以它为根，路径越界会被拒绝；不需要抓内核接口，也不经手 token。
- **前置条件** —— 需要思源自带 MCP 支持（3.9 及以上）与本机 Node.js；启动脚本会自己找 Homebrew、nvm、volta 等常见位置的 node。

### 输入与舒适度

- 滚轮以光标为中心缩放（0.1× – 2.5×），触控板支持双指平移与捏合缩放，并与鼠标滚轮智能区分。
- 右键拖拽平移，空白处框选，`Ctrl`/`Shift` 单击多选。
- 移动端与浏览器移动端提供仅查看模式，支持双指缩放。
- 四套配色主题：经典彩虹、冷调彩虹、复古大地、赛博霓虹；可关闭卡片标题栏获得极简外观。

![主题配色](https://raw.githubusercontent.com/famotime/siyuan-canvas/main/assets/image-20260501190509-pq8cjvq.png)

## 安装

### 应用市场

打开 **设置 → 集市 → 插件**，搜索 **Canvas**，安装并启用。

### 手动安装

1. 从最新 Release 下载 `package.zip`。
2. 解压到 `{工作空间}/data/plugins/siyuan-canvas/`。
3. 重启思源，在 **设置 → 集市 → 已下载** 中启用 **Canvas**。

要求思源笔记 **2.10.14** 或更高版本。

## 开始使用

1. 点击侧栏 Dock 中的 Canvas 图标，或执行命令 **打开 Canvas 工作区**。
2. 新建空白画布、按路径打开已有 `.canvas`，或导入本地 `.canvas` 文件。
3. 双击空白处添加文本卡片，或用底部工具栏添加文本、笔记、链接、分组卡片。
4. 拖拽卡片标题栏移动（隐藏标题栏时直接拖拽卡片顶部），拖拽角落手柄调整大小。
5. 从卡片锚点拖到另一张卡片即可连线，再在检视器中添加标签。
6. 画布默认自动保存，`Ctrl+S` 立即保存；若磁盘上的文件已被外部修改，会提示冲突。

## 快捷键

| 操作 | 快捷键 |
| --- | --- |
| 保存 | `Ctrl + S` |
| 撤销 / 重做 | `Ctrl + Z` / `Ctrl + Y`（`Ctrl + Shift + Z`） |
| 全选 | `Ctrl + A` |
| 复制选中卡片 | `Ctrl + D` |
| 删除选中 | `Delete` / `Backspace` |
| 命令面板 | `Ctrl + K` |
| 放大 / 缩小 / 实际大小 | `Shift + +` / `Shift + -` / `Shift + 0` |
| 适应内容 | `F` |
| 添加文件卡片 | `[[` 或 `【【` |
| 添加子节点 / 同级节点 | `Tab` / `Enter` |
| 在光标处新建文本卡片 | 双击空白区域 |
| 编辑卡片 | 双击卡片 |
| 在文档中插入画布预览 | `/` → 「Canvas：插入 Canvas 预览」，或 `Ctrl+Shift+Alt+C` |
| 取消编辑 / 取消选中 | `Esc` |

## 设置项

**设置 → Canvas** 下分为四组：

- **基础设置** —— 默认画布目录、笔记创建目录、外部文件变更检测、调试日志。
- **显示设置** —— 颜色主题、卡片标题栏、画布缩略图、拖拽对齐辅助线、关联关系高亮、拖拽连线到空白处自动添加文本卡片。
- **演示设置** —— 播放视觉效果、强制 100% 缩放、遮罩透明度、自动播放间隔。
- **AI 服务** —— 启用 AI 探索与 AI 构建、选择协议（默认复用思源原生供应商，也可直连外部接口）、供应商、Base URL、API Key、模型、超时、温度、Token 上限，并提供模型拉取与连接测试。

## 兼容性说明

- 遵循 [`obsidianmd/jsoncanvas`](https://github.com/obsidianmd/jsoncanvas) 开放规范。
- 保存时保留规范未定义的额外字段，其他工具创建的文件也能安全往返。
- 演示路径、卡片元数据等 Canvas 专属信息写在额外字段中，Obsidian 会忽略它们。
- 当前版本优先保证文件格式兼容与核心编辑体验，不追求与 Obsidian Canvas 的完全视觉一致。

## 开发

```bash
pnpm install     # 安装依赖
pnpm dev         # 监听构建
pnpm build       # 生产构建到 dist/，并校验打包产物
pnpm test        # 运行 Vitest 测试
pnpm lint        # 代码检查（见下方说明）
```

在 `.env` 中设置 `VITE_SIYUAN_WORKSPACE_PATH` 可把监听构建直接同步到运行中的思源工作区。

源码速览：

- `src/index.ts` —— 只保留插件生命周期：标签页类型、Dock 注册、命令、斜杠菜单、设置入口。
- `src/canvas/` —— 编辑器核心：`use-canvas-editor*.ts` 组合式模块、`document*.ts` 节点/连线/布局逻辑、`canvas-embed-*.ts` 文档内嵌预览、`file-target-*.ts` 文件预览管线、视口与手势辅助。
- `src/components/canvas/` —— 工作区外壳、文档树、属性检视器、小地图、演示控制器、图标注册表。
- `tests/` —— 与 canvas 模块一一对应的 Vitest 测试。

说明：

- `.canvas` 就是普通 JSON，若纳入 Git 管理，建议保持文件规模便于阅读 diff。
- `pnpm lint` 目前会因 `eslint.config.mjs` 中既有的 `vue/object-property-newline` 非法选项（`allowMultiplePropertiesPerLine`）而失败，与代码改动无关。

## 常见问题

**用 AI 探索需要自己准备 API Key 吗？**
不需要。默认协议直接复用思源自身 AI 设置（思源 3.x）里已配置的供应商，也可以用"跟随编辑器默认模型 / 跟随智能体默认模型"；直连外部接口只是可选项。

**在思源里编辑会破坏 Obsidian 的画布吗？**
不会。文件仍是合法的 JSON Canvas，思源不认识的字段会原样写回。

**画布文件存在哪里？**
默认在工作区的 `/data/storage/petal/siyuan-canvas/`，可在 **设置 → Canvas → 默认画布目录** 改为任意工作区路径。

**为什么移动端不能编辑？**
移动端与浏览器移动端目前为仅查看模式（支持双指缩放），因为编辑依赖的指针手势尚未在这些前端适配。

## 相关链接

- 使用反馈与讨论：[画布"无界"，思考有方 —— 一个兼容 Obsidian Canvas 的思源笔记插件 - 链滴](https://ld246.com/article/1777692508369)
- 开发记录：[为了让思源笔记用起来更顺手，我打算开发 10 个插件 - 链滴](https://ld246.com/article/1775894033664)
- JSON Canvas 规范：[obsidianmd/jsoncanvas](https://github.com/obsidianmd/jsoncanvas)
- 更新日志：[CHANGELOG.md](CHANGELOG.md)

## 许可证

[MIT](LICENSE)
