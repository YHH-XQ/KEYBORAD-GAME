<template>
  <div class="boot">
    <div class="boot-tag">NEON TYPING ARCADE</div>
    <div class="boot-line">
      <span class="boot-prompt">C:\&gt;</span> SYSTEM BOOT
      <span class="boot-dots"><i>.</i><i>.</i><i>.</i></span>
    </div>
    <div class="boot-sub">连接玩家档案服务</div>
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
</style>