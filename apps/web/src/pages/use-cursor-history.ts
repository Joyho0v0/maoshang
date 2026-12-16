import { computed, shallowRef } from 'vue';

export function useCursorHistory() {
  const cursors = shallowRef<readonly (string | undefined)[]>([undefined]);
  const cursor = computed(() => cursors.value.at(-1));
  const hasPrevious = computed(() => cursors.value.length > 1);

  function advance(next: string) {
    cursors.value = [...cursors.value, next];
  }

  function previous() {
    if (hasPrevious.value) cursors.value = cursors.value.slice(0, -1);
  }

  function reset() {
    cursors.value = [undefined];
  }

  return { cursors, cursor, hasPrevious, advance, previous, reset };
}
