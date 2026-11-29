<template>
  <div class="container sup-page journal-page">
    <template v-if="packs.length">
      <!-- 页头 -->
      <header class="sup-hero" v-reveal>
        <div class="hero-copy">
          <div class="hero-kicker">SUPPLEMENT / {{ level }}</div>
          <div class="hero-title-row">
            <h1>补充题库</h1>
            <div class="hero-count"><b>{{ total }}</b><span>题</span></div>
          </div>
        </div>
        <div class="hero-stamp">
          <span class="stamp-mark">{{ level }}</span>
          <span class="stamp-note">补充练习</span>
        </div>
      </header>

      <!-- 练习台：顺序/随机、板块、配比、题量 -->
      <section class="practice-console" v-reveal="{ delay: 40 }">
        <header class="console-head">
          <div class="console-title">
            <span class="micro-label">练习台</span>
            <b>{{ cfg.order === 'random' ? '随机组卷' : '顺序练习' }}</b>
          </div>
          <div class="order-seg" role="tablist" aria-label="出题方式">
            <button role="tab" :aria-selected="cfg.order === 'sequential'"
              :class="{ on: cfg.order === 'sequential' }" @click="cfg.order = 'sequential'">顺序</button>
            <button role="tab" :aria-selected="cfg.order === 'random'"
              :class="{ on: cfg.order === 'random' }" @click="cfg.order = 'random'">随机</button>
          </div>
        </header>

        <div class="console-row">
          <span class="row-label">板块</span>
          <div class="chip-row">
            <button v-for="d in activeDomains" :key="d.id" class="domain-chip"
              :class="[{ on: isDomainOn(d.id) }, 'dom-' + d.id]" @click="toggleDomain(d.id)">
              <span class="domain-dot"></span>{{ d.label }}<b>{{ d.total }}</b>
            </button>
          </div>
          <button v-if="listeningStat" class="listen-link" @click="focusListening">
            聴解 <b>{{ listeningStat.total }}</b> →
          </button>
        </div>

        <div v-if="cfg.count !== 0" class="console-row mix-row">
          <span class="row-label">配比</span>
          <div class="mix-list">
            <div v-for="d in selectedDomains" :key="d.id" class="mix-item">
              <span class="mix-dot" :class="'dom-' + d.id"></span>
              <span class="mix-name">{{ d.label }}</span>
              <div class="stepper">
                <button :disabled="cfg.weights[d.id] <= 0" aria-label="降低权重" @click="stepWeight(d.id, -1)">−</button>
                <b>{{ cfg.weights[d.id] }}</b>
                <button :disabled="cfg.weights[d.id] >= 4" aria-label="提高权重" @click="stepWeight(d.id, 1)">+</button>
              </div>
              <span class="mix-pct">{{ weightPct(d.id) }}%</span>
              <span class="mix-count">{{ alloc[d.id] || 0 }} 题</span>
            </div>
          </div>
          <button class="weak-btn" @click="useWeakWeights">弱项</button>
        </div>

        <div class="console-row">
          <span class="row-label">题量</span>
          <div class="chip-row count-chips">
            <button v-for="n in COUNT_OPTIONS" :key="n" class="count-chip"
              :class="{ on: cfg.count === n }" @click="cfg.count = n">{{ n === 0 ? '全部' : n }}</button>
          </div>
          <div v-if="cfg.order === 'random'" class="chip-row prefer-chips">
            <button v-for="p in PREFER_OPTIONS" :key="p.id" class="prefer-chip"
              :class="{ on: cfg.prefer === p.id }" @click="cfg.prefer = p.id">{{ p.label }}</button>
          </div>
          <span v-else class="seq-hint">从未做开始</span>
        </div>

        <footer class="console-foot">
          <div class="console-summary">
            <b>{{ plannedTotal }}</b><span>题</span>
            <em v-if="summaryText">{{ summaryText }}</em>
            <em v-else>配比未设置</em>
          </div>
          <button class="console-start" :disabled="!plannedTotal" @click="startPractice">
            开始练习 <span>→</span>
          </button>
        </footer>
      </section>

      <!-- 进度 -->
      <section class="progress-sheet" v-reveal="{ delay: 60 }">
        <div class="progress-head">
          <div>
            <span class="micro-label">本板块进度</span>
            <b>{{ stats.done }} <em>/ {{ stats.total }}</em></b>
          </div>
          <span class="progress-pct">{{ stats.pct }}%</span>
        </div>
        <div class="bar-track"><div class="bar-fill" :style="{ width: stats.pct + '%' }"></div></div>
        <div class="progress-foot">
          <span v-if="stats.rate !== null">正确率 <b>{{ stats.rate }}%</b></span>
          <span class="progress-rule"></span>
        </div>
        <div v-if="recordCounts.wrong || recordCounts.fav" class="record-row">
          <span class="record-label">本板块记录</span>
          <button v-if="recordCounts.wrong" class="record-btn wrong" @click="startRecord('wrong')">
            错题重练 <b>{{ recordCounts.wrong }}</b>
          </button>
          <button v-if="recordCounts.fav" class="record-btn fav" @click="startRecord('fav')">
            收藏练习 <b>{{ recordCounts.fav }}</b>
          </button>
        </div>
      </section>

      <!-- 分类题包 -->
      <section v-for="(group, gi) in groups" :key="group.id" :id="'dom-' + group.id"
        class="pack-section" :class="'dom-' + group.id" v-reveal="{ delay: 100 + gi * 30 }">
        <header class="section-head">
          <span class="section-index">{{ group.index }}</span>
          <div class="section-copy">
            <h2>{{ group.title }}</h2>
          </div>
          <span class="section-line"></span>
          <div v-if="group.id !== 'listening'" class="section-actions">
            <button @click="startDomain(group.id, 'sequential')">顺序</button>
            <button @click="startDomain(group.id, 'random')">随机</button>
          </div>
          <span class="section-count">{{ group.total }} 题<template v-if="group.done"> · 已答 {{ group.done }}</template></span>
        </header>

        <div class="pack-grid">
          <article v-for="p in group.packs" :key="p.id" class="pack-card">
            <div class="pack-top">
              <div class="pack-title">
                <h3>{{ packName(p) }}</h3>
                <span v-if="p.series" class="pack-series">第{{ p.series }}套</span>
              </div>
              <span class="pack-count">{{ p.count }}<small>题</small></span>
            </div>

            <span v-if="p.type === '听解'" class="pack-flag">🎧 扫码听音频</span>

            <div class="pack-progress">
              <div class="bar-track"><div class="bar-fill" :style="{ width: packStats[p.id].pct + '%' }"></div></div>
              <span class="pct">{{ packStats[p.id].pct }}%</span>
            </div>

            <div v-if="p.parts.length > 1" class="part-chips">
              <button v-for="part in p.parts" :key="part.no" class="part-chip" @click="start(p.id, part.no)">
                {{ part.name }} <b>{{ part.count }}</b>
              </button>
            </div>

            <div class="pack-actions">
              <button class="pack-start" @click="start(p.id)">
                <span>{{ p.domain === 'listening' ? '开始练习' : '顺序练习' }}</span><span class="arrow">→</span>
              </button>
              <button v-if="p.domain !== 'listening'" class="pack-shuffle" @click="startRandomPack(p)">随机</button>
            </div>
          </article>
        </div>
      </section>
    </template>

    <div v-else class="placeholder-card">
      <div class="placeholder-kicker">SUPPLEMENT / {{ level }}</div>
      <h3>{{ level }} 暂无补充题库</h3>
      <p>N1 / N4 / N5 暂未收录。</p>
      <button class="btn btn-primary btn-sm" @click="router.push('/learn')">返回练习中心</button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useLevel } from '../store/levelStore'
