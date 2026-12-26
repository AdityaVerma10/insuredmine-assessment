const { parentPort, workerData } = require('node:worker_threads');
const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const { isDatabaseUnavailable } = require('../utils/databaseErrors');
const { parseFile } = require('../services/fileParser.service');
const { normalizeRow } = require('../services/rowNormalizer.service');
const { saveRecords } = require('../services/importPersistence.service');

const MAX_REPORTED_ROW_ERRORS = 50;

async function importFile({ filePath, mongodbUri }) {
  const rows = await parseFile(filePath);

  const records = [];
  const rowErrors = [];
  for (const { rowNumber, values } of rows) {
    const { record, errors } = normalizeRow(values);
    if (record) records.push(record);
    else rowErrors.push({ rowNumber, errors });
  }

  if (records.length === 0) {
    throw new AppError(400, 'The uploaded file has no valid rows', {
      rowErrors: rowErrors.slice(0, MAX_REPORTED_ROW_ERRORS),
    });
  }

  // Connections cannot be shared between threads, so the worker opens its own.
  // The main thread has already created the indexes.
  await mongoose.connect(mongodbUri, { autoIndex: false, maxPoolSize: 5, serverSelectionTimeoutMS: 5000 });
  const collections = await saveRecords(records);

  return {
    totalRows: rows.length,
    importedRows: records.length,
    skippedRows: rowErrors.length,
    collections,
    rowErrors: rowErrors.slice(0, MAX_REPORTED_ROW_ERRORS),
  };
}

async function run() {
  try {
    const summary = await importFile(workerData);
    parentPort.postMessage({ type: 'success', summary });
  } catch (error) {
    // Error objects lose custom properties when sent between threads.
    const { statusCode, message, details } = isDatabaseUnavailable(error)
      ? new AppError(503, 'The database is not available')
      : error;
    parentPort.postMessage({ type: 'error', statusCode, message, details });
  } finally {
    await mongoose.disconnect();
  }
}

run();
