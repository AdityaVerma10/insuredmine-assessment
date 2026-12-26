const cron = require('node-cron');
const { DateTime, IANAZone } = require('luxon');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { Message, ScheduledMessage } = require('../models');

const MAX_MESSAGE_LENGTH = 5000;
const DELIVERY_BATCH_SIZE = 500;
const EVERY_SECOND = '* * * * * *';

let deliveryTask;

function parseScheduledTime(day, time, timezone) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    throw new AppError(400, 'day must be in YYYY-MM-DD format');
  }
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)) {
    throw new AppError(400, 'time must be in 24-hour HH:mm or HH:mm:ss format');
  }
  if (typeof timezone !== 'string' || !IANAZone.isValidZone(timezone)) {
    throw new AppError(400, 'timezone must be a valid IANA timezone, for example Asia/Kolkata');
  }

  const scheduledTime = DateTime.fromISO(`${day}T${time}`, { zone: timezone });
  if (!scheduledTime.isValid) {
    throw new AppError(400, 'day is not a valid calendar date');
  }

  // When clocks go forward, some local times are skipped. Luxon silently moves
  // them by an hour, so an unexpected change means the time does not exist.
  if (scheduledTime.toFormat('HH:mm') !== time.slice(0, 5)) {
    throw new AppError(400, `${day} ${time} does not exist in ${timezone} because of a daylight saving change`);
  }
  return scheduledTime;
}

async function scheduleMessage({ message, day, time, timezone = env.defaultTimezone }) {
  if (typeof message !== 'string' || message.trim() === '') {
    throw new AppError(400, 'message is required and must be a non-empty string');
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    throw new AppError(400, `message must not be longer than ${MAX_MESSAGE_LENGTH} characters`);
  }

  const scheduledTime = parseScheduledTime(day, time, timezone);
  if (scheduledTime <= DateTime.now()) {
    throw new AppError(400, 'The scheduled day and time must be in the future');
  }

  const scheduledMessage = await ScheduledMessage.create({
    message: message.trim(),
    scheduledFor: scheduledTime.toJSDate(),
    timezone,
  });

  return {
    id: scheduledMessage._id,
    message: scheduledMessage.message,
    scheduledFor: scheduledMessage.scheduledFor,
    scheduledForLocal: scheduledTime.toISO({ suppressMilliseconds: true }),
    timezone,
    status: scheduledMessage.status,
  };
}

// If the process stops between the two writes, the message is still pending and is
// processed again. The upsert then finds the existing copy, so nothing is duplicated.
async function deliverDueMessages() {
  const dueMessages = await ScheduledMessage.find({
    status: 'pending',
    scheduledFor: { $lte: new Date() },
  })
    .sort({ scheduledFor: 1 })
    .limit(DELIVERY_BATCH_SIZE)
    .lean();

  if (dueMessages.length === 0) return 0;

  await Message.bulkWrite(
    dueMessages.map(({ _id, message, scheduledFor }) => ({
      updateOne: {
        filter: { scheduledMessageId: _id },
        update: { $setOnInsert: { message, scheduledFor } },
        upsert: true,
      },
    }))
  );
  await ScheduledMessage.updateMany(
    { _id: { $in: dueMessages.map(({ _id }) => _id) } },
    { $set: { status: 'delivered', deliveredAt: new Date() } }
  );
  return dueMessages.length;
}

function startMessageScheduler() {
  deliveryTask = cron.schedule(
    EVERY_SECOND,
    async () => {
      try {
        const deliveredCount = await deliverDueMessages();
        if (deliveredCount > 0) console.log(`Inserted ${deliveredCount} scheduled message(s)`);
      } catch (error) {
        console.error('Could not insert scheduled messages, retrying shortly:', error.message);
      }
    },
    { noOverlap: true }
  );
}

async function stopMessageScheduler() {
  await deliveryTask?.stop();
}

module.exports = { scheduleMessage, deliverDueMessages, startMessageScheduler, stopMessageScheduler };
