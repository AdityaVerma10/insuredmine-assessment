const request = require('supertest');
const app = require('../src/app');
const { useTestDatabase } = require('./helpers/database');
const { buildRow, buildCsv } = require('./helpers/policyFile');

describe('policy endpoints', () => {
  useTestDatabase();

  beforeEach(async () => {
    const file = buildCsv([
      buildRow(),
      buildRow({ policy_number: 'POLICY-2', category_name: 'Homeowners', policy_start_date: '2026-03-01' }),
      buildRow({
        policy_number: 'POLICY-3',
        firstname: 'Ravi (RJ) Rao',
        email: 'ravi@example.com',
        account_name: 'Ravi Rao',
      }),
    ]);
    await request(app).post('/api/import').attach('file', file, 'policies.csv').expect(200);
  });

  describe('GET /api/policies/search', () => {
    it('finds policies by username, ignoring case', async () => {
      const response = await request(app).get('/api/policies/search').query({ username: 'ASHA rao' });

      expect(response.status).toBe(200);
      expect(response.body.pagination.total).toBe(2);
      expect(response.body.data[0]).toMatchObject({
        policyNumber: 'POLICY-2',
        category: { categoryName: 'Homeowners' },
        carrier: { companyName: 'Acme Insurance' },
        agent: { agentName: 'Test Agent' },
        account: { accountName: 'Asha Rao & Ravi Rao' },
        user: { firstName: 'Asha Rao' },
      });
    });

    it('matches part of a name and treats regex characters as plain text', async () => {
      const partial = await request(app).get('/api/policies/search').query({ username: 'rao' });
      const brackets = await request(app).get('/api/policies/search').query({ username: '(rj)' });
      const wildcard = await request(app).get('/api/policies/search').query({ username: '.*' });

      expect(partial.body.pagination.total).toBe(3);
      expect(brackets.body.pagination.total).toBe(1);
      expect(wildcard.body.data).toEqual([]);
    });

    it('validates the username and pagination', async () => {
      await request(app).get('/api/policies/search').expect(400);
      await request(app).get('/api/policies/search?username=%20').expect(400);
      await request(app).get('/api/policies/search?username=a&username=b').expect(400);
      await request(app).get('/api/policies/search?username=rao&limit=101').expect(400);
      await request(app).get('/api/policies/search?username=rao&page=0').expect(400);
    });
  });

  describe('GET /api/policies/aggregate', () => {
    it('groups policies by user', async () => {
      const response = await request(app).get('/api/policies/aggregate');

      expect(response.status).toBe(200);
      expect(response.body.pagination.total).toBe(2);
      const [asha, ravi] = response.body.data;
      expect(asha).toMatchObject({ user: { firstName: 'Asha Rao' }, policyCount: 2 });
      expect(asha.policies.map((policy) => policy.policyNumber)).toEqual(['POLICY-2', 'POLICY-1']);
      expect(asha.policies[0]).toMatchObject({ categoryName: 'Homeowners', companyName: 'Acme Insurance' });
      expect(ravi).toMatchObject({ user: { firstName: 'Ravi (RJ) Rao' }, policyCount: 1 });
    });

    it('returns one page at a time', async () => {
      const response = await request(app).get('/api/policies/aggregate?page=2&limit=1');

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].user.firstName).toBe('Ravi (RJ) Rao');
      expect(response.body.pagination).toEqual({ page: 2, limit: 1, total: 2, totalPages: 2 });
    });
  });
});
