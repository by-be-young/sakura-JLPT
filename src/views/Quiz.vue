<template>
  <div class="container journal-page" :class="{ 'article-mode': !!currentArticle }">
    <div v-if="questionList.length === 0" class="empty-state">
      <div class="emoji">🌸</div>
      <p>没有可练习的题目</p>
      <button class="btn btn-primary" style="margin-top:16px;" @click="goBack">返回学习</button>
    </div>

    <template v-else>
      <div class="quiz-header">
        <button class="btn btn-ghost btn-sm" @click="goBack">← 返回</button>
        <div class="quiz-progress">
          <div class="quiz-progress-bar" :style="{ width: progressPercent + '%' }"></div>
        </div>
        <div class="quiz-meta">
          <span>{{ currentIndex + 1 }} / {{ questionList.length }}</span>
        </div>
      </div>

      <!-- 补充题库组卷：本次配比摘要与重抽/调整 -->
      <div v-if="isSuppPool" class="practice-strip">
        <span class="strip-sum">{{ sessionDomainSummary }}</span>
        <span class="strip-total">{{ questionList.length }} 题</span>
        <button class="btn btn-ghost btn-sm" @click="rebuildPractice">
          {{ supOrder === 'random' ? '重新抽题' : '重新开始' }}
        </button>
        <button class="btn btn-ghost btn-sm" @click="backToConfig">调整</button>
      </div>

      <!-- 答题卡 / 题号表（顺序/单元/模拟/随机 模式可用，默认收起） -->
      <div v-if="mode === 'sequential' || mode === 'unit' || mode === 'mock' || mode === 'supplement' || mode === 'random'" class="picker-toggle">
        <button class="btn btn-secondary btn-sm" @click="showPicker = !showPicker">
          {{ showPicker ? '收起' : (mode === 'mock' || mode === 'supplement' || mode === 'random' ? '📋 答题卡' : '📋 选择题号 / 跳转') }}
        </button>
        <span class="picker-hint">绿=答对 红=答错 灰=未做</span>
      </div>
      <QuestionPicker v-if="showPicker && (mode === 'sequential' || mode === 'unit' || mode === 'mock' || mode === 'supplement' || mode === 'random')"
        :questions="pickerQuestions" :title="pickerTitle" :current-key="currentQuestion.key"
        @select="jumpToQuestion" />

      <!-- 随机模式：设置 -->
      <div v-if="mode === 'random'" class="random-settings">
        <label class="toggle-label">
          <input type="checkbox" v-model="fullyRandom" @change="saveRandomSetting" />
          <span>完全随机</span>
        </label>
        <button class="btn btn-ghost btn-sm" @click="reshuffleRandom">🔄 重新洗牌</button>
      </div>

      <!-- 听解：整包共用一张音频二维码 -->
      <div v-if="currentQuestion.audioQr" class="audio-bar">
        <img class="audio-bar-qr" :src="currentQuestion.audioQr" alt="听力音频二维码" />
        <span class="audio-bar-label">🎧 扫码播放音频</span>
      </div>

      <!-- 完形填空/读解：整篇文章展示（同组题切换时文章保持） -->
      <div v-if="currentArticle" ref="passageRef" class="passage-box" :class="{ 'has-overflow': articleOverflow }">
        <div class="passage-title">📖 文章</div>
        <div class="passage-content" v-html="displayArticle" @scroll="updateArticleOverflow"></div>
      </div>

      <!-- 答题区：桌面端左右箭头；移动端左右滑动切题 -->
      <div class="quiz-area" @touchstart.passive="onTouchStart" @touchmove.passive="onTouchMove" @touchend="onTouchEnd">
        <!-- 左箭头 -->
        <button class="side-arrow side-arrow-left" :disabled="currentIndex === 0" @click="prevQuestion" title="上一题 (A)">
          <span class="arrow-icon">‹</span>
        </button>

        <Transition :name="slideDir" mode="out-in">
        <div class="card quiz-card" :key="currentQuestion.key">
          <div class="quiz-meta" style="margin-bottom:12px;">
            <span class="qid-tag">{{ qidLabel }} No.{{ qidDisplay }}</span>
            <span v-if="mode === 'mock'" class="mock-tag">第{{ mockId }}回模拟</span>
            <span v-else-if="mode === 'unit'" class="mock-tag" style="background:#fef0e6;color:#c47a3a;">第{{ unitId }}单元</span>
            <span v-else class="mock-tag" style="background:#e8f4fd;color:#3a7ca5;">{{ modeLabel }}</span>
            <span v-if="currentQuestion.type" class="type-tag" :class="'type-' + currentQuestion.type">{{ currentQuestion.type }}</span>
            <span v-if="store.getAnswer(currentQuestion.key)" class="status-tag"
              :class="store.getAnswer(currentQuestion.key).correct ? 'status-correct' : 'status-wrong'">
              {{ store.getAnswer(currentQuestion.key).correct ? '已答对' : '曾答错' }}
            </span>
            <button class="fav-btn" :class="{ active: isFav }" @click="toggleFav">
              {{ isFav ? '❤️' : '🤍' }}
            </button>
            <button class="fb-btn" @click="feedbackVisible = true" title="反馈本题">💬</button>
          </div>

          <QuestionCard
            :question="currentQuestion"
            :selected="selected"
            :showResult="showResult"
            :flash="flash"
            @select="handleSelect" />

          <!-- 最后一题已答完时显示完成按钮 -->
          <div v-if="currentIndex >= questionList.length - 1 && showResult" class="finish-area">
            <button class="btn btn-primary" @click="finishQuiz">查看结果 →</button>
          </div>
        </div>
        </Transition>

        <!-- 右箭头 -->
        <button class="side-arrow side-arrow-right" :disabled="currentIndex >= questionList.length - 1" @click="nextQuestion" title="下一题 (D)">
          <span class="arrow-icon">›</span>
        </button>
      </div>

      <!-- 移动端滑动提示（箭头在该尺寸下隐藏） -->
      <div class="swipe-hint">左滑下一题 · 右滑上一题</div>
    </template>

    <!-- 反馈本题弹窗 -->
    <FeedbackModal v-model:visible="feedbackVisible" type="question"
      :question-id="`${qidLabel}-${qidDisplay}`"
      :question-tag="`${qidLabel} No.${qidDisplay}`" />
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { levelQuestions, levelMockQuestions } from '../data/questions'
import { supplementQuestionsOf, SUPP_DOMAINS } from '../data/supplement'
import { buildSupplementList, useSupplementPractice } from '../composables/useSupplementPractice'
import { useStore } from '../store/useStore'
import { useLevel } from '../store/levelStore'
import { useDaily } from '../store/dailyStore'
import { useFurigana } from '../composables/useFurigana'
import QuestionCard from '../components/QuestionCard.vue'
import QuestionPicker from '../components/QuestionPicker.vue'
import FeedbackModal from '../components/FeedbackModal.vue'

