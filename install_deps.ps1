$ErrorActionPreference = "Stop"

Write-Host "Installing backend dependencies..." -ForegroundColor Green
Set-Location "f:\AI solo@@@\AI@@@@\AI_solo_coder_task_504\backend"
npm install

Write-Host "Installing frontend dependencies..." -ForegroundColor Green
Set-Location "f:\AI solo@@@\AI@@@@\AI_solo_coder_task_504\frontend"
npm install

Write-Host "All dependencies installed!" -ForegroundColor Green
