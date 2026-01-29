/**
 * OPD Simulation - One Day with 3 Doctors
 * Simulates realistic scenarios: bookings, walk-ins, cancellations, emergencies, no-shows
 */

const { v4: uuidv4 } = require('uuid');
const TokenAllocationEngine = require('../src/services/TokenAllocationEngine');
const Slot = require('../src/models/Slot');
const Doctor = require('../src/models/Doctor');

/**
 * Simulation configuration
 */
const SIMULATION_CONFIG = {
  date: new Date('2025-02-01'), // Simulation date
  doctors: [
    {
      id: 'DOC001',
      name: 'Dr. Rajesh Kumar',
      specialization: 'Cardiology',
      slotDuration: 60, // minutes
      workHours: [
        { start: 9, end: 13 }, // 9 AM - 1 PM
      ],
      maxPatientsPerSlot: 10,
    },
    {
      id: 'DOC002',
      name: 'Dr. Priya Sharma',
      specialization: 'Pediatrics',
      slotDuration: 30, // 30-min slots for quick consultations
      workHours: [
        { start: 9, end: 13 },
      ],
      maxPatientsPerSlot: 8,
    },
    {
      id: 'DOC003',
      name: 'Dr. Anil Singh',
      specialization: 'General Medicine',
      slotDuration: 45,
      workHours: [
        { start: 9, end: 13 },
      ],
      maxPatientsPerSlot: 12,
    },
  ],
};

/**
 * Event timeline: what happens during the day
 */
const EVENTS = [
  // Morning: Pre-booked online appointments
  {
    time: 8, // 8 AM - pre-opening
    type: 'ONLINE_BOOKING',
    doctorId: 'DOC001',
    count: 6,
    description: 'Online bookings arrive',
  },
  {
    time: 8,
    type: 'ONLINE_BOOKING',
    doctorId: 'DOC002',
    count: 5,
    description: 'Online bookings for Dr. Priya',
  },
  {
    time: 8,
    type: 'ONLINE_BOOKING',
    doctorId: 'DOC003',
    count: 8,
    description: 'Online bookings for Dr. Anil',
  },

  // 9 AM - OPD opens
  {
    time: 9,
    type: 'WALK_IN',
    doctorId: 'DOC001',
    count: 3,
    description: 'Walk-in patients arrive at opening',
  },
  {
    time: 9,
    type: 'WALK_IN',
    doctorId: 'DOC002',
    count: 2,
    description: 'Walk-ins for pediatrics',
  },
  {
    time: 9,
    type: 'WALK_IN',
    doctorId: 'DOC003',
    count: 4,
    description: 'Walk-ins for general medicine',
  },

  // 9:15 AM - Follow-up patients
  {
    time: 9.25, // 9:15 AM
    type: 'FOLLOW_UP',
    doctorId: 'DOC001',
    count: 2,
    description: 'Follow-up patients check in',
  },

  // 9:30 AM - First cancellation
  {
    time: 9.5,
    type: 'CANCEL_TOKEN',
    doctorId: 'DOC002',
    description: 'Patient from slot 1 cancels (fever)',
  },

  // 10 AM - Mid-morning walk-ins and paid priority
  {
    time: 10,
    type: 'WALK_IN',
    doctorId: 'DOC001',
    count: 2,
    description: 'More walk-ins',
  },
  {
    time: 10,
    type: 'PAID_PRIORITY',
    doctorId: 'DOC003',
    count: 2,
    description: 'Paid priority patients arrive',
  },

  // 10:15 AM - Emergency case
  {
    time: 10.25,
    type: 'EMERGENCY',
    doctorId: 'DOC001',
    description: 'Emergency patient: chest pain',
  },

  // 10:30 AM - No-show reported
  {
    time: 10.5,
    type: 'NO_SHOW',
    doctorId: 'DOC002',
    slotNumber: 1,
    description: 'Patient no-show for slot 1',
  },

  // 11 AM - More walk-ins
  {
    time: 11,
    type: 'WALK_IN',
    doctorId: 'DOC002',
    count: 3,
    description: 'Walk-ins for pediatrics',
  },
  {
    time: 11,
    type: 'WALK_IN',
    doctorId: 'DOC003',
    count: 2,
    description: 'Walk-ins for general medicine',
  },

  // 11:30 AM - More follow-ups
  {
    time: 11.5,
    type: 'FOLLOW_UP',
    doctorId: 'DOC002',
    count: 1,
    description: 'Follow-up patient for pediatrics',
  },

  // 12 PM - Lunch time, fewer arrivals
  {
    time: 12,
    type: 'WALK_IN',
    doctorId: 'DOC001',
    count: 1,
    description: 'Late walk-in',
  },

  // 12:30 PM - Emergency pediatric case
  {
    time: 12.5,
    type: 'EMERGENCY',
    doctorId: 'DOC002',
    description: 'Emergency: child with allergic reaction',
  },
];