const route = useRoute()
const router = useRouter()
const store = useStore()
const daily = useDaily()
const { level } = useLevel()
const { config: practiceConfig } = useSupplementPractice()
const furigana = useFurigana()
const feedbackVisible = ref(false)

// 文章面板：判断内容是否需要内部滚动（底部还有未读内容时显示渐隐提示）
const passageRef = ref(null)
const articleOverflow = ref(false)
function updateArticleOverflow() {
  const el = passageRef.value && passageRef.value.querySelector('.passage-content')
  articleOverflow.value = !!(el && el.scrollHeight - el.scrollTop > el.clientHeight + 2)
}

const mode = computed(() => route.params.mode)
const mockId = computed(() => Number(route.query.mock) || 0)
const unitId = computed(() => Number(route.query.unit) || 0)
const source = computed(() => route.query.source || '')
const packFilter = computed(() => route.query.pack || '')
const partFilter = computed(() => Number(route.query.part) || 0)
const wrongOnly = computed(() => route.query.wrong === '1')
const favOnly = computed(() => route.query.fav === '1')
// 真题专项练习可跨当前等级：传入 level=N3 时用包等级取题
const quizLevel = computed(() => route.query.level || level.value)

// 补充题库组卷参数：order 存在即视为练习台组卷（兼容旧 pack/part 链接）
const supOrder = computed(() => {
  const v = route.query.order
  return v === 'sequential' || v === 'random' ? v : ''
})
const supDomainsQuery = computed(() => String(route.query.domains || ''))
const supDomains = computed(() => supDomainsQuery.value.split(',').filter(Boolean))
const supMixQuery = computed(() => String(route.query.mix || ''))
const supCount = computed(() => Number(route.query.count) || 0)
const supPrefer = computed(() => ['unseen', 'wrong', 'all'].includes(route.query.prefer) ? route.query.prefer : 'unseen')
const isSuppPool = computed(() => mode.value === 'supplement' && !!supOrder.value)

