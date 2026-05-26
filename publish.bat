@echo off
chcp 65001 >nul
title CodeWhale Desktop — GitHub 发布

echo 🐋 CodeWhale Desktop — GitHub 发布工具
echo ========================================
echo.

REM 检查 gh CLI
where gh >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo ✕ 未安装 GitHub CLI。
    echo   请先安装: https://cli.github.com/
    pause
    exit /b 1
)

gh auth status >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo ✕ 未登录 GitHub。请先运行: gh auth login
    pause
    exit /b 1
)
echo ✓ GitHub CLI 就绪
echo.

REM 执行发布脚本
powershell -ExecutionPolicy Bypass -File "%~dp0scripts\publish.ps1" %*

if %ERRORLEVEL% equ 0 (
    echo.
    pause
)
