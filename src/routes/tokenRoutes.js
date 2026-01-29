const express = require('express');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();

/**
 * Initialize routes with the allocation engine
 */
function initializeRoutes(engine) {
  /**
   * POST /api/tokens/allocate
   * Allocate a token to a patient for a specific slot
   */
  router.post('/tokens/allocate', (req, res) => {
    try {
      const { slotId, patientId, patientName, source, isEmergency } = req.body;

      if (!slotId || !patientId || !patientName || !source) {
        return res.status(400).json({
          success: false,
          message: 'Missing required fields: slotId, patientId, patientName, source',
        });
      }

      const result = engine.allocateToken(
        slotId,
        patientId,
        patientName,
        source,
        { isEmergency: isEmergency || false }
      );

      res.status(result.success ? 201 : 409).json(result);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error allocating token',
        error: error.message,
      });
    }
  });

  /**
   * POST /api/tokens/:tokenId/cancel
   * Cancel a token and free up slot capacity
   */
  router.post('/tokens/:tokenId/cancel', (req, res) => {
    try {
      const { tokenId } = req.params;
      const { reason } = req.body;

      const result = engine.cancelToken(tokenId, reason);
      res.status(result.success ? 200 : 400).json(result);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error cancelling token',
        error: error.message,
      });
    }
  });

  /**
   * POST /api/tokens/:tokenId/checkin
   * Check in a token
   */
  router.post('/tokens/:tokenId/checkin', (req, res) => {
    try {
      const { tokenId } = req.params;

      const result = engine.checkInToken(tokenId);
      res.status(result.success ? 200 : 400).json(result);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error checking in token',
        error: error.message,
      });
    }
  });

  /**
   * POST /api/tokens/:tokenId/complete
   * Mark a token consultation as complete
   */
  router.post('/tokens/:tokenId/complete', (req, res) => {
    try {
      const { tokenId } = req.params;

      const result = engine.completeToken(tokenId);
      res.status(result.success ? 200 : 400).json(result);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error completing token',
        error: error.message,
      });
    }
  });

  /**
   * POST /api/tokens/:tokenId/noshow
   * Mark a token as no-show
   */
  router.post('/tokens/:tokenId/noshow', (req, res) => {
    try {
      const { tokenId } = req.params;

      const result = engine.handleNoShow(tokenId);
      res.status(result.success ? 200 : 400).json(result);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error marking no-show',
        error: error.message,
      });
    }
  });

  /**
   * GET /api/slots/:slotId/status
   * Get status of a specific slot
   */
  router.get('/slots/:slotId/status', (req, res) => {
    try {
      const { slotId } = req.params;

      const result = engine.getSlotStatus(slotId);
      res.status(result.success ? 200 : 404).json(result);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error retrieving slot status',
        error: error.message,
      });
    }
  });

  /**
   * GET /api/slots/:slotId/tokens
   * Get all tokens for a slot
   */
  router.get('/slots/:slotId/tokens', (req, res) => {
    try {
      const { slotId } = req.params;

      const result = engine.getSlotTokens(slotId);
      res.status(result.success ? 200 : 404).json(result);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error retrieving slot tokens',
        error: error.message,
      });
    }
  });

  /**
   * GET /api/doctors/:doctorId/schedule
   * Get doctor's daily schedule and allocation summary
   */
  router.get('/doctors/:doctorId/schedule', (req, res) => {
    try {
      const { doctorId } = req.params;

      const result = engine.getDoctorSchedule(doctorId);
      res.status(result.success ? 200 : 404).json(result);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error retrieving doctor schedule',
        error: error.message,
      });
    }
  });

  /**
   * GET /api/doctors/:doctorId/statistics
   * Get statistics for a doctor's day
   */
  router.get('/doctors/:doctorId/statistics', (req, res) => {
    try {
      const { doctorId } = req.params;

      const result = engine.getDayStatistics(doctorId);
      res.status(result.success ? 200 : 404).json(result);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error retrieving doctor statistics',
        error: error.message,
      });
    }
  });

  /**
   * POST /api/emergency/insert
   * Handle emergency insertion of a patient
   */
  router.post('/emergency/insert', (req, res) => {
    try {
      const { patientId, patientName, doctorId } = req.body;

      if (!patientId || !patientName || !doctorId) {
        return res.status(400).json({
          success: false,
          message: 'Missing required fields: patientId, patientName, doctorId',
        });
      }

      const result = engine.emergencyInsertion(patientId, patientName, doctorId);
      res.status(result.success ? 201 : 409).json(result);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error handling emergency insertion',
        error: error.message,
      });
    }
  });

  /**
   * POST /api/slots/reallocate
   * Reallocate tokens to optimize slot usage
   */
  router.post('/slots/:slotId/reallocate', (req, res) => {
    try {
      const { slotId } = req.params;
      const { availableCapacity } = req.body;

      const result = engine.reallocateTokens(slotId, availableCapacity);
      res.status(result.success ? 200 : 404).json(result);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error reallocating tokens',
        error: error.message,
      });
    }
  });

  /**
   * GET /api/health
   * Health check endpoint
   */
  router.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date() });
  });

  return router;
}

module.exports = initializeRoutes;
