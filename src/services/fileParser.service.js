const fs = require('node:fs/promises');
const path = require('node:path');
const { parse } = require('csv-parse/sync');
const { readSheet } = require('read-excel-file/node');
const AppError = require('../utils/AppError');

const REQUIRED_HEADERS = [
  'agent',
  'userType',
  'policy_number',
  'company_name',
  'category_name',
  'policy_start_date',
  'policy_end_date',
  'account_name',
  'email',
  'gender',
  'firstname',
  'phone',
  'address',
  'state',
  'zip',
  'dob',
];

async function readCsv(filePath) {
  const content = await fs.readFile(filePath);
  if (content.includes(0)) {
    throw new AppError(400, 'The file is not a valid CSV file');
  }

  try {
    return parse(content, { bom: true, skip_empty_lines: true });
  } catch (error) {
    throw new AppError(400, `The CSV file could not be parsed: ${error.message}`);
  }
}

async function readXlsx(filePath) {
  try {
    return await readSheet(filePath);
  } catch (error) {
    throw new AppError(400, `The XLSX file could not be parsed: ${error.message}`);
  }
}

function isBlankRow(cells) {
  return cells.every((cell) => cell === null || String(cell).trim() === '');
}

// Returns rows as { rowNumber, values }. Row numbers count the header as row 1.
async function parseFile(filePath) {
  const isXlsx = path.extname(filePath).toLowerCase() === '.xlsx';
  const [headerCells, ...dataCells] = isXlsx ? await readXlsx(filePath) : await readCsv(filePath);

  if (!headerCells) throw new AppError(400, 'The uploaded file is empty');

  const headers = headerCells.map((header) => String(header ?? '').trim());
  const missingHeaders = REQUIRED_HEADERS.filter((header) => !headers.includes(header));
  if (missingHeaders.length > 0) {
    throw new AppError(400, 'The uploaded file is missing required columns', { missingHeaders });
  }

  const rows = dataCells
    .map((cells, index) => ({ cells, rowNumber: index + 2 }))
    .filter(({ cells }) => !isBlankRow(cells))
    .map(({ cells, rowNumber }) => ({
      rowNumber,
      values: Object.fromEntries(headers.map((header, index) => [header, cells[index]])),
    }));

  if (rows.length === 0) throw new AppError(400, 'The uploaded file has no data rows');
  return rows;
}

module.exports = { parseFile, REQUIRED_HEADERS };