import { useStore } from '../store/useStore'
import {
  supplementPacksOfLevel,
  supplementQuestionsOfLevel,
  supplementStatsOfLevel,
  supplementPackStats,
  supplementDomainStatsOfLevel,
} from '../data/supplement'
import { useSupplementPractice, weakWeights, practiceSummaryText } from '../composables/useSupplementPractice'

const router = useRouter()
const store = useStore()
const { level } = useLevel()
const { config: cfg, allocatePracticeCounts } = useSupplementPractice()

const COUNT_OPTIONS = [10, 20, 30, 50, 0]
const PREFER_OPTIONS = [
  { id: 'unseen', label: '未做' },
  { id: 'wrong', label: '错题' },
  { id: 'all', label: '不限' },
]

const packs = computed(() => supplementPacksOfLevel(level.value))
const total = computed(() => supplementQuestionsOfLevel(level.value).length)
const stats = computed(() => supplementStatsOfLevel(level.value, store.state.answered))
const packStats = computed(() => {
  const map = {}
  for (const p of packs.value) map[p.id] = supplementPackStats(p.id, level.value, store.state.answered)
  return map
})

const domainStats = computed(() => supplementDomainStatsOfLevel(level.value, store.state.answered))
const activeDomains = computed(() => domainStats.value.filter(d => d.id !== 'listening'))
const listeningStat = computed(() => domainStats.value.find(d => d.id === 'listening'))

