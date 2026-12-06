export function summarizeLatency(samples, elapsedMs) {
  const times = samples.map(({ ms }) => ms).sort((first, second) => first - second);
  const pct = (value) => times.length ? Number(times[Math.ceil(value * times.length) - 1].toFixed(2)) : null;
  const statuses = Object.create(null);
  for (const { status } of samples) statuses[status] = (statuses[status] || 0) + 1;
  const errors = samples.reduce((total, sample) => total + Number(!sample.expected), 0);
  return {
    requests: samples.length, statuses, errors, errorRate: samples.length ? Number((errors / samples.length).toFixed(4)) : 0,
    requestsPerSecond: elapsedMs > 0 ? Number((samples.length * 1000 / elapsedMs).toFixed(2)) : 0,
    p50: pct(0.5), p95: pct(0.95), p99: pct(0.99),
  };
}
