#!/usr/bin/env pwsh
<#
.SYNOPSIS
Sequential load test - ramps up concurrent users gradually
Sends requests in batches to find the system's breaking point
#>

$apiBase = "http://127.0.0.1:8000/api"

# Test parameters
$concurrencyLevels = @(5, 10, 25, 50, 100, 200, 300, 500)  # Ramp up gradually
$requestsPerLevel = 20  # Each level makes 20 concurrent requests
$testDuration = 60  # seconds per concurrency level

Write-Host "=== Sequential Load Test ===" -ForegroundColor Cyan
Write-Host "Will test increasing concurrency levels to find breaking point`n"

function Test-Concurrency {
    param(
        [int]$concurrency,
        [int]$totalRequests
    )

    Write-Host "Testing: $concurrency concurrent users, $totalRequests total requests..." -ForegroundColor Yellow

    $times = @()
    $failures = 0
    $successes = 0
    $startTime = Get-Date

    # Send requests in batches matching the concurrency level
    for ($batch = 0; $batch -lt [math]::Ceiling($totalRequests / $concurrency); $batch++) {
        $batchSize = [math]::Min($concurrency, $totalRequests - ($batch * $concurrency))
        if ($batchSize -le 0) { break }

        # Create parallel requests for this batch
        $jobs = @()
        for ($i = 0; $i -lt $batchSize; $i++) {
            $userType = Get-Random -InputObject @("browse", "browse", "browse", "browse", "browse", "browse", "browse", "upload")

            $job = Start-Job -ScriptBlock {
                param($userType, $apiBase, $batchNum, $reqNum)

                $result = @{ time = 0; status = 0; error = $null }
                $requestStartTime = Get-Date

                try {
                    if ($userType -eq "browse") {
                        $endpoints = @(
                            "$apiBase/public/photos/1",
                            "$apiBase/public/photos/100",
                            "$apiBase/public/contributors/1",
                            "$apiBase/public/search?q=nature"
                        )
                        $url = $endpoints | Get-Random
                        $resp = Invoke-WebRequest -Uri $url -TimeoutSec 10 -ErrorAction Stop
                    } else {
                        $payload = @{
                            title = "Load Test $batchNum-$reqNum"
                            description = "Test"
                            keywords = "test"
                            category = "Nature"
                        } | ConvertTo-Json

                        $resp = Invoke-WebRequest -Uri "$apiBase/contributor/images" `
                            -Method Post `
                            -Headers @{ 'Content-Type' = 'application/json' } `
                            -Body $payload `
                            -TimeoutSec 10 `
                            -ErrorAction Stop
                    }

                    $result.status = $resp.StatusCode
                    $result.time = ([DateTime]::Now - $requestStartTime).TotalMilliseconds
                } catch {
                    $result.error = $_.Exception.Message
                    $result.time = ([DateTime]::Now - $requestStartTime).TotalMilliseconds
                }

                return $result
            } -ArgumentList $userType, $apiBase, $batch, $i

            $jobs += $job
        }

        # Wait for batch to complete
        $batchResults = $jobs | Wait-Job | ForEach-Object { Receive-Job $_ }

        foreach ($result in $batchResults) {
            if ($result.error) {
                $failures++
            } else {
                $successes++
                $times += $result.time
            }
        }

        # Progress indicator
        $completed = ($batch + 1) * $concurrency
        if ($completed -ge $totalRequests) {
            $completed = $totalRequests
        }
        Write-Host "  Completed: $completed/$totalRequests requests"
    }

    # Calculate stats
    $testDuration = (Get-Date) - $startTime
    $result = @{
        concurrency = $concurrency
        successes = $successes
        failures = $failures
        duration = $testDuration.TotalSeconds
        avgTime = if ($times.Count -gt 0) { ($times | Measure-Object -Average).Average } else { 0 }
        minTime = if ($times.Count -gt 0) { ($times | Measure-Object -Minimum).Minimum } else { 0 }
        maxTime = if ($times.Count -gt 0) { ($times | Measure-Object -Maximum).Maximum } else { 0 }
        p95Time = if ($times.Count -gt 0) { $times | Sort-Object | Select-Object -Index ([math]::Floor($times.Count * 0.95)) } else { 0 }
    }

    return $result
}

# Verify backend is running
Write-Host "Checking backend..." -ForegroundColor Cyan
try {
    $check = Invoke-WebRequest -Uri "$apiBase/public/category-counts" -TimeoutSec 3 -ErrorAction Stop
    Write-Host "✓ Backend is running`n" -ForegroundColor Green
} catch {
    Write-Host "✗ Backend is not responding at $apiBase" -ForegroundColor Red
    Write-Host "Please start the backend server first"
    exit 1
}

# Run tests
$results = @()
$systemHealthy = $true

foreach ($concurrency in $concurrencyLevels) {
    if (-not $systemHealthy) {
        Write-Host "Stopping test due to system issues" -ForegroundColor Red
        break
    }

    try {
        $result = Test-Concurrency -concurrency $concurrency -totalRequests ($concurrency * 3)
        $results += $result

        # Report
        Write-Host "  ✓ Concurrency: $($result.concurrency), Success: $($result.successes), Failed: $($result.failures)" -ForegroundColor Green
        Write-Host "    Avg: $([math]::Round($result.avgTime, 0))ms, P95: $([math]::Round($result.p95Time, 0))ms, Max: $([math]::Round($result.maxTime, 0))ms" -ForegroundColor Green

        # Check for concerning failure rate
        $failureRate = $result.failures / ($result.successes + $result.failures)
        if ($failureRate -gt 0.3) {
            Write-Host "  ⚠ High failure rate detected ($([math]::Round($failureRate * 100))%), backing off" -ForegroundColor Yellow
            $systemHealthy = $false
        }

        Write-Host ""
        Start-Sleep -Seconds 2  # Cool down between levels
    } catch {
        Write-Host "  ✗ Test failed: $_" -ForegroundColor Red
        $systemHealthy = $false
    }
}

# Summary
Write-Host "`n=== RESULTS SUMMARY ===" -ForegroundColor Cyan
Write-Host "Concurrency | Success | Failed | Avg Time | P95 Time | Max Time | Status"
Write-Host "-----------|---------|--------|----------|----------|----------|--------"

foreach ($r in $results) {
    $status = if ($r.failures -eq 0) { "✓ OK" } else { "⚠ Failures" }
    Write-Host "$($r.concurrency.ToString().PadLeft(11)) | $($r.successes.ToString().PadLeft(7)) | $($r.failures.ToString().PadLeft(6)) | $([math]::Round($r.avgTime, 0).ToString().PadLeft(8))ms | $([math]::Round($r.p95Time, 0).ToString().PadLeft(8))ms | $([math]::Round($r.maxTime, 0).ToString().PadLeft(8))ms | $status"
}

# Determine capacity
if ($results.Count -gt 0) {
    $healthyResults = $results | Where-Object { $_.failures -le 1 }
    if ($healthyResults.Count -gt 0) {
        $maxHealthyConcurrency = ($healthyResults | Measure-Object -Property concurrency -Maximum).Maximum
        Write-Host "`n✓ Recommended concurrent users: $maxHealthyConcurrency" -ForegroundColor Green
    }
}
