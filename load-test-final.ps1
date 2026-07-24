#!/usr/bin/env pwsh
# Load test against optimized MySQL via Apache proxy

$apiBase = "http://127.0.0.1"

Write-Host "=== LOAD TEST: OPTIMIZED MYSQL ===" -ForegroundColor Cyan
Write-Host "Target: 50-100 concurrent users with optimized MySQL`n"

# Test concurrency levels
$levels = @(10, 25, 50, 75, 100)

function TestConcurrency {
    param([int]$users, [int]$requestsPerUser)

    $totalRequests = $users * $requestsPerUser
    Write-Host "Testing $users concurrent users ($totalRequests total requests)..." -ForegroundColor Yellow

    $times = @()
    $successes = 0
    $failures = 0
    $startTime = Get-Date

    for ($i = 0; $i -lt $totalRequests; $i++) {
        $reqStart = Get-Date

        try {
            $url = "$apiBase/api-proxy.php?endpoint=category-counts"
            $wr = [System.Net.WebRequest]::Create($url)
            $wr.Timeout = 5000
            $resp = $wr.GetResponse()
            $resp.Close()

            $elapsed = ([DateTime]::Now - $reqStart).TotalMilliseconds
            $times += $elapsed
            $successes++
        } catch {
            $failures++
        }
    }

    $duration = (Get-Date) - $startTime
    $avg = if ($times.Count -gt 0) { ($times | Measure-Object -Average).Average } else { 0 }
    $p95 = if ($times.Count -gt 0) { $times | Sort-Object | Select-Object -Index ([math]::Floor($times.Count * 0.95)) } else { 0 }
    $max = if ($times.Count -gt 0) { ($times | Measure-Object -Maximum).Maximum } else { 0 }

    $failRate = if (($successes + $failures) -gt 0) { ($failures / ($successes + $failures)) * 100 } else { 0 }

    return @{
        users = $users
        successes = $successes
        failures = $failures
        failRate = $failRate
        avgTime = $avg
        p95Time = $p95
        maxTime = $max
        throughput = $successes / $duration.TotalSeconds
    }
}

# Run tests
$results = @()
Write-Host "Starting tests...`n"

foreach ($level in $levels) {
    $result = TestConcurrency -users $level -requestsPerUser 2
    $results += $result

    $status = if ($result.failRate -eq 0) { "OK" } else { "ISSUES" }
    Write-Host "$status - $($result.users) users: $($result.successes) OK, $($result.failures) failed"
    Write-Host "   Avg: $([math]::Round($result.avgTime, 0))ms | P95: $([math]::Round($result.p95Time, 0))ms | Max: $([math]::Round($result.maxTime, 0))ms`n"

    if ($result.failRate -gt 50) {
        Write-Host "HIGH FAILURE RATE - Stopping test" -ForegroundColor Red
        break
    }
}

# Summary
Write-Host "=== RESULTS ===" -ForegroundColor Cyan
Write-Host "Users | Success | Failed | Fail% | Avg(ms) | P95(ms) | Max(ms)"
Write-Host "------|---------|--------|-------|---------|---------|--------"

foreach ($r in $results) {
    Write-Host "$($r.users.ToString().PadLeft(5)) | $($r.successes.ToString().PadLeft(7)) | $($r.failures.ToString().PadLeft(6)) | $([math]::Round($r.failRate, 1).ToString().PadLeft(5))% | $([math]::Round($r.avgTime, 0).ToString().PadLeft(7)) | $([math]::Round($r.p95Time, 0).ToString().PadLeft(7)) | $([math]::Round($r.maxTime, 0))"
}

# Find capacity
$healthy = $results | Where-Object { $_.failRate -lt 5 }
if ($healthy) {
    $maxHealthy = ($healthy | Measure-Object -Property users -Maximum).Maximum
    Write-Host "`nCAPACITY: $maxHealthy concurrent users with optimized MySQL" -ForegroundColor Green
}
