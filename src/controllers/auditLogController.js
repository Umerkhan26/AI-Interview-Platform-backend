const AuditLog = require('../models/AuditLog');
const User = require('../models/User');
const { sendResponse } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');

const getAuditLogs = asyncHandler(async (req, res) => {
  const { action, search, from, to } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 30 });

  const query = {};
  if (action) query.action = { $regex: action, $options: 'i' };
  if (from || to) {
    query.createdAt = {};
    if (from) query.createdAt.$gte = new Date(from);
    if (to) {
      const end = new Date(to);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  if (search) {
    const users = await User.find({
      $or: [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ],
    }).select('_id');
    const userIds = users.map((u) => u._id);
    query.actor = { $in: userIds };
  }

  const [logs, total, actions] = await Promise.all([
    AuditLog.find(query)
      .populate('actor', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    AuditLog.countDocuments(query),
    AuditLog.distinct('action'),
  ]);

  sendResponse(res, 200, true, 'Audit logs fetched', {
    logs,
    actions: actions.sort(),
    pagination: paginationMeta(page, limit, total),
  });
});

module.exports = { getAuditLogs };
