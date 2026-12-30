import { describe, expect, it } from 'vitest';
import { readPose } from './face-pose';

function face(yaw = 0, left = 0, right = 0) {
  const pts = Array.from({length: 478}, () => ({x: .5, y: .5}));
  pts[33].x = .35;
  pts[263].x = .65;
  pts[1].x += .3 * yaw;
  return {
    faceLandmarks: [pts],
    faceBlendshapes: [{categories: [
      { categoryName: 'eyeBlinkLeft', score: left },
      { categoryName: 'eyeBlinkRight', score: right }
    ]}]
  };
}

describe('guided face capture', () => {
  it('never completes a blink by waiting or winking', () => {
    for (let i = 0; i < 60; i++) expect(readPose(face(), 'blink').ready).toBe(false);
    expect(readPose(face(0, .8, .05), 'blink').ready).toBe(false);
    expect(readPose(face(0, .8, .8), 'blink').ready).toBe(true);
    expect(readPose(face(0, .8, .8), 'front').ready).toBe(false);
    expect(readPose(face(), 'front').ready).toBe(true);
  });
  it('requires the requested head direction', () => {
    expect(readPose(face(.3), 'left').ready).toBe(false);
    expect(readPose(face(.3), 'right').ready).toBe(true);
    expect(readPose(face(-.3), 'left').ready).toBe(true);
    expect(readPose(face(), 'left').ready).toBe(false);
  });
  it('rejects missing, cropped and multiple faces', () => {
    expect(readPose({}, 'front').ready).toBe(false);
    const sample = face();
    sample.faceLandmarks[0][10].y = 0;
    expect(readPose(sample, 'front').ready).toBe(false);
    sample.faceLandmarks.push(face().faceLandmarks[0]);
    expect(readPose(sample, 'front')).toEqual({ prompt: 'one', ready: false });
  });
});
