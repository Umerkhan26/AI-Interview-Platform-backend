const AuditLog = require('../models/AuditLog');
const { sendResponse } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');

const getAuditLogs = asyncHandler(async (req, res) => {
  const { action, page, limit: lim } = req.query;
  const { page: p, limit, skip } = parsePagination(req.query, { defaultLimit: 30 });

  const query = {};
  if (action) query.action = { $regex: action, $options: 'i' };

  const [logs, total] = await Promise.all([
    AuditLog.find(query)
      .populate('actor', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    AuditLog.countDocuments(query),
  ]);

  sendResponse(res, 200, true, 'Audit logs fetched', {
    logs,
    pagination: paginationMeta(p, limit, total),
  });
});

module.exports = { getAuditLogs };
