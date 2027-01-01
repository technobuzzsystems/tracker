import { describe, expect, it } from 'vitest';
import { coords, liveEndpoint, makeLegs, positionAt, trailGeometry, type Point } from './route-replay';

function fix(seconds: number, longitude: number, gap = ''): Point {
  const time = new Date(seconds * 1000).toISOString();
  return {
    latitude: 18, longitude, recorded_at: time, until: time, accuracy: 10,
    state: 'outside', is_outside: true, incident: 'exit', gap, gap_seconds: 0
  };
}

describe('sweeper movement history', () => {
  it('joins consecutive speed and signal gaps without painting either as confirmed outside', () => {
    const points = [
      fix(0, 73), fix(20, 73.0002), fix(44, 73.002, 'Too fast for walking'),
      fix(169, 73.003, 'GPS gap'), fix(189, 73.0032)
    ];
    const { outline, paths } = trailGeometry(points);
    expect(outline).toEqual(points.map(coords));
    expect(paths.uncertain).toEqual([outline.slice(1, 4)]);
    expect(paths.outside).toEqual([outline.slice(0, 2), outline.slice(3)]);
  });

  it('keeps the marker moving across a gap after a stop and preserves the timestamps', () => {
    const start = { ...fix(0, 73), until: fix(120, 73).until, stop_seconds: 120 };
    const end = { ...fix(240, 73.002, 'GPS gap'), gap_seconds: 120 };
    const [stop, gap] = makeLegs([start, end]);
    expect(stop.kind).toBe('stop');
    expect(gap).toMatchObject({ kind: 'gap', state: 'uncertain', start: 120000, end: 240000 });
    expect(positionAt(gap, gap.start)).toEqual(coords(start));
    expect(positionAt(gap, 180000)[1]).toBeCloseTo(73.001, 6);
    expect(positionAt(gap, gap.end)).toEqual(coords(end));
  });

  it('draws a link even when two fixes share a timestamp and there is no replay leg', () => {
    const points = [fix(0, 73), fix(0, 73.001, 'New session')];
    expect(makeLegs(points)).toHaveLength(0);
    expect(trailGeometry(points).paths.uncertain).toEqual([points.map(coords)]);
  });

  it('draws a newer live pin as an estimate without extending recorded history', () => {
    const points = [fix(0, 73)];
    const live = liveEndpoint(points[0], {
      last_lat: '18', last_lng: '73.001', last_ping_at: fix(30, 73.001).until
    });
    const { outline, paths } = trailGeometry(points, live);
    expect(outline).toEqual([[18, 73], [18, 73.001]]);
    expect(paths.uncertain).toEqual([outline]);
    expect(points).toEqual([fix(0, 73)]);
    expect(trailGeometry(points).outline).toEqual([[18, 73]]);
  });

  it('ignores stale, invalid and coincident pins', () => {
    const last = fix(60, 73);
    const pin = { last_lat: 18, last_lng: 73, last_ping_at: last.until };
    expect(liveEndpoint(last, pin)).toBeUndefined();
    expect(liveEndpoint(last, { ...pin, last_lng: 74, last_ping_at: fix(0, 74).until })).toBeUndefined();
    expect(liveEndpoint(last, { ...pin, last_lat: 91 })).toBeUndefined();
    expect(liveEndpoint(last, { ...pin, last_lng: '' })).toBeUndefined();
  });
});
