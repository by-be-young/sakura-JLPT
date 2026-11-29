import { reactive, watch } from 'vue'
import { SUPP_LANGUAGE_DOMAINS } from '../data/supplement'

const STORAGE_KEY = 'sakura_supp_practice_v1'
const DOMAIN_ORDER = ['vocab', 'grammar', 'reading', 'listening']
const DEFAULT_WEIGHT = 2

const DEFAULT_CONFIG = {
  order: 'random',                    // random | sequential
  domains: ['vocab', 'grammar', 'reading'],
  weights: { vocab: 2, grammar: 2, reading: 2 },
  count: 20,                          // 0 = 全部
  prefer: 'unseen',                   // unseen | wrong | all
}

function clampWeight(n) {
  const v = Number(n)
  if (!Number.isFinite(v)) return DEFAULT_WEIGHT
  return Math.max(0, Math.min(4, Math.round(v)))
}

function loadConfig() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_CONFIG, weights: { ...DEFAULT_CONFIG.weights } }
    const domains = Array.isArray(raw.domains)
      ? raw.domains.filter(id => SUPP_LANGUAGE_DOMAINS.some(d => d.id === id))
      : [...DEFAULT_CONFIG.domains]
    const weights = {}
    for (const d of SUPP_LANGUAGE_DOMAINS) weights[d.id] = clampWeight(raw.weights?.[d.id] ?? DEFAULT_WEIGHT)
    return {
      order: raw.order === 'sequential' ? 'sequential' : 'random',
      domains: domains.length ? Array.from(new Set(domains)) : [...DEFAULT_CONFIG.domains],
      weights,
      count: [0, 10, 20, 30, 50].includes(Number(raw.count)) ? Number(raw.count) : DEFAULT_CONFIG.count,
      prefer: ['unseen', 'wrong', 'all'].includes(raw.prefer) ? raw.prefer : DEFAULT_CONFIG.prefer,
    }
  } catch (e) {
    return { ...DEFAULT_CONFIG, weights: { ...DEFAULT_CONFIG.weights } }
  }
}

const config = reactive(loadConfig())

watch(config, val => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(val))
  } catch (e) {}
}, { deep: true })

// 最大余数法分配，带每域可用量上限和余量再分配
export function allocatePracticeCounts(domainIds, weights, total, available = {}) {
  const ids = (domainIds || []).filter(id => (available[id] || 0) > 0)
  if (!total) {
    const all = {}
    for (const id of ids) all[id] = available[id]
    return all
  }
  const active = ids.filter(id => (weights[id] || 0) > 0)
  const availableTotal = active.reduce((sum, id) => sum + (available[id] || 0), 0)
  const wanted = Math.min(total, availableTotal)
  const alloc = {}
  if (!active.length || wanted <= 0) return alloc

  const sumW = active.reduce((sum, id) => sum + (weights[id] || 0), 0)
  const shares = active.map(id => {
    const exact = wanted * (weights[id] || 0) / sumW
    const base = Math.min(Math.floor(exact), available[id])
    alloc[id] = base
    return { id, frac: exact - Math.floor(exact) }
  })

  let left = wanted - Object.values(alloc).reduce((sum, n) => sum + n, 0)
  const order = shares.slice().sort((a, b) => b.frac - a.frac).map(s => s.id)
  while (left > 0) {
    let added = 0
    for (const id of order) {
      if (left <= 0) break
      if (alloc[id] < available[id]) {
        alloc[id]++
        left--
        added++
      }
    }
    if (!added) break
  }
  return alloc
}

function sortSequential(list) {
  return list.slice().sort((a, b) => {
    const da = DOMAIN_ORDER.indexOf(a.domain)
    const db = DOMAIN_ORDER.indexOf(b.domain)
    if (da !== db) return da - db
    if (a.packId !== b.packId) return String(a.packId).localeCompare(String(b.packId))
    if ((a.part || 0) !== (b.part || 0)) return (a.part || 0) - (b.part || 0)
    return (a.no || a.id || 0) - (b.no || b.id || 0)
  })
}

