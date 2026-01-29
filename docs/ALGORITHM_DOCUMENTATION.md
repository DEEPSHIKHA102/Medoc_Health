# Token Allocation Algorithm - Technical Documentation

## 1. Overview

The Token Allocation Engine implements a sophisticated prioritization and reallocation system for managing patient tokens across doctor time slots. The system enforces hard capacity limits while intelligently handling real-world scenarios like cancellations, no-shows, and emergency insertions.

## 2. Prioritization Logic

### Priority Scoring System

Each token receives a priority score based on:

```
Priority Score = Base Weight + Emergency Bonus + Wait Time Bonus
```

#### Base Weights (by source)
- **PAID_PRIORITY: 4** - Highest priority (revenue-generating)
- **FOLLOW_UP: 3** - Follow-up appointments (continuity of care)
- **ONLINE_BOOKING: 2** - Pre-booked appointments
- **WALK_IN: 1** - Walk-in patients (lowest priority)

#### Emergency Bonus
- Emergency insertions receive +100 to priority score
- This ensures emergency patients are prioritized regardless of source

#### Wait Time Bonus
- Additional priority based on how long patient has been waiting
- Formula: `waitTime (in hours) × 0.5`
- Prevents patient starvation

### Priority Ordering

Tokens in a slot are ordered by priority score (descending):
1. Emergency patients (priority ~100+)
2. Paid priority patients (priority ~4+)
3. Follow-up patients (priority ~3+)
4. Online booking (priority ~2+)
5. Walk-in patients (priority ~1+)

### Example Priority Calculation

```javascript
Patient A (Walk-in, no emergency): 1 + 0 + 0 = 1
Patient B (Follow-up, waiting 2 hrs): 3 + 0 + 1.0 = 4
Patient C (Paid Priority, emergency): 4 + 100 + 0 = 104
Patient D (Online, no emergency): 2 + 0 + 0 = 2

Display Order: C → B → A → D
```

## 3. Slot Capacity Management

### Hard Limits Enforcement

Each slot has a `maxCapacity` attribute that is strictly enforced:

```javascript
allocatedTokens < maxCapacity (allow)
allocatedTokens >= maxCapacity (reject, except emergency)
```

### Emergency Overflow

Emergency insertions have a +1 overflow tolerance:

```javascript
NORMAL ALLOCATION: allocatedTokens < maxCapacity
EMERGENCY INSERTION: allocatedTokens ≤ maxCapacity + 1
```

**Rationale:** Emergency patients should not be turned away; overflow by 1 is manageable.

### Capacity Tracking

Each slot tracks:
- `maxCapacity`: Maximum allowed tokens
- `allocatedCount`: Current token count
- `remainingCapacity`: maxCapacity - allocatedCount
- `utilizationRate`: (allocatedCount / maxCapacity) × 100%

## 4. Token Lifecycle

### State Transitions

```
ALLOCATED → CHECKED_IN → COMPLETED
        ↓ (or)
        CANCELLED
        
ALLOCATED → NO_SHOW
```

### States Explained

| State | Meaning | Can Transition From |
|-------|---------|-------------------|
| ALLOCATED | Token created, slot reserved | Initial state |
| CHECKED_IN | Patient has arrived | ALLOCATED |
| COMPLETED | Consultation finished | CHECKED_IN |
| CANCELLED | Token cancelled, slot freed | ALLOCATED, CHECKED_IN |
| NO_SHOW | Patient didn't appear | ALLOCATED |

### Slot Capacity Release

When a token transitions to `CANCELLED` or `NO_SHOW`, it is removed from the slot allocation, freeing up capacity:

```javascript
slotCapacity before: 10 (9 allocated, 1 free)
Token cancelled
slotCapacity after: 10 (8 allocated, 2 free)
```

## 5. Dynamic Reallocation

### Trigger Conditions

Reallocation is triggered when:
1. **Token Cancellation** - Slot capacity freed
2. **No-Show** - Slot capacity freed
3. **Doctor Delay** - Slot extended, more capacity available
4. **Emergency Insertion** - Optimize lower-priority patients

### Reallocation Algorithm

```
FOR each freed capacity in slot:
  1. Identify tokens queued in other doctor slots
  2. Filter for transferable tokens:
     - Status must be ALLOCATED
     - Source must be ONLINE_BOOKING or FOLLOW_UP
     - NOT emergency insertions
  3. Select highest-priority transferable token
  4. Move to freed slot if it improves utilization
  5. Repeat until capacity exhausted or no valid tokens
```

