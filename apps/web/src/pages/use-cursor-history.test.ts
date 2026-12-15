import { expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { useCursorHistory } from './use-cursor-history';
import { pendingRecovery } from './domain-page-helpers';

it('keeps the first page and discards the old forward path after stepping back', () => {
  const history = useCursorHistory();
  history.previous();
  expect(history.hasPrevious.value).toBe(false);
  history.advance('second');
  history.advance('third');
  history.previous();
  expect(history.cursor.value).toBe('second');
  history.advance('changed');
  expect(history.cursors.value).toEqual([undefined, 'second', 'changed']);
  history.reset();
  expect(history.cursor.value).toBeUndefined();
  expect(history.hasPrevious.value).toBe(false);
  expect(history.cursors.value).toEqual([undefined]);
});

it('only resumes the current pending mutation when the form is idle', () => {
  const result = ref<string>();
  const saving = ref(false);
  const complete = vi.fn<(value: string) => Promise<void>>().mockResolvedValue(undefined);
  const recover = pendingRecovery(result, saving, complete);
  recover();
  result.value = 'old';
  saving.value = true;
  recover();
  expect(complete).not.toHaveBeenCalled();
  result.value = 'current';
  saving.value = false;
  recover();
  expect(complete).toHaveBeenCalledExactlyOnceWith('current');
});
