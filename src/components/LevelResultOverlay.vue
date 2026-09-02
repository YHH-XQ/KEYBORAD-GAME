<script setup lang="ts">
defineProps<{
  level: number
  base: number
  timeBonus: number
  total: number
}>()
</script>

<template>
  <div class="overlay">
    <div class="panel lr">
      <div class="lr-title">LEVEL {{ level }} CLEAR</div>
      <div class="lr-sub">第 {{ level }} 关通过</div>

      <div class="lr-rows">
        <div class="lr-row">
          <span>本关得分</span>
          <span class="hud-num lr-val">{{ base.toLocaleString() }}</span>
        </div>
        <div class="lr-row lr-bonus">
          <span>时间奖励</span>
          <span class="hud-num lr-val">+{{ timeBonus.toLocaleString() }}</span>
        </div>
        <div class="lr-row lr-total">
          <span>总分</span>
          <span class="hud-num lr-val">{{ total.toLocaleString() }}</span>
        </div>
      </div>

      <div class="btn-neon lr-next">按 ENTER 继续 ▶</div>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: absolute;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(4, 6, 13, 0.78);
  backdrop-filter: blur(2px);
}

.lr {
  width: min(380px, 90%);
  padding: 34px 36px 28px;
  text-align: center;
  animation: pop-in 0.35s cubic-bezier(0.2, 1.4, 0.4, 1);
}

.lr-title {
  font-family: var(--font-display);
  font-weight: 900;
  font-size: 26px;
  letter-spacing: 0.2em;
  color: var(--ok);
  text-shadow: 0 0 16px rgba(61, 255, 139, 0.7);
}
.lr-sub {
  margin-top: 6px;
  font-size: 13px;
  color: var(--dim);
  letter-spacing: 0.3em;
}

.lr-rows {
  margin: 26px 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.lr-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 14px;
  color: var(--dim);
  padding: 0 6px;
}
.lr-val {
  font-size: 18px;
  color: var(--text);
}
.lr-bonus .lr-val {
  color: var(--amber);
  text-shadow: 0 0 10px rgba(255, 184, 0, 0.5);
}
.lr-total {
  border-top: 1px dashed var(--line);
  padding-top: 12px;
}
.lr-total .lr-val {
  font-size: 24px;
  color: var(--cyan);
  text-shadow: 0 0 12px rgba(0, 240, 255, 0.6);
}

.lr-next {
  margin-top: 4px;
  font-size: 12px;
  animation: blink-caret 1.4s steps(1) infinite;
}
</style>
