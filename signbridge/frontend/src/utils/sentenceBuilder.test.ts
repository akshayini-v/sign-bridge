import { GestureDebouncer, appendSign, closeSentence, displayWord, removeLastWord } from './sentenceBuilder';

/** Build a sentence from a list of sign labels, the way the store does. */
function build(signs: string[]): string {
  let text = '';
  let previous: string | null = null;
  for (const sign of signs) {
    text = appendSign(text, sign, previous);
    previous = sign;
  }
  return text;
}

describe('appendSign', () => {
  it('capitalises the first word and adds a comma after a greeting', () => {
    expect(build(['HELLO', 'MY', 'NAME'])).toBe('Hello, my name');
  });

  it('keeps the pronoun I capitalised', () => {
    expect(build(['I', 'LOVE', 'WATER'])).toBe('I love water');
  });

  it('starts a new capitalised sentence after a full stop', () => {
    expect(appendSign('I need water.', 'HELP', 'WATER')).toBe('I need water. Help');
  });

  it('never produces double spaces', () => {
    expect(appendSign('Hello   ', 'MY', 'HELLO')).toBe('Hello, my');
  });
});

describe('displayWord', () => {
  it('lowercases sign labels and keeps I', () => {
    expect(displayWord('WATER')).toBe('water');
    expect(displayWord('I')).toBe('I');
  });
});

describe('removeLastWord', () => {
  it('removes the last word and keeps the sentence tidy', () => {
    expect(removeLastWord('Hello, my name')).toBe('Hello, my');
    expect(removeLastWord('Hello, my')).toBe('Hello');
  });

  it('returns an empty string when the last word is removed', () => {
    expect(removeLastWord('Hello')).toBe('');
  });

  it('re-capitalises when the first word is removed', () => {
    expect(removeLastWord('water please')).toBe('Water');
  });
});

describe('closeSentence', () => {
  it('adds a full stop once, and leaves finished sentences alone', () => {
    expect(closeSentence('Hello, my name is Akshay')).toBe('Hello, my name is Akshay.');
    expect(closeSentence('Hello!')).toBe('Hello!');
    expect(closeSentence('')).toBe('');
  });
});

describe('GestureDebouncer', () => {
  it('commits a sign once while it stays visible across many frames', () => {
    const d = new GestureDebouncer(700, 1500);
    const committed = [0, 100, 200, 300, 400, 500, 600].map((t) => d.feed('HELLO', t));
    expect(committed.filter(Boolean)).toEqual(['HELLO']);
  });

  it('tolerates a short dropout without committing again', () => {
    const d = new GestureDebouncer(700, 1500);
    expect(d.feed('WATER', 0)).toBe('WATER');
    expect(d.feed(null, 200)).toBeNull();
    expect(d.feed('WATER', 400)).toBeNull();
  });

  it('commits a different sign straight away', () => {
    const d = new GestureDebouncer();
    expect(d.feed('HELLO', 0)).toBe('HELLO');
    expect(d.feed('MY', 100)).toBe('MY');
  });

  it('blocks the same sign re-appearing too soon after a commit', () => {
    const d = new GestureDebouncer(700, 1500);
    expect(d.feed('NO', 0)).toBe('NO');
    expect(d.feed(null, 900)).toBeNull();
    expect(d.feed('NO', 1000)).toBeNull(); // within repeatMs of the last commit
  });

  it('allows an intentional repeat after the cooldown', () => {
    const d = new GestureDebouncer(700, 1500);
    expect(d.feed('NO', 0)).toBe('NO');
    expect(d.feed(null, 900)).toBeNull();
    expect(d.feed('NO', 2000)).toBe('NO');
  });
});
