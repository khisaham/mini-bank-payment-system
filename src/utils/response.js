/** Consistent success envelope: { success, message, data, requestId, timestamp } */
const ok = (res, status, message, data) =>
  res.status(status).json({
    success: true,
    message,
    data,
    requestId: res.req.id,
    timestamp: new Date().toISOString(),
  });

module.exports = { ok };
