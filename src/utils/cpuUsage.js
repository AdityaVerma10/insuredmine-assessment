// 100% means one CPU core was fully used. Node.js runs JavaScript on one main
// thread, so dividing by the core count would hide a saturated server: a fully
// busy process on an 8-core machine would show as only 12.5%.
function calculateCpuPercent(cpuUsage, elapsedMicroseconds) {
  return ((cpuUsage.user + cpuUsage.system) / elapsedMicroseconds) * 100;
}

// Returns a function that reports true once usage has stayed at or above the
// threshold for the required number of samples in a row.
function createThresholdTracker(thresholdPercent, requiredSamples) {
  let samplesAboveThreshold = 0;

  return function isSustained(cpuPercent) {
    samplesAboveThreshold = cpuPercent >= thresholdPercent ? samplesAboveThreshold + 1 : 0;
    if (samplesAboveThreshold < requiredSamples) return false;

    samplesAboveThreshold = 0;
    return true;
  };
}

module.exports = { calculateCpuPercent, createThresholdTracker };
