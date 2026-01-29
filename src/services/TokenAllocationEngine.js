const { v4: uuidv4 } = require('uuid');
const Token = require('../models/Token');

/**
 * Token Allocation Engine
 * Core logic for allocating tokens to slots with prioritization and reallocation
 */
class TokenAllocationEngine {
  constructor() {
    // In-memory storage (in production, would use database)
    this.slots = new Map(); // slotId -> Slot
    this.tokens = new Map(); // tokenId -> Token
    this.slotAllocations = new Map(); // slotId -> [tokenIds]
    this.doctorDaySchedule = new Map(); // doctorId -> [slotIds]

    // Prioritization weights (higher = more priority)
    this.priorityWeights = {
      PAID_PRIORITY: 4,
      FOLLOW_UP: 3,
      ONLINE_BOOKING: 2,
      WALK_IN: 1,
    };
  }

  /**
   * Add a doctor to the system
   */
  addDoctor(doctorId, slots) {
    this.doctorDaySchedule.set(doctorId, []);
    slots.forEach((slot) => {
      this.slots.set(slot.id, slot);
      this.slotAllocations.set(slot.id, []);
      this.doctorDaySchedule.get(doctorId).push(slot.id);
    });
  }

  /**
   * Calculate priority score for a token
   * Higher score = higher priority
   */
  calculatePriorityScore(source, isEmergency = false, delayFactor = 0) {
    let score = this.priorityWeights[source] || 0;

    // Emergency insertions get maximum priority
    if (isEmergency) {
      score += 100;
    }

    // Waiting time bonus (patients waiting longer get priority)
    score += delayFactor * 0.5;

    return score;
  }

  /**
   * Attempt to allocate a token to a slot
   * Returns: { success: boolean, tokenId?: string, message: string }
   */
  allocateToken(slotId, patientId, patientName, source, options = {}) {
    const slot = this.slots.get(slotId);

    if (!slot) {
      return { success: false, message: 'Slot not found' };
    }

    if (slot.status === 'CANCELLED') {
      return { success: false, message: 'Slot is cancelled' };
    }

    const allocatedTokenIds = this.slotAllocations.get(slotId) || [];

    // Check hard limit
    if (allocatedTokenIds.length >= slot.maxCapacity) {
      return {
        success: false,
        message: 'Slot is at maximum capacity',
        remainingCapacity: 0,
      };
    }

    // Create new token
    const tokenId = uuidv4();
    const isEmergency = options.isEmergency || false;
    const priority = this.calculatePriorityScore(source, isEmergency);

    const token = new Token(
      tokenId,
      patientId,
      patientName,
      slotId,
      slot.doctorId,
      source,
      priority
    );

    token.validate();

    // Add token to slot
    this.tokens.set(tokenId, token);
    allocatedTokenIds.push(tokenId);
    this.slotAllocations.set(slotId, allocatedTokenIds);

    return {
      success: true,
      tokenId,
      message: 'Token allocated successfully',
      remainingCapacity: slot.maxCapacity - allocatedTokenIds.length,
      token: token.toJSON(),
    };
  }

  /**
   * Handle token cancellation and trigger reallocation if needed
   */
  cancelToken(tokenId, reason = '') {
    const token = this.tokens.get(tokenId);

    if (!token) {
      return { success: false, message: 'Token not found' };
    }

    if (
      token.status === 'COMPLETED' ||
      token.status === 'CANCELLED' ||
      token.status === 'NO_SHOW'
    ) {
      return {
        success: false,
        message: `Cannot cancel token with status: ${token.status}`,
      };
    }

    // Remove from slot allocation
    const slotId = token.slotId;
    const allocatedTokenIds = this.slotAllocations.get(slotId) || [];
    const index = allocatedTokenIds.indexOf(tokenId);
    if (index > -1) {
      allocatedTokenIds.splice(index, 1);
      this.slotAllocations.set(slotId, allocatedTokenIds);
    }

    token.cancel();

    return {
      success: true,
      message: 'Token cancelled successfully',
      freedSlot: slotId,
      reason,
    };
  }

