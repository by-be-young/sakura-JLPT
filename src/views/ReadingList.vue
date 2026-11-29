<template>
  <div class="container journal-page reading-index">
    <div class="list-header">
      <div class="list-title">
        <img class="hero-cover" src="./covers/reading-orange.svg" alt="橙宝书 · 读解" />
        <div class="list-title-copy">
          <div class="journal-kicker">READING / {{ level }}</div>
          <h2>{{ level }} · 读解</h2>
          <p v-if="readings.length" class="list-sub"><b>{{ readings.length }}</b> 篇 · {{ unitTotal }} 单元</p>
        </div>
      </div>
      <button class="btn btn-ghost btn-sm" @click="$router.push('/learn')">← 练习</button>
    </div>

    <div v-if="readings.length === 0" class="placeholder-card">
      <div class="emoji">📖</div>
      <h3>读解题库待补充</h3>
      <p>本级读解文章整理中。</p>
    </div>

    <template v-else>
      <nav class="part-tabs" role="tablist" aria-label="读解编">
        <button v-for="p in parts" :key="p.name" class="part-tab" role="tab"
          :class="{ on: activePart === p.name }" :aria-selected="activePart === p.name"
          @click="setPart(p.name)">
          <span>{{ p.name }}</span>
          <b>{{ p.total }}<small>篇</small></b>
        </button>
      </nav>

      <section class="unit-list">
        <article v-for="g in activeUnits" :key="g.key" class="unit-block" :class="{ open: openUnit === g.key }">
          <button class="unit-head" :aria-expanded="openUnit === g.key" @click="toggleUnit(g.key)">
            <span class="unit-no">Unit {{ padUnit(g.unit) }}</span>
            <span class="unit-name">{{ g.unitTitle }}</span>
            <span class="unit-meta">{{ g.items.length }} 篇</span>
            <span class="unit-chevron" :class="{ rotated: openUnit === g.key }" aria-hidden="true">⌄</span>
          </button>

          <Transition name="unit-body">
            <div v-if="openUnit === g.key" class="unit-body">
              <button v-for="r in g.items" :key="r.id" class="reading-row"
                @click="router.push('/reading/' + r.id)">
                <span class="reading-id">
                  <span class="reading-label">読み物</span>
                  <b>{{ r.num }}</b>
                  <em>{{ r.questions.length }} 题</em>
                </span>
                <span class="reading-state" :class="statusClass(r)">{{ statusText(r) }}</span>
                <span class="reading-arrow" aria-hidden="true">→</span>
              </button>
            </div>
          </Transition>
        </article>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { readingN2 } from '../data/reading-n2'
import { readingN1 } from '../data/reading-n1'
import { useLevel } from '../store/levelStore'

const router = useRouter()
const { level } = useLevel()

const readings = computed(() => level.value === 'N1' ? readingN1 : readingN2)

const parts = computed(() => {
  const map = new Map()
  for (const r of readings.value) {
    let p = map.get(r.part)
    if (!p) {
      p = { name: r.part, total: 0, units: new Map() }
      map.set(r.part, p)
    }
    p.total++
    const key = r.part + '|' + r.unit
    let u = p.units.get(key)
    if (!u) {
      u = { key, part: r.part, unit: r.unit, unitTitle: r.unitTitle, items: [] }
      p.units.set(key, u)
    }
    u.items.push(r)
  }
  return Array.from(map.values()).map(p => ({
    name: p.name,
    total: p.total,
    units: Array.from(p.units.values()).sort((a, b) => a.unit - b.unit),
  }))
})

const unitTotal = computed(() => parts.value.reduce((sum, p) => sum + p.units.length, 0))
const activePart = ref('基礎編')
const activePartData = computed(() => parts.value.find(p => p.name === activePart.value) || parts.value[0] || null)
const activeUnits = computed(() => activePartData.value?.units || [])
const openUnit = ref(activeUnits.value[0]?.key || '')

function setPart(name) {
  if (name === activePart.value) return
  activePart.value = name
  openUnit.value = parts.value.find(p => p.name === name)?.units[0]?.key || ''
}

function toggleUnit(key) {
  openUnit.value = openUnit.value === key ? '' : key
}

function padUnit(n) {
  return String(n).padStart(2, '0')
}

const progressMap = computed(() => {
  try {
    const map = JSON.parse(localStorage.getItem('sakura_reading_progress')) || {}
    return map && typeof map === 'object' ? map : {}
  } catch {
    return {}
  }
})

function doneCount(r) {
  const p = progressMap.value[r.id]
  return p && Array.isArray(p.answers) ? p.answers.filter(a => a !== null).length : 0
}

function statusText(r) {
  const p = progressMap.value[r.id]
  if (!p) return '未开始'
  const done = doneCount(r)
  return done >= r.questions.length ? '已完成' : done + '/' + r.questions.length + ' 题'
}

function statusClass(r) {
  const p = progressMap.value[r.id]
  if (!p) return 'todo'
  return doneCount(r) >= r.questions.length ? 'done' : 'doing'
}
</script>

