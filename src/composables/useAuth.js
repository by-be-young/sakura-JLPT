// 樱花日语 - Supabase 账号认证（邮箱注册/登录/登出/找回密码 + GitHub OAuth）
import { reactive, readonly } from 'vue'
import { isSupabaseConfigured, SUPABASE_CONFIG } from '../supabase/config'
import { getSupabase } from './supabaseClient'

const state = reactive({
  ready: false,      // SDK 是否已初始化
  configured: false, // 是否已填入云端配置
  user: null,        // 当前登录用户 { email, createdAt }
  isAdmin: false,    // 是否为管理员（admins 表命中）
})

export async function initSupabase() {
  state.configured = isSupabaseConfigured()
  if (!state.configured) {
    state.ready = true
    return
  }
  const sb = getSupabase()
  state.ready = true

  // 先注册监听，再恢复会话；await getSession 让 OAuth 回调的 hash 在路由挂载前处理完
  sb.auth.onAuthStateChange((_event, session) => {
    applySession(session)
  })
  try {
    const { data } = await sb.auth.getSession()
    applySession(data.session)
  } catch {
    applySession(null)
  }
}

function applySession(session) {
  if (session && session.user) {
    state.user = {
      id: session.user.id,
      email: session.user.email,
      createdAt: session.user.created_at
    }
    refreshAdmin()
  } else {
    state.user = null
    state.isAdmin = false
  }
}

// 查询当前用户是否在 admins 表中（RLS 未建表/未命中时容错为 false）
async function refreshAdmin() {
  const sb = getSupabase()
  if (!sb || !state.user) { state.isAdmin = false; return }
  try {
    const { data } = await sb.from('admins').select('user_id').eq('user_id', state.user.id).maybeSingle()
    state.isAdmin = !!data
  } catch {
    state.isAdmin = false
  }
}

// 邮箱注册；开启邮箱确认时返回 { needConfirm: true }
async function register(email, password) {
  const { data, error } = await getSupabase().auth.signUp({ email, password })
  if (error) throw error
  if (data.session) {
    applySession(data.session)
    return { needConfirm: false }
  }
  return { needConfirm: true }
}

// 邮箱登录
async function login(email, password) {
  const { data, error } = await getSupabase().auth.signInWithPassword({ email, password })
  if (error) throw error
  applySession(data.session)
  return state.user
}

// GitHub OAuth：仅 Web 可用；Electron/Capacitor 内不显示入口
function canUseGitHub() {
  if (typeof window === 'undefined') return false
  if (window.location.protocol === 'file:') return false
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  if (/electron/i.test(ua)) return false
  if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) {
    return false
  }
  return true
}

// 预检 GitHub Provider 是否开启：避免未开启时把用户带到 Supabase 的 400 JSON 页面
async function isGitHubProviderEnabled() {
  try {
    const res = await fetch(`${SUPABASE_CONFIG.url}/auth/v1/settings`, {
      cache: 'no-store',
      headers: { apikey: SUPABASE_CONFIG.anonKey }
    })
    if (!res.ok) return true
    const settings = await res.json()
    return !!(settings.external && settings.external.github)
  } catch {
    // 预检失败不阻断登录，交给真实 OAuth 流程报错
    return true
  }
}

async function loginWithGitHub() {
  if (!canUseGitHub()) {
    throw new Error('当前环境不支持 GitHub 跳转登录，请使用邮箱密码')
  }
  const sb = getSupabase()
  if (!sb) throw new Error('尚未配置云端服务')
  if (!(await isGitHubProviderEnabled())) {
    throw new Error('provider is not enabled: GitHub')
  }

  // 回调必须回到当前站点根路径（去掉 hash，避免和 hash 路由冲突）
  const redirectTo = `${window.location.origin}${window.location.pathname}`
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'github',
    options: { redirectTo, scopes: 'user:email' }
  })
  if (error) throw error
}

async function logout() {
  await getSupabase().auth.signOut()
  state.user = null
}

// 发送重置密码邮件（邮件链接需在 Supabase 后台配置 Site URL / Redirect URLs）
async function requestPasswordReset(email) {
  const { error } = await getSupabase().auth.resetPasswordForEmail(email)
  if (error) throw error
}

export function useAuth() {
  return {
    state: readonly(state),
    initSupabase,
    register,
    login,
    loginWithGitHub,
    canUseGitHub,
    logout,
    requestPasswordReset,
    isConfigured: () => state.configured
  }
}
