<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import type { FavoriteWord } from '../types'
import { favorites, removeFavorite } from '../composables/useFavorites'
import { dueCount, learnedCount, memory, memoryLevelLabel, nowTick } from '../composables/useMemory'
import { phoneticOf } from '../data/words'
import { currentWordbook, wordbookReady } from '../composables/useWordbook'
import WordSourcePicker from './WordSourcePicker.vue'

const emit = defineEmits<{ close: [] }>()

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))

const sorted = computed(() =>
  [...favorites.value].sort((a, b) => b.addedAt.localeCompare(a.addedAt)),
)

const memoryByWord = computed(() => new Map(memory.value.map((e) => [e.word, e])))
/** 音标随当前词库 / 词库加载完成更新（启动时词库后台加载，面板提前打开也不会空音标） */
const phoneticByWord = computed(() => {
  void currentWordbook.value
  void wordbookReady.value
  return new Map(favorites.value.map((f) => [f.word, phoneticOf(f.word)]))
})

function levelLabel(f: FavoriteWord): string {
  const entry = memoryByWord.value.get(f.word)
  return entry ? memoryLevelLabel(entry) : '未学习'
}

function isDue(word: string): boolean {
  const entry = memoryByWord.value.get(word)
  // 依赖 nowTick：面板保持打开时到期的词也会自动变为「待复习」高亮
  return !!entry && Date.parse(entry.dueAt) <= nowTick.value
}
</script>

<template>
  <div class="modal-mask" @click.self="emit('close')">
    <div class="modal panel fav-panel">
      <header class="fav-head">
        <div>
          <h2 class="modal-title">收藏与记忆</h2>
          <p class="fav-sub">收藏单词可在任意模式作为出题词源；学习记录按艾宾浩斯曲线安排复习。</p>
        </div>
        <button class="fav-close" title="关闭" @click="emit('close')">✕</button>
      </header>

      <div class="fav-stats">
        <span>收藏 <b class="hud-num">{{ favorites.length }}</b></span>
        <span class="stat-dot">·</span>
        <span>待复习 <b class="hud-num amber">{{ dueCount }}</b></span>
        <span class="stat-dot">·</span>
        <span>已学 <b class="hud-num">{{ learnedCount }}</b></span>
      </div>

      <WordSourcePicker />

      <div class="fav-list">
        <div v-if="sorted.length === 0" class="fav-empty">
          <div class="fav-empty-star">☆</div>
          <p>还没有收藏的单词</p>
          <p class="dim">在单词闯关 / 背单词 / 英译中 / 射击模式中，点击当前单词旁的「☆ 收藏」即可加入。</p>
        </div>

        <div v-for="f in sorted" :key="f.word" class="fav-row">
          <div class="fav-main">
            <span class="fav-word">{{ f.word }}</span>
            <span v-if="phoneticByWord.get(f.word)" class="fav-phonetic">{{ phoneticByWord.get(f.word) }}</span>
            <span class="fav-meaning">{{ f.meaning || '—' }}</span>
          </div>
          <span class="fav-level" :class="{ due: isDue(f.word) }">
            {{ levelLabel(f) }}
          </span>
          <button class="fav-del" title="取消收藏" @click="removeFavorite(f.word)">☆ 取消</button>
        </div>
      </div>

      <p class="fav-hint">
        提示：在选关 / 背单词页把词源切到「我的收藏」或「待复习」，即可只用这些词出题；待复习按 5 分钟 → 30 分钟 → 12 小时 → 1 天 → 2 天 → 4 天 → 7 天 → 15 天 → 30 天 → 60 天 递增。
      </p>

      <button class="btn-neon modal-close" @click="emit('close')">关 闭</button>
    </div>
  </div>
</template>

<style scoped>
.modal-mask {
  position: fixed;
  inset: 0;
  z-index: 800;
  background: rgba(2, 4, 10, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  overflow-y: auto;
  backdrop-filter: blur(3px);
}

.fav-panel {
  width: min(760px, 94vw);
  max-height: min(780px, 88vh);
  max-height: min(780px, 88dvh);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 26px 28px 22px;
}

.fav-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
}
.modal-title {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 18px;
  letter-spacing: 0.3em;
  color: var(--cyan);
  text-shadow: 0 0 10px rgba(0, 240, 255, 0.5);
}
.fav-sub {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--dim);
  letter-spacing: 0.06em;
}
.fav-close {
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: rgba(10, 20, 40, 0.6);
  border: 1px solid var(--line);
  color: var(--dim);
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
}
.fav-close:hover {
  color: var(--err);
  border-color: rgba(255, 56, 96, 0.5);
}

