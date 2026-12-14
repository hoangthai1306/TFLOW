@echo off
setlocal

cd /d "%~dp0.."

where cargo >nul 2>nul
if errorlevel 1 (
  echo [TFLOW] Khong tim thay cargo. Hay cai Rust ^(rustup, toolchain stable-msvc^) roi mo lai terminal.
  exit /b 1
)

call npm.cmd run tauri:build
if errorlevel 1 (
  echo [TFLOW] Build installer that bai. Xem log o tren.
  exit /b 1
)

set "BUNDLE_DIR=src-tauri\target\release\bundle\nsis"
if defined CARGO_TARGET_DIR set "BUNDLE_DIR=%CARGO_TARGET_DIR%\release\bundle\nsis"

echo.
echo [TFLOW] Installer: %BUNDLE_DIR%\
dir /b "%BUNDLE_DIR%\*.exe"
endlocal
