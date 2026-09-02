<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    word: string
    /** 已正确输入的字符数 */
    typed: number
    size?: 'lg' | 'sm'
  }>(),
  { size: 'lg' },
)

const letters = computed(() => props.word.split(''))
</script>

<template>
  <span class="typed-word" :class="size">
    <span
      v-for="(ch, i) in letters"
      :key="i"
      class="letter"
      :class="{
        done: i < typed,
        next: i === typed,
      }"
      >{{ ch }}</span
    >
  </span>
</template>

<style scoped>
.typed-word {
  font-family: var(--font-mono);
  letter-spacing: 0.08em;
  white-space: nowrap;
}

.letter {
  display: inline-block;
  transition: color 0.08s, text-shadow 0.08s;
}

.letter.done {
  color: var(--ok);
  text-shadow: 0 0 8px rgba(61, 255, 139, 0.7);
  animation: letter-pop 0.16s ease;
}

.letter.next {
  color: var(--cyan);
  text-shadow: 0 0 10px rgba(0, 240, 255, 0.85);
  animation: blink-caret 1s steps(1) infinite;
  border-bottom: 2px solid var(--cyan);
}

.lg {
  font-size: clamp(40px, 7vw, 72px);
}
.sm {
  font-size: 15px;
}

@keyframes letter-pop {
  0% { transform: translateY(4px) scale(0.9); }
  100% { transform: translateY(0) scale(1); }
}
</style>