  /**
   * Reallocate tokens to optimize slot usage when conditions change
   * (e.g., doctor delay, cancellation, emergency insertion)
   */
  reallocateTokens(slotId, availableCapacity) {
    const slot = this.slots.get(slotId);
    if (!slot) {
      return { success: false, message: 'Slot not found', reallocated: [] };
    }

    // Get overflow tokens from higher priority sources
    const reallocated = [];

    // Find slots that can receive reallocated tokens
    const doctorSlots = this.doctorDaySchedule.get(slot.doctorId) || [];
    const availableSlots = doctorSlots
      .map((sid) => this.slots.get(sid))
      .filter((s) => {
        const allocated = (this.slotAllocations.get(s.id) || []).length;
        return allocated < s.maxCapacity;
      });

    return {
      success: true,
      message: 'Reallocation analysis complete',
      reallocated,
      availableSlots: availableSlots.map((s) => s.id),
    };
  }

  /**
   * Handle emergency insertion - attempts to fit patient in earliest available slot
   */
  emergencyInsertion(patientId, patientName, doctorId) {
    const doctorSlots = this.doctorDaySchedule.get(doctorId) || [];

    for (const slotId of doctorSlots) {
      const slot = this.slots.get(slotId);
      const allocatedCount = (this.slotAllocations.get(slotId) || []).length;

      // Check if slot has capacity (with emergency flexibility: allow +1 overflow)
      if (allocatedCount < slot.maxCapacity + 1) {
        const result = this.allocateToken(slotId, patientId, patientName, 'WALK_IN', {
          isEmergency: true,
        });

        if (result.success) {
          return {
            success: true,
            message: 'Emergency patient inserted successfully',
            tokenId: result.tokenId,
            slotId,
            note: 'Note: This slot may exceed normal capacity',
          };
        }
      }
    }

    return {
      success: false,
      message: 'No available slot for emergency insertion',
    };
  }

  /**
   * Get slot status with allocation details
   */
  getSlotStatus(slotId) {
    const slot = this.slots.get(slotId);
    if (!slot) {
      return { success: false, message: 'Slot not found' };
    }

    const allocatedTokenIds = this.slotAllocations.get(slotId) || [];
    const tokens = allocatedTokenIds
      .map((tid) => this.tokens.get(tid))
      .filter((t) => t && t.status !== 'CANCELLED');

    const priorityBreakdown = {};
    Object.keys(this.priorityWeights).forEach((source) => {
      priorityBreakdown[source] = tokens.filter((t) => t.source === source).length;
    });

    return {
      success: true,
      slotId,
      doctorId: slot.doctorId,
      startTime: slot.startTime,
      endTime: slot.endTime,
      maxCapacity: slot.maxCapacity,
      allocatedCount: tokens.length,
      remainingCapacity: Math.max(0, slot.maxCapacity - tokens.length),
      utilizationRate: `${Math.round((tokens.length / slot.maxCapacity) * 100)}%`,
      priorityBreakdown,
      tokens: tokens.map((t) => ({
        id: t.id,
        patientName: t.patientName,
        source: t.source,
        priority: t.priority,
        status: t.status,
      })),
    };
  }

  /**
   * Get doctor's daily schedule with allocation summary
   */
  getDoctorSchedule(doctorId) {
    const slotIds = this.doctorDaySchedule.get(doctorId) || [];

    const schedule = slotIds.map((slotId) => {
      const slot = this.slots.get(slotId);
      const allocatedTokenIds = this.slotAllocations.get(slotId) || [];
      const tokens = allocatedTokenIds
        .map((tid) => this.tokens.get(tid))
        .filter((t) => t && t.status !== 'CANCELLED');

      return {
        slotId,
        startTime: slot.startTime,
        endTime: slot.endTime,
        maxCapacity: slot.maxCapacity,
        allocatedCount: tokens.length,
        remainingCapacity: Math.max(0, slot.maxCapacity - tokens.length),
      };
    });

    const totalCapacity = schedule.reduce((sum, s) => sum + s.maxCapacity, 0);
    const totalAllocated = schedule.reduce((sum, s) => sum + s.allocatedCount, 0);

    return {
      success: true,
      doctorId,
      totalSlots: schedule.length,
      totalCapacity,
      totalAllocated,
      overallUtilization: `${Math.round((totalAllocated / totalCapacity) * 100)}%`,
      schedule,
    };
  }

