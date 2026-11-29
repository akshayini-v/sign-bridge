import { toFeatures, Point } from './handTracker';
import { SignClassifier } from './signClassifier';

/** 21 landmarks of a flat hand, shifted and scaled by the given values. */
function hand(dx: number, dy: number, scale: number, bend = 0): Point[] {
  return Array.from({ length: 21 }, (_, i) => ({
    x: 0.5 + dx + Math.cos(i * 0.3) * 0.1 * scale,
    y: 0.5 + dy + Math.sin(i * 0.3 + bend) * 0.1 * scale,
    z: 0,
  }));
}

describe('toFeatures', () => {
  it('returns 63 values', () => {
    expect(toFeatures(hand(0, 0, 1))).toHaveLength(63);
  });

  it('does not change when the hand moves across the frame', () => {
    const a = toFeatures(hand(0, 0, 1));
    const b = toFeatures(hand(0.2, -0.1, 1));
    a.forEach((v, i) => expect(b[i]).toBeCloseTo(v, 5));
  });

  it('does not change when the hand is closer to or further from the camera', () => {
    const a = toFeatures(hand(0, 0, 1));
    const b = toFeatures(hand(0, 0, 2));
    a.forEach((v, i) => expect(b[i]).toBeCloseTo(v, 5));
  });
});

describe('SignClassifier', () => {
  beforeEach(() => window.localStorage.clear());

  it('returns null when nothing has been taught', () => {
    expect(new SignClassifier().predict(toFeatures(hand(0, 0, 1)))).toBeNull();
  });

  it('recognises a taught sign from a slightly different hand', () => {
    const c = new SignClassifier();
    for (let i = 0; i < 5; i++) c.add('HELLO', toFeatures(hand(0, 0, 1, 0)));
    for (let i = 0; i < 5; i++) c.add('WATER', toFeatures(hand(0, 0, 1, Math.PI)));

    const prediction = c.predict(toFeatures(hand(0.05, 0, 1.05, 0.02)));
    expect(prediction?.label).toBe('HELLO');
    expect(prediction?.confidence).toBeGreaterThan(0.5);
  });

  it('rejects a hand pose that is not close to any taught sign', () => {
    const c = new SignClassifier();
    c.add('HELLO', toFeatures(hand(0, 0, 1, 0)));
    const far = toFeatures(hand(0, 0, 1, 0)).map((v, i) => (i % 3 === 0 ? -v * 4 : v * 0.1));
    expect(c.predict(far)).toBeNull();
  });

  it('keeps taught samples after a reload and removes a deleted sign', () => {
    const c = new SignClassifier();
    c.add('NO', toFeatures(hand(0, 0, 1)));
    c.add('YES', toFeatures(hand(0, 0, 1, 1)));
    expect(new SignClassifier().counts()).toEqual({ NO: 1, YES: 1 });
    c.remove('NO');
    expect(new SignClassifier().counts()).toEqual({ YES: 1 });
  });
});