function parseMix(str) {
  const out = {}
  if (!str) return out
  for (const part of str.split(',')) {
    const [id, w] = part.split(':')
    if (!id) continue
    const n = Number(w)
    out[id] = Number.isFinite(n) ? Math.max(0, Math.min(4, n)) : 2
  }
  return out
}

const supWeights = computed(() => parseMix(supMixQuery.value))

const supDomainLabel = computed(() => {
  const map = {}
  for (const d of SUPP_DOMAINS) map[d.id] = d.label
  return map
})

const modeLabel = computed(() => {
  if (source.value === 'zhenti') return '真题专项'
  if (mode.value === 'supplement') {
    if (supOrder.value === 'random') return '补充 · 随机'
    if (supOrder.value === 'sequential') return '补充 · 顺序'
    return '补充题库'
  }
  const map = { sequential: '顺序练习', random: '随机练习', unit: '单元练习', wrong: '错题重做', favorites: '收藏练习', supplement: '补充题库' }
  return map[mode.value] || '练习'
})

const questionList = ref([])
const currentIndex = ref(0)
const selected = ref(0)
const showResult = ref(false)
const flash = ref(false)
const sessionResults = ref([])
const showPicker = ref(false)
const fullyRandom = ref(false)
const slideDir = ref('slide-next')
let flashTimer = null
const shuffleCache = new Map()

function shuffleQuestion(q) {
  const len = Array.isArray(q.options) ? q.options.length : 4
  const indices = Array.from({ length: len }, (_, i) => i)
  for (let i = len - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = indices[i]
    indices[i] = indices[j]
    indices[j] = tmp
  }
  return {
    ...q,
    options: indices.map(i => q.options[i]),
    answer: indices.indexOf(q.answer - 1) + 1,
    _optionOrder: indices,
  }
}

// 当前级别下、按模式过滤的题（用于题号表 / 列表构建）
// 拓展包真题已并入 levelQuestions；source=zhenti 时收窄为真题专项（可按 pack 过滤）
const allLevelQuestions = computed(() => {
  // 补充题库：独立取题，绝不与红蓝宝书题库混在一起
  if (mode.value === 'supplement') {
    return supplementQuestionsOf(quizLevel.value, packFilter.value, partFilter.value, supDomains.value)
  }
  let qs = levelQuestions(quizLevel.value)
  if (source.value) qs = qs.filter(q => q.source === source.value)
  if (packFilter.value) qs = qs.filter(q => q.packId === packFilter.value)
  return qs
})

// 题目标签：补充题库显示「补充 No.包内序号」，真题显示「真题 No.场次题号」
const qidLabel = computed(() => {
  if (mode.value === 'supplement') return '补充'
  return currentQuestion.value.packId ? '真题' : level.value
})
const qidDisplay = computed(() => {
  if (mode.value === 'supplement') {
    return isSuppPool.value ? currentIndex.value + 1 : currentQuestion.value.no
  }
  return currentQuestion.value.examNo || currentQuestion.value.id
})

const sequentialAll = computed(() => {
  if (mode.value === 'unit') {
    return allLevelQuestions.value.filter(q => q.unit === unitId.value).sort((a, b) => a.id - b.id)
  }
  return allLevelQuestions.value.slice().sort((a, b) => a.id - b.id)
})

const currentQuestion = computed(() => {
  const q = questionList.value[currentIndex.value]
  if (!q) return {}
  if (!shuffleCache.has(q.key)) shuffleCache.set(q.key, shuffleQuestion(q))
  return shuffleCache.get(q.key)
})

// 补充题库混合组卷时，单题号可能跨题包重复，用类型标签区分即可
const qidText = computed(() => {
  if (mode.value === 'supplement') {
    return `${qidLabel.value} No.${qidDisplay.value}`
  }
  return `${qidLabel.value} No.${qidDisplay.value}`
})

const sessionDomainSummary = computed(() => {
  const counts = {}
  for (const q of questionList.value) {
    const id = q.domain || 'other'
    counts[id] = (counts[id] || 0) + 1
  }
  return SUPP_DOMAINS
    .filter(d => counts[d.id])
    .map(d => `${d.label} ${counts[d.id]}`)
    .join(' · ')
})

