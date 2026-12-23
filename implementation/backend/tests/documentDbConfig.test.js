const assert = require('node:assert/strict');
const { test } = require('node:test');
const documentDb = require('../data/documentDb');

test('identifies the missing Azure connection setting without exposing its value', async () => {
  const previousValue = process.env.AZURE_DOCUMENT_DB;
  delete process.env.AZURE_DOCUMENT_DB;

  try {
    await assert.rejects(
      documentDb.connectAndInitializeGps(),
      (error) => error.configKey === 'AZURE_DOCUMENT_DB',
    );
  } finally {
    if (previousValue === undefined) delete process.env.AZURE_DOCUMENT_DB;
    else process.env.AZURE_DOCUMENT_DB = previousValue;
  }
});