.fav-stats {
  margin: 16px 0 14px;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: var(--dim);
  letter-spacing: 0.12em;
}
.fav-stats b {
  color: var(--text);
  font-weight: 400;
  font-size: 15px;
}
.fav-stats .amber {
  color: var(--amber);
}
.stat-dot {
  opacity: 0.45;
}

.fav-list {
  margin-top: 16px;
  flex: 1;
  min-height: 60px;
  overflow-y: auto;
  border-top: 1px dashed var(--line);
  border-bottom: 1px dashed var(--line);
  padding: 6px 0;
}

.fav-row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 6px;
  border-bottom: 1px solid rgba(90, 115, 144, 0.12);
}
.fav-row:last-child {
  border-bottom: none;
}
.fav-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 14px;
}
.fav-word {
  font-family: var(--font-mono);
  font-size: 17px;
  color: var(--cyan);
  letter-spacing: 0.06em;
  flex: none;
}
.fav-phonetic {
  font-family: "Times New Roman", "Noto Sans IPA", "Segoe UI", serif;
  font-size: 12px;
  color: var(--cyan);
  opacity: 0.8;
  flex: none;
}

.fav-meaning {
  font-size: 13px;
  color: var(--amber);
  opacity: 0.85;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fav-level {
  flex: none;
  font-size: 10px;
  color: var(--dim);
  letter-spacing: 0.08em;
}
.fav-level.due {
  color: var(--amber);
}
.fav-del {
  flex: none;
  background: none;
  border: 1px solid var(--line);
  border-radius: 5px;
  color: var(--dim);
  font-family: var(--font-mono);
  font-size: 11px;
  padding: 3px 9px;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
}
.fav-del:hover {
  color: var(--amber);
  border-color: rgba(255, 184, 0, 0.5);
}

.fav-empty {
  text-align: center;
  padding: 34px 16px;
}
.fav-empty-star {
  font-size: 40px;
  color: var(--amber);
  opacity: 0.5;
}
.fav-empty p {
  margin-top: 10px;
  font-size: 14px;
  color: var(--text);
}
.fav-empty p.dim {
  font-size: 12px;
  color: var(--dim);
  letter-spacing: 0.05em;
}

.fav-hint {
  margin-top: 14px;
  font-size: 11px;
  line-height: 1.8;
  color: var(--dim);
  letter-spacing: 0.04em;
}

.modal-close {
  margin-top: 16px;
  width: 100%;
  font-size: 13px;
}

@media (max-width: 600px) {
  .modal-mask {
    padding: max(10px, env(safe-area-inset-top, 0px)) max(10px, env(safe-area-inset-right, 0px))
      max(10px, env(safe-area-inset-bottom, 0px)) max(10px, env(safe-area-inset-left, 0px));
  }
  .fav-panel {
    width: 100%;
    max-height: calc(100dvh - 20px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
    padding: 16px 14px 12px;
  }
  .fav-head {
    gap: 10px;
  }
  .fav-sub {
    font-size: 11px;
    line-height: 1.5;
  }
  .fav-stats {
    margin: 10px 0;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 11px;
  }
  .fav-list {
    margin-top: 10px;
  }
  /* 单词 / 音标 / 释义 / 记忆等级 / 取消按钮在窄屏换行，避免挤成一条 */
  .fav-row {
    flex-wrap: wrap;
    gap: 6px 10px;
    padding: 8px 2px;
  }
  .fav-main {
    flex-wrap: wrap;
    gap: 2px 10px;
  }
  .fav-meaning {
    flex-basis: 100%;
    white-space: normal;
    overflow: visible;
    text-overflow: clip;
  }
  .fav-del {
    min-height: 44px;
    padding: 6px 12px;
  }
  .fav-hint {
    margin-top: 10px;
    font-size: 10px;
    line-height: 1.6;
  }
  .modal-close {
    min-height: 44px;
    margin-top: 10px;
  }
}

@media (pointer: coarse) {
  .fav-close {
    width: 40px;
    height: 40px;
  }
  .fav-del {
    min-height: 44px;
  }
}

@media (max-height: 560px) {
  .fav-panel {
    max-height: calc(100dvh - 16px);
    padding: 12px 14px 10px;
  }
  .fav-sub,
  .fav-hint {
    display: none;
  }
  .fav-stats {
    margin: 6px 0;
  }
  .fav-list {
    margin-top: 6px;
    min-height: 40px;
  }
}
</style>
