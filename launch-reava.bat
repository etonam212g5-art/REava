@echo off
title REava Suite Launcher
echo ====================================================
echo   REava - Suite Professionnelle Unifiee
echo ====================================================
echo   [1] REava Hub (Plateforme Unifiee - :5170)
echo   [2] REava Office Solo (Word/Excel/PPT - :5171)
echo   [3] REava Notes Solo (Carnet + Visio IA - :5172)
echo   [4] REavaTok Solo (Videos Verticales - :5173)
echo   [5] REava Pitch Solo (Q&A Investisseurs - :5174)
echo   [6] REava Notes Mobile PWA (Telephone - :5175)
echo ====================================================
set /p choice=Choisissez une option (1-6, defaut 1): 
if "%choice%"=="2" (npm run dev:office) else if "%choice%"=="3" (npm run dev:notes) else if "%choice%"=="4" (npm run dev:tok) else if "%choice%"=="5" (npm run dev:pitch) else if "%choice%"=="6" (npm run dev:notes-mobile) else (npm run dev:hub)
