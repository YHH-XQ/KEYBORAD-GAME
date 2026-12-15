<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import * as api from '../services/api'
import { signInAs } from '../composables/useAuth'

const emit = defineEmits<{ ready: [] }>()

const users = ref<api.ArcadeUser[]>([])
const name = ref('')
const password = ref('')
const busy = ref(false)
const error = ref('')
const input = ref<HTMLInputElement | null>(null)
const passInput = ref<HTMLInputElement | null>(null)

const trimmedName = computed(() => name.value.trim())
/** 当前输入的名字是否命中已有档案（用于列表高亮） */
const pickedName = computed(() => {
  const key = trimmedName.value.toLowerCase()
  return users.value.find((u) => u.name.toLowerCase() === key)?.name ?? ''
})

onMounted(async () => {
  try {
    users.value = await api.listUsers()
  } catch {
    error.value = '获取玩家列表失败，可直接输入玩家名进入'
  }
  // 触屏上自动聚焦会直接弹出系统键盘、遮住玩家列表，交给用户主动点击
  if (window.matchMedia?.('(pointer: fine)').matches) input.value?.focus()
})

/** 点选已有玩家：填入玩家名并把焦点移到口令框 */
function pickUser(u: api.ArcadeUser) {
  if (busy.value) return
  name.value = u.name
  password.value = ''
  error.value = ''
  passInput.value?.focus()
}

async function enter() {
  const n = trimmedName.value
  const p = password.value
  if (!n || busy.value) return
  if (p.length < 4) {
    error.value = '请输入至少 4 位口令'
    passInput.value?.focus()
    return
  }
  busy.value = true
  error.value = ''
  try {
    await signInAs(n, p)
    emit('ready')
  } catch (err) {
    if (err instanceof api.ApiError && err.status === 401) {
      error.value = '口令不正确'
    } else if (err instanceof api.ApiError && err.status === 400) {
      error.value = '玩家名或口令格式不正确（口令需 4–64 位）'
    } else {
      error.value = '进入失败，请重试'
    }
  } finally {
    busy.value = false
  }
}

function onNameKey(e: KeyboardEvent) {
  // 中文输入法用 Enter 上屏候选词时不要提交
  if (e.isComposing) return
  if (e.key === 'Enter') {
    e.preventDefault()
    if (password.value.length < 4) {
      passInput.value?.focus()
    } else {
      void enter()
    }
  }
}

function onPassKey(e: KeyboardEvent) {
  if (e.isComposing) return
  if (e.key === 'Enter') {
    e.preventDefault()
    void enter()
  }
}
</script>

<template>
  <div class="gate">
    <header class="gate-head">
      <div class="gate-tag">PLAYER LOGIN</div>
      <h1 class="gate-title">选择你的档案</h1>
      <p class="gate-sub">玩家名 + 口令进入，同名档案在任何浏览器登录都自动同步</p>
    </header>

    <div class="panel gate-panel">
      <template v-if="users.length">
        <div class="gate-label">已注册玩家</div>
        <div class="gate-users">
          <button
            v-for="u in users"
            :key="u.id"
            class="gate-user"
            :class="{ active: pickedName === u.name }"
            :disabled="busy"
            @click="pickUser(u)"
          >
            <span class="gate-cursor">▸</span> {{ u.name }}
          </button>
        </div>
        <div class="gate-or"><span>— 或 —</span></div>
      </template>

      <div class="gate-label">玩家名 / 口令</div>
      <div class="gate-fields">
        <input
          ref="input"
          v-model="name"
          class="gate-input"
          maxlength="24"
          placeholder="输入玩家名"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          :disabled="busy"
          @keydown="onNameKey"
        />
        <div class="gate-row">
          <input
            ref="passInput"
            v-model="password"
            class="gate-input"
            type="password"
            maxlength="64"
            placeholder="口令（4–64 位）"
            autocomplete="current-password"
            :disabled="busy"
            @keydown="onPassKey"
          />
          <button class="btn-neon gate-go" :disabled="busy || !trimmedName" @click="enter">
            进入
          </button>
        </div>
      </div>
      <p v-if="error" class="gate-err">{{ error }}</p>
      <p class="gate-hint">首次使用某个玩家名会创建档案并设定口令；口令用于防止他人冒用同名登录</p>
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
  justify-content: safe center;
  gap: 30px;
  padding: 24px;
  overflow-y: auto;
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
  max-height: 38vh;
  max-height: 38dvh;
  overflow-y: auto;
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
.gate-user.active {
  border-color: var(--line-strong);
  background: rgba(0, 240, 255, 0.12);
  color: var(--cyan);
  box-shadow: 0 0 14px rgba(0, 240, 255, 0.18);
}
.gate-cursor {
  color: var(--cyan);
}

.gate-fields {
  display: flex;
  flex-direction: column;
  gap: 10px;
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

@media (max-width: 600px) {
  .gate {
    justify-content: flex-start;
    gap: 16px;
    padding: max(20px, env(safe-area-inset-top, 0px)) max(14px, env(safe-area-inset-right, 0px))
      max(18px, env(safe-area-inset-bottom, 0px)) max(14px, env(safe-area-inset-left, 0px));
  }
  .gate-panel {
    width: 100%;
    padding: 18px 16px;
  }
  .gate-title {
    font-size: 26px;
    letter-spacing: 0.06em;
  }
  .gate-sub {
    font-size: 11px;
    letter-spacing: 0.08em;
  }
  /* iOS 聚焦时 <16px 会自动放大页面 */
  .gate-input {
    font-size: 16px;
    padding: 10px 12px;
  }
  .gate-go {
    min-height: 44px;
  }
  .gate-user {
    min-height: 44px;
  }
  .gate-users {
    max-height: 34vh;
    max-height: 34dvh;
  }
}

@media (pointer: coarse) {
  /* 触屏平板（宽度 >600）聚焦输入框时同样不触发 iOS 自动缩放 */
  .gate-input {
    font-size: 16px;
  }
}

@media (max-height: 560px) {
  .gate {
    justify-content: flex-start;
    gap: 10px;
    padding: max(10px, env(safe-area-inset-top, 0px)) max(12px, env(safe-area-inset-right, 0px))
      max(10px, env(safe-area-inset-bottom, 0px)) max(12px, env(safe-area-inset-left, 0px));
  }
  .gate-title {
    font-size: 22px;
  }
  .gate-sub {
    display: none;
  }
  .gate-users {
    max-height: 26vh;
    max-height: 26dvh;
  }
  .gate-panel {
    padding: 12px 14px;
  }
  .gate-or {
    margin: 10px 0;
  }
}
</style>