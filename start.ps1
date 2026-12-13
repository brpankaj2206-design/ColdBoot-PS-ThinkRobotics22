$ErrorActionPreference = "Stop"

Write-Host "Seeding ThinkGraph SQLite database from /data..."
.\.venv\Scripts\python.exe -m app.seed

Write-Host "Starting ThinkGraph FastAPI backend on http://localhost:8000 ..."
$backend = Start-Process -FilePath ".\.venv\Scripts\python.exe" -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000" -PassThru -NoNewWindow

Write-Host "Starting ThinkGraph Vite frontend on http://localhost:3000 ..."
try {
    npm run dev
} finally {
    if ($backend -and !$backend.HasExited) {
        Stop-Process -Id $backend.Id -Force
    }
}
