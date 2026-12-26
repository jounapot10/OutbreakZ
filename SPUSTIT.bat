@echo off
echo ==========================================
echo   PSX RETRO 3D ENGINE - Server Launcher
echo ==========================================
echo.

cd /d "%~dp0"

echo Starting HTTP server on port 8000...
echo Open your browser and navigate to:
echo   http://localhost:8000
echo.
echo Press Ctrl+C to stop the server.
echo.

cd /d "%~dp0"
python -m http.server 8000
