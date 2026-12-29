import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

/**
 * 把仓库根目录的 mcp/ 目录复制进 dist/mcp。
 *
 * Canvas MCP 服务器是不经过 Vite 打包的独立 Node 脚本（零依赖 ESM），
 * 思源内核按 `data/plugins/<plugin>/mcp/start.sh` 拉起它，所以必须
 * 原样随插件产物发布。
 */
const REQUIRED_FILES = ['server.mjs', 'start.sh', 'start.cmd']
const POSIX_LAUNCHER = 'start.sh'

function copyRecursive(source, target) {
  const stats = fs.statSync(source)
  if (stats.isDirectory()) {
    fs.mkdirSync(target, { recursive: true })
    for (const entry of fs.readdirSync(source)) {
      copyRecursive(path.join(source, entry), path.join(target, entry))
    }
    return
  }
  fs.copyFileSync(source, target)
  fs.chmodSync(target, stats.mode)
}

function copyMcp() {
  const sourceDir = path.resolve(process.cwd(), 'mcp')
  const targetDir = path.resolve(process.cwd(), 'dist', 'mcp')

  console.log('\x1B[36m🧩 复制 MCP 服务器到 dist/mcp...\x1B[0m')

  if (!fs.existsSync(sourceDir)) {
    console.error('\x1B[31m❌ 错误: 找不到 mcp/ 目录\x1B[0m')
    process.exit(1)
  }

  fs.rmSync(targetDir, { recursive: true, force: true })
  fs.mkdirSync(targetDir, { recursive: true })
  for (const entry of fs.readdirSync(sourceDir)) {
    copyRecursive(path.join(sourceDir, entry), path.join(targetDir, entry))
  }

  const missing = REQUIRED_FILES.filter((file) => !fs.existsSync(path.join(targetDir, file)))
  if (missing.length > 0) {
    console.error(`\x1B[31m❌ 错误: dist/mcp 缺少文件: ${missing.join(', ')}\x1B[0m`)
    process.exit(1)
  }

  const launcher = path.join(targetDir, POSIX_LAUNCHER)
  fs.chmodSync(launcher, 0o755)

  console.log('\x1B[32m✅ dist/mcp 就绪\x1B[0m')
}

copyMcp()
