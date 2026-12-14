@echo off
setlocal

cd /d "%~dp0.."

if not exist "node_modules" (
  echo [TFLOW] Chua thay thu muc node_modules. Dang cai dat dependency bang npm.cmd install...
  call npm.cmd install
  if errorlevel 1 (
    echo [TFLOW] Cai dat that bai. Vui long kiem tra Node.js/npm va thu lai.
    exit /b 1
  )
)

echo.
echo ========================================================================
echo  TFLOW - Local Desktop Study App
echo  - Mo trinh duyet desktop tai: http://localhost:3000
echo  - Neu cong 3000 dang ban, xem cong thuc te o dong "- Local:" ben duoi.
echo  - Nhan Ctrl + C de dung server khi hoc xong.
echo ========================================================================
echo.

call npm.cmd run dev
endlocal
