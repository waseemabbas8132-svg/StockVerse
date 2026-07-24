#!/usr/bin/env pwsh
# Direct PHP server without Laravel's buggy artisan serve

$backendPath = "C:\Users\SUNNY.COMPUTERS\Desktop\shuter_stock\backend\public"
$phpExe = "C:\xampp\php\php.exe"

Write-Host "Starting PHP built-in server..." -ForegroundColor Cyan
Write-Host "Listening on http://127.0.0.1:8000"
Write-Host "Press Ctrl+C to stop`n"

Set-Location $backendPath
& $phpExe -S 127.0.0.1:8000 -t $backendPath