function shuffle(list) {
  const arr = list.slice()
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

// 域内排序：未做/错题优先，其余随机
function orderByPreference(list, prefer, answered) {
  const unseen = []
  const wrong = []
  const seen = []
  for (const q of list) {
    const a = answered?.[q.key]
    if (!a) unseen.push(q)
    else if (!a.correct) wrong.push(q)
    else seen.push(q)
  }
  if (prefer === 'wrong') {
    return [...shuffle(wrong), ...shuffle(unseen), ...shuffle(seen)]
  }
  if (prefer === 'all') return shuffle(list)
  return [...shuffle(unseen), ...shuffle(wrong), ...shuffle(seen)]
}

function interleave(lists, weights) {
  // 平滑加权轮转：2:2:1 会得到 語彙・文法・読解・語彙・文法 的节奏
  const result = []
  const items = lists.filter(x => x.list.length)
  const current = {}
  const totalWeight = items.reduce((sum, x) => sum + (weights[x.id] || DEFAULT_WEIGHT), 0) || 1
  items.forEach(x => { current[x.id] = 0 })
  while (items.some(x => x.list.length)) {
    let pick = null
    for (const x of items) {
      if (!x.list.length) continue
      current[x.id] += (weights[x.id] || DEFAULT_WEIGHT)
      if (!pick || current[x.id] > current[pick.id]) pick = x
    }
    if (!pick) break
    current[pick.id] -= totalWeight
    result.push(pick.list.shift())
  }
  return result
}

function takeWithResume(list, quota, prefer, answered) {
  if (!quota) return list
  let start = 0
  if (prefer === 'unseen') {
    start = list.findIndex(q => !answered?.[q.key])
    if (start < 0) start = 0
  }
  const rotated = start ? [...list.slice(start), ...list.slice(0, start)] : list
  return rotated.slice(0, quota)
}

// 组卷：seed 只影响随机顺序；传入同一题目池可复现“顺序”结果
export function buildSupplementList(pool, cfg, answered = {}) {
  const domainIds = (cfg.domains || []).filter(id => pool.some(q => q.domain === id))
  const filtered = pool.filter(q => !domainIds.length || domainIds.includes(q.domain))
  if (!filtered.length) return []

  const groups = {}
  for (const q of filtered) {
    if (!groups[q.domain]) groups[q.domain] = []
    groups[q.domain].push(q)
  }
  const available = {}
  for (const [id, list] of Object.entries(groups)) available[id] = list.length
  const ids = (domainIds.length ? domainIds : Object.keys(groups))
    .filter(id => available[id])
  const alloc = allocatePracticeCounts(ids, cfg.weights || {}, cfg.count || 0, available)

  if (cfg.order === 'sequential') {
    const ordered = sortSequential(filtered)
    const result = []
    for (const id of ids) {
      const quota = alloc[id] ?? 0
      if (!quota) continue
      const list = ordered.filter(q => q.domain === id)
      result.push(...takeWithResume(list, quota, cfg.prefer, answered))
    }
    return result
  }

  const lists = ids.map(id => ({
    id,
    list: orderByPreference(groups[id], cfg.prefer, answered).slice(0, alloc[id] ?? 0),
    weight: cfg.weights?.[id] || DEFAULT_WEIGHT,
  }))
  return interleave(lists, cfg.weights || {})
}

export function practiceSummaryText(alloc, domains) {
  const parts = []
  for (const d of domains) {
    const n = alloc[d.id] || 0
    if (n) parts.push(`${d.label} ${n}`)
  }
  return parts.join(' · ')
}

export function weakWeights(domainStats) {
  const weights = {}
  for (const d of SUPP_LANGUAGE_DOMAINS) {
    const stat = (domainStats || []).find(x => x.id === d.id)
    if (!stat || stat.rate === null) weights[d.id] = DEFAULT_WEIGHT
    else weights[d.id] = Math.max(1, Math.min(4, Math.round((100 - stat.rate) / 25) + 1))
  }
  return weights
}

export function useSupplementPractice() {
  return {
    config,
    domains: SUPP_LANGUAGE_DOMAINS,
    allocatePracticeCounts,
    buildSupplementList,
    practiceSummaryText,
    weakWeights,
  }
}
