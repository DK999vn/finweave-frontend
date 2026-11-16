@echo off
title FinWeave Operations Admin Portal
cd /d "%~dp0finweave-web"
echo ========================================================
echo      FinWeave Operations Admin Portal (Control Plane)
echo ========================================================
echo.
echo Dang khoi dong Admin Portal tai: http://127.0.0.1:4183/admin/overview
echo Che do mac dinh: Synthetic Mock (Khong can Database/Backend)
echo.
echo Hay mo trinh duyet va bam: "Mo phien quan tri minh hoa"
echo.
node node_modules\vite\bin\vite.js --config vite.admin.config.ts
if errorlevel 1 pause
