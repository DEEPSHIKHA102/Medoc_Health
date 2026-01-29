# API Design Documentation

## Overview
The OPD Token Allocation Engine provides a REST API for managing patient tokens, doctor schedules, and slot allocations in a hospital outpatient department (OPD).

## Base URL
```
http://localhost:3000/api
```

## Data Models

### Doctor
```json
{
  "id": "string (UUID)",
  "name": "string",
  "specialization": "string",
  "workHours": [
    {
      "startTime": "HH:MM",
      "endTime": "HH:MM"
    }
  ],
  "isActive": "boolean",
  "createdAt": "ISO 8601 timestamp"
}
```

### Slot
```json
{
  "id": "string (UUID)",
  "doctorId": "string (UUID)",
  "startTime": "ISO 8601 timestamp",
  "endTime": "ISO 8601 timestamp",
  "maxCapacity": "integer (>0)",
  "status": "ACTIVE | CANCELLED",
  "createdAt": "ISO 8601 timestamp"
}
```

### Token
```json
{
  "id": "string (UUID)",
  "patientId": "string",
  "patientName": "string",
  "slotId": "string (UUID)",
  "doctorId": "string (UUID)",
  "source": "ONLINE_BOOKING | WALK_IN | PAID_PRIORITY | FOLLOW_UP",
  "priority": "integer",
  "status": "ALLOCATED | CHECKED_IN | COMPLETED | CANCELLED | NO_SHOW",
  "createdAt": "ISO 8601 timestamp",
  "allocatedAt": "ISO 8601 timestamp",
  "cancelledAt": "ISO 8601 timestamp (nullable)",
  "checkInTime": "ISO 8601 timestamp (nullable)",
  "completionTime": "ISO 8601 timestamp (nullable)"
}
```

## API Endpoints

### Token Management

#### 1. Allocate Token
**POST** `/tokens/allocate`

Allocate a token to a patient for a specific slot.

**Request Body:**
```json
{
  "slotId": "string (UUID)",
  "patientId": "string",
  "patientName": "string",
  "source": "ONLINE_BOOKING | WALK_IN | PAID_PRIORITY | FOLLOW_UP",
  "isEmergency": "boolean (optional, default: false)"
}
```

**Response (Success - 201):**
```json
{
  "success": true,
  "tokenId": "string (UUID)",
  "message": "Token allocated successfully",
  "remainingCapacity": "integer",
  "token": { ...token object... }
}
```

**Response (Failure - 409):**
```json
{
  "success": false,
  "message": "Slot is at maximum capacity",
  "remainingCapacity": 0
}
```

#### 2. Cancel Token
**POST** `/tokens/{tokenId}/cancel`

Cancel a token and free up slot capacity.

**Request Body:**
```json
{
  "reason": "string (optional)"
}
```

**Response (Success - 200):**
```json
{
  "success": true,
  "message": "Token cancelled successfully",
  "freedSlot": "string (slotId)",
  "tokenId": "string"
}
```

#### 3. Check-In Token
**POST** `/tokens/{tokenId}/checkin`

Record check-in of a patient.

**Response (Success - 200):**
```json
{
  "success": true,
  "message": "Token checked in successfully",
  "tokenId": "string",
  "checkInTime": "ISO 8601 timestamp"
}
```

#### 4. Complete Token
**POST** `/tokens/{tokenId}/complete`

Mark a consultation as completed.

**Response (Success - 200):**
```json
{
  "success": true,
  "message": "Token consultation completed",
  "tokenId": "string",
  "completionTime": "ISO 8601 timestamp"
}
```

#### 5. Mark No-Show
**POST** `/tokens/{tokenId}/noshow`

Mark a token as no-show.

**Response (Success - 200):**
```json
{
  "success": true,
  "message": "Token marked as no-show",
  "freedSlot": "string (slotId)",
  "tokenId": "string"
}
```

### Slot Queries

#### 6. Get Slot Status
**GET** `/slots/{slotId}/status`

Get detailed status of a slot including allocation and prioritization breakdown.