const selectedDomains = computed(() => {
  const chosen = activeDomains.value.filter(d => cfg.domains.includes(d.id))
  return chosen.length ? chosen : activeDomains.value
})

const availableMap = computed(() => {
  const map = {}
  for (const d of activeDomains.value) map[d.id] = d.total
  return map
})

const alloc = computed(() => allocatePracticeCounts(
  selectedDomains.value.map(d => d.id),
  cfg.weights,
  cfg.count,
  availableMap.value
))

const plannedTotal = computed(() => Object.values(alloc.value).reduce((sum, n) => sum + n, 0))
const summaryText = computed(() => practiceSummaryText(alloc.value, selectedDomains.value))

function isDomainOn(id) {
  return selectedDomains.value.some(d => d.id === id)
}

function toggleDomain(id) {
  const current = selectedDomains.value.map(d => d.id)
  if (current.includes(id)) {
    if (current.length <= 1) return
    cfg.domains = current.filter(x => x !== id)
  } else {
    cfg.domains = [...current, id]
  }
}

function stepWeight(id, delta) {
  const next = Math.max(0, Math.min(4, (cfg.weights[id] || 0) + delta))
  cfg.weights[id] = next
}

function weightPct(id) {
  const sum = selectedDomains.value.reduce((s, d) => s + (cfg.weights[d.id] || 0), 0)
  if (!sum) return 0
  return Math.round((cfg.weights[id] || 0) / sum * 100)
}

function useWeakWeights() {
  cfg.weights = weakWeights(domainStats.value)
}

