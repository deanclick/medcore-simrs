@echo off
title MedCore SIMRS - Setup Pertama
setlocal
set "ROOT=%~dp0"

echo [1/3] Install paket backend...
cd /d "%ROOT%server" && call npm.cmd install
if errorlevel 1 goto gagal

echo [2/3] Install paket frontend...
cd /d "%ROOT%client" && call npm.cmd install
if errorlevel 1 goto gagal

echo [3/3] Mereset database demo + mengisi data demo (MySQL harus sudah Start di XAMPP)...
cd /d "%ROOT%server" && call npm.cmd run setup
if errorlevel 1 goto gagal

echo.
echo SELESAI. Selanjutnya cukup klik START-MEDCORE.bat
pause
exit /b 0

:gagal
echo.
echo [GAGAL] Baca pesan error di atas. Pastikan MySQL di XAMPP sudah Start dan Node.js sudah terpasang.
pause
exit /b 1
