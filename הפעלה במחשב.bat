@echo off
chcp 65001 >nul
rem פותח את אפליקציית העדר בדפדפן במחשב. סוגרים את החלון השחור כדי לעצור.
cd /d "%~dp0app"
start "" http://localhost:8766
python -m http.server 8766 --bind 127.0.0.1