class OPDSimulation {
  constructor() {
    this.engine = new TokenAllocationEngine();
    this.doctors = new Map();
    this.slots = new Map();
    this.events = [];
    this.results = {
      totalTokensAllocated: 0,
      totalCancellations: 0,
      totalNoShows: 0,
      emergencies: 0,
      failedAllocations: 0,
      doctorStatistics: {},
    };
  }

  /**
   * Initialize simulation: create doctors and slots
   */
  initializeSimulation() {
    console.log('\n' + '='.repeat(80));
    console.log('OPD TOKEN ALLOCATION SIMULATION - ONE DAY');
    console.log('Date: ' + SIMULATION_CONFIG.date.toDateString());
    console.log('='.repeat(80) + '\n');

    SIMULATION_CONFIG.doctors.forEach((doctorConfig) => {
      // Create doctor
      const doctor = new Doctor(
        doctorConfig.id,
        doctorConfig.name,
        doctorConfig.specialization
      );

      this.doctors.set(doctor.id, doctor);

      // Create time slots for the doctor
      doctorConfig.workHours.forEach((hours) => {
        for (let hour = hours.start; hour < hours.end; hour += doctorConfig.slotDuration / 60) {
          const slotId = uuidv4();
          const startDate = new Date(SIMULATION_CONFIG.date);
          startDate.setHours(Math.floor(hour), (hour % 1) * 60, 0);

          const endDate = new Date(startDate);
          endDate.setMinutes(endDate.getMinutes() + doctorConfig.slotDuration);

          const slot = new Slot(slotId, doctor.id, startDate, endDate, doctorConfig.maxPatientsPerSlot);

          this.slots.set(slotId, slot);
          this.engine.addDoctor(doctor.id, [slot]);

          console.log(
            `Created slot: ${slot.id.substring(0, 8)}... | ${doctor.name} | ${startDate.toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })} - ${endDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} | Capacity: ${slot.maxCapacity}`
          );
        }
      });

      console.log(`\n✓ Dr. ${doctor.name} ready with slots\n`);
    });
  }

  /**
   * Get slots for a specific doctor and time
   */
  getDoctorSlotForTime(doctorId, time) {
    let closestSlot = null;
    let minTimeDiff = Infinity;

    this.engine.doctorDaySchedule.get(doctorId).forEach((slotId) => {
      const slot = this.engine.slots.get(slotId);
      const slotStartHour = slot.startTime.getHours() + slot.startTime.getMinutes() / 60;

      const diff = Math.abs(slotStartHour - time);
      if (diff < minTimeDiff) {
        minTimeDiff = diff;
        closestSlot = slot;
      }
    });

    return closestSlot;
  }

