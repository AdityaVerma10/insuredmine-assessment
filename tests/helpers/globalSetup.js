const { MongoMemoryServer } = require('mongodb-memory-server');

module.exports = async () => {
  // Set TEST_MONGODB_URI to use your own MongoDB instead of the downloaded one.
  // Every collection in that database is cleared by the tests.
  if (process.env.TEST_MONGODB_URI) {
    process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
    return;
  }

  globalThis.mongoServer = await MongoMemoryServer.create();
  process.env.MONGODB_URI = globalThis.mongoServer.getUri('insuredmine_test');
};
