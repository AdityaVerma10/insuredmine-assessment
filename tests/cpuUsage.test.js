const { calculateCpuPercent, createThresholdTracker } = require('../src/utils/cpuUsage');

describe('CPU usage', () => {
  it('calculates usage as a percentage of one core', () => {
    expect(calculateCpuPercent({ user: 600000, system: 100000 }, 1000000)).toBeCloseTo(70);
    expect(calculateCpuPercent({ user: 1500000, system: 0 }, 1000000)).toBeCloseTo(150);
  });

  it('triggers at exactly the threshold after enough samples in a row', () => {
    const isSustained = createThresholdTracker(70, 3);

    expect([70, 85, 70].map(isSustained)).toEqual([false, false, true]);
  });

  it('ignores short spikes', () => {
    const isSustained = createThresholdTracker(70, 3);

    expect([95, 95, 69.9, 95, 95].map(isSustained)).toEqual([false, false, false, false, false]);
  });
});
