# Production Deployment Guide

## Overview

This guide describes how to deploy the OPD Token Allocation Engine to production with appropriate scalability, reliability, and operational considerations.

## Current State

The implementation uses in-memory storage (JavaScript Map) suitable for:
- Development and testing
- Single-instance deployments
- Educational/demonstration purposes
- Load: < 100 concurrent operations

## Production Requirements

### 1. Persistent Storage

**Current:** In-memory maps lose data on restart
**Production Solution:** PostgreSQL with proper schema

```sql
-- Doctors table
CREATE TABLE doctors (
  id UUID PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  specialization VARCHAR(100),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Slots table
CREATE TABLE slots (
  id UUID PRIMARY KEY,
  doctor_id UUID NOT NULL REFERENCES doctors(id),
  start_time TIMESTAMP NOT NULL,
  end_time TIMESTAMP NOT NULL,
  max_capacity INTEGER NOT NULL,
  status VARCHAR(50) DEFAULT 'ACTIVE',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_doctor_time (doctor_id, start_time)
);

-- Tokens table
CREATE TABLE tokens (
  id UUID PRIMARY KEY,
  patient_id VARCHAR(255) NOT NULL,
  patient_name VARCHAR(255) NOT NULL,
  slot_id UUID NOT NULL REFERENCES slots(id),
  doctor_id UUID NOT NULL REFERENCES doctors(id),
  source VARCHAR(50) NOT NULL,
  priority INTEGER NOT NULL,
  status VARCHAR(50) DEFAULT 'ALLOCATED',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  allocated_at TIMESTAMP,
  cancelled_at TIMESTAMP,
  check_in_time TIMESTAMP,
  completion_time TIMESTAMP,
  INDEX idx_slot_status (slot_id, status),
  INDEX idx_patient_id (patient_id),
  UNIQUE KEY unique_allocation (slot_id, patient_id)
);

-- Audit log for compliance
CREATE TABLE token_audit_log (
  id UUID PRIMARY KEY,
  token_id UUID NOT NULL REFERENCES tokens(id),
  action VARCHAR(50),
  old_status VARCHAR(50),
  new_status VARCHAR(50),
  reason VARCHAR(255),
  changed_by VARCHAR(100),
  changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_token_id (token_id),
  INDEX idx_changed_at (changed_at)
);
```

### 2. Concurrency Control

**Current:** Single-threaded, no locking
**Production Solution:** Row-level locking and transactions

```javascript
// Example implementation using raw SQL with transaction
async function allocateTokenWithLock(slotId, patientId, patientName, source) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    
    // Lock slot for update
    const slot = await connection.query(
      'SELECT * FROM slots WHERE id = ? FOR UPDATE',
      [slotId]
    );
    
    // Check capacity
    const allocatedCount = await connection.query(
      'SELECT COUNT(*) as count FROM tokens WHERE slot_id = ? AND status != ?',
      [slotId, 'CANCELLED']
    );
    
    if (allocatedCount[0].count >= slot[0].max_capacity) {
      throw new Error('Slot at capacity');
    }
    
    // Allocate
    const tokenId = uuidv4();
    await connection.query(
      'INSERT INTO tokens (id, patient_id, patient_name, slot_id, doctor_id, source, priority, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [tokenId, patientId, patientName, slotId, slot[0].doctor_id, source, calculatePriority(source), 'ALLOCATED']
    );
    
    await connection.commit();
    return { success: true, tokenId };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.release();
  }
}
```

### 3. Scalability Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Load Balancer (Nginx)               │
│              (Route requests, SSL termination)          │
└──────────────────┬──────────────────────────────────────┘
                   │
    ┌──────────────┼──────────────┬────────────────┐
    ▼              ▼              ▼                ▼