function focusListening() {
  const el = document.getElementById('dom-listening')
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const groups = computed(() => {
  const index = { vocab: '01', grammar: '02', reading: '03', listening: '04' }
  return domainStats.value.map(d => {
    const list = packs.value.filter(p => p.domain === d.id).map(p => ({ ...p, series: 0 }))
    if (list.length > 1) list.forEach((p, idx) => { p.series = idx + 1 })
    return {
      id: d.id,
      title: d.full || d.label,
      index: index[d.id] || '—',
      packs: list,
      total: list.reduce((s, p) => s + (packStats.value[p.id]?.total || p.count || 0), 0),
      done: list.reduce((s, p) => s + (packStats.value[p.id]?.done || 0), 0),
    }
  }).filter(g => g.packs.length)
})

function packName(p) {
  return (p.shortTitle || p.title || '')
    .replace(/\s*\d+\s*题$/, '')
    .replace('文字・語彙', '語彙')
    .trim()
}

const recordCounts = computed(() => {
  const keys = new Set(supplementQuestionsOfLevel(level.value).map(q => q.key))
  return {
    wrong: (store.state.wrong || []).filter(k => keys.has(k)).length,
    fav: (store.state.favorites || []).filter(k => keys.has(k)).length,
  }
})

function mixQuery(ids, weights) {
  return ids.map(id => `${id}:${weights?.[id] ?? 2}`).join(',')
}

function goPractice(query) {
  router.push({ name: 'quiz', params: { mode: 'supplement' }, query })
}

function startRecord(kind) {
  goPractice({
    [kind === 'wrong' ? 'wrong' : 'fav']: '1',
    order: 'sequential',
    count: 0,
  })
}

function startPractice() {
  if (!plannedTotal.value) return
  const ids = selectedDomains.value.map(d => d.id)
  goPractice({
    order: cfg.order,
    domains: ids.join(','),
    mix: mixQuery(ids, cfg.weights),
    count: cfg.count,
    prefer: cfg.order === 'random' ? cfg.prefer : 'unseen',
  })
}

function startDomain(domainId, order) {
  const isRandom = order === 'random'
  goPractice({
    order,
    domains: domainId,
    mix: `${domainId}:2`,
    count: isRandom ? cfg.count : 0,
    prefer: isRandom ? cfg.prefer : 'unseen',
  })
}

function start(packId, part = 0) {
  const query = { pack: packId, order: 'sequential', count: 0 }
  if (part) query.part = part
  goPractice(query)
}

function startRandomPack(p) {
  goPractice({
    pack: p.id,
    domains: p.domain,
    order: 'random',
    count: cfg.count,
    prefer: cfg.prefer,
    mix: `${p.domain}:2`,
  })
}
</script>

<style scoped>
.sup-page { max-width: 1040px; }

/* ---------- hero ---------- */
.sup-hero {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  padding: 26px 4px 22px;
  border-bottom: 1px solid var(--line);
  margin-bottom: 18px;
}
.hero-kicker {
  font-family: 'Noto Sans JP', sans-serif;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.24em;
  color: var(--sakura-600);
  text-transform: uppercase;
}
.hero-title-row { display: flex; align-items: flex-end; gap: 18px; margin-top: 8px; }
.hero-title-row h1 {
  font-family: 'Noto Serif SC', serif;
  margin: 0;
  font-size: clamp(34px, 5vw, 52px);
  line-height: 1.02;
  letter-spacing: 0.02em;
  color: var(--text);
}
.hero-count { display: flex; align-items: baseline; gap: 4px; padding-bottom: 4px; }
.hero-count b {
  font-family: 'Noto Serif SC', serif;
  font-size: clamp(28px, 3.8vw, 42px);
  line-height: 1;
  color: var(--sakura-600);
  font-variant-numeric: tabular-nums;
}
.hero-count span { font-size: 11px; color: var(--text-light); letter-spacing: 0.08em; }
.hero-stamp { flex-shrink: 0; display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 0 10px 8px; }
.stamp-mark {
  width: 64px; height: 64px;
  display: flex; align-items: center; justify-content: center;
  border: 1px solid var(--sakura-300);
  border-radius: 50%;
  color: var(--sakura-600);
  font-family: 'Noto Serif SC', serif;
  font-size: 20px; font-weight: 700;
  letter-spacing: 0.03em;
}
.stamp-note { font-size: 10px; letter-spacing: 0.16em; color: var(--text-faint); }

/* ---------- 练习台 ---------- */
.practice-console {
  margin-bottom: 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--card-grad);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}
.console-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 15px 20px 13px;
  border-bottom: 1px solid var(--border);
}
.console-title { display: flex; flex-direction: column; gap: 3px; }
.console-title b { font-family: 'Noto Serif SC', serif; font-size: 20px; line-height: 1.1; color: var(--text); }
.order-seg {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  flex-shrink: 0;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--sakura-50);
}
.order-seg button {
  min-width: 62px;
  height: 32px;
  padding: 0 14px;
  border-radius: 999px;
  color: var(--text-light);
  font-size: 12px;
  font-weight: 700;
  transition: all var(--dur-2);
}
.order-seg button.on {
  background: var(--card);
  color: var(--sakura-600);
  box-shadow: 0 1px 6px rgba(60, 30, 45, 0.08);
}
[data-theme="dark"] .order-seg button.on { background: rgba(255, 255, 255, 0.08); }

.console-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 10px 20px;
  border-top: 1px dashed var(--line);
}
.row-label {
  width: 34px;
  flex-shrink: 0;
  font-size: 10.5px;
  letter-spacing: 0.12em;
  color: var(--text-faint);
}
.chip-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }

.domain-chip {
  --dom: var(--sakura-500);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--card);
  color: var(--text-light);
  font-size: 11.5px;
  transition: all var(--dur-2);
}
.domain-chip .domain-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--dom);
  opacity: 0.38;
}
.domain-chip b { font-size: 10.5px; font-weight: 700; color: var(--text-faint); font-variant-numeric: tabular-nums; }
.domain-chip.on { border-color: var(--dom); color: var(--text); }
.domain-chip.on .domain-dot { opacity: 1; }
.domain-chip.on b { color: var(--dom); }
.domain-chip:hover { border-color: var(--dom); }

.count-chip,
.prefer-chip {
  min-width: 38px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: transparent;
  color: var(--text-light);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  transition: all var(--dur-2);
}
.count-chip.on,
.prefer-chip.on {
  border-color: transparent;
  background: var(--grad-sakura);
  color: #fff;
  font-weight: 700;
}
.prefer-chips { margin-left: auto; }
.prefer-chip { min-width: 42px; }
.seq-hint { margin-left: auto; font-size: 10.5px; color: var(--text-faint); }