### Reallocation Example

```
Doctor A:
  Slot 1 (9-10): 8/10 tokens [P1, P2, P3, P4, P5, P6, P7, P8]
  Slot 2 (10-11): 10/10 tokens [FULL]

Doctor A:
  Slot 3 (11-12): 7/10 tokens [Q1, Q2, Q3, Q4, Q5, Q6, Q7]
  - Slot 1 has 1 free capacity
  - Token P8 is lowest priority, but WALK_IN (not transferable)
  - No tokens can be reallocated
  
Doctor A:
  Slot 4 (12-1): 5/10 tokens, but next slot is FOLLOW_UP Q5
  - Can reallocate Q5 to Slot 1 (now freed)
  - Improves Slot 1 utilization, keeps Slot 4 available for new walk-ins
```

## 6. Emergency Insertion Handling

### Algorithm

```javascript
emergencyInsertion(patientId, patientName, doctorId):
  1. Get all slots for doctor
  2. For each slot in chronological order:
     a. Check if allocatedCount ≤ maxCapacity + 1
     b. If yes, allocate with isEmergency=true
     c. Set priority to ~100+
     d. Return success
  3. If all slots full, return failure

Returns: { success, tokenId, slotId } or { success: false }
```

### Characteristics

- Patient placed in **earliest available slot**
- Can exceed normal capacity by **1 token**
- Given **maximum priority** (~100+)
- Status tracked as emergency for reporting

### Real-World Scenario

```
Doctor has 4 slots, all at capacity:
  9-10: 10/10
  10-11: 10/10
  11-12: 10/10
  12-1: 10/10

Emergency patient arrives:
  Inserted into 9-10 slot (earliest)
  New state: 11/10 (+1 overflow)
  Priority: 104 (highest in slot)
```

## 7. Edge Cases and Handling

### 1. Slot Cancellation

**Scenario:** Doctor cancels a slot (medical emergency, system issue)

**Handling:**
```javascript
slot.status = 'CANCELLED'
// All tokens in slot should be offered rebooking
// New endpoint needed: POST /slots/{slotId}/cancel with rebooking logic
```

**Impact:** 
- All tokens freed
- Patients need alternate arrangements
- System marks as availability issue

### 2. Doctor Delay

**Scenario:** Doctor running 30 minutes late

**Handling:**
```javascript
1. Doctor calls/system detects delay
2. Update slot.endTime += 30 minutes
3. Trigger reallocation() to fill freed capacity
4. Notify waiting patients
5. Document delay reason
```

### 3. No-Show Cascade

**Scenario:** Multiple patients no-show in sequence

**Current Handling:**
```javascript
- Mark each as NO_SHOW (frees slot)
- Freed capacity available for walk-ins
- Count tracked for doctor statistics
```

**Improvement Opportunity:**
- Penalize repeat no-show patients (lower booking priority)
- Auto-recommend confirmation calls for high no-show doctors

### 4. Concurrent Allocation Attempts

**Scenario:** Two patients try to book same slot simultaneously

**Current Limitation:** Single-threaded, but in production would need:
```javascript
// Acquire lock on slot
lock = acquireLock(slotId)
try {
  allocatedCount = count()
  if (allocatedCount < maxCapacity) {
    allocate()
    commit()
  } else {
    reject("Capacity exceeded")
  }
} finally {
  releaseLock(slotId)
}
```

### 5. Patient Cancellation After Check-In

**Scenario:** Patient cancels after checking in

**Handling:**
```javascript
token.status = 'CHECKED_IN' (cannot cancel)
// System should allow this but flag as unusual
// May need to add CHECKED_IN → CANCELLED transition
```

### 6. System Overload / Burst Walk-Ins

**Scenario:** Sudden surge of walk-in patients (10+ arrive simultaneously)

**Handling:**
```javascript
1. All walk-ins processed in FIFO queue
2. Distributed across available slots
3. Lowest priority ensures pre-booked patients not bumped
4. Overflow directed to next doctor or day
5. Queue visible to patients (estimated wait time)
```

### 7. Emergency + Full System

**Scenario:** Emergency patient, but all slots full including +1 overflow

**Handling:**
```javascript
emergencyInsertion() returns:
{
  success: false,
  message: "No capacity for emergency insertion",
  recommendation: "Contact on-call specialist"
}
```

