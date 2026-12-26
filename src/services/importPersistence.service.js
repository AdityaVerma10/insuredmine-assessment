const { Agent, User, Account, Category, Carrier, Policy } = require('../models');

const BATCH_SIZE = 500;

function toKey(name) {
  return name.toLowerCase();
}

function removeUndefined(object) {
  return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));
}

function* inBatches(items) {
  for (let start = 0; start < items.length; start += BATCH_SIZE) {
    yield items.slice(start, start + BATCH_SIZE);
  }
}

// Upserts documents by their unique key and returns a map of unique key -> _id.
async function upsertByKey(Model, keyField, documentsByKey) {
  const counts = { created: 0, existing: 0 };
  const idsByKey = new Map();

  for (const batch of inBatches([...documentsByKey])) {
    const result = await Model.bulkWrite(
      batch.map(([key, fields]) => ({
        updateOne: { filter: { [keyField]: key }, update: { $set: fields }, upsert: true },
      })),
      { ordered: false }
    );
    counts.created += result.upsertedCount;
    counts.existing += result.matchedCount;

    const savedDocuments = await Model.find({ [keyField]: { $in: batch.map(([key]) => key) } })
      .select(`_id ${keyField}`)
      .lean();
    savedDocuments.forEach((document) => idsByKey.set(document[keyField], document._id));
  }

  return { counts, idsByKey };
}

function saveNames(Model, nameField, names) {
  const documentsByKey = new Map(names.map((name) => [toKey(name), { [nameField]: name }]));
  return upsertByKey(Model, 'nameKey', documentsByKey);
}

// Referenced documents are saved before policies, so a policy never points to a
// missing document. If an import stops halfway, uploading the file again completes it.
async function saveRecords(records) {
  const agents = await saveNames(Agent, 'agentName', records.map((record) => record.agentName));
  const accounts = await saveNames(Account, 'accountName', records.map((record) => record.accountName));
  const categories = await saveNames(Category, 'categoryName', records.map((record) => record.categoryName));
  const carriers = await saveNames(Carrier, 'companyName', records.map((record) => record.companyName));

  // Blank cells are left out, so they never overwrite a value that is already stored.
  const usersByKey = new Map();
  for (const { user, accountName } of records) {
    const { identityKey, ...userFields } = user;
    usersByKey.set(identityKey, {
      ...usersByKey.get(identityKey),
      ...removeUndefined(userFields),
      accountId: accounts.idsByKey.get(toKey(accountName)),
    });
  }
  const users = await upsertByKey(User, 'identityKey', usersByKey);

  const policiesByNumber = new Map(
    records.map((record) => [
      record.policy.policyNumber,
      {
        policyStartDate: record.policy.policyStartDate,
        policyEndDate: record.policy.policyEndDate,
        categoryId: categories.idsByKey.get(toKey(record.categoryName)),
        carrierId: carriers.idsByKey.get(toKey(record.companyName)),
        userId: users.idsByKey.get(record.user.identityKey),
        agentId: agents.idsByKey.get(toKey(record.agentName)),
      },
    ])
  );
  const policies = await upsertByKey(Policy, 'policyNumber', policiesByNumber);

  return {
    agents: agents.counts,
    users: users.counts,
    accounts: accounts.counts,
    categories: categories.counts,
    carriers: carriers.counts,
    policies: policies.counts,
  };
}

module.exports = { saveRecords };