.mix-row { align-items: flex-start; }
.mix-list { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; flex: 1; min-width: 0; }
.mix-item { display: flex; align-items: center; gap: 7px; font-size: 11.5px; }
.mix-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--dom, var(--sakura-500)); }
.mix-name { font-weight: 700; color: var(--text); }
.stepper {
  display: inline-flex;
  align-items: center;
  height: 26px;
  border: 1px solid var(--border);
  border-radius: 7px;
  overflow: hidden;
  background: var(--card);
}
.stepper button {
  width: 24px;
  height: 100%;
  color: var(--sakura-600);
  font-size: 13px;
  font-weight: 700;
  line-height: 1;
}
.stepper button:disabled { color: var(--text-faint); opacity: 0.5; }
.stepper b {
  min-width: 18px;
  text-align: center;
  font-size: 11.5px;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
.mix-pct { width: 32px; text-align: right; color: var(--text-faint); font-variant-numeric: tabular-nums; }
.mix-count { min-width: 34px; color: var(--text-light); font-variant-numeric: tabular-nums; }
.weak-btn {
  flex-shrink: 0;
  height: 28px;
  padding: 0 11px;
  border: 1px dashed var(--border-strong);
  border-radius: 999px;
  color: var(--text-light);
  font-size: 10.5px;
  transition: all var(--dur-2);
}
.weak-btn:hover { border-color: var(--sakura-400); color: var(--sakura-600); background: var(--sakura-50); }

.listen-link {
  margin-left: auto;
  padding: 4px 0;
  color: var(--green);
  font-size: 11px;
  white-space: nowrap;
}
.listen-link b { font-variant-numeric: tabular-nums; }
.listen-link:hover { color: var(--text); }

.console-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 13px 20px;
  border-top: 1px solid var(--border);
  background: linear-gradient(90deg, var(--sakura-50), transparent 70%);
}
[data-theme="dark"] .console-foot { background: linear-gradient(90deg, rgba(255, 135, 174, 0.07), transparent 70%); }
.console-summary { display: flex; align-items: baseline; gap: 4px; flex-wrap: wrap; min-width: 0; }
.console-summary b {
  font-family: 'Noto Serif SC', serif;
  font-size: 28px;
  line-height: 1;
  color: var(--sakura-600);
  font-variant-numeric: tabular-nums;
}
.console-summary span { font-size: 10px; color: var(--text-faint); }
.console-summary em { margin-left: 8px; font-style: normal; font-size: 11px; color: var(--text-light); }
.console-start {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  padding: 0 20px;
  border-radius: 999px;
  background: var(--grad-sakura);
  color: #fff;
  font-size: 12.5px;
  font-weight: 700;
  box-shadow: 0 6px 16px -8px rgba(224, 62, 116, 0.7);
  transition: transform var(--dur-2) var(--ease-spring), opacity var(--dur-2);
}
.console-start span { font-size: 15px; }
.console-start:hover:not(:disabled) { transform: translateY(-2px); }
.console-start:active:not(:disabled) { transform: scale(0.98); }
.console-start:disabled { opacity: 0.4; cursor: not-allowed; box-shadow: none; }

/* 域色（练习台与题包共用） */
.practice-console .dom-vocab,
.section-actions .dom-vocab { --dom: var(--sakura-600); }
.practice-console .dom-grammar { --dom: var(--iris); }
.practice-console .dom-reading { --dom: var(--amber); }
.mix-dot.dom-vocab { --dom: var(--sakura-600); }
.mix-dot.dom-grammar { --dom: var(--iris); }
.mix-dot.dom-reading { --dom: var(--amber); }
.mix-dot.dom-listening { --dom: var(--green); }

