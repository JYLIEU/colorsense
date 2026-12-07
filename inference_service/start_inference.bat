@echo off
REM Start ColorSense inference service (FastAPI / uvicorn, port 8000)
REM NUMBA_CACHE_DIR must point to a writable workspace folder:
REM   pymatting JIT-compiles on first import and writes a cache; the default
REM   ~/.numba may be unwritable in sandboxed environments (import hangs).
set "NUMBA_CACHE_DIR=%~dp0..\.numba_cache"
if not exist "%NUMBA_CACHE_DIR%" mkdir "%NUMBA_CACHE_DIR%"
cd /d "%~dp0"
REM Uses the currently activated Python env; install requirements.txt first.
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