┌────────┐  ┌────────┐  ┌────────┐  ┌────────┐
│Node.js │  │Node.js │  │Node.js │  │Node.js │
│Instance│  │Instance│  │Instance│  │Instance│
│   +    │  │   +    │  │   +    │  │   +    │
│Engine  │  │Engine  │  │Engine  │  │Engine  │
└───┬────┘  └───┬────┘  └───┬────┘  └───┬────┘
    │           │           │           │
    └───────────┼───────────┼───────────┘
                │
    ┌───────────▼────────────┐
    │   PostgreSQL Cluster   │
    │ (Master + Replicas)    │
    │ (Row-level locking)    │
    └────────────────────────┘
                │
    ┌───────────▼────────────┐
    │   Redis Cache Layer    │
    │ (Doctor schedules,     │
    │  Slot availability)    │
    └────────────────────────┘
```

### 4. Caching Strategy

**Doctor Schedules (TTL: 1 hour)**
```javascript
// Cache doctor's daily schedule
async function getDoctorSchedule(doctorId) {
  const cacheKey = `doctor:${doctorId}:schedule:${today}`;
  
  // Try cache first
  let schedule = await redis.get(cacheKey);
  if (schedule) return JSON.parse(schedule);
  
  // Cache miss: fetch from DB
  schedule = await db.query(
    'SELECT * FROM slots WHERE doctor_id = ? AND DATE(start_time) = ?',
    [doctorId, today]
  );
  
  await redis.setex(cacheKey, 3600, JSON.stringify(schedule));
  return schedule;
}
```

**Slot Availability (TTL: 5 minutes)**
```javascript
// Cache slot availability counts
async function getSlotAvailability(slotId) {
  const cacheKey = `slot:${slotId}:availability`;
  
  let availability = await redis.get(cacheKey);
  if (availability) return JSON.parse(availability);
  
  availability = await db.query(
    'SELECT max_capacity - COUNT(*) as available FROM slots s LEFT JOIN tokens t ON s.id = t.slot_id WHERE s.id = ? AND t.status != ?',
    [slotId, 'CANCELLED']
  );
  
  await redis.setex(cacheKey, 300, JSON.stringify(availability[0]));
  return availability[0];
}
```

### 5. Rate Limiting

```javascript
const rateLimit = require('express-rate-limit');

// Allocation endpoints - strict limit
const allocationLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100, // 100 requests per minute per IP
  message: 'Too many allocation requests, please try again later.'
});

// Query endpoints - relaxed limit
const queryLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 500
});

app.post('/api/tokens/allocate', allocationLimiter, tokenController.allocate);
app.get('/api/doctors/:doctorId/schedule', queryLimiter, doctorController.getSchedule);
```

### 6. Authentication & Authorization

```javascript
const jwt = require('jsonwebtoken');

// Middleware to verify JWT token
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ success: false, message: 'No token provided' });
  }
  
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ success: false, message: 'Invalid token' });
    }
    req.user = user;
    next();
  });
}

// Authorization by role
function authorize(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        success: false, 
        message: 'Insufficient permissions' 
      });
    }
    next();
  };
}

// Apply to sensitive endpoints
app.post(
  '/api/emergency/insert',
  authenticateToken,
  authorize('doctor', 'nurse', 'admin'),
  emergencyController.insert
);
```

### 7. Logging & Monitoring

```javascript
const winston = require('winston');

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.json(),
  defaultMeta: { service: 'opd-allocation' },
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' })
  ]
});

// Log all token operations
async function logTokenOperation(tokenId, action, oldStatus, newStatus, reason, userId) {
  await db.query(
    'INSERT INTO token_audit_log (id, token_id, action, old_status, new_status, reason, changed_by, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())',
    [uuidv4(), tokenId, action, oldStatus, newStatus, reason, userId]
  );
  
  logger.info('Token operation', {
    tokenId,
    action,
    oldStatus,
    newStatus,
    userId
  });
}

// Prometheus metrics
const prometheus = require('prom-client');

const tokenAllocationCounter = new prometheus.Counter({
  name: 'tokens_allocated_total',
  help: 'Total number of tokens allocated',
  labelNames: ['source', 'doctor_id']
});

const slotUtilizationGauge = new prometheus.Gauge({
  name: 'slot_utilization',
  help: 'Current slot utilization rate',
  labelNames: ['slot_id', 'doctor_id']
});