  /**
   * Process a single event
   */
  processEvent(event) {
    const timeStr = `${Math.floor(event.time)}:${String((event.time % 1) * 60).padStart(2, '0')}`;

    switch (event.type) {
      case 'ONLINE_BOOKING':
        return this.processOnlineBooking(event, timeStr);
      case 'WALK_IN':
        return this.processWalkIn(event, timeStr);
      case 'FOLLOW_UP':
        return this.processFollowUp(event, timeStr);
      case 'PAID_PRIORITY':
        return this.processPaidPriority(event, timeStr);
      case 'EMERGENCY':
        return this.processEmergency(event, timeStr);
      case 'CANCEL_TOKEN':
        return this.processTokenCancellation(event, timeStr);
      case 'NO_SHOW':
        return this.processNoShow(event, timeStr);
      default:
        console.log(`[${timeStr}] Unknown event type: ${event.type}`);
    }
  }

  processOnlineBooking(event, timeStr) {
    console.log(`\n[${timeStr}] EVENT: Online Bookings - ${event.description}`);
    let successful = 0;
    let failed = 0;

    for (let i = 0; i < event.count; i++) {
      const patientId = `OB-${event.doctorId}-${i}`;
      const patientName = `Patient ${i + 1} (Online)`;

      const slot = this.getDoctorSlotForTime(event.doctorId, event.time);
      if (!slot) {
        console.log(`  ❌ No slot found for online booking`);
        failed++;
        continue;
      }

      const result = this.engine.allocateToken(
        slot.id,
        patientId,
        patientName,
        'ONLINE_BOOKING'
      );

      if (result.success) {
        successful++;
        this.results.totalTokensAllocated++;
      } else {
        failed++;
        this.results.failedAllocations++;
      }
    }

    console.log(`  ✓ ${successful} successful | ❌ ${failed} failed`);
  }

  processWalkIn(event, timeStr) {
    console.log(`\n[${timeStr}] EVENT: Walk-in Patients - ${event.description}`);
    let successful = 0;
    let failed = 0;

    for (let i = 0; i < event.count; i++) {
      const patientId = `WI-${event.doctorId}-${Date.now()}-${i}`;
      const patientName = `Walk-in Patient (${event.doctorId.substring(0, 5)})`;

      const slot = this.getDoctorSlotForTime(event.doctorId, event.time);
      if (!slot) {
        console.log(`  ❌ No slot found for walk-in`);
        failed++;
        continue;
      }

      const result = this.engine.allocateToken(
        slot.id,
        patientId,
        patientName,
        'WALK_IN'
      );

      if (result.success) {
        successful++;
        this.results.totalTokensAllocated++;
      } else {
        failed++;
        this.results.failedAllocations++;
      }
    }

    console.log(`  ✓ ${successful} successful | ❌ ${failed} failed`);
  }

  processFollowUp(event, timeStr) {
    console.log(`\n[${timeStr}] EVENT: Follow-up Patients - ${event.description}`);
    let successful = 0;

    for (let i = 0; i < event.count; i++) {
      const patientId = `FU-${event.doctorId}-${i}`;
      const patientName = `Follow-up Patient ${i + 1}`;

      const slot = this.getDoctorSlotForTime(event.doctorId, event.time);
      if (!slot) continue;

      const result = this.engine.allocateToken(
        slot.id,
        patientId,
        patientName,
        'FOLLOW_UP'
      );

      if (result.success) {
        successful++;
        this.results.totalTokensAllocated++;
      }
    }

    console.log(`  ✓ ${successful} follow-up patients allocated`);
  }

  processPaidPriority(event, timeStr) {
    console.log(`\n[${timeStr}] EVENT: Paid Priority Patients - ${event.description}`);
    let successful = 0;

    for (let i = 0; i < event.count; i++) {
      const patientId = `PP-${event.doctorId}-${i}`;
      const patientName = `VIP Patient ${i + 1}`;

      const slot = this.getDoctorSlotForTime(event.doctorId, event.time);
      if (!slot) continue;

      const result = this.engine.allocateToken(
        slot.id,
        patientId,
        patientName,
        'PAID_PRIORITY'
      );

      if (result.success) {
        successful++;
        this.results.totalTokensAllocated++;
      }
    }

    console.log(`  ✓ ${successful} paid priority patients allocated`);
  }

