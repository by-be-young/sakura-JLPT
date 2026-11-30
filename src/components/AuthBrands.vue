<script setup>
import { computed } from 'vue'

const base = import.meta.env.BASE_URL
const sakuraIcon = computed(() => `${base}icons/icon-192.png`)
const zhizhanIcon = computed(() => `${base}icons/zhistack-192.png`)
</script>

<template>
  <div class="auth-brands" aria-label="白浪旗下平台">
    <span class="auth-brand">
      <img :src="sakuraIcon" alt="樱花日语" />
      <em>樱花日语</em>
    </span>
    <span class="auth-brand-link" aria-hidden="true">⇄</span>
    <span class="auth-brand">
      <img class="auth-brand-zhizhan" :src="zhizhanIcon" alt="知栈" />
      <em>知栈</em>
    </span>
  </div>
</template>

<style scoped>
.auth-brands {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  margin: 12px 0 0;
}
.auth-brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--text-light);
}
.auth-brand img {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  object-fit: cover;
  border: 1px solid var(--line);
  background: var(--card);
  box-shadow: 0 1px 3px rgba(0, 0, 0, .06);
}
.auth-brand-zhizhan { padding: 0; }
.auth-brand em {
  font-style: normal;
  font-weight: 700;
  color: var(--text);
}
.auth-brand-link {
  color: var(--text-faint);
  font-size: 13px;
  line-height: 1;
}
</style>
