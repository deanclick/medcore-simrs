
@echo off
title MedCore SIMRS Launcher
setlocal

set "ROOT=%~dp0"
set "SERVER=%ROOT%server"
set "CLIENT=%ROOT%client"

echo ========================================
echo        MEDCORE SIMRS LAUNCHER
echo ========================================
echo.

if not exist "%SERVER%\package.json" (
    echo [ERROR] Folder server tidak ditemukan.
    echo Pastikan file ini berada di folder proyek utama.
    pause
    exit /b 1
)

if not exist "%CLIENT%\package.json" (
    echo [ERROR] Folder client tidak ditemukan.
    pause
    exit /b 1
)

echo [1/3] Menjalankan backend...
start "MedCore Backend" cmd /k "cd /d "%SERVER%" && npm.cmd run dev"

echo Menunggu backend melakukan inisialisasi...
timeout /t 5 /nobreak >nul

echo [2/3] Menjalankan frontend...
start "MedCore Frontend" cmd /k "cd /d "%CLIENT%" && npm.cmd run dev"

echo Menunggu frontend...
timeout /t 5 /nobreak >nul

echo [3/3] Membuka MedCore SIMRS...
start "" "http://localhost:5173"

echo.
echo MedCore SIMRS sedang dijalankan.
echo Jangan tutup jendela Backend dan Frontend
echo selama aplikasi digunakan.
echo.
pause

