const request = require('supertest');
const app = require('../src/app');
const { Message, ScheduledMessage } = require('../src/models');
const { deliverDueMessages } = require('../src/services/message.service');
const { useTestDatabase } = require('./helpers/database');

const YEAR = new Date().getUTCFullYear() + 1;

function schedule(body) {
  return request(app).post('/api/messages/schedule').send(body);
}

function createScheduledMessage(offsetMs) {
  return ScheduledMessage.create({
    message: 'Renewal reminder',
    scheduledFor: new Date(Date.now() + offsetMs),
    timezone: 'UTC',
  });
}

describe('scheduled messages', () => {
  useTestDatabase();

  it('converts the local time to UTC and does not insert the message early', async () => {
    const response = await schedule({ message: 'Hello', day: `${YEAR}-06-15`, time: '10:30', timezone: 'Asia/Kolkata' });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      scheduledFor: `${YEAR}-06-15T05:00:00.000Z`,
      scheduledForLocal: `${YEAR}-06-15T10:30:00+05:30`,
      status: 'pending',
    });

    await deliverDueMessages();
    expect(await Message.countDocuments()).toBe(0);
  });

  it.each([
    ['missing message', { message: undefined }],
    ['non-string message', { message: { $ne: null } }],
    ['wrong day format', { day: '15-06-2030' }],
    ['impossible date', { day: `${YEAR}-02-30` }],
    ['wrong time', { time: '25:00' }],
    ['unknown timezone', { timezone: 'Mars/Base' }],
    ['past date', { day: '2020-01-01' }],
  ])('rejects a %s', async (_, override) => {
    const response = await schedule({ message: 'Hello', day: `${YEAR}-06-15`, time: '10:30', ...override });

    expect(response.status).toBe(400);
    expect(await ScheduledMessage.countDocuments()).toBe(0);
  });

  it('rejects a local time skipped by daylight saving', async () => {
    // The second Sunday of March, when US clocks jump from 02:00 to 03:00.
    const firstDayOfMarch = new Date(Date.UTC(YEAR, 2, 1)).getUTCDay();
    const secondSunday = String(((7 - firstDayOfMarch) % 7) + 8).padStart(2, '0');

    const response = await schedule({
      message: 'Hello',
      day: `${YEAR}-03-${secondSunday}`,
      time: '02:30',
      timezone: 'America/New_York',
    });

    expect(response.status).toBe(400);
    expect(response.body.error.message).toMatch(/daylight saving/);
  });

  it('returns 400 for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/messages/schedule')
      .set('Content-Type', 'application/json')
      .send('{"message":');

    expect(response.status).toBe(400);
  });

  it('inserts only due messages, including ones missed while the server was down', async () => {
    const overdue = await createScheduledMessage(-60 * 60 * 1000);
    await createScheduledMessage(60 * 60 * 1000);

    expect(await deliverDueMessages()).toBe(1);

    const messages = await Message.find().lean();
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ message: 'Renewal reminder', scheduledMessageId: overdue._id });
    expect((await ScheduledMessage.findById(overdue._id)).status).toBe('delivered');
  });

  it('does not insert a message twice if the server stopped before marking it delivered', async () => {
    const overdue = await createScheduledMessage(-1000);
    await deliverDueMessages();
    await ScheduledMessage.updateOne({ _id: overdue._id }, { status: 'pending' });

    await deliverDueMessages();

    expect(await Message.countDocuments()).toBe(1);
  });
});
