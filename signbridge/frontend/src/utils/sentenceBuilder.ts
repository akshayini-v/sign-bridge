/**
 * SentenceBuilder rules: turn recognised sign words into readable English.
 *
 * Pure functions only (no React, no store) so they are easy to test.
 *
 *   HELLO -> MY -> NAME -> AKSHAY   =>   "Hello, my name is akshay."
 *
 * (Names and words missing from the vocabulary are shown as lowercase tokens.)
 */

/** Sign labels whose display form is not simply lowercase. */
const SPECIAL_FORMS: Record<string, string> = {
  I: 'I',
};

/** Signs that are usually followed by a comma when another word comes after them. */
const COMMA_AFTER = new Set(['HELLO', 'HI', 'YES', 'NO', 'PLEASE', 'MORNING']);

const ENDS_SENTENCE = /[.!?]$/;

export function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Display form of a sign label: "HELLO" -> "hello", "I" -> "I". */
export function displayWord(sign: string): string {
  const key = sign.trim().toUpperCase();
  return SPECIAL_FORMS[key] ?? key.toLowerCase();
}

/**
 * Append a recognised sign to the sentence.
 * Capitalises after a full stop, adds a comma after greetings/answers, and
 * never creates a double space.
 */
export function appendSign(text: string, sign: string, previousSign: string | null): string {
  const word = displayWord(sign);
  const base = text.trimEnd();

  if (!base) return capitalizeFirst(word);
  if (ENDS_SENTENCE.test(base)) return `${base} ${capitalizeFirst(word)}`;

  const needsComma =
    previousSign !== null && COMMA_AFTER.has(previousSign.toUpperCase()) && !base.endsWith(',');
  return `${base}${needsComma ? ',' : ''} ${word}`;
}

/** Append spoken text as it was said, starting a new capitalised sentence after a full stop. */
export function appendPhrase(text: string, phrase: string): string {
  const cleaned = phrase.trim();
  const base = text.trimEnd();
  if (!cleaned) return text;
  if (!base) return capitalizeFirst(cleaned);
  if (ENDS_SENTENCE.test(base)) return `${base} ${capitalizeFirst(cleaned)}`;
  return `${base} ${cleaned}`;
}

/** Remove the last word (used by Undo). Keeps the first letter capitalised. */
export function removeLastWord(text: string): string {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  parts.pop();
  const joined = parts.join(' ').replace(/,+$/, '');
  return joined ? capitalizeFirst(joined) : '';
}

/** Close the sentence with a full stop when the user pauses. */
export function closeSentence(text: string): string {
  const trimmed = text.trimEnd();
  if (!trimmed || ENDS_SENTENCE.test(trimmed)) return trimmed;
  return `${trimmed.replace(/,$/, '')}.`;
}

/**
 * Stops repeated frames from adding the same word again.
 *
 * A sign is committed once when it first appears. While it stays visible
 * (even with brief dropouts shorter than `holdMs`) nothing more is committed.
 * The same sign can be committed again only after it has been released and
 * `repeatMs` has passed since the last commit of that sign.
 */
export class GestureDebouncer {
  private current: string | null = null;
  private lastSeenAt = 0;
  private lastCommit: { sign: string; at: number } | null = null;

  constructor(
    private readonly holdMs = 700,
    private readonly repeatMs = 1500,
  ) {}

  /** Feed one frame's sign (null = nothing usable). Returns the sign to commit, or null. */
  feed(sign: string | null, now: number): string | null {
    if (!sign) return null;

    const continuesHold = sign === this.current && now - this.lastSeenAt <= this.holdMs;
    this.lastSeenAt = now;
    if (continuesHold) return null;

    this.current = sign;
    if (this.lastCommit && this.lastCommit.sign === sign && now - this.lastCommit.at < this.repeatMs) {
      return null;
    }

    this.lastCommit = { sign, at: now };
    return sign;
  }

  reset(): void {
    this.current = null;
    this.lastSeenAt = 0;
    this.lastCommit = null;
  }
}
