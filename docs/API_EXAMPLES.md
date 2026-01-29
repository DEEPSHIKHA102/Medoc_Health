/**
 * API Testing Examples
 * Shows how to use the OPD Token Allocation Engine API
 */

const { v4: uuidv4 } = require('uuid');

/**
 * Example 1: Basic Token Allocation
 * 
 * Scenario: Patient books online for Dr. Rajesh Kumar's first slot
 */
async function example1_basicAllocation() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 1: Basic Token Allocation (Online Booking)');
  console.log('='.repeat(80));

  const request = {
    slotId: 'SLOT-001',
    patientId: 'PAT-001',
    patientName: 'Raj Patel',
    source: 'ONLINE_BOOKING',
    isEmergency: false,
  };

  console.log('\nRequest:');
  console.log('POST /api/tokens/allocate');
  console.log(JSON.stringify(request, null, 2));

  console.log('\nResponse (Success):');
  console.log(JSON.stringify(
    {
      success: true,
      tokenId: uuidv4(),
      message: 'Token allocated successfully',
      remainingCapacity: 9,
      token: {
        id: uuidv4(),
        patientId: 'PAT-001',
        patientName: 'Raj Patel',
        slotId: 'SLOT-001',
        doctorId: 'DOC001',
        source: 'ONLINE_BOOKING',
        priority: 2,
        status: 'ALLOCATED',
        createdAt: new Date().toISOString(),
      },
    },
    null,
    2
  ));
}

/**
 * Example 2: Check Slot Status
 * 
 * Scenario: Admin checks availability of a slot
 */
async function example2_checkSlotStatus() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 2: Check Slot Status');
  console.log('='.repeat(80));

  const slotId = 'SLOT-001';

  console.log(`\nRequest:`);
  console.log(`GET /api/slots/${slotId}/status`);

  console.log('\nResponse:');
  console.log(JSON.stringify(
    {
      success: true,
      slotId: 'SLOT-001',
      doctorId: 'DOC001',
      startTime: '2025-02-01T09:00:00Z',
      endTime: '2025-02-01T10:00:00Z',
      maxCapacity: 10,
      allocatedCount: 8,
      remainingCapacity: 2,
      utilizationRate: '80%',
      priorityBreakdown: {
        PAID_PRIORITY: 2,
        FOLLOW_UP: 1,
        ONLINE_BOOKING: 4,
        WALK_IN: 1,
      },
      tokens: [
        {
          id: 'TOKEN-001',
          patientName: 'Raj Patel',
          source: 'ONLINE_BOOKING',
          priority: 2,
          status: 'ALLOCATED',
        },
        {
          id: 'TOKEN-002',
          patientName: 'Priya Sharma',
          source: 'PAID_PRIORITY',
          priority: 4,
          status: 'ALLOCATED',
        },
        {
          id: 'TOKEN-003',
          patientName: 'Anil Kumar',
          source: 'WALK_IN',
          priority: 1,
          status: 'CHECKED_IN',
        },
      ],
    },
    null,
    2
  ));
}

/**
 * Example 3: Emergency Insertion
 * 
 * Scenario: Emergency patient arrives at OPD, needs to be inserted immediately
 */
async function example3_emergencyInsertion() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 3: Emergency Insertion');
  console.log('='.repeat(80));

  const request = {
    patientId: 'EMG-001',
    patientName: 'Emergency Patient - Chest Pain',
    doctorId: 'DOC001',
  };

  console.log('\nScenario: Patient with chest pain arrives, needs immediate attention');
  console.log('Request:');
  console.log('POST /api/emergency/insert');
  console.log(JSON.stringify(request, null, 2));

  console.log('\nResponse (Success):');
  console.log(JSON.stringify(
    {
      success: true,
      message: 'Emergency patient inserted successfully',
      tokenId: uuidv4(),
      slotId: 'SLOT-001',
      note: 'Note: This slot may exceed normal capacity',
    },
    null,
    2
  ));

  console.log('\nNote: Emergency patient is given:');
  console.log('  • Highest priority (100+)');
  console.log('  • Placed in earliest available slot');
  console.log('  • Can overflow slot by +1 capacity');
}

/**
 * Example 4: Handle No-Show
 * 
 * Scenario: Patient doesn't show up for appointment, slot capacity freed
 */
async function example4_noShow() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 4: Handle No-Show');
  console.log('='.repeat(80));

  const tokenId = 'TOKEN-005';

  console.log('\nScenario: Patient failed to arrive within 15 minutes of slot start');
  console.log('Request:');
  console.log(`POST /api/tokens/${tokenId}/noshow`);

  console.log('\nResponse:');
  console.log(JSON.stringify(
    {
      success: true,
      message: 'Token marked as no-show',
      freedSlot: 'SLOT-001',
      tokenId: 'TOKEN-005',
    },
    null,
    2
  ));

  console.log('\nEffect:');
  console.log('  • Token status changed: ALLOCATED → NO_SHOW');
  console.log('  • Slot capacity freed (allocation decreased by 1)');
  console.log('  • Capacity now available for walk-in patients');
  console.log('  • No-show tracked in doctor statistics');
}

