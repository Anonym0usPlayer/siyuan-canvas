#!/bin/sh
# Canvas MCP 启动脚本。
#
# 思源内核以 GUI 环境拉起 stdio MCP 服务器时，PATH 通常只有
# /usr/bin:/bin:/usr/sbin:/sbin（没有 Homebrew、nvm、volta 的路径），
# 所以这里按常见安装位置自行解析 node，再 exec 到同目录的 server.mjs。
set -u

DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
SERVER="$DIR/server.mjs"

if [ ! -f "$SERVER" ]; then
  echo "canvas-mcp: 找不到 $SERVER" >&2
  exit 1
fi

try_node() {
  if [ -n "${1:-}" ] && [ -x "$1" ]; then
    exec "$1" "$SERVER"
  fi
}

try_node "${SIYUAN_CANVAS_NODE:-}"
try_node "/opt/homebrew/bin/node"
try_node "/usr/local/bin/node"
try_node "/usr/bin/node"
try_node "$HOME/.volta/bin/node"
try_node "$HOME/.local/bin/node"
try_node "$HOME/.asdf/shims/node"
try_node "$HOME/.nvm/current/bin/node"

if [ -d "$HOME/.nvm/versions/node" ]; then
  for version in $(ls -1 "$HOME/.nvm/versions/node" 2>/dev/null | sort -r); do
    try_node "$HOME/.nvm/versions/node/$version/bin/node"
  done
fi

if command -v node >/dev/null 2>&1; then
  exec node "$SERVER"
fi

echo "canvas-mcp: 未找到 node。请安装 Node.js，或者设置 SIYUAN_CANVAS_NODE 指向 node 可执行文件。" >&2
exit 1