**Response (Success - 200):**
```json
{
  "success": true,
  "slotId": "string",
  "doctorId": "string",
  "startTime": "ISO 8601 timestamp",
  "endTime": "ISO 8601 timestamp",
  "maxCapacity": "integer",
  "allocatedCount": "integer",
  "remainingCapacity": "integer",
  "utilizationRate": "string (%)",
  "priorityBreakdown": {
    "PAID_PRIORITY": "integer",
    "FOLLOW_UP": "integer",
    "ONLINE_BOOKING": "integer",
    "WALK_IN": "integer"
  },
  "tokens": [
    {
      "id": "string",
      "patientName": "string",
      "source": "string",
      "priority": "integer",
      "status": "string"
    }
  ]
}
```

#### 7. Get Slot Tokens
**GET** `/slots/{slotId}/tokens`

Get all tokens allocated to a slot, sorted by priority.

**Response (Success - 200):**
```json
{
  "success": true,
  "slotId": "string",
  "totalTokens": "integer",
  "tokens": [ ...array of token objects... ]
}
```

### Doctor Queries

#### 8. Get Doctor Schedule
**GET** `/doctors/{doctorId}/schedule`

Get doctor's daily schedule with allocation summary for each slot.

**Response (Success - 200):**
```json
{
  "success": true,
  "doctorId": "string",
  "totalSlots": "integer",
  "totalCapacity": "integer",
  "totalAllocated": "integer",
  "overallUtilization": "string (%)",
  "schedule": [
    {
      "slotId": "string",
      "startTime": "ISO 8601 timestamp",
      "endTime": "ISO 8601 timestamp",
      "maxCapacity": "integer",
      "allocatedCount": "integer",
      "remainingCapacity": "integer"
    }
  ]
}
```

#### 9. Get Doctor Statistics
**GET** `/doctors/{doctorId}/statistics`

Get comprehensive statistics for a doctor's day.

**Response (Success - 200):**
```json
{
  "success": true,
  "doctorId": "string",
  "totalTokensAllocated": "integer",
  "bySource": {
    "ONLINE_BOOKING": "integer",
    "WALK_IN": "integer",
    "PAID_PRIORITY": "integer",
    "FOLLOW_UP": "integer"
  },
  "byStatus": {
    "ALLOCATED": "integer",
    "CHECKED_IN": "integer",
    "COMPLETED": "integer",
    "CANCELLED": "integer",
    "NO_SHOW": "integer"
  },
  "noShowCount": "integer",
  "completionCount": "integer",
  "averagePriority": "float"
}
```

### Special Operations

#### 10. Emergency Insertion
**POST** `/emergency/insert`

Insert an emergency patient into the earliest available slot for a doctor.

**Request Body:**
```json
{
  "patientId": "string",
  "patientName": "string",
  "doctorId": "string"
}
```

**Response (Success - 201):**
```json
{
  "success": true,
  "message": "Emergency patient inserted successfully",
  "tokenId": "string",
  "slotId": "string",
  "note": "Note: This slot may exceed normal capacity"
}
```

#### 11. Reallocate Tokens
**POST** `/slots/{slotId}/reallocate`

Analyze and reallocate tokens when conditions change (e.g., doctor delay).

**Request Body:**
```json
{
  "availableCapacity": "integer"
}
```

**Response (Success - 200):**
```json
{
  "success": true,
  "message": "Reallocation analysis complete",
  "reallocated": [],
  "availableSlots": ["string (slotId)", ...]
}
```

### System

#### 12. Health Check
**GET** `/health`

Check API health status.

**Response:**
```json
{
  "status": "ok",
  "timestamp": "ISO 8601 timestamp"
}
```

## HTTP Status Codes
- `200 OK` - Successful GET or POST operation
- `201 Created` - Token or resource successfully created
- `400 Bad Request` - Invalid request parameters
- `404 Not Found` - Resource not found
- `409 Conflict` - Business logic conflict (e.g., slot at capacity)
- `500 Internal Server Error` - Server error

## Error Response Format
```json
{
  "success": false,
  "message": "Human-readable error message",
  "error": "error details (optional)"
}
```