app.get('/metrics', (req, res) => {
  res.set('Content-Type', prometheus.register.contentType);
  res.end(prometheus.register.metrics());
});
```

### 8. Error Handling & Retry Logic

```javascript
// Exponential backoff retry
async function retryWithBackoff(fn, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt === maxRetries) throw error;
      
      const delay = Math.pow(2, attempt - 1) * 100; // 100ms, 200ms, 400ms
      logger.warn(`Attempt ${attempt} failed, retrying in ${delay}ms`, { error });
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

// Usage
try {
  const result = await retryWithBackoff(() => 
    allocateTokenWithLock(slotId, patientId, patientName, source)
  );
} catch (error) {
  logger.error('Token allocation failed after retries', { error });
  res.status(500).json({ success: false, message: 'Allocation failed' });
}
```

### 9. Environment Configuration

```bash
# .env.production
NODE_ENV=production
PORT=3000

# Database
DB_HOST=postgres-primary.internal
DB_PORT=5432
DB_NAME=opd_allocation
DB_USER=app_user
DB_PASSWORD=${DB_PASSWORD}
DB_POOL_SIZE=20

# Cache
REDIS_HOST=redis-cache.internal
REDIS_PORT=6379
REDIS_PASSWORD=${REDIS_PASSWORD}

# Authentication
JWT_SECRET=${JWT_SECRET}
JWT_EXPIRY=24h

# Logging
LOG_LEVEL=info
LOG_FILE=/var/log/opd-allocation/app.log

# Rate limiting
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100

# Monitoring
PROMETHEUS_ENABLED=true
SENTRY_DSN=${SENTRY_DSN}
```

### 10. Docker Deployment

```dockerfile
# Dockerfile
FROM node:18-alpine

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm ci --only=production

# Copy application code
COPY src ./src

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/api/health', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

EXPOSE 3000

CMD ["npm", "start"]
```

```yaml
# docker-compose.yml
version: '3.8'
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - DB_HOST=postgres
      - REDIS_HOST=redis
    depends_on:
      - postgres
      - redis
    restart: unless-stopped
    deploy:
      replicas: 3
      resources:
        limits:
          cpus: '1'
          memory: 512M

  postgres:
    image: postgres:15-alpine
    environment:
      - POSTGRES_DB=opd_allocation
      - POSTGRES_USER=app_user
      - POSTGRES_PASSWORD=${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    restart: unless-stopped

volumes:
  postgres_data:
```

### 11. Performance Optimization

1. **Database Indexing**: Create indexes on frequently queried columns
2. **Query Optimization**: Use EXPLAIN to analyze query plans
3. **Connection Pooling**: Limit and reuse DB connections
4. **Query Caching**: Cache repeat queries using Redis
5. **Batch Operations**: Group related operations when possible
6. **Async Processing**: Use message queues for non-blocking operations

### 12. Backup & Disaster Recovery

```bash
# Automated PostgreSQL backups
pg_dump -h postgres.internal -U app_user -d opd_allocation | \
  gzip | \
  aws s3 cp - s3://opd-backups/opd_allocation_$(date +%Y%m%d_%H%M%S).sql.gz

# Point-in-time recovery
pg_restore -h postgres.internal -U app_user -d opd_allocation \
  s3://opd-backups/opd_allocation_20240115_090000.sql.gz
```

## Deployment Checklist

- [ ] PostgreSQL cluster setup with replication
- [ ] Redis cluster for caching
- [ ] SSL/TLS certificates configured
- [ ] JWT secrets generated and secured
- [ ] Rate limiting configured
- [ ] Logging aggregation setup (ELK, Datadog, etc.)
- [ ] Monitoring and alerting configured (Prometheus, Grafana)
- [ ] Backup strategy implemented
- [ ] Load testing completed
- [ ] Security audit performed
- [ ] Documentation updated
- [ ] On-call runbook created

## Monitoring Alerts

Create alerts for:
- High allocation failure rate (>5%)
- Average response time > 500ms
- Database connection pool exhaustion
- Redis cache miss rate > 20%
- Token allocation queue depth > 100
- Doctor slot utilization abnormalities
- Emergency insertion failures
- Audit log discrepancies
