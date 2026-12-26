const { DateTime } = require('luxon');

const REQUIRED_VALUES = [
  'agent',
  'firstname',
  'account_name',
  'category_name',
  'company_name',
  'policy_number',
  'policy_start_date',
  'policy_end_date',
];

// Excel often rewrites ISO dates as M/D/YYYY when a CSV is opened and saved again.
const DATE_FORMATS = ['yyyy-MM-dd', 'M/d/yyyy'];

function cleanText(value) {
  if (value === null || value === undefined) return undefined;
  return String(value).trim().replace(/\s+/g, ' ') || undefined;
}

// Dates are stored as midnight UTC so the calendar day never shifts between timezones.
function parseDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : value;

  const text = cleanText(value);
  if (!text) return undefined;

  for (const format of DATE_FORMATS) {
    const date = DateTime.fromFormat(text, format, { zone: 'utc' });
    if (date.isValid) return date.toJSDate();
  }
  return undefined;
}

function normalizeZipCode(value) {
  const zipCode = cleanText(value);
  if (!zipCode) return undefined;

  // Some rows contain an unfilled ZIP+4 mask such as "27104-____".
  const withoutEmptySuffix = zipCode.replace(/-_*$/, '');

  // Excel drops leading zeros when it stores a ZIP code as a number.
  return /^\d{3,4}$/.test(withoutEmptySuffix)
    ? withoutEmptySuffix.padStart(5, '0')
    : withoutEmptySuffix;
}

function validateRow(values) {
  const errors = REQUIRED_VALUES.filter((column) => !cleanText(values[column])).map(
    (column) => `${column} is required`
  );

  for (const column of ['policy_start_date', 'policy_end_date', 'dob']) {
    if (cleanText(values[column]) && !parseDate(values[column])) {
      errors.push(`${column} is not a valid date`);
    }
  }

  const startDate = parseDate(values.policy_start_date);
  const endDate = parseDate(values.policy_end_date);
  if (startDate && endDate && endDate < startDate) {
    errors.push('policy_end_date must not be before policy_start_date');
  }
  return errors;
}

function normalizeRow(values) {
  const errors = validateRow(values);
  if (errors.length > 0) return { errors };

  const firstName = cleanText(values.firstname);
  const email = cleanText(values.email)?.toLowerCase();
  const dob = parseDate(values.dob);
  const identityKey = JSON.stringify([
    firstName.toLowerCase(),
    email ?? null,
    dob?.toISOString().slice(0, 10) ?? null,
  ]);

  return {
    errors,
    record: {
      agentName: cleanText(values.agent),
      accountName: cleanText(values.account_name),
      categoryName: cleanText(values.category_name),
      companyName: cleanText(values.company_name),
      user: {
        identityKey,
        firstName,
        email,
        dob,
        address: cleanText(values.address),
        phoneNumber: cleanText(values.phone),
        state: cleanText(values.state)?.toUpperCase(),
        zipCode: normalizeZipCode(values.zip),
        gender: cleanText(values.gender),
        userType: cleanText(values.userType),
      },
      policy: {
        policyNumber: cleanText(values.policy_number),
        policyStartDate: parseDate(values.policy_start_date),
        policyEndDate: parseDate(values.policy_end_date),
      },
    },
  };
}

module.exports = { normalizeRow };
