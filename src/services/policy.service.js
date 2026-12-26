const { Carrier, Category, Policy, User } = require('../models');
const { buildPaginationMeta } = require('../utils/pagination');

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function searchPoliciesByUsername(username, pagination) {
  const users = await User.find({ firstName: new RegExp(escapeRegex(username), 'i') })
    .select('_id')
    .lean();
  const filter = { userId: { $in: users.map((user) => user._id) } };

  const [policies, total] = await Promise.all([
    Policy.find(filter)
      .sort({ policyStartDate: -1, _id: 1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .populate({ path: 'userId', select: '-createdAt -updatedAt -__v', populate: { path: 'accountId', select: 'accountName' } })
      .populate('categoryId', 'categoryName')
      .populate('carrierId', 'companyName')
      .populate('agentId', 'agentName')
      .lean(),
    Policy.countDocuments(filter),
  ]);

  const data = policies.map((policy) => {
    const { accountId: account, ...user } = policy.userId;
    return {
      _id: policy._id,
      policyNumber: policy.policyNumber,
      policyStartDate: policy.policyStartDate,
      policyEndDate: policy.policyEndDate,
      category: policy.categoryId,
      carrier: policy.carrierId,
      agent: policy.agentId,
      account,
      user,
    };
  });

  return { data, pagination: buildPaginationMeta(pagination, total) };
}

function joinOne(Model, localField, as, projection) {
  return [
    {
      $lookup: {
        from: Model.collection.name,
        localField,
        foreignField: '_id',
        pipeline: [{ $project: projection }],
        as,
      },
    },
    { $unwind: `$${as}` },
  ];
}

async function aggregatePoliciesByUser(pagination) {
  const [data, [count]] = await Promise.all([
    Policy.aggregate([
      { $group: { _id: '$userId', policyCount: { $sum: 1 } } },
      { $sort: { policyCount: -1, _id: 1 } },
      // Paginate before the lookups, so only the users on this page are joined.
      { $skip: pagination.skip },
      { $limit: pagination.limit },
      ...joinOne(User, '_id', 'user', { firstName: 1, email: 1, phoneNumber: 1, state: 1 }),
      {
        $lookup: {
          from: Policy.collection.name,
          localField: '_id',
          foreignField: 'userId',
          pipeline: [
            { $sort: { policyStartDate: -1, _id: 1 } },
            ...joinOne(Category, 'categoryId', 'category', { categoryName: 1 }),
            ...joinOne(Carrier, 'carrierId', 'carrier', { companyName: 1 }),
            {
              $project: {
                policyNumber: 1,
                policyStartDate: 1,
                policyEndDate: 1,
                categoryName: '$category.categoryName',
                companyName: '$carrier.companyName',
              },
            },
          ],
          as: 'policies',
        },
      },
      { $project: { _id: 0, user: 1, policyCount: 1, policies: 1 } },
    ]),
    Policy.aggregate([{ $group: { _id: '$userId' } }, { $count: 'total' }]),
  ]);

  return { data, pagination: buildPaginationMeta(pagination, count?.total ?? 0) };
}

module.exports = { searchPoliciesByUsername, aggregatePoliciesByUser };
