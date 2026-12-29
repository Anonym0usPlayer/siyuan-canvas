@echo off
rem Canvas MCP 启动脚本（Windows）。
rem 思源内核拉起 stdio MCP 服务器时看不全用户 PATH，
rem 这里依次尝试 SIYUAN_CANVAS_NODE、PATH 中的 node、默认安装目录。
setlocal
set "DIR=%~dp0"
set "SERVER=%DIR%server.mjs"

if not exist "%SERVER%" (
  echo canvas-mcp: cannot find %SERVER% 1>&2
  exit /b 1
)

if defined SIYUAN_CANVAS_NODE (
  if exist "%SIYUAN_CANVAS_NODE%" (
    "%SIYUAN_CANVAS_NODE%" "%SERVER%"
    exit /b %ERRORLEVEL%
  )
)

where node >nul 2>nul
if not errorlevel 1 (
  node "%SERVER%"
  exit /b %ERRORLEVEL%
)

if exist "%ProgramFiles%\nodejs\node.exe" (
  "%ProgramFiles%\nodejs\node.exe" "%SERVER%"
  exit /b %ERRORLEVEL%
)

if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" (
  "%LOCALAPPDATA%\Programs\nodejs\node.exe" "%SERVER%"
  exit /b %ERRORLEVEL%
)

echo canvas-mcp: node not found, install Node.js first 1>&2
exit /b 1
