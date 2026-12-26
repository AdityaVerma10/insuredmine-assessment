const request = require('supertest');
const app = require('../src/app');
const { useTestDatabase } = require('./helpers/database');

describe('general endpoints', () => {
  useTestDatabase();

  it('reports the database and CPU status', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: 'ok',
      database: 'connected',
      cpu: { thresholdPercent: 70, autoRestartEnabled: false },
    });
  });

  it('returns 404 for an unknown route', async () => {
    const response = await request(app).get('/api/unknown');

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
  });
});
