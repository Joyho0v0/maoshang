<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';

import { formErrorId } from './form-error';

interface FormError {
  readonly field: string;
  readonly message: string;
}

interface Props {
  errors: readonly FormError[];
  heading?: string;
  focusToken?: number;
}

const props = withDefaults(defineProps<Props>(), { heading: '请检查以下内容', focusToken: 0 });
type HtmlElement = InstanceType<typeof globalThis.HTMLElement>;
const summary = ref<HtmlElement>();

watch([() => props.errors.length, () => props.focusToken], ([length, focusToken], [previousLength, previousFocusToken]) => {
  if (length > 0 && (previousLength === 0 || focusToken !== previousFocusToken)) {
    void nextTick(() => summary.value?.focus());
  }
});

</script>

<template>
  <section
    v-if="errors.length > 0"
    ref="summary"
    class="form-error-summary"
    role="alert"
    aria-live="assertive"
    tabindex="-1"
  >
    <h2>{{ heading }}</h2>
    <ul>
      <li
        v-for="error in errors"
        :key="error.field"
      >
        <a
          :id="formErrorId(error.field)"
          :href="`#${error.field}`"
        >
          {{ error.message }}
        </a>
      </li>
    </ul>
  </section>
</template>