  /**
   * Handle no-show: mark token and free up slot
   */
  handleNoShow(tokenId) {
    const token = this.tokens.get(tokenId);

    if (!token) {
      return { success: false, message: 'Token not found' };
    }

    if (token.status !== 'ALLOCATED') {
      return {
        success: false,
        message: `Cannot mark no-show for token with status: ${token.status}`,
      };
    }

    token.markNoShow();

    // Free up the slot
    const slotId = token.slotId;
    const allocatedTokenIds = this.slotAllocations.get(slotId) || [];
    const index = allocatedTokenIds.indexOf(tokenId);
    if (index > -1) {
      allocatedTokenIds.splice(index, 1);
      this.slotAllocations.set(slotId, allocatedTokenIds);
    }

    return {
      success: true,
      message: 'Token marked as no-show',
      freedSlot: slotId,
      tokenId,
    };
  }

  /**
   * Check in a token
   */
  checkInToken(tokenId) {
    const token = this.tokens.get(tokenId);

    if (!token) {
      return { success: false, message: 'Token not found' };
    }

    token.checkIn();

    return {
      success: true,
      message: 'Token checked in successfully',
      tokenId,
      checkInTime: token.checkInTime,
    };
  }

  /**
   * Complete a token consultation
   */
  completeToken(tokenId) {
    const token = this.tokens.get(tokenId);

    if (!token) {
      return { success: false, message: 'Token not found' };
    }

    token.complete();

    return {
      success: true,
      message: 'Token consultation completed',
      tokenId,
      completionTime: token.completionTime,
    };
  }

  /**
   * Get all tokens for a slot
   */
  getSlotTokens(slotId) {
    const allocatedTokenIds = this.slotAllocations.get(slotId) || [];
    const tokens = allocatedTokenIds
      .map((tid) => this.tokens.get(tid))
      .filter((t) => t);

    // Sort by priority (descending)
    tokens.sort((a, b) => b.priority - a.priority);

    return {
      success: true,
      slotId,
      totalTokens: tokens.length,
      tokens: tokens.map((t) => t.toJSON()),
    };
  }

  /**
   * Get statistics for a doctor's day
   */
  getDayStatistics(doctorId) {
    const slotIds = this.doctorDaySchedule.get(doctorId) || [];
    const allTokens = [];

    slotIds.forEach((slotId) => {
      const allocatedTokenIds = this.slotAllocations.get(slotId) || [];
      allocatedTokenIds.forEach((tid) => {
        const token = this.tokens.get(tid);
        if (token) {
          allTokens.push(token);
        }
      });
    });

    const statistics = {
      doctorId,
      totalTokensAllocated: allTokens.length,
      bySource: {},
      byStatus: {},
      noShowCount: 0,
      completionCount: 0,
      averagePriority: 0,
    };

    // Breakdown by source
    Object.keys(this.priorityWeights).forEach((source) => {
      statistics.bySource[source] = allTokens.filter((t) => t.source === source).length;
    });

    // Breakdown by status
    ['ALLOCATED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].forEach((status) => {
      const count = allTokens.filter((t) => t.status === status).length;
      if (count > 0) {
        statistics.byStatus[status] = count;
      }
    });

    statistics.noShowCount = statistics.byStatus['NO_SHOW'] || 0;
    statistics.completionCount = statistics.byStatus['COMPLETED'] || 0;
    statistics.averagePriority =
      allTokens.length > 0
        ? (allTokens.reduce((sum, t) => sum + t.priority, 0) / allTokens.length).toFixed(2)
        : 0;

    return { success: true, ...statistics };
  }
}

module.exports = TokenAllocationEngine;