  processEmergency(event, timeStr) {
    console.log(`\n[${timeStr}] 🚨 EMERGENCY: ${event.description}`);
    this.results.emergencies++;

    const patientId = `EMERG-${Date.now()}`;
    const patientName = `Emergency Patient`;

    const result = this.engine.emergencyInsertion(patientId, patientName, event.doctorId);

    if (result.success) {
      console.log(`  ✓ Emergency patient inserted into slot ${result.slotId.substring(0, 8)}...`);
      if (result.note) {
        console.log(`  ⚠️  ${result.note}`);
      }
      this.results.totalTokensAllocated++;
    } else {
      console.log(`  ❌ Emergency insertion failed: ${result.message}`);
    }
  }

  processTokenCancellation(event, timeStr) {
    console.log(`\n[${timeStr}] EVENT: Token Cancellation - ${event.description}`);

    // Get first token from doctor's first slot
    const slotIds = this.engine.doctorDaySchedule.get(event.doctorId) || [];
    if (slotIds.length === 0) return;

    const tokenIds = this.engine.slotAllocations.get(slotIds[0]) || [];
    if (tokenIds.length === 0) {
      console.log(`  ❌ No tokens to cancel`);
      return;
    }

    const tokenToCancel = tokenIds[0];
    const result = this.engine.cancelToken(tokenToCancel, event.description);

    if (result.success) {
      this.results.totalCancellations++;
      console.log(
        `  ✓ Token cancelled. Slot ${result.freedSlot.substring(0, 8)}... now has free capacity`
      );
    }
  }

  processNoShow(event, timeStr) {
    console.log(`\n[${timeStr}] EVENT: Patient No-Show - ${event.description}`);

    const slotIds = this.engine.doctorDaySchedule.get(event.doctorId) || [];
    if (slotIds.length === 0) return;

    // Get tokens from specified slot
    let targetSlot = slotIds[event.slotNumber - 1];
    if (!targetSlot) targetSlot = slotIds[0];

    const tokenIds = this.engine.slotAllocations.get(targetSlot) || [];
    if (tokenIds.length === 0) {
      console.log(`  ❌ No tokens in slot`);
      return;
    }

    const tokenToMark = tokenIds[0];
    const result = this.engine.handleNoShow(tokenToMark);

    if (result.success) {
      this.results.totalNoShows++;
      console.log(
        `  ✓ Patient marked no-show. Slot ${result.freedSlot.substring(0, 8)}... now has free capacity`
      );
    }
  }

  /**
   * Run the complete simulation
   */
  runSimulation() {
    this.initializeSimulation();

    console.log('╔' + '═'.repeat(78) + '╗');
    console.log('║' + 'SIMULATION EVENTS'.padEnd(78) + '║');
    console.log('╚' + '═'.repeat(78) + '╝\n');

    // Process all events
    EVENTS.forEach((event) => {
      this.processEvent(event);
    });

    // Simulate some consultations
    this.simulateConsultations();

    // Print results
    this.printResults();
  }

  /**
   * Simulate check-ins and completions
   */
  simulateConsultations() {
    console.log('\n' + '='.repeat(80));
    console.log('SIMULATION: CONSULTATIONS');
    console.log('='.repeat(80) + '\n');

    this.doctors.forEach((doctor) => {
      console.log(`\n📋 Dr. ${doctor.name}:`);

      const slotIds = this.engine.doctorDaySchedule.get(doctor.id) || [];
      let consultationCount = 0;

      slotIds.forEach((slotId) => {
        const tokenIds = this.engine.slotAllocations.get(slotId) || [];

        tokenIds.forEach((tokenId, index) => {
          const token = this.engine.tokens.get(tokenId);
          if (!token) return;

          // Check in first 80% of tokens
          if (Math.random() < 0.8) {
            this.engine.checkInToken(tokenId);

            // Complete most check-ins
            if (Math.random() < 0.9) {
              this.engine.completeToken(tokenId);
              consultationCount++;
            }
          }
        });
      });

      console.log(`   ✓ ${consultationCount} consultations completed`);
    });
  }

