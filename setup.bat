@echo off
title Awaaz Saathi Setup
echo Checking Node.js...
node --version >nul 2>&1 || (echo Node.js is not installed. Install it from https://nodejs.org then run this again. & pause & exit /b)
if not exist .env ( node setup.js )
echo Installing packages, please wait...
call npm install
echo.
echo Starting Awaaz Saathi. Open http://localhost:3000 in your browser.
echo Admin page: http://localhost:3000/admin
node server.js
pause
