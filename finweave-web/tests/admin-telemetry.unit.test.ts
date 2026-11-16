import { describe, it, expect } from 'vitest';
import { parsePrometheus, deriveSignals, formatBytes, formatUptime, type TelemetrySample } from '../admin/telemetry';

const samplePrometheusText = `
# HELP finweave_up FinWeave backend process availability (1 = up)
# TYPE finweave_up gauge
finweave_up 1
# HELP finweave_db_healthy PostgreSQL readiness state (1 = healthy, 0 = unhealthy)
# TYPE finweave_db_healthy gauge
finweave_db_healthy 1
# HELP finweave_process_uptime_seconds Process uptime in seconds
# TYPE finweave_process_uptime_seconds gauge
finweave_process_uptime_seconds 3665
# HELP finweave_process_resident_memory_bytes Resident set size memory in bytes
# TYPE finweave_process_resident_memory_bytes gauge
finweave_process_resident_memory_bytes 73400320
# HELP finweave_http_requests_total Total HTTP responses grouped by profile, status_class, and latency_bucket
# TYPE finweave_http_requests_total counter
finweave_http_requests_total{profile="user",status_class="ok",latency_bucket="lt100ms"} 120
finweave_http_requests_total{profile="user",status_class="ok",latency_bucket="lt1s"} 25
finweave_http_requests_total{profile="user",status_class="denied",latency_bucket="lt100ms"} 5
finweave_http_requests_total{profile="ops",status_class="ok",latency_bucket="lt100ms"} 40
finweave_http_requests_total{profile="ops",status_class="unavailable",latency_bucket="ge1s"} 2
`;

describe('Admin Prometheus Telemetry Parser', () => {
  it('parses valid Prometheus text correctly', () => {
    const s = parsePrometheus(samplePrometheusText);
    expect(s.up).toBe(true);
    expect(s.dbHealthy).toBe(true);
    expect(s.uptimeSec).toBe(3665);
    expect(s.rssBytes).toBe(73400320);
    expect(s.requests.length).toBe(5);
  });

  it('handles empty text and malformed lines without throwing', () => {
    const s = parsePrometheus('');
    expect(s.up).toBe(false);
    expect(s.dbHealthy).toBe(false);
    expect(s.uptimeSec).toBe(0);
    expect(s.requests).toEqual([]);

    const s2 = parsePrometheus('# only comments\nunknown_metric 123');
    expect(s2.up).toBe(false);
    expect(s2.requests).toEqual([]);
  });

  it('derives Golden Signals and request rates accurately', () => {
    const current = parsePrometheus(samplePrometheusText);
    const derived = deriveSignals(null, current);
    expect(derived.totalRequests).toBe(192); // 120 + 25 + 5 + 40 + 2
    expect(derived.userRequests).toBe(150); // 120 + 25 + 5
    expect(derived.opsRequests).toBe(42); // 40 + 2
    expect(derived.statusCounts.ok).toBe(185); // 120 + 25 + 40
    expect(derived.statusCounts.denied).toBe(5);
    expect(derived.statusCounts.unavailable).toBe(2);
    expect(derived.errorRatePct).toBe(3.6); // (7 / 192) * 100 = 3.645% -> 3.6%
    expect(derived.latencyCounts.lt100ms).toBe(165); // 120 + 5 + 40
    expect(derived.latencyCounts.lt1s).toBe(25);
    expect(derived.latencyCounts.ge1s).toBe(2);
  });

  it('calculates requestsPerSec with rate diff and handles counter reset safely', () => {
    const prev: TelemetrySample = {
      at: new Date(Date.now() - 5000).toISOString(),
      up: true,
      dbHealthy: true,
      uptimeSec: 3660,
      rssBytes: 70000000,
      requests: [
        { profile: 'user', statusClass: 'ok', latencyBucket: 'lt100ms', count: 100 },
      ],
      rawText: '',
      synthetic: false,
    };

    const current: TelemetrySample = {
      at: new Date().toISOString(),
      up: true,
      dbHealthy: true,
      uptimeSec: 3665,
      rssBytes: 73400320,
      requests: [
        { profile: 'user', statusClass: 'ok', latencyBucket: 'lt100ms', count: 150 },
      ],
      rawText: '',
      synthetic: false,
    };

    const signals = deriveSignals(prev, current);
    expect(signals.requestsPerSec).toBeGreaterThan(0);

    // Counter reset (process restarted)
    const resetCurrent: TelemetrySample = {
      ...current,
      requests: [
        { profile: 'user', statusClass: 'ok', latencyBucket: 'lt100ms', count: 10 },
      ],
    };
    const resetSignals = deriveSignals(prev, resetCurrent);
    expect(resetSignals.requestsPerSec).toBe(0); // Clamped, no negative
  });

  it('formats bytes and uptime into human-readable strings', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(73400320)).toBe('70.0 MB');

    expect(formatUptime(0)).toBe('0s');
    expect(formatUptime(45)).toBe('45s');
    expect(formatUptime(3665)).toBe('1h 1m 5s');
    expect(formatUptime(90061)).toBe('1d 1h 1m 1s');
  });
});
