@echo off
echo Starting Trendline Bot...

:: Backend (FastAPI)
echo [1/2] Starting backend on http://localhost:8000
start "TrendBot Backend" cmd /k "cd /d %~dp0backend && python -m uvicorn main:app --reload --port 8000"

:: Wait a moment for backend to start
timeout /t 3 /nobreak >nul

:: Frontend (Next.js)
echo [2/2] Starting frontend on http://localhost:3000
start "TrendBot Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo Dashboard: http://localhost:3000
echo API:       http://localhost:8000/docs
