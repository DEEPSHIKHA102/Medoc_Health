/**
 * Doctor Model
 * Represents a doctor with their schedule and slots
 */
class Doctor {
  constructor(id, name, specialization, workHours = []) {
    this.id = id;
    this.name = name;
    this.specialization = specialization;
    this.workHours = workHours; // Array of {startTime, endTime}
    this.isActive = true;
    this.createdAt = new Date();
  }

  /**
   * Validate doctor data
   */
  validate() {
    if (!this.id || !this.name || !this.specialization) {
      throw new Error('Doctor must have id, name, and specialization');
    }
    if (!Array.isArray(this.workHours) || this.workHours.length === 0) {
      throw new Error('Doctor must have at least one work hour slot');
    }
    return true;
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      specialization: this.specialization,
      workHours: this.workHours,
      isActive: this.isActive,
      createdAt: this.createdAt,
    };
  }
}

module.exports = Doctor;
