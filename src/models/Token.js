/**
 * Token Model
 * Represents a patient token for a specific slot
 */
class Token {
  constructor(
    id,
    patientId,
    patientName,
    slotId,
    doctorId,
    source,
    priority = 0
  ) {
    this.id = id;
    this.patientId = patientId;
    this.patientName = patientName;
    this.slotId = slotId;
    this.doctorId = doctorId;
    this.source = source; // 'ONLINE_BOOKING', 'WALK_IN', 'PAID_PRIORITY', 'FOLLOW_UP'
    this.priority = priority; // Higher number = higher priority
    this.status = 'ALLOCATED'; // ALLOCATED, CHECKED_IN, NO_SHOW, CANCELLED, COMPLETED
    this.createdAt = new Date();
    this.allocatedAt = new Date();
    this.cancelledAt = null;
    this.checkInTime = null;
    this.completionTime = null;
  }

  /**
   * Validate token data
   */
  validate() {
    const validSources = ['ONLINE_BOOKING', 'WALK_IN', 'PAID_PRIORITY', 'FOLLOW_UP'];
    if (!this.id || !this.patientId || !this.patientName || !this.slotId || !this.doctorId) {
      throw new Error(
        'Token must have id, patientId, patientName, slotId, and doctorId'
      );
    }
    if (!validSources.includes(this.source)) {
      throw new Error(`Invalid source. Must be one of: ${validSources.join(', ')}`);
    }
    if (this.priority < 0) {
      throw new Error('Priority must be non-negative');
    }
    return true;
  }

  /**
   * Cancel the token
   */
  cancel() {
    if (this.status === 'COMPLETED' || this.status === 'CANCELLED') {
      throw new Error(`Cannot cancel token with status: ${this.status}`);
    }
    this.status = 'CANCELLED';
    this.cancelledAt = new Date();
  }

  /**
   * Check in the token
   */
  checkIn() {
    if (this.status !== 'ALLOCATED') {
      throw new Error(`Cannot check in token with status: ${this.status}`);
    }
    this.status = 'CHECKED_IN';
    this.checkInTime = new Date();
  }

  /**
   * Mark as no-show
   */
  markNoShow() {
    if (this.status !== 'ALLOCATED') {
      throw new Error(`Cannot mark no-show for token with status: ${this.status}`);
    }
    this.status = 'NO_SHOW';
  }

  /**
   * Mark as completed
   */
  complete() {
    if (this.status !== 'CHECKED_IN') {
      throw new Error(`Cannot complete token with status: ${this.status}`);
    }
    this.status = 'COMPLETED';
    this.completionTime = new Date();
  }

  toJSON() {
    return {
      id: this.id,
      patientId: this.patientId,
      patientName: this.patientName,
      slotId: this.slotId,
      doctorId: this.doctorId,
      source: this.source,
      priority: this.priority,
      status: this.status,
      createdAt: this.createdAt,
      allocatedAt: this.allocatedAt,
      cancelledAt: this.cancelledAt,
      checkInTime: this.checkInTime,
      completionTime: this.completionTime,
    };
  }
}

module.exports = Token;
