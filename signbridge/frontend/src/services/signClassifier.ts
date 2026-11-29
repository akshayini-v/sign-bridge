/**
 * Recognises the signs the user has taught, using nearest neighbours on hand-landmark features.
 * Samples are stored in this browser (localStorage), so teaching survives a page reload.
 */

const STORAGE_KEY = 'signbridge.signSamples.v1';
const NEIGHBOURS = 5;
/** Root-mean-square distance above which a hand pose is treated as "not a taught sign". Tune with real hands. */
const MAX_RMS_DISTANCE = 0.3;

interface Sample {
  label: string;
  vector: number[];
}

export interface Prediction {
  label: string;
  confidence: number; // share of the nearest neighbours that agree, 0-1
}

function rmsDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum / a.length);
}

export class SignClassifier {
  private samples: Sample[] = this.load();

  add(label: string, vector: number[]): void {
    this.samples.push({ label, vector });
    this.save();
  }

  remove(label: string): void {
    this.samples = this.samples.filter((s) => s.label !== label);
    this.save();
  }

  counts(): Record<string, number> {
    const result: Record<string, number> = {};
    for (const s of this.samples) result[s.label] = (result[s.label] ?? 0) + 1;
    return result;
  }

  predict(vector: number[]): Prediction | null {
    if (this.samples.length === 0) return null;

    const nearest = this.samples
      .map((s) => ({ label: s.label, distance: rmsDistance(s.vector, vector) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, NEIGHBOURS);

    if (nearest[0].distance > MAX_RMS_DISTANCE) return null;

    const votes = new Map<string, number>();
    for (const n of nearest) votes.set(n.label, (votes.get(n.label) ?? 0) + 1);
    let best = nearest[0].label;
    for (const [label, count] of votes) {
      if (count > (votes.get(best) ?? 0)) best = label;
    }
    return { label: best, confidence: (votes.get(best) ?? 0) / nearest.length };
  }

  private load(): Sample[] {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Sample[]) : [];
    } catch {
      return [];
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.samples));
    } catch {
      // Storage full or disabled: samples still work for this session.
    }
  }
}

export const signClassifier = new SignClassifier();
