const AppError = require('./AppError');

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_PAGE = 1000000;

function parsePositiveInteger(value, name, defaultValue, maximum) {
  if (value === undefined) return defaultValue;

  if (typeof value !== 'string' || !/^\d+$/.test(value) || Number(value) < 1) {
    throw new AppError(400, `${name} must be a positive integer`);
  }
  if (Number(value) > maximum) {
    throw new AppError(400, `${name} must not be greater than ${maximum}`);
  }
  return Number(value);
}

function parsePagination(query) {
  const page = parsePositiveInteger(query.page, 'page', 1, MAX_PAGE);
  const limit = parsePositiveInteger(query.limit, 'limit', DEFAULT_LIMIT, MAX_LIMIT);
  return { page, limit, skip: (page - 1) * limit };
}

function buildPaginationMeta({ page, limit }, total) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}

module.exports = { parsePagination, buildPaginationMeta };
