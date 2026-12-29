# Canvas — an Obsidian-compatible canvas plugin for SiYuan

**English** · [简体中文](README_zh_CN.md)

[![Version](https://img.shields.io/badge/version-1.5.5-2ea44f)](CHANGELOG.md)
[![SiYuan](https://img.shields.io/badge/SiYuan-%E2%89%A52.10.14-3b82f6)](https://github.com/siyuan-note/siyuan)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![JSON Canvas](https://img.shields.io/badge/format-JSON_Canvas-8b5cf6)](https://github.com/obsidianmd/jsoncanvas)

Canvas opens, edits, and creates Obsidian `.canvas` files directly inside SiYuan. It is built on the open
[JSON Canvas](https://github.com/obsidianmd/jsoncanvas) format, so the same file keeps working in both apps —
no conversion, no lock-in, no hopping between two note-taking tools.

![Canvas workspace](https://raw.githubusercontent.com/famotime/siyuan-canvas/main/assets/image-20260501190639-s2lebrh.png)

<video controls="controls" src="https://raw.githubusercontent.com/famotime/siyuan-canvas/main/assets/4月22日1-20260422214002-iw8j5j0.mp4"></video>

## Highlights

- **Native SiYuan integration** — a Dock panel for the workspace document tree and the inspector, drag `.canvas`
  files from the document tree or your file manager, and embed live canvas previews in ordinary documents.
- **Live document tree** — the Dock tree refreshes itself when the workspace changes, so canvases written by SiYuan's
  built-in agent or other tools appear immediately (skipped during drag-sorting).
- **Editing that keeps up with your thinking** — silent auto-save, undo/redo, multi-select layout tools,
  alignment guides, minimap, and viewport culling that keeps large canvases smooth.
- **A canvas that is not a dead picture** — cards can render Markdown, Mermaid diagrams, ECharts charts, or live
  SQL query results, and can sprout relation graphs or be explored with an LLM.
- **Presentation mode** — record a playback path and walk an audience through a non-linear graph step by step.
- **Two-way Obsidian compatibility** — unknown fields in the JSON Canvas spec are preserved on save, and edges,
  groups, colors, and side anchors round-trip faithfully.

## Features

### Cards and connections

Four card types, all editable in place:

| Card | Purpose | Examples |
| --- | --- | --- |
| **Text** | Ideas, notes, meeting minutes | Markdown with headings, lists, code blocks, quotes |
| **Note** | Link a SiYuan document, block, image asset, or nested canvas (JSON Canvas `file` node) | Double-click to jump to the source |
| **Link** | A web address | References, external docs |
| **Group** | Visually group related cards | Themes, phases, priorities |

- Text cards render GFM Markdown, **Mermaid** flowcharts and **ECharts** charts.
- Note cards resolve SiYuan documents, block IDs, workspace images, and nested `.canvas` files; double-click opens them
  in a new tab, and a note card shows a generated preview thumbnail.
- Paste images from the clipboard to create note cards instantly.
- Drag from any of the four side anchors to create an edge; edges support labels, arrow heads, and colors, and their
  endpoints can be dragged onto another card or into empty space to delete.
- Selecting a single card can highlight its direct edges, labels, and neighbors (optional) to trace a local subgraph.

![Edges and labels](https://raw.githubusercontent.com/famotime/siyuan-canvas/main/assets/image-20260501191812-6nsesw1.png)

### Layout and organization

With multiple cards selected, the floating toolbar offers:

- **Align** — left / horizontal center / right / top / vertical center / bottom
- **Arrange** — row, column, grid (columns computed automatically)
- **Distribute** — even horizontal / vertical spacing
- **Stretch** — fill the selection horizontally or vertically
- **Z-order** — bring to front, send to back, move up, move down
- **Group / ungroup**, with collapsible groups
- Duplicate with `Ctrl`-drag, or `Ctrl + Shift`-drag to constrain to one axis
- Optional alignment guides with snapping, a whole-canvas minimap, and a HEX color picker with recent colors

![Layout tools](https://raw.githubusercontent.com/famotime/siyuan-canvas/main/assets/image-20260501190246-cbut0pi.png)

### Living content

- **SQL query cards** — bind a card to a SQL query and it renders matching blocks and documents live; drag results out
  as new cards.
- **Sprout** — expand a note card into its outlinks, backlinks, or child documents as a relation graph.
- **AI Explore** — send a card's content (plus its upstream edge context) to an LLM and get new cards and edges arranged
  on the canvas automatically. By default it reuses the AI providers already configured inside SiYuan: pick one of them,
  or just follow the editor / agent default model, and no separate API key is needed. Direct connections to OpenAI Chat
  Completions, OpenAI Responses, Anthropic Messages, and Gemini are also supported, and provider config can be shared
  with the *API Switcher* plugin.
- **Auto-generated canvases** — the Document Assistant plugin can build a `.canvas` from a document's key points or
  summary.
- **AI Build** — hit the AI Build button in the bottom toolbar, describe a topic, and get a whole canvas at once:
  cards laid out in layers or in a radial ring, parent-child connections already wired, related nodes grouped into
  labeled frames and key nodes accented with the palette. Structures are checked once and repaired automatically
  before anything is written. Meant for starting a mind canvas from scratch rather than expanding an existing card.

### Agent and MCP tools

The plugin ships its own **MCP server** (`mcp/`), so the agent that already lives in SiYuan can read and build
boards instead of you copying JSON around.

- **Registered automatically** — on load the plugin adds itself to *Settings → AI → MCP* as the `Canvas` server;
  the same registration can be done or undone under *Settings → Canvas → AI Services → MCP Tools*.
- **Six tools** — `canvas_list`, `canvas_read`, `canvas_validate`, `canvas_build` (from an outline), `canvas_layout`,
  and `canvas_write`.
- **A matching skill** — install the Canvas skill from the same settings page to teach the agent when to reach for
  these tools and to follow build → validate → layout → write.
- **Sandboxed to the canvas folder** — tools only read and write `.canvas` files under the plugin's canvas directory
  (default `data/storage/petal/siyuan-canvas`); relative paths resolve against it, escapes are rejected, and no kernel
  API calls or tokens are involved.
- **Requirements** — a SiYuan build with MCP support (3.9+) and Node.js on the machine; the launcher script resolves
  node from Homebrew, nvm, volta, and other common locations.

### Presentation mode

- **Record a path** — add cards in the order you want to talk about them; edit, extend, or truncate the path later.
- **Play it back** — zoom-and-center or a dark background mask with configurable opacity highlights the current card.
- **Auto play** — advance on a configurable interval, with an optional forced 100% scale.

### Native SiYuan touches

- **Dock panel** — browse `.canvas` files in a native side panel and edit the selected node or edge in the inspector.
- **Canvas previews inside documents** — type `/` and choose *Insert Canvas Preview*, or press `Ctrl+Shift+Alt+C`;
  switch between an embedded preview block and a plain canvas link. Previews refresh themselves after the canvas is
  edited and saved.
- **Drag and drop** — drag a `.canvas` from the document tree to get a preview card, or drag any local file into the
  canvas; other local files open with the system default application.
- **Text card → document** — convert a text card into a real SiYuan document.
- **Export** — export the entire canvas or just the current view to PNG, with a white, transparent, or custom background.

### Input and comfort

- Mouse wheel zooms around the cursor (0.1× – 2.5×); trackpad two-finger pan and pinch-to-zoom are supported and
  distinguished from wheel zoom.
- Right-drag to pan, box-select on empty space, `Ctrl`/`Shift`-click to multi-select.
- View-only mode with pinch-to-zoom on mobile and browser-mobile frontends.
- Four color themes — Classic Rainbow, Cool Rainbow, Retro Earth, Cyber Neon — plus an optional header-less minimal card style.

![Themes](https://raw.githubusercontent.com/famotime/siyuan-canvas/main/assets/image-20260501190509-pq8cjvq.png)

## Installation

### From the SiYuan marketplace

Open **Settings → Marketplace → Plugins**, search for **Canvas**, install, and enable it.

### Manually

1. Download `package.zip` from the latest release.
2. Extract it into `{workspace}/data/plugins/siyuan-canvas/`.
3. Restart SiYuan and enable **Canvas** in **Settings → Marketplace → Downloaded**.

Requires SiYuan **2.10.14** or newer.

## Getting started

1. Click the Canvas icon in the Dock, or run the command **Open canvas workspace**.
2. Create a blank canvas, open an existing `.canvas` by path, or import a local `.canvas` file.
3. Double-click empty space to add a text card, or use the bottom toolbar to add text, note, link, and group cards.
4. Drag a card's header to move it (or its top edge when headers are hidden), drag the corner handle to resize.
5. Drag a side anchor to the next card to connect them, then label the edge in the inspector.
6. Everything is auto-saved; `Ctrl+S` forces a save and reports conflicts if the file changed on disk.

## Shortcuts

| Action | Shortcut |
| --- | --- |
| Save | `Ctrl + S` |
| Undo / redo | `Ctrl + Z` / `Ctrl + Y` (`Ctrl + Shift + Z`) |
| Select all | `Ctrl + A` |
| Duplicate selection | `Ctrl + D` |
| Delete selection | `Delete` / `Backspace` |
| Command palette | `Ctrl + K` |
| Zoom in / out / actual size | `Shift + +` / `Shift + -` / `Shift + 0` |
| Fit to content | `F` |
| Add a note card | `[[` or `【【` |
| Add a child / sibling node | `Tab` / `Enter` |
| Create a text card at the cursor | Double-click empty area |
| Edit a card | Double-click the card |
| Insert a canvas preview into a document | `/` → *Insert Canvas Preview*, or `Ctrl+Shift+Alt+C` |
| Cancel edit / deselect | `Esc` |

## Settings

Organized into four groups in **Settings → Canvas**:

- **Basic** — default canvas directory, note creation directory, external-change detection, debug logging.
- **Display** — color theme, node headers, minimap, drag alignment guides, relation highlighting, auto-created text card
  when dragging a connection into empty space.
- **Presentation** — playback style, forced 100% scale, mask opacity, auto-play interval.
- **AI Services** — enable AI Explore and AI Build, choose the protocol (native SiYuan providers by default, or an external
  endpoint), provider, base URL, API key, model, timeout, temperature, token limit, plus model discovery and
  connection testing.

## Compatibility

- Follows the open JSON Canvas format maintained by [`obsidianmd/jsoncanvas`](https://github.com/obsidianmd/jsoncanvas).
- Unknown fields are preserved on save, so files created by other tools survive a round trip.
- Canvas-specific extras (presentation paths, card metadata) live in additional fields that Obsidian ignores.
- The implementation prioritizes file-format compatibility and a solid editing experience over pixel-perfect visual
  parity with Obsidian Canvas.

## Development

```bash
pnpm install     # install dependencies
pnpm dev         # watch build
pnpm build       # production bundle into dist/, then verify the package
pnpm test        # run the Vitest suite
pnpm lint        # lint (see note below)
```

Set `VITE_SIYUAN_WORKSPACE_PATH` in `.env` to copy watch builds into a live SiYuan workspace.

A quick tour of the source:

- `src/index.ts` — plugin lifecycle only: tab type, Dock registration, commands, slash menu, settings entry.
- `src/canvas/` — the editor core: `use-canvas-editor*.ts` composables, `document*.ts` node/edge/layout logic,
  `canvas-embed-*.ts` document previews, `file-target-*.ts` file preview pipeline, viewport and gesture helpers.
- `src/components/canvas/` — workspace shell, document tree, inspector, minimap, presentation controller, icon registry.
- `tests/` — focused Vitest coverage mirroring the canvas modules.

Notes:

- `.canvas` files are plain JSON; keep them small enough to diff readably if you track them in Git.
- `pnpm lint` currently fails on a pre-existing invalid `vue/object-property-newline` option in `eslint.config.mjs`
  (`allowMultiplePropertiesPerLine`); this is unrelated to code changes.

## FAQ

**Do I need my own API key for AI Explore?**
No. The default protocol reuses the AI providers already configured in SiYuan's own AI settings (SiYuan 3.x), including
the "follow editor / agent default model" options. Connecting an external endpoint directly is optional.

**Does editing in SiYuan break my Obsidian canvas?**
No. The file stays valid JSON Canvas, and fields SiYuan does not understand are written back untouched.

**Where are canvases stored?**
By default under `/data/storage/petal/siyuan-canvas/` in the workspace; change it under **Settings → Canvas → Default
canvas directory**. Any workspace path works.

**Why can't I edit on mobile?**
Mobile and browser-mobile frontends run in view-only mode with pinch-to-zoom, because canvas editing relies on pointer
gestures that are not available there yet.

## Links

- Feedback thread: [画布"无界"，思考有方 —— 一个兼容 Obsidian Canvas 的思源笔记插件 - 链滴](https://ld246.com/article/1777692508369)
- Development log: [为了让思源笔记用起来更顺手，我打算开发 10 个插件 - 链滴](https://ld246.com/article/1775894033664)
- JSON Canvas specification: [obsidianmd/jsoncanvas](https://github.com/obsidianmd/jsoncanvas)
- Changelog: [CHANGELOG.md](CHANGELOG.md)

## License

[MIT](LICENSE)
