const documentDb = require('../data/documentDb');

let memoryAdmin = null;

async function findInitialAdmin() {
  return documentDb.getDatabase() ? documentDb.findInitialAdmin() : memoryAdmin;
}

async function createInitialAdmin(admin) {
  if (documentDb.getDatabase()) return documentDb.createInitialAdmin(admin);
  if (!memoryAdmin) memoryAdmin = { _id: 'admin', ...admin };
  return memoryAdmin;
}

async function saveInitialAdmin(admin) {
  if (documentDb.getDatabase()) return documentDb.upsertInitialAdmin(admin);
  memoryAdmin = { _id: 'admin', ...admin };
  return memoryAdmin;
}

async function findByEmail(email) {
  if (documentDb.getDatabase()) return documentDb.findAdminByEmail(email);
  return memoryAdmin?.email === email ? memoryAdmin : null;
}

module.exports = { createInitialAdmin, findByEmail, findInitialAdmin, saveInitialAdmin };