// 答题卡数据源：模拟/补充/随机用当前会话题目，顺序/单元用全量
const pickerQuestions = computed(() => {
  if (mode.value === 'mock' || mode.value === 'supplement' || mode.value === 'random') {
    return questionList.value.map((q, i) => ({
      key: q.key,
      label: mode.value === 'supplement' ? i + 1 : (q.examNo || q.id),
    }))
  }
  return sequentialAll.value.map(q => ({ key: q.key, label: q.examNo || q.id }))
})
const pickerTitle = computed(() => {
  if (mode.value === 'mock') return `第${mockId.value}回模拟 · 答题卡`
  if (mode.value === 'supplement') return `补充题库 · 答题卡`
  if (mode.value === 'random') return '随机练习 · 答题卡'
  return '选择起始题号'
})

// 完形填空/读解：整篇文章（同组题共享 article，切题时文章不切换）
const currentArticle = computed(() => currentQuestion.value.article || '')
const displayArticle = computed(() => {
  const a = currentArticle.value
  if (!a) return ''
  // 转义 HTML 避免注入；\n 换行；挖空处用〔题号〕标记，渲染为填空位并高亮当前题
  const escaped = a.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return escaped.replace(/\n/g, '<br>').replace(/〔(\d+)〕/g, (m, id) => {
    // 真题的 id 带偏移，挖空标记用的是卷面题号，优先按 examNo 匹配
    const currentNo = currentQuestion.value.examNo || currentQuestion.value.id
    const active = Number(id) === currentNo
    return `<span class="passage-gap${active ? ' active' : ''}" data-q="${id}">（　　）</span>`
  })
})
const progressPercent = computed(() => Math.round((currentIndex.value + 1) / questionList.value.length * 100))
const isFav = computed(() => store.isFavorite(currentQuestion.value.key))

// 未提交时锁定振假名
watch(showResult, (val) => {
  furigana.setLocked(!val)
}, { immediate: true })

// 切题后重算文章溢出状态
watch(() => currentQuestion.value.key, () => {
  nextTick(updateArticleOverflow)
})

onUnmounted(() => {
  furigana.setLocked(false)
  if (flashTimer) clearTimeout(flashTimer)
  window.removeEventListener("keydown", handleKeydown)
})

const RANDOM_KEY = 'sakura_random_fully_random'
onMounted(() => {
  fullyRandom.value = localStorage.getItem(RANDOM_KEY) === '1'
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('resize', updateArticleOverflow)
  nextTick(updateArticleOverflow)
})
onUnmounted(() => {
  window.removeEventListener('resize', updateArticleOverflow)
})
function saveRandomSetting() {
  localStorage.setItem(RANDOM_KEY, fullyRandom.value ? '1' : '0')
}

function handleKeydown(e) {
  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return
  if (e.key === 'l' || e.key === 'L') furigana.toggle()
  else if (e.key === 'a' || e.key === 'A') prevQuestion()
  else if (e.key === 'd' || e.key === 'D') nextQuestion()
  else if (['1','2','3','4'].includes(e.key)) {
    if (!showResult.value && !flash.value) handleSelect(Number(e.key))
  }
}

function buildList() {
  shuffleCache.clear()
  let list = []
  if (mode.value === 'sequential') {
    list = allLevelQuestions.value.slice().sort((a, b) => a.id - b.id)
    const start = Number(route.query.start)
    if (start) {
      const idx = list.findIndex(q => q.id >= start)
      if (idx > 0) list = list.slice(idx)
    }
  } else if (mode.value === 'random') {
    list = buildRandomList()
  } else if (mode.value === 'mock') {
    list = levelMockQuestions(level.value, mockId.value).sort((a, b) => a.id - b.id)
  } else if (mode.value === 'unit') {
    list = allLevelQuestions.value.filter(q => q.unit === unitId.value).sort((a, b) => a.id - b.id)
  } else if (mode.value === 'wrong') {
    list = allLevelQuestions.value.filter(q => store.state.wrong.includes(q.key))
      .sort((a, b) => (store.state.answered[b.key]?.time || 0) - (store.state.answered[a.key]?.time || 0))
  } else if (mode.value === 'favorites') {
    list = allLevelQuestions.value.filter(q => store.state.favorites.includes(q.key))
      .sort((a, b) => (store.state.answered[b.key]?.time || 0) - (store.state.answered[a.key]?.time || 0))
  } else if (mode.value === 'supplement') {
    let pool = allLevelQuestions.value.slice()
    if (wrongOnly.value) pool = pool.filter(q => store.state.wrong.includes(q.key))
    if (favOnly.value) pool = pool.filter(q => store.state.favorites.includes(q.key))
    if (isSuppPool.value) {
      list = buildSupplementList(pool, {
        order: supOrder.value,
        domains: supDomains.value,
        weights: Object.keys(supWeights.value).length ? supWeights.value : { ...practiceConfig.weights },
        count: supCount.value,
        prefer: supPrefer.value,
      }, store.state.answered)
    } else {
      list = pool
    }
  }
  questionList.value = list
  currentIndex.value = 0
  if (mode.value === 'sequential' && !route.query.start) {
    const firstUnanswered = list.findIndex(q => !store.getAnswer(q.key))
    if (firstUnanswered > 0) currentIndex.value = firstUnanswered
  } else if (mode.value === 'supplement' && !isSuppPool.value) {
    const firstUnanswered = list.findIndex(q => !store.getAnswer(q.key))
    if (firstUnanswered > 0) currentIndex.value = firstUnanswered
  }
  resetState()
  sessionResults.value = []
}

