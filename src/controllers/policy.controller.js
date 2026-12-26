const AppError = require('../utils/AppError');
const { parsePagination } = require('../utils/pagination');
const policyService = require('../services/policy.service');

async function searchPolicies(req, res) {
  const { username } = req.query;
  if (typeof username !== 'string' || username.trim() === '') {
    throw new AppError(400, 'username query parameter is required');
  }

  const result = await policyService.searchPoliciesByUsername(username.trim(), parsePagination(req.query));
  res.json({ success: true, ...result });
}

async function aggregatePolicies(req, res) {
  const result = await policyService.aggregatePoliciesByUser(parsePagination(req.query));
  res.json({ success: true, ...result });
}

module.exports = { searchPolicies, aggregatePolicies };
