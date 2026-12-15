<script setup lang="ts">
defineProps<{ error?: string }>()
const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="boot">
    <div class="boot-tag">NEON TYPING ARCADE</div>
    <template v-if="error">
      <div class="boot-line boot-err"><span class="boot-prompt">!</span> {{ error }}</div>
      <button class="btn-neon boot-retry" type="button" @click="emit('retry')">重 试</button>
    </template>
    <template v-else>
      <div class="boot-line">
        <span class="boot-prompt">C:\&gt;</span> SYSTEM BOOT
        <span class="boot-dots"><i>.</i><i>.</i><i>.</i></span>
      </div>
      <div class="boot-sub">连接玩家档案与词库数据</div>
    </template>
  </div>
</template>

<style scoped>
.boot {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  padding: 20px;
  text-align: center;
}

.boot-tag {
  font-family: var(--font-display);
  font-weight: 900;
  letter-spacing: 0.5em;
  font-size: 14px;
  color: var(--cyan);
  text-shadow: 0 0 14px rgba(0, 240, 255, 0.7);
}

.boot-line {
  font-size: 15px;
  color: var(--text);
  letter-spacing: 0.2em;
}

.boot-prompt {
  color: var(--ok);
}

.boot-err {
  max-width: min(460px, 90vw);
  font-size: 13px;
  line-height: 1.7;
  letter-spacing: 0.08em;
}
.boot-err .boot-prompt {
  color: var(--err);
}

.boot-dots i {
  font-style: normal;
  color: var(--cyan);
  animation: blink-caret 1.2s steps(1) infinite;
}
.boot-dots i:nth-child(2) {
  animation-delay: 0.2s;
}
.boot-dots i:nth-child(3) {
  animation-delay: 0.4s;
}

.boot-sub {
  font-size: 11px;
  letter-spacing: 0.4em;
  color: var(--dim);
}

.boot-retry {
  margin-top: 4px;
  min-height: 44px;
}
</style>
