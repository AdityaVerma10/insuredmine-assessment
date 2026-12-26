const messageService = require('../services/message.service');

async function scheduleMessage(req, res) {
  const scheduledMessage = await messageService.scheduleMessage(req.body ?? {});
  res.status(201).json({ success: true, data: scheduledMessage });
}

module.exports = { scheduleMessage };
