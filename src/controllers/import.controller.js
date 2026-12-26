const AppError = require('../utils/AppError');
const { importUploadedFile } = require('../services/import.service');

async function importPolicies(req, res) {
  if (!req.file) {
    throw new AppError(400, 'Attach a .csv or .xlsx file in the "file" field');
  }

  const summary = await importUploadedFile(req.file.path);
  res.status(200).json({ success: true, data: summary });
}

module.exports = { importPolicies };
