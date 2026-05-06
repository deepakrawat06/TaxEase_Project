const AuditLog = require('../models/AuditLog');
const logger = require('../utils/logger');

const log = async ({ actor, action, target, meta, ip }) => {
  try {
    await AuditLog.create({
      actor: actor?._id || actor,
      actorRole: actor?.role,
      action,
      target,
      meta,
      ip,
    });
  } catch (err) {
    // Audit failures must never crash the main flow
    logger.error(`Audit log failed: ${err.message}`);
  }
};

const getLogs = async ({ targetId, actorId, limit = 50, page = 1 }) => {
  const filter = {};
  if (targetId) filter['target.id'] = targetId;
  if (actorId) filter.actor = actorId;

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('actor', 'name email role'),
    AuditLog.countDocuments(filter),
  ]);

  return { logs, total, page, pages: Math.ceil(total / limit) };
};

module.exports = { log, getLogs };