/**
 * Example 5: Token Cancellation
 * 
 * Scenario: Patient cancels their appointment
 */
async function example5_cancellation() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 5: Token Cancellation');
  console.log('='.repeat(80));

  const tokenId = 'TOKEN-003';
  const request = {
    reason: 'Patient called to cancel - not feeling well today',
  };

  console.log('\nRequest:');
  console.log(`POST /api/tokens/${tokenId}/cancel`);
  console.log(JSON.stringify(request, null, 2));

  console.log('\nResponse:');
  console.log(JSON.stringify(
    {
      success: true,
      message: 'Token cancelled successfully',
      freedSlot: 'SLOT-001',
      tokenId: 'TOKEN-003',
      reason: 'Patient called to cancel - not feeling well today',
    },
    null,
    2
  ));

  console.log('\nEffect:');
  console.log('  • Token status changed: ALLOCATED → CANCELLED');
  console.log('  • Slot capacity freed');
  console.log('  • Reason logged for analysis');
  console.log('  • Walk-in patients can take freed slot');
}

/**
 * Example 6: Get Doctor Schedule
 * 
 * Scenario: Receptionist checks doctor's daily schedule
 */
async function example6_getDoctorSchedule() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 6: Get Doctor Daily Schedule');
  console.log('='.repeat(80));

  const doctorId = 'DOC001';

  console.log('\nRequest:');
  console.log(`GET /api/doctors/${doctorId}/schedule`);

  console.log('\nResponse:');
  console.log(JSON.stringify(
    {
      success: true,
      doctorId: 'DOC001',
      totalSlots: 4,
      totalCapacity: 40,
      totalAllocated: 32,
      overallUtilization: '80%',
      schedule: [
        {
          slotId: 'SLOT-001',
          startTime: '2025-02-01T09:00:00Z',
          endTime: '2025-02-01T10:00:00Z',
          maxCapacity: 10,
          allocatedCount: 8,
          remainingCapacity: 2,
        },
        {
          slotId: 'SLOT-002',
          startTime: '2025-02-01T10:00:00Z',
          endTime: '2025-02-01T11:00:00Z',
          maxCapacity: 10,
          allocatedCount: 10,
          remainingCapacity: 0,
        },
        {
          slotId: 'SLOT-003',
          startTime: '2025-02-01T11:00:00Z',
          endTime: '2025-02-01T12:00:00Z',
          maxCapacity: 10,
          allocatedCount: 7,
          remainingCapacity: 3,
        },
        {
          slotId: 'SLOT-004',
          startTime: '2025-02-01T12:00:00Z',
          endTime: '2025-02-01T13:00:00Z',
          maxCapacity: 10,
          allocatedCount: 7,
          remainingCapacity: 3,
        },
      ],
    },
    null,
    2
  ));

  console.log('\nUsage: Shows full day view for workload planning');
}

/**
 * Example 7: Get Doctor Statistics
 * 
 * Scenario: Manager analyzes doctor's performance for the day
 */
async function example7_getDoctorStatistics() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 7: Get Doctor Day Statistics');
  console.log('='.repeat(80));

  const doctorId = 'DOC001';

  console.log('\nRequest:');
  console.log(`GET /api/doctors/${doctorId}/statistics`);

  console.log('\nResponse:');
  console.log(JSON.stringify(
    {
      success: true,
      doctorId: 'DOC001',
      totalTokensAllocated: 32,
      bySource: {
        ONLINE_BOOKING: 18,
        WALK_IN: 8,
        PAID_PRIORITY: 4,
        FOLLOW_UP: 2,
      },
      byStatus: {
        ALLOCATED: 5,
        CHECKED_IN: 3,
        COMPLETED: 22,
        CANCELLED: 1,
        NO_SHOW: 1,
      },
      noShowCount: 1,
      completionCount: 22,
      averagePriority: '1.97',
    },
    null,
    2
  ));

  console.log('\nInsights:');
  console.log('  • 68.75% of patients completed (22/32)');
  console.log('  • 3.125% no-show rate (1/32)');
  console.log('  • Majority are online bookings (56.25%)');
  console.log('  • Average priority score: 1.97 (mostly walk-ins and online)');
}

/**
 * Example 8: Check-In and Complete Token
 * 
 * Scenario: Patient arrives and completes consultation
 */
async function example8_checkInAndComplete() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 8: Check-In and Complete Token');
  console.log('='.repeat(80));

  const tokenId = 'TOKEN-001';

  console.log('\n--- Step 1: Patient Arrives ---');
  console.log('Request:');
  console.log(`POST /api/tokens/${tokenId}/checkin`);

  console.log('\nResponse:');
  console.log(JSON.stringify(
    {
      success: true,
      message: 'Token checked in successfully',
      tokenId: 'TOKEN-001',
      checkInTime: new Date().toISOString(),
    },
    null,
    2
  ));

  console.log('\n--- Step 2: Consultation Complete ---');
  console.log('Request:');
  console.log(`POST /api/tokens/${tokenId}/complete`);

  console.log('\nResponse:');
  console.log(JSON.stringify(
    {
      success: true,
      message: 'Token consultation completed',
      tokenId: 'TOKEN-001',
      completionTime: new Date().toISOString(),
    },
    null,
    2
  ));

  console.log('\nToken State Progression:');
  console.log('  ALLOCATED (token created)');
  console.log('  └─> CHECKED_IN (patient arrives)');
  console.log('      └─> COMPLETED (consultation finished)');
}

