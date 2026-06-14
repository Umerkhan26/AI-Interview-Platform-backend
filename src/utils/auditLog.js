const AuditLog = require('../models/AuditLog');

const logAudit = async (actorId, action, { targetType, targetId, details, ip } = {}) => {
  try {
    await AuditLog.create({
      actor: actorId,
      action,
      targetType: targetType || '',
      targetId,
      details: details || {},
      ip: ip || '',
    });
  } catch {
    // audit is best-effort
  }
};

module.exports = { logAudit };
