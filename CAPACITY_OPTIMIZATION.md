# System Capacity Optimization Plan

**Current Capacity: ~10 concurrent users**
**Target: 100+ concurrent users**

---

## Current Configuration

### 1. Apache (WinNT MPM)
- **ThreadsPerChild: 150** ✓ Good
- MaxConnectionsPerChild: 0 (unlimited) ✓

### 2. MySQL
- **max_connections: NOT SET** (default ~151) ⚠ BOTTLENECK
- key_buffer: 16M (too small)
- max_allowed_packet: 1M (too small for large uploads)

### 3. PHP
- max_execution_time: 600s ✓
- memory_limit: 1024M ✓
- OPcache: ENABLED ✓

### 4. Monitoring
- Slow query log: NOT ENABLED ⚠ Can't see bottlenecks

---

## Optimization Priority

### CRITICAL (Do First)

#### 1. Increase MySQL max_connections
**Current:** Default ~151
**Recommended:** 300-500

Edit `C:\xampp\mysql\bin\my.ini`:
```ini
[mysqld]
max_connections=400
```

**Why:** With 10 concurrent users failing at 25, MySQL connection pool is exhausted.

---

#### 2. Enable MySQL Slow Query Log
**Why:** Can't optimize what you can't measure

Add to `C:\xampp\mysql\bin\my.ini`:
```ini
[mysqld]
slow_query_log=1
slow_query_log_file="C:/xampp/mysql/data/slow.log"
long_query_time=0.5
log_queries_not_using_indexes=1
```

Then restart MySQL and check for slow queries.

---

### HIGH Priority

#### 3. Increase MySQL Buffer Pool
```ini
[mysqld]
max_connections=400
key_buffer_size=64M
innodb_buffer_pool_size=256M
table_cache=400
thread_cache_size=32
query_cache_type=1
query_cache_size=32M
```

---

#### 4. Increase Apache Thread Pool
Edit `C:\xampp\apache\conf\extra\httpd-mpm.conf`:
```ini
<IfModule mpm_winnt_module>
    ThreadsPerChild        250
    MaxConnectionsPerChild   0
</IfModule>
```

---

### MEDIUM Priority

#### 5. Add Connection Pooling to PHP
Current: Direct MySQL connections (no pooling)

Option A: Enable persistent connections
```ini
[mysqld]
max_connections=500

; In Laravel .env:
DB_POOL_SIZE=50
```

Option B: Use ProxySQL (if production)

---

#### 6. Database Query Optimization
**Need to identify slow queries first** (enable slow query log above)

Common issues to check:
- Missing indexes on frequently queried columns
- N+1 queries (loading related data in loops)
- Large table scans without WHERE clause

---

## Quick Fix Script

Run this to apply initial optimizations:
```powershell
# Backup config files first!
Copy-Item C:\xampp\mysql\bin\my.ini C:\xampp\mysql\bin\my.ini.backup

# Apply changes (see below)
```

---

## Before/After Expectations

| Metric | Current | After Optimization |
|--------|---------|-------------------|
| Max concurrent users | 10 | 50-100+ |
| Connection pool size | 151 | 400 |
| MySQL buffer | 16M | 256M+ |
| Slow query visibility | None | Yes |

---

## Step-by-Step Optimization

### Step 1: MySQL Optimization
1. Stop MySQL: `C:\xampp\mysql_stop.bat`
2. Edit `C:\xampp\mysql\bin\my.ini`
3. Add the settings below (EXACT FORMAT):

```ini
[mysqld]
port=3306
socket="C:/xampp/mysql/mysql.sock"
basedir="C:/xampp/mysql"
tmpdir="C:/xampp/tmp"
datadir="C:/xampp/mysql/data"
pid_file="mysql.pid"

# CONNECTION & MEMORY
max_connections=400
max_allowed_packet=16M
thread_cache_size=32
table_cache=400

# BUFFER POOL (most important for performance)
key_buffer_size=64M
innodb_buffer_pool_size=256M
innodb_log_file_size=100M
innodb_flush_log_at_trx_commit=2

# QUERY OPTIMIZATION
query_cache_type=1
query_cache_size=64M
sort_buffer_size=2M
read_buffer_size=2M
read_rnd_buffer_size=8M

# SLOW QUERY LOG
slow_query_log=1
slow_query_log_file="C:/xampp/mysql/data/slow.log"
long_query_time=0.5
log_queries_not_using_indexes=1
```

4. Start MySQL: `C:\xampp\mysql_start.bat`
5. Verify:
```sql
SHOW VARIABLES LIKE 'max_connections';
SHOW VARIABLES LIKE 'innodb_buffer_pool_size';
```

---

### Step 2: Apache Optimization
1. Edit `C:\xampp\apache\conf\extra\httpd-mpm.conf`
2. Change WinNT MPM section:
```ini
<IfModule mpm_winnt_module>
    ThreadsPerChild        256
    MaxConnectionsPerChild   1000
</IfModule>
```
3. Restart Apache: `C:\xampp\apache_stop.bat` then `C:\xampp\apache_start.bat`

---

### Step 3: Run Load Test Again
```powershell
cd C:\Users\SUNNY.COMPUTERS\Desktop\shuter_stock
.\load-test-capacity.ps1
```

Expected result: Should handle 50+ concurrent users with 0% errors

---

## Monitoring After Changes

After applying optimizations, run:
1. Load test (see above)
2. Check MySQL slow log: `C:\xampp\mysql\data\slow.log`
3. Check MySQL status:
```sql
SHOW PROCESSLIST;
SHOW STATUS LIKE 'Threads_connected';
SHOW STATUS LIKE 'Questions';
```

---

## For 1500 Concurrent Users (Production)

Current setup maxes at ~100 concurrent users. For 1500, you need:
1. **Cloud deployment** (AWS/Azure/DigitalOcean)
2. **Load balancer** (nginx/HAProxy)
3. **Database replication** (read replicas)
4. **Redis cache** (session/query cache)
5. **Multiple app servers** (horizontal scaling)

But first: Get to 100+ on this machine, then scale.

---

## Action Items

- [ ] Backup MySQL config
- [ ] Update `C:\xampp\mysql\bin\my.ini`
- [ ] Restart MySQL
- [ ] Update Apache MPM settings
- [ ] Restart Apache  
- [ ] Run load test again
- [ ] Check slow query log
- [ ] Report results

Ready to apply these changes? 🚀
