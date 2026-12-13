const express = require('express');
const router = express.Router();

router.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'viral-reel-studio-backend',
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
