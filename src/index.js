const express = require('express');
const TokenAllocationEngine = require('./services/TokenAllocationEngine');
const initializeRoutes = require('./routes/tokenRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Initialize allocation engine
const allocationEngine = new TokenAllocationEngine();

// Initialize routes
const tokenRoutes = initializeRoutes(allocationEngine);
app.use('/api', tokenRoutes);

// Export for testing
module.exports = { app, allocationEngine };

// Start server if run directly
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`OPD Token Allocation Engine running on port ${PORT}`);
  });
}
