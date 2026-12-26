const env = require('../../src/config/env');
const models = require('../../src/models');
const { connectDatabase, disconnectDatabase } = require('../../src/config/database');

async function clearDatabase() {
  await Promise.all(Object.values(models).map((model) => model.deleteMany({})));
}

function useTestDatabase() {
  beforeAll(() => connectDatabase(env.mongodbUri));
  beforeEach(clearDatabase);
  afterAll(disconnectDatabase);
}

module.exports = { useTestDatabase };
