const express = require('express');
const routes = require('./routes');
const { handleNotFound, handleError } = require('./middlewares/errorHandler');

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

// Express 5 forwards rejected promises from async handlers to the error handler.
app.use('/api', routes);
app.use(handleNotFound);
app.use(handleError);

module.exports = app;
