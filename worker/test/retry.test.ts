import { describe, expect, it } from 'vitest';
import { MAX_ATTEMPTS, advanceRetry, queueRetry } from '../../frontend/src/api/retry';

const task = (over: object = {}): any => ({
  index: 0, item_id: 'a', direction: 'recognition', mode: 'mcq_pt_pl', is_new: false, pt: 'a casa', pl: 'dom', ...over,
});

describe('runda „Utrwalenie”', () => {
  it('bierze pomyłki i nowe słowa, ale nie te znane wcześniej', () => {
    expect(queueRetry([], task(), {}, true)).toEqual([]);
    expect(queueRetry([], task(), {}, false)).toHaveLength(1);
    expect(queueRetry([], task({ mode: 'flashcard', is_new: true }), { rating: 3 }, true)).toHaveLength(1);
    expect(queueRetry([], task({ mode: 'flashcard', is_new: true }), { rating: 4 }, true)).toEqual([]);
  });
  it('zamienia wybór na przypominanie', () => {
    expect(queueRetry([], task(), {}, false)[0].task).toMatchObject({ mode: 'flashcard', front: 'a casa', back: 'dom', retry: true });
    const produced = queueRetry([], task({ mode: 'mcq_pl_pt', direction: 'production' }), {}, false)[0].task;
    expect(produced).toMatchObject({ mode: 'typing', question: 'dom', expected: 'a casa' });
  });
  it('z par bierze tylko chybione i nie powtarza tej samej karty', () => {
    const pairs = [{ item_id: 'a', pt: 'a casa', pl: 'dom' }, { item_id: 'b', pt: 'o pão', pl: 'chleb' }];
    const queue = queueRetry([], task({ mode: 'matching', pairs }), { pairs: [{ item_id: 'a', is_correct: true }, { item_id: 'b', is_correct: false }] }, false);
    expect(queue.map((e) => e.task.item_id)).toEqual(['b']);
    expect(queueRetry(queue, task({ index: 3, item_id: 'b' }), {}, false)).toHaveLength(1);
  });
  it('trafione wypada, chybione wraca z nowym numerem, a po kilku próbach odpuszcza', () => {
    let queue = queueRetry([], task(), {}, false);
    expect(advanceRetry(queue, true)).toEqual([]);
    const before = queue[0].task.index;
    queue = advanceRetry(queue, false);
    expect(queue[0].task.index).not.toBe(before);
    for (let i = 1; i < MAX_ATTEMPTS; i++) queue = advanceRetry(queue, false);
    expect(queue).toEqual([]);
  });
});