/* ---------- progress ---------- */
.progress-sheet {
  padding: 18px 20px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: linear-gradient(160deg, var(--card) 0%, var(--sakura-50) 100%);
  box-shadow: var(--shadow-card);
  margin-bottom: 26px;
}
.progress-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; }
.micro-label { display: block; font-size: 10.5px; letter-spacing: 0.18em; color: var(--text-faint); margin-bottom: 5px; }
.progress-head b { font-family: 'Noto Serif SC', serif; font-size: 23px; color: var(--text); font-variant-numeric: tabular-nums; }
.progress-head b em { font-style: normal; font-size: 12px; font-weight: 500; color: var(--text-faint); }
.progress-pct { font-family: 'Noto Serif SC', serif; font-size: 25px; color: var(--sakura-600); }
.bar-track { height: 7px; margin-top: 12px; border-radius: 999px; background: var(--sakura-100); overflow: hidden; }
.bar-fill { height: 100%; border-radius: 999px; background: var(--grad-sakura); transition: width 0.35s var(--ease-out-expo); }
.progress-foot { display: flex; align-items: center; gap: 10px; margin-top: 10px; font-size: 11.5px; color: var(--text-light); }
.progress-foot b { color: var(--green); }
.progress-rule { flex: 1; height: 1px; background: var(--line); }
.record-row { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--border); }
.record-label { font-size: 11px; color: var(--text-faint); letter-spacing: 0.08em; }
.record-btn {
  padding: 5px 11px; border-radius: 999px; border: 1px solid var(--border);
  background: var(--card); color: var(--text); font-size: 11.5px; transition: all 0.16s;
}
.record-btn b { margin-left: 4px; }
.record-btn.wrong b { color: var(--red); }
.record-btn.fav b { color: var(--sakura-600); }
.record-btn:hover { border-color: var(--sakura-300); background: var(--sakura-50); }

/* ---------- sections ---------- */
.pack-section + .pack-section { margin-top: 28px; }
.dom-vocab { --dom: var(--sakura-600); }
.dom-grammar { --dom: var(--iris); }
.dom-reading { --dom: var(--amber); }
.dom-listening { --dom: var(--green); }
.section-head { display: flex; align-items: flex-end; gap: 12px; margin-bottom: 14px; }
.pack-section { scroll-margin-top: 88px; }
.section-actions { display: flex; gap: 5px; flex-shrink: 0; margin-bottom: 2px; }
.section-actions button {
  padding: 3px 9px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--card);
  color: var(--text-faint);
  font-size: 10px;
  transition: all var(--dur-2);
}
.section-actions button:hover { border-color: var(--dom, var(--sakura-300)); color: var(--dom, var(--sakura-600)); background: var(--sakura-50); }
.section-index {
  font-family: 'Noto Sans JP', sans-serif;
  font-size: 10.5px; font-weight: 700; letter-spacing: 0.1em;
  color: var(--dom, var(--sakura-600));
  padding-bottom: 3px;
}
.section-copy h2 { margin: 0; font-family: 'Noto Serif SC', serif; font-size: 20px; line-height: 1.2; color: var(--text); }
.section-line { flex: 1; height: 1px; margin-bottom: 7px; background: linear-gradient(90deg, var(--dom, var(--line)), var(--line) 55%); }
.section-count { flex-shrink: 0; font-size: 10.5px; color: var(--text-faint); padding-bottom: 4px; }

