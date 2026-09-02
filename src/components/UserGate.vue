<script setup lang="ts">
import { onMounted, ref } from 'vue'
import * as api from '../services/api'
import { signInAs } from '../composables/useAuth'

const emit = defineEmits<{ ready: [] }>()

const users = ref<api.ArcadeUser[]>([])
const name = ref('')
const busy = ref(false)
const error = ref('')
const input = ref<HTMLInputElement | null>(null)

onMounted(async () => {
  try {
    users.value = await api.listUsers()
  } catch {
    error.value = '获取玩家列表失败，可直接输入名字进入'
  }
  input.value?.focus()
})

async function enter(raw: string) {
  const n = raw.trim()
  if (!n || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await signInAs(n)
    emit('ready')
  } catch {
    error.value = '进入失败，请重试'
  } finally {
    busy.value = false
  }
}

function onInputKey(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    e.preventDefault()
    enter(name.value)
  }
}
</script>

<template>
  <div class="gate">
    <header class="gate-head">
      <div class="gate-tag">PLAYER LOGIN</div>
      <h1 class="gate-title">选择你的档案</h1>
      <p class="gate-sub">同名档案在任何浏览器登录，成绩与设置自动同步</p>
    </header>

    <div class="panel gate-panel">
      <template v-if="users.length">
        <div class="gate-label">已注册玩家</div>
        <div class="gate-users">
          <button
            v-for="u in users"
            :key="u.id"
            class="gate-user"
            :disabled="busy"
            @click="enter(u.name)"
          >
            <span class="gate-cursor">▸</span> {{ u.name }}
          </button>
        </div>
        <div class="gate-or"><span>— 或 —</span></div>
      </template>

      <div class="gate-label">新玩家</div>
      <div class="gate-row">
        <input
          ref="input"
          v-model="name"
          class="gate-input"
          maxlength="24"
          placeholder="输入玩家名，回车进入"
          autocomplete="off"
          spellcheck="false"
          :disabled="busy"
          @keydown="onInputKey"
        />
        <button class="btn-neon gate-go" :disabled="busy || !name.trim()" @click="enter(name)">
          进入
        </button>
      </div>
      <p v-if="error" class="gate-err">{{ error }}</p>
      <p class="gate-hint">玩家名即档案标识，数据保存在本地存储服务中</p>
    </div>
  </div>
</template>

<style scoped>
.gate {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 30px;
  padding: 24px;
}

.gate-head {
  text-align: center;
}
.gate-tag {
  font-size: 11px;
  letter-spacing: 0.5em;
  color: var(--dim);
  animation: blink-caret 1.6s steps(1) infinite;
}
.gate-title {
  margin-top: 12px;
  font-family: var(--font-display);
  font-weight: 900;
  font-size: clamp(26px, 4vw, 40px);
  letter-spacing: 0.1em;
  color: var(--cyan);
  text-shadow: 0 0 16px rgba(0, 240, 255, 0.6);
}
.gate-sub {
  margin-top: 10px;
  font-size: 12px;
  color: var(--dim);
  letter-spacing: 0.18em;
}

.gate-panel {
  width: min(460px, 92vw);
  padding: 26px 28px;
}

.gate-label {
  font-size: 10px;
  letter-spacing: 0.4em;
  color: var(--dim);
  margin-bottom: 12px;
}

.gate-users {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.gate-user {
  font-family: var(--font-mono);
  font-size: 15px;
  text-align: left;
  color: var(--text);
  background: rgba(0, 240, 255, 0.04);
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 9px 14px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
}
.gate-user:hover {
  border-color: var(--line-strong);
  background: rgba(0, 240, 255, 0.1);
  box-shadow: 0 0 14px rgba(0, 240, 255, 0.15);
}
.gate-cursor {
  color: var(--cyan);
}

.gate-or {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 18px 0;
  color: var(--dim);
  font-size: 11px;
  letter-spacing: 0.3em;
}
.gate-or::before,
.gate-or::after {
  content: '';
  flex: 1;
  border-top: 1px dashed var(--line);
}

.gate-row {
  display: flex;
  gap: 10px;
}
.gate-input {
  flex: 1;
  font-family: var(--font-mono);
  font-size: 15px;
  color: var(--text);
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 9px 14px;
  outline: none;
  transition: border-color 0.15s, box-shadow 0.15s;
  caret-color: var(--cyan);
}
.gate-input::placeholder {
  color: var(--dim);
}
.gate-input:focus {
  border-color: var(--line-strong);
  box-shadow: 0 0 14px rgba(0, 240, 255, 0.2);
}
.gate-input:disabled {
  opacity: 0.5;
}
.gate-go {
  padding: 0.55em 1.4em;
}
.gate-go:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.gate-err {
  margin-top: 12px;
  font-size: 12px;
  color: var(--err);
}
.gate-hint {
  margin-top: 14px;
  font-size: 11px;
  color: var(--dim);
  letter-spacing: 0.1em;
}
</style>