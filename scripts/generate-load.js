// Sends requests to the health endpoint as fast as possible to raise the server's
// CPU usage, so the automatic restart can be demonstrated. Usage: npm run demo:cpu
const http = require('node:http');
const { Worker, isMainThread, workerData } = require('node:worker_threads');

const PORT = process.env.PORT || 3000;
const DURATION_SECONDS = Number(process.argv[2]) || 60;
const THREADS = 2;
const REQUESTS_IN_PARALLEL = 50;

if (isMainThread) {
  console.log(`Sending load to port ${PORT} for ${DURATION_SECONDS} seconds. Watch: npm run pm2:logs`);
  const endTime = Date.now() + DURATION_SECONDS * 1000;
  for (let i = 0; i < THREADS; i += 1) new Worker(__filename, { workerData: { endTime } });
} else {
  const agent = new http.Agent({ keepAlive: true, maxSockets: REQUESTS_IN_PARALLEL });

  const sendRequest = () => {
    if (Date.now() >= workerData.endTime) return agent.destroy();

    const request = http.get({ port: PORT, path: '/api/health', agent }, (response) => {
      response.resume();
      response.on('end', sendRequest);
    });
    // The server is briefly unavailable while it restarts.
    return request.on('error', () => setTimeout(sendRequest, 500));
  };

  for (let i = 0; i < REQUESTS_IN_PARALLEL; i += 1) sendRequest();
}