<style scoped>
.list-sub {
  margin: 1px 0 0;
  font-size: 11px;
  letter-spacing: 0.04em;
  color: var(--text-faint);
}
.list-sub b { font-weight: 700; color: var(--amber); }

/* ---------- 编章切换 ---------- */
.part-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin: 0 0 14px;
}
.part-tab {
  display: inline-flex;
  align-items: baseline;
  gap: 7px;
  padding: 7px 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--card);
  color: var(--text-light);
  font-size: 12px;
  font-weight: 700;
  transition: all var(--dur-2) var(--ease-soft);
}
.part-tab b {
  font-family: 'Noto Serif SC', serif;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-faint);
  font-variant-numeric: tabular-nums;
}
.part-tab b small { margin-left: 1px; font-size: 9px; font-weight: 500; }
.part-tab:hover { border-color: var(--amber); color: var(--text); }
.part-tab.on {
  border-color: var(--amber);
  background: var(--amber-soft);
  color: var(--text);
  box-shadow: 0 4px 12px -10px var(--amber);
}
.part-tab.on b { color: var(--amber); }

/* ---------- 单元折叠 ---------- */
.unit-list { display: flex; flex-direction: column; gap: 9px; }
.unit-block {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--card-grad);
  box-shadow: var(--shadow-card);
  transition: border-color var(--dur-2) var(--ease-soft), box-shadow var(--dur-2) var(--ease-soft);
}
.unit-block.open {
  border-color: var(--amber);
  box-shadow: inset 3px 0 0 var(--amber), var(--shadow-card);
}
.unit-head {
  display: grid;
  grid-template-columns: 76px minmax(0, 1fr) auto 18px;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 62px;
  padding: 13px 18px;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background var(--dur-2) var(--ease-soft);
}
.unit-head:hover { background: var(--amber-soft); }
.unit-no {
  font-family: 'Noto Serif SC', serif;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.07em;
  color: var(--amber);
  white-space: nowrap;
}
.unit-name {
  min-width: 0;
  font-family: 'Noto Serif SC', serif;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--text);
  letter-spacing: 0.01em;
}
.unit-meta {
  font-size: 10.5px;
  color: var(--text-faint);
  white-space: nowrap;
}
.unit-chevron {
  color: var(--text-faint);
  font-size: 16px;
  line-height: 1;
  text-align: center;
  transition: transform var(--dur-2) var(--ease-soft), color var(--dur-2);
}
.unit-chevron.rotated { transform: rotate(180deg); color: var(--amber); }

/* ---------- 篇目列表 ---------- */
.unit-body {
  padding: 2px 18px 9px;
  border-top: 1px dashed var(--line);
  background: var(--card);
}
.reading-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 18px;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 43px;
  padding: 8px 7px;
  border: 0;
  border-bottom: 1px dashed var(--line);
  border-radius: 8px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background var(--dur-2) var(--ease-soft), border-color var(--dur-2);
}
.reading-row:last-child { border-bottom-color: transparent; }
.reading-row:hover {
  background: var(--amber-soft);
  border-bottom-color: transparent;
}
.reading-row:hover .reading-arrow { opacity: 1; transform: translateX(2px); }
.reading-id {
  display: flex;
  align-items: baseline;
  gap: 7px;
  min-width: 0;
}
.reading-label {
  font-size: 9.5px;
  letter-spacing: 0.13em;
  color: var(--text-faint);
  white-space: nowrap;
}
.reading-id b {
  font-family: 'Noto Serif SC', serif;
  font-size: 15px;
  font-weight: 700;
  line-height: 1;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
.reading-id em {
  margin-left: 3px;
  font-style: normal;
  font-size: 10px;
  color: var(--text-faint);
  font-variant-numeric: tabular-nums;
}
.reading-state {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--text-faint);
  text-align: right;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.reading-state.doing { color: var(--iris); }
.reading-state.done { color: var(--green); }
.reading-arrow {
  color: var(--amber);
  font-size: 14px;
  text-align: right;
  opacity: 0.45;
  transition: opacity var(--dur-2), transform var(--dur-2);
}

/* ---------- 展开动效 ---------- */
.unit-body-enter-active,
.unit-body-leave-active {
  transition: opacity 0.18s var(--ease-soft), transform 0.18s var(--ease-soft);
}
.unit-body-enter-from,
.unit-body-leave-to { opacity: 0; transform: translateY(-4px); }

@media (max-width: 760px) {
  .journal-page .list-sub { font-size: 10.5px; }
  .part-tabs { gap: 6px; margin-bottom: 12px; }
  .part-tab { padding: 6px 12px; font-size: 11.5px; }
  .unit-head {
    grid-template-columns: 62px minmax(0, 1fr) auto 16px;
    gap: 9px;
    min-height: 56px;
    padding: 11px 14px;
  }
  .unit-no { font-size: 10.5px; }
  .unit-name { font-size: 14.5px; }
  .unit-body { padding: 2px 12px 8px; }
  .reading-row { gap: 9px; min-height: 42px; padding: 7px 5px; }
  .reading-id { gap: 6px; }
  .reading-id b { font-size: 14px; }
  .reading-id em { font-size: 9.5px; }
  .reading-state { font-size: 10px; }
}
</style>
