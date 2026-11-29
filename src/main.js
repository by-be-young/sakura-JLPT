import { createApp } from 'vue'
import App from './App.vue'
import './styles/main.css'
import './styles/journal.css'
import { initSupabase } from './composables/useAuth'
import { vReveal } from './composables/useMotion'

async function bootstrap() {
  // 先让 Supabase 处理 OAuth 回调和本地会话，再创建 hash 路由
  // 否则 createWebHashHistory 会把 #access_token 改写成 #/access_token
  await initSupabase()

  const { default: router } = await import('./router')
  const app = createApp(App)
  app.directive('reveal', vReveal)
  app.use(router).mount('#app')
}

bootstrap()
