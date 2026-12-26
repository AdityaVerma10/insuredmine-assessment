const fs = require('node:fs/promises');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const IMPORT_WORKER_PATH = path.resolve(__dirname, '../workers/import.worker.js');

let isImportRunning = false;

function runImportWorker(filePath) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(IMPORT_WORKER_PATH, {
      workerData: { filePath, mongodbUri: env.mongodbUri },
    });

    let outcome;
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      worker.terminate();
    }, env.importTimeoutMs);

    worker.on('message', (message) => {
      outcome = message;
    });

    worker.on('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });

    // Settling on exit guarantees the worker has closed its database connection
    // and released the uploaded file.
    worker.on('exit', (exitCode) => {
      clearTimeout(timeout);
      if (outcome?.type === 'success') return resolve(outcome.summary);
      if (timedOut) {
        return reject(new AppError(504, 'The import took too long and was stopped. Upload the file again to finish it.'));
      }
      if (outcome?.statusCode) {
        return reject(new AppError(outcome.statusCode, outcome.message, outcome.details));
      }
      return reject(new Error(outcome?.message ?? `Import worker stopped with exit code ${exitCode}`));
    });
  });
}

async function importUploadedFile(filePath) {
  try {
    if (isImportRunning) {
      throw new AppError(409, 'Another import is already running. Try again when it finishes.');
    }

    isImportRunning = true;
    try {
      return await runImportWorker(filePath);
    } finally {
      isImportRunning = false;
    }
  } finally {
    await fs.rm(filePath, { force: true });
  }
}

module.exports = { importUploadedFile };