function buildRandomList() {
  const all = allLevelQuestions.value
  if (fullyRandom.value) {
    return all.slice().sort(() => Math.random() - 0.5)
  }
  const unseen = all.filter(q => !store.getAnswer(q.key))
  const seen = all.filter(q => store.getAnswer(q.key))
  unseen.sort(() => Math.random() - 0.5)
  seen.sort(() => Math.random() - 0.5)
  if (unseen.length >= all.length * 0.5) {
    return [...unseen, ...seen]
  }
  return [...unseen, ...seen].sort(() => Math.random() - 0.5)
}

function reshuffleRandom() {
  if (mode.value === 'random') {
    questionList.value = buildRandomList()
    currentIndex.value = 0
    resetState()
  } else if (isSuppPool.value && supOrder.value === 'random') {
    buildList()
  }
}

function rebuildPractice() {
  buildList()
}

function backToConfig() {
  router.push('/supplement')
}

function jumpToQuestion(key) {
  const idx = questionList.value.findIndex(q => q.key === key)
  if (idx >= 0) {
    currentIndex.value = idx
    resetState()
    showPicker.value = false
  }
}

onMounted(buildList)
watch(() => [mode.value, mockId.value, unitId.value, level.value, source.value, packFilter.value, partFilter.value, wrongOnly.value, favOnly.value, supOrder.value, supDomainsQuery.value, supMixQuery.value, supCount.value, supPrefer.value], buildList)

// 点击选项即自动提交
function handleSelect(num) {
  if (showResult.value) return
  if (num > (currentQuestion.value.options?.length || 0)) return
  // 刚结束一次滑动切题时，忽略随之而来的误触点击
  if (Date.now() - lastSwipeAt < 350) return
  selected.value = num
  submitAnswer()
}

function submitAnswer() {
  if (!selected.value) return
  const correct = selected.value === currentQuestion.value.answer
  const origSelected = currentQuestion.value._optionOrder[selected.value - 1] + 1
  store.recordAnswer(currentQuestion.value.key, origSelected, correct)
  daily.record('quiz')
  sessionResults.value.push({
    qid: currentQuestion.value.id,
    key: currentQuestion.value.key,
    domain: currentQuestion.value.domain,
    type: currentQuestion.value.type,
    selected: selected.value,
    correct,
  })

  if (correct) {
    // 答对：flash显示1秒正确标记，然后自动下一题（不展开解析）
    flash.value = true
    flashTimer = setTimeout(() => {
      flash.value = false
      if (currentIndex.value < questionList.value.length - 1) {
        nextQuestion()
      } else {
        showResult.value = true
      }
    }, 1000)
  } else {
    // 答错：停留当前题，展开解析，自动开启振假名
    showResult.value = true
    furigana.setLocked(false)
    furigana.enable()
  }
}

function prevQuestion() {
  if (currentIndex.value > 0) {
    slideDir.value = 'slide-prev'
    currentIndex.value--
    resetState()
  }
}

function nextQuestion() {
  if (currentIndex.value < questionList.value.length - 1) {
    slideDir.value = 'slide-next'
    currentIndex.value++
    resetState()
  }
}

// ===== 移动端左右滑动切题（替代左右箭头）=====
const touchStartX = ref(0)
const touchStartY = ref(0)
let touchTracking = false
let lastSwipeAt = 0
const SWIPE_MIN_DISTANCE = 56 // 触发切题的最小水平位移(px)

function onTouchStart(e) {
  if (e.touches.length !== 1) { touchTracking = false; return }
  touchTracking = true
  touchStartX.value = e.touches[0].clientX
  touchStartY.value = e.touches[0].clientY
}

function onTouchMove() {
  // 仅做跟踪；滑动方向在 touchend 统一判定，避免干扰文章区纵向滚动
}

