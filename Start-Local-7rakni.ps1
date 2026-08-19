Write-Host "===================================================" -ForegroundColor Cyan
Write-Host "    7rakni 100% Local AI Studio (Zero-API Edition)" -ForegroundColor Cyan
Write-Host "===================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Start Local Engine
Write-Host "[1/3] Starting Local Engine on port 8000..." -ForegroundColor Green
Start-Process python -ArgumentList "local_engine.py" -WindowStyle Normal

# 2. Start Ollama
Write-Host "[2/3] Starting Ollama on port 11434..." -ForegroundColor Green
$env:OLLAMA_ORIGINS = "*"
Start-Process ollama -ArgumentList "serve" -WindowStyle Minimized

# 3. Start Vite
Write-Host "[3/3] Starting Vite frontend on port 5173..." -ForegroundColor Green
Start-Sleep -Seconds 2
Start-Process npm -ArgumentList "run dev" -WindowStyle Normal

Start-Sleep -Seconds 3
Start-Process "http://localhost:5173"
Write-Host "All local services launched successfully!" -ForegroundColor Green
