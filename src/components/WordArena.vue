<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import TypedWord from './TypedWord.vue'
import { phoneticOf } from '../data/words'

const props = defineProps<{
  currentWord: string
  typedLen: number
  /** 当前单词的中文释义 */
  meaning?: string
  errorFlash: number
  /** 当前单词是否已收藏 */
  favorited?: boolean
}>()

const emit = defineEmits<{ toggleFavorite: [] }>()

// 错误时整词抖动
const shakeClass = ref(0)
watch(
  () => props.errorFlash,
  () => shakeClass.value++,
)

// ECDICT 音标（无对应音标时不显示）
const phonetic = computed(() => phoneticOf(props.currentWord))
</script>

<template>
  <div class="arena" :key="shakeClass">
    <div class="arena-grid">
      <!-- 装饰角标 -->
      <span class="corner c-tl"></span><span class="corner c-tr"></span>
      <span class="corner c-bl"></span><span class="corner c-br"></span>

      <div class="word-holder">
        <TypedWord :word="currentWord" :typed="typedLen" size="lg" />
        <div v-if="phonetic" class="word-phonetic">{{ phonetic }}</div>
        <div v-if="meaning" class="word-meaning">{{ meaning }}</div>
        <button
          class="fav-btn"
          :class="{ on: favorited }"
          type="button"
          :title="favorited ? '取消收藏' : '收藏这个单词，可用于收藏词源'"
          @mousedown.prevent
          @click="emit('toggleFavorite')"
        >
          {{ favorited ? '★ 已收藏' : '☆ 收藏' }}
        </button>
      </div>

    </div>
  </div>
</template>

<style scoped>
.arena {
  flex: 1;
  display: flex;
  align-items: center;
  /* 内容高于舞台时从顶部开始，滚动可达（避免居中溢出裁掉顶部） */
  align-items: safe center;
  justify-content: center;
  padding: 20px;
  min-height: 0;
  overflow-y: auto;
}

.arena-grid {
  position: relative;
  width: 100%;
  max-width: 900px;
  height: auto;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 40px;
  padding: 12px 0;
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

.fav-btn {
  margin-top: 4px;
  background: none;
  border: 1px solid var(--line);
  border-radius: 5px;
  color: var(--dim);
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  padding: 3px 12px;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s, box-shadow 0.15s;
}
.fav-btn:hover {
  color: var(--amber);
  border-color: rgba(255, 184, 0, 0.5);
}
.fav-btn.on {
  color: var(--amber);
  border-color: rgba(255, 184, 0, 0.55);
  box-shadow: 0 0 14px rgba(255, 184, 0, 0.18);
}

.word-phonetic {
  font-family: "Times New Roman", "Noto Sans IPA", "Segoe UI", serif;
  font-size: 18px;
  letter-spacing: 0.04em;
  color: var(--cyan);
  opacity: 0.85;
  text-shadow: 0 0 10px rgba(0, 240, 255, 0.25);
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

@media (max-width: 600px) {
  .arena {
    padding: 10px;
  }
  .arena-grid {
    gap: 18px;
    padding: 6px 0;
  }
  .word-holder {
    max-width: 100%;
  }
  .word-meaning {
    font-size: 13px;
  }
}

@media (pointer: coarse) {
  .fav-btn {
    min-height: 44px;
    padding: 6px 16px;
  }
}

@media (max-height: 560px) {
  .arena {
    padding: 6px 10px;
  }
  .arena-grid {
    gap: 8px;
    padding: 4px 0;
  }
  .word-holder {
    gap: 6px;
  }
  .fav-btn {
    padding: 2px 10px;
  }
}
</style>