function onTouchEnd(e) {
  if (!touchTracking) return
  touchTracking = false
  const t = e.changedTouches && e.changedTouches[0]
  if (!t) return
  const dx = t.clientX - touchStartX.value
  const dy = t.clientY - touchStartY.value
  const absX = Math.abs(dx)
  const absY = Math.abs(dy)
  // 水平位移足够，且明显偏横向（排除纵向滚动 / 轻微抖动）
  if (absX < SWIPE_MIN_DISTANCE || absX < absY * 1.4) return
  lastSwipeAt = Date.now()
  if (dx < 0) nextQuestion() // 左滑：下一题
  else prevQuestion()        // 右滑：上一题
}

function resetState() {
  if (flashTimer) { clearTimeout(flashTimer); flashTimer = null }
  flash.value = false
  // 到新题时自动关闭振假名
  furigana.disable()
  const q = currentQuestion.value
  const prev = store.getAnswer(q.key)
  if (prev) {
    selected.value = q._optionOrder ? q._optionOrder.indexOf(prev.selected - 1) + 1 : prev.selected
    showResult.value = true
  } else {
    selected.value = 0
    showResult.value = false
  }
}

function toggleFav() {
  store.toggleFavorite(currentQuestion.value.key)
}

function finishQuiz() {
  const sessionCorrect = sessionResults.value.filter(r => r.correct).length
  const sessionTotal = sessionResults.value.length || questionList.value.length
  if (mode.value === 'mock') {
    store.saveMockResult(level.value + ':' + mockId.value, {
      correct: sessionCorrect,
      total: questionList.value.length,
      score: Math.round(sessionCorrect / (questionList.value.length || 1) * 100),
    })
  }
  if (mode.value === 'supplement') {
    try {
      sessionStorage.setItem('sakura_last_practice_session', JSON.stringify({
        mode: 'supplement',
        order: supOrder.value,
        domains: supDomains.value,
        mix: supMixQuery.value,
        count: supCount.value,
        prefer: supPrefer.value,
        pack: packFilter.value,
        part: partFilter.value || 0,
        correct: sessionCorrect,
        total: sessionTotal,
        rows: sessionResults.value,
      }))
    } catch (e) {}
  }
  // 把本次练习的真实题数/答对数带给结果页，避免结果页按整级题库统计
  router.push({
    name: 'result',
    query: {
      from: mode.value,
      mock: mockId.value,
      correct: sessionCorrect,
      total: sessionTotal,
      pack: packFilter.value,
      part: partFilter.value || '',
      order: supOrder.value,
      domains: supDomainsQuery.value,
      mix: supMixQuery.value,
      count: supCount.value,
      prefer: supPrefer.value,
    },
  })
}

function goBack() {
  if (mode.value === 'supplement') {
    router.push('/supplement')
  } else if (mode.value === 'mock') {
    router.push({ path: '/learn', query: { mode: 'mock' } })
  } else {
    router.push({ path: '/learn', query: { mode: 'bank' } })
  }
}
</script>

