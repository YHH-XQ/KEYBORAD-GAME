<script setup lang="ts">
import { ref, watch } from 'vue'
import TypedWord from './TypedWord.vue'

const props = defineProps<{
  currentWord: string
  typedLen: number
  /** 当前单词的中文释义 */
  meaning?: string
  preview: string[]
  errorFlash: number
}>()

// 错误时整词抖动
const shakeClass = ref(0)
watch(
  () => props.errorFlash,
  () => shakeClass.value++,
)
</script>

<template>
  <div class="arena" :key="shakeClass">
    <div class="arena-grid">
      <!-- 装饰角标 -->
      <span class="corner c-tl"></span><span class="corner c-tr"></span>
      <span class="corner c-bl"></span><span class="corner c-br"></span>

      <div class="word-holder">
        <TypedWord :word="currentWord" :typed="typedLen" size="lg" />
        <div v-if="meaning" class="word-meaning">{{ meaning }}</div>
      </div>

      <!-- 浮动的完成提示占位（保持布局稳定） -->
      <div class="preview">
        <span class="preview-label">NEXT</span>
        <span v-for="(w, i) in preview" :key="i" class="preview-word" :style="{ opacity: 1 - i * 0.25 }">
          {{ w }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.arena {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  min-height: 0;
}

.arena-grid {
  position: relative;
  width: 100%;
  max-width: 900px;
  height: 100%;
  min-height: 260px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 40px;
  animation: shake 0.25s ease;
}

.corner {
  position: absolute;
  width: 22px;
  height: 22px;
  border: 2px solid var(--line-strong);
  opacity: 0.6;
}
.c-tl { top: 0; left: 0; border-right: none; border-bottom: none; }
.c-tr { top: 0; right: 0; border-left: none; border-bottom: none; }
.c-bl { bottom: 0; left: 0; border-right: none; border-top: none; }
.c-br { bottom: 0; right: 0; border-left: none; border-top: none; }

.word-holder {
  filter: drop-shadow(0 0 24px rgba(0, 240, 255, 0.12));
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.word-meaning {
  font-size: 15px;
  letter-spacing: 0.1em;
  color: var(--amber);
  opacity: 0.9;
  text-shadow: 0 0 12px rgba(255, 184, 0, 0.25);
  max-width: 640px;
  text-align: center;
}

.preview {
  display: flex;
  align-items: center;
  gap: 18px;
  font-size: 15px;
}
.preview-label {
  font-size: 10px;
  letter-spacing: 0.4em;
  color: var(--dim);
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 2px 8px 2px 12px;
}
.preview-word {
  color: var(--dim);
  letter-spacing: 0.08em;
}
</style>
