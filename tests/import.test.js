const fs = require('node:fs/promises');
const os = require('node:os');
const request = require('supertest');
const app = require('../src/app');
const { Agent, User, Account, Category, Carrier, Policy } = require('../src/models');
const { useTestDatabase } = require('./helpers/database');
const { buildRow, buildCsv, buildXlsx, HEADERS } = require('./helpers/policyFile');

function uploadFile(content, fileName = 'policies.csv') {
  return request(app).post('/api/import').attach('file', content, fileName);
}

async function countDocuments() {
  const models = { Agent, User, Account, Category, Carrier, Policy };
  const counts = await Promise.all(Object.values(models).map((model) => model.countDocuments()));
  return Object.fromEntries(Object.keys(models).map((name, index) => [name, counts[index]]));
}

describe('POST /api/import', () => {
  useTestDatabase();

  it('stores a CSV row across six collections linked by ObjectId', async () => {
    const response = await uploadFile(buildCsv([buildRow()]));

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ totalRows: 1, importedRows: 1, skippedRows: 0 });

    const policy = await Policy.findOne({ policyNumber: 'POLICY-1' })
      .populate({ path: 'userId', populate: 'accountId' })
      .populate('categoryId carrierId agentId')
      .lean();
    expect(policy.policyStartDate).toEqual(new Date('2026-01-01T00:00:00Z'));
    expect(policy.categoryId.categoryName).toBe('Personal Auto');
    expect(policy.carrierId.companyName).toBe('Acme Insurance');
    expect(policy.agentId.agentName).toBe('Test Agent');
    expect(policy.userId).toMatchObject({
      firstName: 'Asha Rao',
      dob: new Date('1990-05-20T00:00:00Z'),
      address: '1 Test Street',
      phoneNumber: '5550100',
      state: 'NC',
      zipCode: '27028',
      email: 'asha@example.com',
      gender: 'Female',
      userType: 'Active Client',
    });
    expect(policy.userId.accountId.accountName).toBe('Asha Rao & Ravi Rao');
  });

  it('imports XLSX files with date cells and numeric ZIP codes', async () => {
    const file = await buildXlsx([
      buildRow({
        zip: 3110,
        dob: new Date('1990-05-20T00:00:00Z'),
        policy_start_date: new Date('2026-01-01T00:00:00Z'),
        policy_end_date: new Date('2026-12-31T00:00:00Z'),
      }),
    ]);

    const response = await uploadFile(file, 'policies.xlsx');

    expect(response.status).toBe(200);
    const user = await User.findOne().lean();
    expect(user.zipCode).toBe('03110');
    expect(user.dob).toEqual(new Date('1990-05-20T00:00:00Z'));
    const policy = await Policy.findOne().lean();
    expect(policy.policyEndDate).toEqual(new Date('2026-12-31T00:00:00Z'));
  });

  it('does not create duplicates when the same file is imported again', async () => {
    const file = buildCsv([
      buildRow(),
      buildRow({ policy_number: 'POLICY-2', agent: 'TEST AGENT', company_name: 'acme insurance' }),
    ]);

    await uploadFile(file);
    const countsAfterFirstImport = await countDocuments();
    const secondResponse = await uploadFile(file);

    expect(countsAfterFirstImport).toEqual({ Agent: 1, User: 1, Account: 1, Category: 1, Carrier: 1, Policy: 2 });
    expect(await countDocuments()).toEqual(countsAfterFirstImport);
    expect(secondResponse.body.data.collections.policies).toEqual({ created: 0, existing: 2 });
  });

  it('updates changed values but keeps stored values when a cell is blank', async () => {
    await uploadFile(buildCsv([buildRow()]));
    await uploadFile(buildCsv([buildRow({ address: '2 New Street', gender: '', policy_end_date: '2027-06-30' })]));

    const user = await User.findOne().lean();
    expect(user).toMatchObject({ address: '2 New Street', gender: 'Female' });
    const policy = await Policy.findOne().lean();
    expect(policy.policyEndDate).toEqual(new Date('2027-06-30T00:00:00Z'));
  });

  it('keeps different people who share an email address as separate users', async () => {
    await uploadFile(
      buildCsv([
        buildRow(),
        buildRow({ policy_number: 'POLICY-2', firstname: 'Ravi Rao', dob: '1985-01-01' }),
      ])
    );

    const policies = await Policy.find().lean();
    expect(await User.countDocuments({ email: 'asha@example.com' })).toBe(2);
    expect(String(policies[0].userId)).not.toBe(String(policies[1].userId));
  });

  it('skips invalid rows and reports why', async () => {
    const response = await uploadFile(
      buildCsv([
        buildRow(),
        buildRow({ policy_number: '' }),
        buildRow({ policy_number: 'POLICY-3', dob: '1990-02-31' }),
        buildRow({ policy_number: 'POLICY-4', policy_end_date: '2025-01-01' }),
      ])
    );

    expect(response.body.data).toMatchObject({ importedRows: 1, skippedRows: 3 });
    expect(response.body.data.rowErrors).toEqual([
      { rowNumber: 3, errors: ['policy_number is required'] },
      { rowNumber: 4, errors: ['dob is not a valid date'] },
      { rowNumber: 5, errors: ['policy_end_date must not be before policy_start_date'] },
    ]);
  });

  it('rejects missing, unsupported, incomplete and corrupt files', async () => {
    const withoutPolicyNumber = HEADERS.filter((header) => header !== 'policy_number');

    const [noFile, wrongType, missingColumn, corruptXlsx, emptyFile] = [
      await request(app).post('/api/import'),
      await uploadFile(Buffer.from('{}'), 'policies.json'),
      await uploadFile(buildCsv([buildRow()], withoutPolicyNumber)),
      await uploadFile(Buffer.from('not a workbook'), 'policies.xlsx'),
      await uploadFile(Buffer.from(''), 'policies.csv'),
    ];

    expect(noFile.status).toBe(400);
    expect(wrongType.status).toBe(415);
    expect(missingColumn.status).toBe(400);
    expect(missingColumn.body.error.details.missingHeaders).toEqual(['policy_number']);
    expect(corruptXlsx.status).toBe(400);
    expect(emptyFile.status).toBe(400);
    expect(await Policy.countDocuments()).toBe(0);
  });

  it('rejects a second import while one is running and removes temporary files', async () => {
    const file = buildCsv([buildRow()]);
    const responses = await Promise.all([uploadFile(file), uploadFile(file)]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const temporaryFiles = await fs.readdir(os.tmpdir());
    expect(temporaryFiles.filter((name) => /^import-.*\.(csv|xlsx)$/.test(name))).toEqual([]);
  });
});
