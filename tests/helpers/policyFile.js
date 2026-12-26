// Invented data that uses the same headers as the assessment file.
const HEADERS = [
  'agent', 'userType', 'policy_mode', 'producer', 'policy_number', 'premium_amount_written',
  'premium_amount', 'policy_type', 'company_name', 'category_name', 'policy_start_date',
  'policy_end_date', 'csr', 'account_name', 'email', 'gender', 'firstname', 'city', 'account_type',
  'phone', 'address', 'state', 'zip', 'dob', 'primary', 'Applicant ID', 'agency_id',
  'hasActive ClientPolicy',
];

function buildRow(overrides = {}) {
  return {
    agent: 'Test Agent',
    userType: 'Active Client',
    policy_number: 'POLICY-1',
    company_name: 'Acme Insurance',
    category_name: 'Personal Auto',
    policy_start_date: '2026-01-01',
    policy_end_date: '2026-12-31',
    account_name: 'Asha Rao & Ravi Rao',
    email: 'asha@example.com',
    gender: 'Female',
    firstname: 'Asha Rao',
    phone: '5550100',
    address: '1 Test Street',
    state: 'NC',
    zip: '27028',
    dob: '1990-05-20',
    ...overrides,
  };
}

function quote(value) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

function buildCsv(rows, headers = HEADERS) {
  const lines = rows.map((row) => headers.map((header) => quote(row[header])).join(','));
  return Buffer.from([headers.join(','), ...lines].join('\r\n'));
}

function toExcelCell(value) {
  if (value === undefined) return null;
  if (value instanceof Date) return { value, type: Date, format: 'yyyy-mm-dd' };
  return { value };
}

async function buildXlsx(rows) {
  // Loaded with import() because one of its dependencies is an ES module.
  const { default: writeExcelFile } = await import('write-excel-file/node');
  const sheet = [
    HEADERS.map((header) => ({ value: header })),
    ...rows.map((row) => HEADERS.map((header) => toExcelCell(row[header]))),
  ];
  return writeExcelFile(sheet).toBuffer();
}

module.exports = { buildRow, buildCsv, buildXlsx, HEADERS };