  /**
   * Print comprehensive simulation results
   */
  printResults() {
    console.log('\n' + '╔' + '═'.repeat(78) + '╗');
    console.log('║' + 'SIMULATION RESULTS'.padEnd(78) + '║');
    console.log('╚' + '═'.repeat(78) + '╝\n');

    console.log('📊 OVERALL STATISTICS:');
    console.log(`   Total Tokens Allocated: ${this.results.totalTokensAllocated}`);
    console.log(`   Total Cancellations: ${this.results.totalCancellations}`);
    console.log(`   Total No-Shows: ${this.results.totalNoShows}`);
    console.log(`   Emergency Cases: ${this.results.emergencies}`);
    console.log(`   Failed Allocations: ${this.results.failedAllocations}\n`);

    console.log('👨‍⚕️  DOCTOR-WISE STATISTICS:\n');

    this.doctors.forEach((doctor) => {
      const stats = this.engine.getDayStatistics(doctor.id);
      const schedule = this.engine.getDoctorSchedule(doctor.id);

      console.log(`\n   📌 ${doctor.name} (${doctor.specialization})`);
      console.log(`   ${'─'.repeat(70)}`);
      console.log(
        `   Total Tokens Allocated: ${stats.totalTokensAllocated} | Overall Utilization: ${schedule.overallUtilization}`
      );

      console.log(`\n   Breakdown by Source:`);
      Object.entries(stats.bySource).forEach(([source, count]) => {
        console.log(`      • ${source.padEnd(18)}: ${count} patients`);
      });

      console.log(`\n   Breakdown by Status:`);
      Object.entries(stats.byStatus).forEach(([status, count]) => {
        console.log(`      • ${status.padEnd(18)}: ${count}`);
      });

      console.log(`\n   Metrics:`);
      console.log(`      • Completion Rate: ${stats.completionCount} / ${stats.totalTokensAllocated} (${((stats.completionCount / Math.max(stats.totalTokensAllocated, 1)) * 100).toFixed(1)}%)`);
      console.log(`      • No-Show Rate: ${stats.noShowCount} / ${stats.totalTokensAllocated} (${((stats.noShowCount / Math.max(stats.totalTokensAllocated, 1)) * 100).toFixed(1)}%)`);
      console.log(`      • Average Priority Score: ${stats.averagePriority}\n`);
    });

    console.log('\n' + '='.repeat(80));
    console.log('SLOT UTILIZATION REPORT:');
    console.log('='.repeat(80) + '\n');

    this.doctors.forEach((doctor) => {
      const schedule = this.engine.getDoctorSchedule(doctor.id);

      console.log(`Dr. ${doctor.name}:`);
      schedule.schedule.forEach((slotSummary, index) => {
        const slot = this.engine.slots.get(slotSummary.slotId);
        const utilizationBar = this.getUtilizationBar(
          slotSummary.allocatedCount,
          slotSummary.maxCapacity
        );

        console.log(
          `  Slot ${index + 1} | ${slot.startTime.toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })} - ${slot.endTime.toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })} | ${utilizationBar} ${slotSummary.allocatedCount}/${slotSummary.maxCapacity}`
        );
      });
      console.log();
    });

    console.log('='.repeat(80));
    console.log('✅ SIMULATION COMPLETE');
    console.log('='.repeat(80));
  }

  /**
   * Helper: Create a visual utilization bar
   */
  getUtilizationBar(allocated, capacity) {
    const barLength = 20;
    const filled = Math.round((allocated / capacity) * barLength);
    const empty = barLength - filled;
    const percentage = ((allocated / capacity) * 100).toFixed(0);

    return `[${('█'.repeat(filled) + '░'.repeat(empty)).padEnd(barLength)}] ${percentage}%`;
  }
}

/**
 * Run the simulation
 */
if (require.main === module) {
  const simulation = new OPDSimulation();
  simulation.runSimulation();
}

module.exports = OPDSimulation;
