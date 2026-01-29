/**
 * Slot Model
 * Represents a time slot for a doctor
 */
class Slot {
  constructor(id, doctorId, startTime, endTime, maxCapacity = 10) {
    this.id = id;
    this.doctorId = doctorId;
    this.startTime = new Date(startTime);
    this.endTime = new Date(endTime);
    this.maxCapacity = maxCapacity;
    this.createdAt = new Date();
    this.status = 'ACTIVE'; // ACTIVE, CANCELLED
  }

  /**
   * Validate slot data
   */
  validate() {
    if (!this.id || !this.doctorId || !this.startTime || !this.endTime) {
      throw new Error('Slot must have id, doctorId, startTime, and endTime');
    }
    if (this.startTime >= this.endTime) {
      throw new Error('startTime must be before endTime');
    }
    if (this.maxCapacity <= 0) {
      throw new Error('maxCapacity must be greater than 0');
    }
    return true;
  }

  /**
   * Get remaining capacity
   */
  getRemainingCapacity(allocatedTokens) {
    return Math.max(0, this.maxCapacity - allocatedTokens);
  }

  toJSON() {
    return {
      id: this.id,
      doctorId: this.doctorId,
      startTime: this.startTime,
      endTime: this.endTime,
      maxCapacity: this.maxCapacity,
      status: this.status,
      createdAt: this.createdAt,
    };
  }
}

module.exports = Slot;