<style scoped>
.quiz-area {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
}
/* 左右过页特效：下一题向右滑出/右侧滑入，上一题反向 */
.slide-next-enter-active, .slide-next-leave-active,
.slide-prev-enter-active, .slide-prev-leave-active {
  transition: transform 0.25s ease, opacity 0.25s ease;
}
.slide-next-enter-from { transform: translateX(48px); opacity: 0; }
.slide-next-leave-to { transform: translateX(-48px); opacity: 0; }
.slide-prev-enter-from { transform: translateX(-48px); opacity: 0; }
.slide-prev-leave-to { transform: translateX(48px); opacity: 0; }
.quiz-card {
  flex: 1;
  min-width: 0;
}
.side-arrow {
  width: 44px;
  height: 80px;
  border-radius: 14px;
  background: var(--glass-strong);
  backdrop-filter: var(--glass-blur);
  -webkit-backdrop-filter: var(--glass-blur);
  border: 1px solid var(--border-strong);
  color: var(--sakura-600);
  font-size: 28px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform var(--dur-2) var(--ease-spring), background var(--dur-2), border-color var(--dur-2), color var(--dur-2);
  flex-shrink: 0;
  box-shadow: var(--shadow-card);
}
.side-arrow:hover:not(:disabled) {
  background: var(--grad-sakura);
  border-color: transparent;
  color: #fff;
  transform: translateY(-2px) scale(1.04);
}
.side-arrow:active:not(:disabled) { transform: scale(0.94); }
.side-arrow:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
.arrow-icon {
  line-height: 1;
  font-weight: 700;
}
/* 滑动提示：仅移动端显示（桌面端用左右箭头 / A·D 键） */
.swipe-hint {
  display: none;
  text-align: center;
  font-size: 12px;
  color: var(--ink-light);
  margin-top: 10px;
  letter-spacing: 0.5px;
  opacity: 0.75;
  user-select: none;
  -webkit-user-select: none;
}
.finish-area {
  text-align: center;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--sakura-50);
}
.picker-toggle {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.picker-hint {
  font-size: 12px;
  color: var(--ink-light);
}
.random-settings {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  padding: 10px 16px;
  background: var(--card-grad);
  border-radius: var(--radius-sm);
  box-shadow: 0 2px 8px rgba(0,0,0,0.04);
}
.practice-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 12px;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card-grad);
}
.strip-sum { font-size: 12.5px; font-weight: 700; color: var(--text); }
.strip-total { font-size: 10.5px; color: var(--text-faint); font-variant-numeric: tabular-nums; }
.practice-strip .btn:first-of-type { margin-left: auto; }
.practice-strip .btn { min-height: 30px; }
.toggle-label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--ink);
  cursor: pointer;
}
.toggle-label input {
  width: 16px;
  height: 16px;
  accent-color: var(--sakura-500);
}
.status-tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 10px;
  font-weight: 600;
}
.status-correct {
  background: var(--green-soft);
  color: var(--green);
}
.status-wrong {
  background: var(--red-soft);
  color: var(--red);
}
.fb-btn {
  margin-left: auto;
  border: 1px solid var(--border-strong); background: var(--sakura-100); color: var(--sakura-600);
  width: 26px; height: 26px; border-radius: 50%;
  font-size: 13px; cursor: pointer; line-height: 1;
  display: inline-flex; align-items: center; justify-content: center;
  transition: all 0.15s;
}
.fb-btn:hover { background: #ff7da0; border-color: var(--sakura-400); }
.type-tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 10px;
  font-weight: 600;
}
.type-文字 {
  background: #e8f4fd;
  color: #3a7ca5;
}
.type-語彙 {
  background: #e6f5ec;
  color: var(--green);
}
.type-文法 {
  background: #f3e8fd;
  color: #7a5ca5;
}
.type-読解 {
  background: #fdf0e2;
  color: #b4762e;
}
.type-听解 {
  background: #e6f5ec;
  color: #2f8f6b;
}
/* 听解音频二维码 */
.audio-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  width: fit-content;
  max-width: 100%;
  padding: 10px 18px 10px 10px;
  margin-bottom: 14px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card);
}
.audio-bar-qr {
  width: 180px;
  height: 180px;
  object-fit: contain;
  border-radius: 6px;
  background: #fff;
}
.audio-bar-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-light);
}
/* 完形填空/读解文章面板 */
.passage-box {
  background: #fffdf9;
  border: 2px solid var(--sakura-100, var(--sakura-100));
  border-radius: var(--radius, 16px);
  padding: 16px 20px;
  margin-bottom: 14px;
  box-shadow: 0 2px 10px rgba(233, 120, 150, 0.08);
}
.passage-title {
  font-weight: 700;
  color: var(--sakura-600, var(--sakura-600));
  font-size: 14px;
  margin-bottom: 10px;
}
.passage-content {
  font-size: 15px;
  line-height: 1.9;
  color: var(--ink, #333);
  max-height: 320px;
  overflow-y: auto;
  padding-right: 4px;
}
.passage-content :deep(ruby) { ruby-position: over; }
.passage-content :deep(rt) {
  font-size: 0.55em;
  color: var(--sakura-500);
  font-weight: 500;
}
.passage-content :deep(rp) { display: none; }
.passage-gap {
  display: inline-block;
  min-width: 2.6em;
  border-bottom: 2px dashed var(--sakura-300, #f7b7c9);
  text-align: center;
  margin: 0 2px;
  color: transparent;
}
.passage-gap.active {
  border-bottom: 2.5px solid var(--sakura-500, #ff7da0);
  background: rgba(255, 157, 189, 0.12);
  border-radius: 4px;
}

/* ===== 文章题（读解/完形填空）单屏适配：压缩间距 + 文章区自适应剩余高度，避免整页滚动 ===== */
.article-mode .passage-box {
  position: relative;
  padding: 10px 16px 12px;
  margin-bottom: 10px;
  overflow: hidden;
}
.article-mode .passage-title {
  font-size: 13px;
  margin-bottom: 6px;
}
.article-mode .passage-content {
  font-size: 15px;
  line-height: 1.8;
  height: calc(100vh - 660px);
  height: calc(100dvh - 660px);
  min-height: 130px;
  max-height: 460px;
  overflow-y: auto;
  padding-right: 6px;
}
/* 文章底部渐隐提示：内容溢出可滚动时显示 */
.article-mode .passage-box.has-overflow::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 26px;
  background: linear-gradient(to bottom, rgba(255, 253, 249, 0), #fffdf9);
  pointer-events: none;
  border-radius: 0 0 var(--radius, 16px) var(--radius, 16px);
}
/* 文章题答题卡紧凑化，保证选项区完整可见 */
.article-mode .quiz-card {
  padding: 16px 18px;
}
.article-mode .quiz-meta {
  margin-bottom: 8px;
}
.article-mode :deep(.question-sentence) {
  font-size: 16px;
  padding: 12px 14px;
  margin-bottom: 12px;
  line-height: 1.7;
}
.article-mode :deep(.options-list) {
  gap: 8px;
}
.article-mode :deep(.option-item) {
  padding: 10px 14px;
  font-size: 14.5px;
}
.article-mode :deep(.explanation-box) {
  margin-top: 12px;
  padding: 12px 14px;
}
.article-mode :deep(.explanation-box .translation) {
  font-size: 14px;
  margin-bottom: 8px;
}
.article-mode :deep(.explanation-box .detail) {
  font-size: 15px;
  line-height: 1.9;
}
.article-mode .picker-toggle {
  margin-bottom: 8px;
}
@media (max-width: 640px) {
  .article-mode .passage-content {
    font-size: 14px;
    height: calc(100vh - 640px);
    height: calc(100dvh - 640px);
    min-height: 100px;
  }
  .article-mode .quiz-card {
    padding: 12px 14px;
  }
  .article-mode :deep(.question-sentence) {
    font-size: 15px;
    padding: 10px 12px;
  }
  .article-mode :deep(.option-item) {
    padding: 9px 12px;
    font-size: 14px;
  }
}
@media (max-width: 640px) {
  .passage-content {
    font-size: 14px;
    max-height: 240px;
  }
}

/* ===== 移动端答题页适配（≤760px，参考 GrammarReader 的紧凑做法）=====
   思路：顶栏压缩、隐藏左右箭头（改用左滑/右滑切题）、答题卡内边距收紧、
   标签允许换行、选项/解析/文章全部减距，底部留白由全局 .container 悬浮 Dock 让位负责 */
@media (max-width: 760px) {
  .quiz-header { gap: 10px; }
  .quiz-header .btn-sm { padding: 0 11px; font-size: 12px; min-height: 32px; }

  .quiz-area { gap: 0; }
  /* 移动端不再显示左右翻页按钮，改为左滑 / 右滑切题 */
  .side-arrow { display: none; }
  .swipe-hint { display: block; }

  .quiz-card { padding: 14px 12px; }
  .quiz-meta { flex-wrap: wrap; gap: 4px 6px; row-gap: 6px; }
  .qid-tag { font-size: 10.5px; padding: 1px 7px; }
  .mock-tag,
  .type-tag,
  .status-tag { font-size: 10.5px; padding: 1px 7px; }
  .fb-btn,
  .fav-btn { width: 24px; height: 24px; font-size: 12px; }
  .finish-area { margin-top: 12px; padding-top: 12px; }
  .finish-area .btn { width: 100%; }

  :deep(.question-sentence) {
    font-size: 15.5px;
    padding: 12px 13px;
    margin-bottom: 12px;
    line-height: 1.7;
  }
  :deep(.options-list) { gap: 8px; }
  :deep(.option-item) { padding: 10px 13px; font-size: 14px; }
  :deep(.explanation-box) { margin-top: 12px; padding: 12px 13px; }
  :deep(.explanation-box .translation) { font-size: 13.5px; margin-bottom: 8px; }
  :deep(.explanation-box .detail) { font-size: 14.5px; line-height: 1.85; }

  .passage-box { padding: 12px 14px; margin-bottom: 10px; }
  .passage-title { font-size: 13px; margin-bottom: 8px; }
  .passage-content { font-size: 14px; line-height: 1.85; max-height: 200px; }

  .picker-toggle { gap: 8px; margin-bottom: 10px; }
  .picker-hint { font-size: 11px; }
  .random-settings { padding: 8px 12px; }
  .toggle-label { font-size: 12.5px; }
}
</style>