## 8. Failure Handling

### Invalid Inputs

```javascript
// Missing required fields
POST /tokens/allocate { slotId: "xyz" } // Missing patientId, patientName, source
Response: 400 Bad Request
{
  success: false,
  message: "Missing required fields: slotId, patientId, patientName, source"
}
```

### Resource Not Found

```javascript
// Slot doesn't exist
GET /slots/invalid-slot-id/status
Response: 404 Not Found
{
  success: false,
  message: "Slot not found"
}
```

### Capacity Exceeded

```javascript
// Slot is full
POST /tokens/allocate { slotId: "slot123", ... }
// Slot has 10/10 tokens
Response: 409 Conflict
{
  success: false,
  message: "Slot is at maximum capacity",
  remainingCapacity: 0
}
```

### Invalid State Transition

```javascript
// Try to cancel a completed token
POST /tokens/token-abc/cancel
// Token is already COMPLETED
Response: 400 Bad Request
{
  success: false,
  message: "Cannot cancel token with status: COMPLETED"
}
```

### Server Errors

```javascript
// Internal error during allocation
Response: 500 Internal Server Error
{
  success: false,
  message: "Error allocating token",
  error: "Detailed error description"
}
```

## 9. Metrics and Reporting

### Per-Slot Metrics

- **Utilization Rate:** (allocatedCount / maxCapacity) × 100%
- **Available Capacity:** maxCapacity - allocatedCount
- **Priority Breakdown:** Count of tokens by source
- **Status Distribution:** Tokens by status (ALLOCATED, CHECKED_IN, etc.)

### Per-Doctor Metrics

- **Total Tokens Allocated:** Sum across all slots
- **By Source Distribution:** Breakdown of tokens by booking source
- **By Status Distribution:** Breakdown of tokens by current status
- **No-Show Rate:** (NO_SHOW count / total) × 100%
- **Completion Rate:** (COMPLETED / total) × 100%
- **Average Priority:** Mean priority score of all tokens
- **Overall Utilization:** (Total Allocated / Total Capacity) × 100%

### System-Wide Metrics

- **Peak Utilization Slot:** Highest utilization rate
- **Doctor Efficiency:** Tokens completed per hour
- **Patient No-Show Patterns:** Trends by time, source, doctor
- **Emergency Insertion Frequency:** Emergency cases per day/doctor

## 10. Trade-offs and Design Decisions

### 1. In-Memory vs Persistent Storage
**Decision:** In-memory (Map) for simulation
**Trade-off:** 
- Fast access
- Easy testing
- No persistence across restarts
- Single-instance only
**Production:** Use PostgreSQL with row-level locking

### 2. Hard Capacity vs Soft Limits
**Decision:** Hard limits with +1 emergency overflow
**Trade-off:**
- Predictable doctor schedules
- No patient overbooking
- May reject valid emergency patients
- Cannot optimize for utilization

### 3. Priority-Based Ordering vs FIFO
**Decision:** Priority-based ordering
**Trade-off:**
- Revenue optimization (paid priority first)
- Better medical outcomes (follow-ups prioritized)
- Walk-in patients may wait longer
- Fairness perception issues

### 4. Automatic vs Manual Reallocation
**Decision:** Automatic reallocation on cancellation/no-show
**Trade-off:**
- Maximizes slot utilization
- Minimizes wasted capacity
- Unpredictable for patients
- May disrupt slots

### 5. Early-to-Late Slot Emergency Placement
**Decision:** Place emergency in earliest available slot
**Trade-off:**
-  Minimizes emergency patient wait
-  Spreads workload evenly
-  May disrupt early doctor workflow
-  Later specialists less available for emergency

## 11. Future Enhancements

1. **Predictive No-Show Modeling:** ML model to predict high no-show patients
2. **Dynamic Capacity Adjustment:** Adjust maxCapacity based on doctor expertise
3. **Patient Preference Engine:** Balance priorities with patient location/preferences
4. **Multi-Doctor Specialization:** Allow emergency patients to see specialists
5. **Queue Management:** Visual queue display with estimated wait times
6. **Booking Cancellation Penalties:** Reduce booking allocation for frequent cancellers
7. **Peak Load Balancing:** Automatically balance across multiple OPD centers
8. **Integration with EHR:** Auto-generate follow-up tokens based on consultation notes