.pack-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; }
.pack-card {
  display: flex; flex-direction: column;
  padding: 18px 18px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--card-grad);
  box-shadow: var(--shadow-card);
  min-width: 0;
  transition: transform 0.22s var(--ease-out-expo), box-shadow 0.22s, border-color 0.22s;
}
@media (hover: hover) and (pointer: fine) {
  .pack-card:hover { transform: translateY(-2px); box-shadow: var(--card-float); border-color: var(--sakura-300); }
}
.pack-top { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.pack-title { display: flex; align-items: center; gap: 8px; min-width: 0; }
.pack-series {
  flex-shrink: 0;
  padding: 1px 6px;
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-faint);
  font-size: 9.5px;
  letter-spacing: 0.04em;
  line-height: 1.6;
}
.pack-count { flex-shrink: 0; font-family: 'Noto Serif SC', serif; font-size: 15px; color: var(--dom, var(--text-light)); font-variant-numeric: tabular-nums; }
.pack-count small { margin-left: 2px; font-family: 'Noto Sans JP', sans-serif; font-size: 10px; font-weight: 500; color: var(--text-faint); }
.pack-card h3 {
  font-family: 'Noto Serif SC', serif;
  font-size: 17px; line-height: 1.35; color: var(--text);
  letter-spacing: 0.01em;
}
.pack-flag { align-self: flex-start; margin-top: 7px; padding: 2px 8px; border-radius: 999px; background: var(--green-soft, #e9f7f0); color: #2f8f6b; font-size: 10px; }
.pack-progress { display: flex; align-items: center; gap: 8px; margin-top: 13px; }
.pack-progress .bar-track { flex: 1; margin-top: 0; height: 5px; }
.pack-progress .pct { font-size: 10.5px; color: var(--text-faint); }
.part-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 10px; }
.part-chip {
  padding: 4px 9px; border-radius: 999px; border: 1px solid var(--border);
  background: transparent; color: var(--text-light); font-size: 10.5px;
  transition: all 0.16s;
}
.part-chip b { margin-left: 3px; color: var(--dom, var(--sakura-600)); }
.part-chip:hover { border-color: var(--sakura-300); background: var(--sakura-50); color: var(--text); }
.pack-actions { display: flex; align-items: center; gap: 8px; margin-top: auto; padding-top: 14px; }
.pack-shuffle {
  flex-shrink: 0;
  height: 36px;
  padding: 0 13px;
  border: 1px dashed var(--border-strong);
  border-radius: 10px;
  background: transparent;
  color: var(--text-light);
  font-size: 11.5px;
  transition: all 0.18s;
}
.pack-shuffle:hover { border-color: var(--dom, var(--sakura-400)); color: var(--dom, var(--sakura-600)); background: var(--sakura-50); }
.pack-start {
  flex: 1; display: flex; align-items: center; justify-content: space-between;
  padding: 9px 12px; border-radius: 10px;
  border: 1px solid var(--border-strong);
  background: var(--card); color: var(--text);
  font-size: 12px; font-weight: 700;
  transition: all 0.18s;
}
.pack-start .arrow { color: var(--sakura-600); font-size: 14px; }
.pack-start:hover { background: var(--sakura-50); border-color: var(--sakura-400); color: var(--sakura-700); }
.pack-start:active { transform: scale(0.985); }

/* ---------- empty ---------- */
.placeholder-card {
  padding: 46px 24px;
  text-align: center;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--card-grad);
}
.placeholder-kicker { font-size: 10.5px; letter-spacing: 0.2em; color: var(--sakura-600); margin-bottom: 8px; }
.placeholder-card h3 { margin: 0 0 8px; font-family: 'Noto Serif SC', serif; font-size: 22px; }
.placeholder-card p { margin: 0 0 16px; font-size: 12.5px; color: var(--text-light); }

/* ---------- mobile ---------- */
@media (max-width: 760px) {
  .sup-hero { align-items: flex-start; padding: 18px 2px 16px; gap: 12px; }
  .hero-title-row { align-items: baseline; gap: 10px; }
  .hero-title-row h1 { font-size: clamp(30px, 9vw, 38px); }
  .hero-count b { font-size: 27px; }
  .hero-stamp { display: none; }
  .practice-console { margin-bottom: 18px; }
  .console-head { padding: 13px 15px 11px; }
  .console-title b { font-size: 18px; }
  .order-seg button { min-width: 54px; height: 30px; padding: 0 11px; }
  .console-row { padding: 9px 15px; gap: 7px 10px; }
  .row-label { width: auto; min-width: 30px; }
  .prefer-chips { margin-left: 0; width: 100%; padding-left: 40px; }
  .seq-hint { margin-left: 0; padding-left: 40px; }
  .mix-list { gap: 7px 12px; }
  .mix-item { gap: 5px; }
  .mix-pct { width: 28px; }
  .mix-count { min-width: 32px; }
  .console-foot { padding: 11px 15px 13px; gap: 10px; }
  .console-summary b { font-size: 24px; }
  .console-summary em { flex-basis: 100%; margin-left: 0; }
  .console-start { height: 38px; padding: 0 16px; }
  .progress-sheet { padding: 15px 15px; border-radius: var(--radius); }
  .progress-head b { font-size: 21px; }
  .pack-grid { grid-template-columns: 1fr; gap: 11px; }
  .pack-card { padding: 15px 15px 14px; }
  .pack-card h3 { font-size: 16px; }
  .section-head { gap: 9px; align-items: flex-start; }
  .section-copy h2 { font-size: 18px; }
  .section-line { display: none; }
  .section-count { margin-left: auto; padding-top: 4px; }
  .section-actions { display: none; }
  .pack-start { padding: 10px 12px; }
}
</style>
