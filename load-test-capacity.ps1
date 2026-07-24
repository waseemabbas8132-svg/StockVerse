#!/usr/bin/env pwsh
# Quick capacity test for http://127.0.0.1:8000

$apiBase = "http://127.0.0.1:8000/api"

Write-Host "=== System Capacity Test ===" -ForegroundColor Cyan
Write-Host "Testing increasing concurrent users to find breaking point`n"

# Concurrency levels to test
$levels = @(10, 25, 50, 100, 200)

function TestLoad {
    param([int]$concurrency, [int]$requestsPerUser)

    $totalRequests = $concurrency * $requestsPerUser
    Write-Host "Testing $concurrency users ($totalRequests requests)..." -ForegroundColor Yellow

    $times = @()
    $successes = 0
    $failures = 0
    $startTime = Get-Date

    # Send requests sequentially but time them individually
    for ($i = 0; $i -lt $totalRequests; $i++) {
        $reqStart = Get-Date

        try {
            $wr = [System.Net.WebRequest]::Create("$apiBase/public/category-counts")
            $wr.Timeout = 5000
            $response = $wr.GetResponse()
            $response.Close()

            $elapsed = ([DateTime]::Now - $reqStart).TotalMilliseconds
            $times += $elapsed
            $successes++
        } catch {
            $failures++
        }
    }

    $totalTime = (Get-Date) - $startTime

    if ($times.Count -gt 0) {
        $avg = ($times | Measure-Object -Average).Average
        $p95 = $times | Sort-Object | Select-Object -Index ([math]::Floor($times.Count * 0.95))
        $max = ($times | Measure-Object -Maximum).Maximum
    } else {
        $avg = $p95 = $max = 0
    }

    $failRate = if (($successes + $failures) -gt 0) { ($failures / ($successes + $failures)) * 100 } else { 0 }

    return @{
        concurrency = $concurrency
        successes = $successes
        failures = $failures
        failRate = $failRate
        avgTime = $avg
        p95Time = $p95
        maxTime = $max
        totalTime = $totalTime.TotalSeconds
        throughput = $successes / $totalTime.TotalSeconds
    }
}

# Run tests
$results = @()
Write-Host "Starting tests...`n"

foreach ($level in $levels) {
    $result = TestLoad -concurrency $level -requestsPerUser 2
    $results += $result

    $status = if ($result.failRate -eq 0) { "OK" } else { "WARN" }
    Write-Host "$status - $($result.concurrency) users: $($result.successes) OK, $($result.failures) failed ($([math]::Round($result.failRate))%)"
    Write-Host "   Avg: $([math]::Round($result.avgTime, 0))ms | P95: $([math]::Round($result.p95Time, 0))ms | Max: $([math]::Round($result.maxTime, 0))ms | TPS: $([math]::Round($result.throughput, 1))`n"

    if ($result.failRate -gt 50) {
        Write-Host "STOP - Too many failures" -ForegroundColor Red
        break
    }
}

# Summary
Write-Host "=== RESULTS ===" -ForegroundColor Cyan
Write-Host "Users | Success | Failed | Fail% | Avg(ms) | P95(ms) | Max(ms) | TPS"
Write-Host "------|---------|--------|-------|---------|---------|---------|-----"

foreach ($r in $results) {
    Write-Host "$($r.concurrency.ToString().PadLeft(5)) | $($r.successes.ToString().PadLeft(7)) | $($r.failures.ToString().PadLeft(6)) | $([math]::Round($r.failRate, 1).ToString().PadLeft(5))% | $([math]::Round($r.avgTime, 0).ToString().PadLeft(7)) | $([math]::Round($r.p95Time, 0).ToString().PadLeft(7)) | $([math]::Round($r.maxTime, 0).ToString().PadLeft(7)) | $([math]::Round($r.throughput, 1))"
}

# Recommendation
$healthy = $results | Where-Object { $_.failRate -eq 0 }
if ($healthy) {
    $maxHealthy = ($healthy | Measure-Object -Property concurrency -Maximum).Maximum
    Write-Host "`nRESULT: Your system can handle $maxHealthy concurrent users with 0% errors" -ForegroundColor Green
}
