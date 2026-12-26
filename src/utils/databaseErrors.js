const CONNECTION_ERROR_NAMES = [
  'MongooseServerSelectionError',
  'MongoServerSelectionError',
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
];

function isDatabaseUnavailable(error) {
  return CONNECTION_ERROR_NAMES.includes(error.name);
}

module.exports = { isDatabaseUnavailable };