/**
 * Example 9: Handle Capacity Exceeded Error
 * 
 * Scenario: Walk-in patient arrives but all slots full
 */
async function example9_capacityExceeded() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 9: Capacity Exceeded Error');
  console.log('='.repeat(80));

  const request = {
    slotId: 'SLOT-002', // All slots full
    patientId: 'PAT-099',
    patientName: 'Walkup Patient',
    source: 'WALK_IN',
  };

  console.log('\nScenario: No capacity in any slot, patient cannot be allocated');
  console.log('Request:');
  console.log('POST /api/tokens/allocate');
  console.log(JSON.stringify(request, null, 2));

  console.log('\nResponse (Error - 409 Conflict):');
  console.log(JSON.stringify(
    {
      success: false,
      message: 'Slot is at maximum capacity',
      remainingCapacity: 0,
    },
    null,
    2
  ));

  console.log('\nHandling Options:');
  console.log('  1. Try different slot (if available)');
  console.log('  2. Emergency insertion (only if truly urgent)');
  console.log('  3. Offer next available day slot');
  console.log('  4. Add to waitlist');
}

/**
 * Example 10: Prioritization in Action
 * 
 * Scenario: Multiple patients, different sources, showing prioritization
 */
async function example10_prioritization() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 10: Token Prioritization');
  console.log('='.repeat(80));

  console.log('\nSlot Queue (sorted by priority):');
  console.log('\nSlot 09:00-10:00 (Max Capacity: 10, Currently: 10)');
  console.log('├─ Token #1 | Emergency Patient      | Priority: 104 | Status: ALLOCATED');
  console.log('├─ Token #2 | VIP Patient           | Priority: 4   | Status: ALLOCATED');
  console.log('├─ Token #3 | Follow-up (2hr wait)  | Priority: 4.0 | Status: ALLOCATED');
  console.log('├─ Token #4 | Online Booking        | Priority: 2   | Status: CHECKED_IN');
  console.log('├─ Token #5 | Online Booking        | Priority: 2   | Status: ALLOCATED');
  console.log('├─ Token #6 | Walk-in               | Priority: 1   | Status: ALLOCATED');
  console.log('├─ Token #7 | Walk-in               | Priority: 1   | Status: ALLOCATED');
  console.log('├─ Token #8 | Walk-in (30min wait)  | Priority: 1.15| Status: ALLOCATED');
  console.log('├─ Token #9 | Online Booking        | Priority: 2   | Status: ALLOCATED');
  console.log('└─ Token #10| Walk-in (1hr wait)    | Priority: 1.5 | Status: ALLOCATED');

  console.log('\nPriority Calculation Logic:');
  console.log('  Emergency:        4 (base) + 100 (emergency) + 0    = 104');
  console.log('  VIP/Paid:         4 (base) + 0                     = 4');
  console.log('  Follow-up (2h):   3 (base) + 0 + 1.0 (wait bonus) = 4.0');
  console.log('  Online:           2 (base)                        = 2');
  console.log('  Walk-in:          1 (base)                        = 1');
  console.log('  Walk-in (1h):     1 (base) + 0.5 (wait bonus)     = 1.5');

  console.log('\nBenefits:');
  console.log('  - Revenue patients (paid priority) prioritized');
  console.log('  - Medical continuity (follow-ups) maintained');
  console.log('  - Emergencies never delayed');
  console.log('  - Prevents patient starvation (wait time bonus)');
  console.log('  - Walk-ins still accommodated when capacity available');
}

/**
 * Main: Run all examples
 */
async function runAllExamples() {
  console.log('\n╔' + '═'.repeat(78) + '╗');
  console.log('║' + 'OPD TOKEN ALLOCATION ENGINE - API USAGE EXAMPLES'.padEnd(78) + '║');
  console.log('╚' + '═'.repeat(78) + '╝');

  await example1_basicAllocation();
  await example2_checkSlotStatus();
  await example3_emergencyInsertion();
  await example4_noShow();
  await example5_cancellation();
  await example6_getDoctorSchedule();
  await example7_getDoctorStatistics();
  await example8_checkInAndComplete();
  await example9_capacityExceeded();
  await example10_prioritization();

  console.log('\n' + '='.repeat(80));
  console.log('END OF EXAMPLES');
  console.log('='.repeat(80) + '\n');
}

if (require.main === module) {
  runAllExamples().catch(console.error);
}

module.exports = {
  example1_basicAllocation,
  example2_checkSlotStatus,
  example3_emergencyInsertion,
  example4_noShow,
  example5_cancellation,
  example6_getDoctorSchedule,
  example7_getDoctorStatistics,
  example8_checkInAndComplete,
  example9_capacityExceeded,
  example10_prioritization,
};
