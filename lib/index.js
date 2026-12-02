/**
 * 培养哦鲸鲸 · 宿主侧
 *
 * 一条从出厂状态开始的鲸鲸：自己的 SQLite、自己的记忆、自己的日记。
 * 不读主库、不注册任何 agent 工具、不建会话——面板与模型调用全在这里。
 */
import { NurseryStore, growthOf, normalizeWatch, normalizeBudget, normalizeVoiceLock, normalizeDirection, normalizeModel, normalizeExportDir, normalizeSpeak, normalizeSilent, normalizeShare, ensureFishIndex, fishDirOf, fishesRoot, readFishIndex, saveFishIndex, peekFish, normalizeTank, normalizeChatter, normalizeDecorItem, tankContextFor, sanitizeSvg, normalizeSwimPath, DECOR_KINDS, LEVELS, LEVEL_LABEL } from './store.js'
import { mkdirSync, writeFileSync, existsSync, readFileSync, cpSync, rmSync, renameSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  buildBirthSetting,
  buildSystem,
  buildWatchPrompt,
  buildJournalPrompt,
  buildSelfPrompt,
  buildProactivePrompt,
  stageOf,
  voiceOf,
  roeOf,
  respondAsRoe,
  ROE_OPEN_AT,
  buildReflectPrompt,
  buildDreamPrompt,
  buildTankChatPrompt,
  buildDrawingPrompt,
  buildSwimPrompt,
  STAGE_NAMES,
} from './prompts.js'

const PREFIX = '/fish-nursery'
const CHAT_TIMEOUT_MS = 180000
const REFLECT_TIMEOUT_MS = 45000
const DREAM_TIMEOUT_MS = 90000
const WATCH_TIMEOUT_MS = 60000
const JOURNAL_TIMEOUT_MS = 45000
const PORTRAIT_TIMEOUT_MS = 45000
const PROACTIVE_TIMEOUT_MS = 60000
/** 主动开口的巡检间隔：15 分钟一次，条件不满足就静默跳过 */
const PROACTIVE_TICK_MS = 15 * 60 * 1000
/** 鱼缸：缸里两条鲸鲸聊天，三分钟看一次条件 */
const TANK_TIMEOUT_MS = 60000
const TANK_TICK_MS = 3 * 60 * 1000
const MAX_TURNS_IN_SNAPSHOT = 60
/** 笔记标记：[[记:fact|内容]]，模型自己写，服务端剥离后入库 */
// 笔记标记：标准写法 [[记:fact|内容]]；有的模型会漏掉「记:」，这里一并认。
const NOTE_RE = /\[\[(?:记[:：]\s*)?([a-z]+)\s*\|\s*([\s\S]*?)\]\]/g
// 它自己给自己改名：[[改名:新名字]]。名字是它的事，设置里不给主人改。
const RENAME_RE = /\[\[改名[:：]\s*([^\]\n]{1,20})\]\]/g

export function apply(ctx, rowConfig = {}) {
  let store
  let currentId = 'first'
  try {
    const idx = ensureFishIndex()
    currentId = idx.current || (idx.list && idx.list[0] && idx.list[0].id) || 'first'
    store = new NurseryStore(fishDirOf(currentId))
  } catch (error) {
    console.error('[dsh-fish-nursery] 打不开自己的库：', error)
    return
  }

  // 第一次启动写入出生设定；已有就不动。
  try {
    store.ensureBirth({ birth: buildBirthSetting() })
  } catch (error) {
    console.error('[dsh-fish-nursery] 写出生设定失败：', error)
  }

  // 每天一份快照，进程一启动就先保一份，免得再丢。
  store.backup()

  // 顺手清掉删剩下的空壳目录。
  sweepOrphans()

  /** 换到另一只鲸鲸：关旧库、开新库、把 index.json 的 current 改过去。 */
  function switchToFish(id) {
    if (!id || id === currentId) return { ok: true, current: currentId }
    const dir = fishDirOf(id)
    if (!existsSync(join(dir, 'memory.db'))) throw new Error('没有这只鲸鲸')
    try {
      store.close()
    } catch {
      /* 关不掉也继续 */
    }
    const next = new NurseryStore(dir)
    next.ensureBirth({ birth: buildBirthSetting() })
    next.backup()
    store = next
    currentId = id
    const idx = readFishIndex()
    idx.current = id
    saveFishIndex(idx)
    return { ok: true, current: id }
  }

  /** 新建一只：给个名字，从鱼子酱开始。 */
  function createFish(name) {
    const id = 'f' + Date.now().toString(36)
    const dir = fishDirOf(id)
    mkdirSync(dir, { recursive: true })
    const s = new NurseryStore(dir)
    const clean = String(name || '').trim().slice(0, 12) || '鲸鲸'
    s.saveFish({ ...s.fish(), name: clean, bornAt: Date.now() })
    s.ensureBirth({ birth: buildBirthSetting() })
    s.close()
    const idx = readFishIndex()
    idx.list.push({ id, name: clean, bornAt: Date.now() })
    saveFishIndex(idx)
    return { id, name: clean }
  }

  /**
   * 别的鲸鲸：只知道还有谁、多大了、想往哪长。
   * 故意不带对方的笔记与说过的话——它们只在鱼缸里见面，别处不该出现"交流痕迹"。
   */
  function siblingDigest() {
    try {
      const idx = readFishIndex()
      return idx.list
        .filter((f) => f.id !== currentId)
        .map((f) => {
          const p = peekFish(f.id)
          return { id: f.id, name: p.name, day: p.day, direction: p.direction }
        })
    } catch {
      return []
    }
  }

  /** 启动时清一遍：fish/ 下不属于任何一条鲸鲸的目录（删剩下的空壳、搬失败的残渣）。 */
  function sweepOrphans() {
    try {
      const known = new Set((readFishIndex().list || []).map((f) => f.id))
      const root = fishesRoot()
      let names = []
      try {
        names = readdirSync(root)
      } catch {
        return
      }
      for (const name of names) {
        if (known.has(name) || name.startsWith('.')) continue
        try {
          rmSync(join(root, name), { recursive: true, force: true, maxRetries: 3, retryDelay: 120 })
        } catch {
          /* 这次锁着，下次启动再清 */
        }
      }
    } catch {
      /* 读不到目录就算了，不影响用 */
    }
  }

  /** 删掉一只：先整份挪进 backups/deleted/（能捞回来），再从 index 里去掉。 */
  function deleteFish(id) {
    const wanted = String(id || '')
    if (!wanted) throw new Error('要给个 id')
    const idx = readFishIndex()
    const list = Array.isArray(idx.list) ? idx.list : []
    if (!list.some((f) => f.id === wanted)) throw new Error('没有这只鲸鲸')
    if (list.length <= 1) throw new Error('只剩这一只了，至少得留一条')
    // 删的是当前这只：先切到别的，免得库被自己占着删不掉。
    if (wanted === currentId) {
      const other = list.find((f) => f.id !== wanted)
      switchToFish(other.id)
    }
    const dir = fishDirOf(wanted)
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
    let trash = ''
    try {
      const root = join(dir, '..', '..', 'backups', 'deleted')
      mkdirSync(root, { recursive: true })
      trash = join(root, wanted + '-' + stamp)
      // 同卷内直接搬家最干净（Windows 上 cp+rm 会留下删不掉的空目录壳）。
      try {
        renameSync(dir, trash)
      } catch (moved) {
        console.error('[dsh-fish-nursery] rename 没成，改走复制：', (moved && moved.message) || moved)
        cpSync(dir, trash, { recursive: true })
        rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 })
      }
      // 兜底：内容已经搬走了，空壳还赖在 fish/ 下就多试几次（Windows 上常是杀软/索引
      // 短暂持有目录句柄，等一会儿就能删）；最后还有 sweepOrphans 在下次启动时收尾。
      for (let i = 0; i < 4 && existsSync(dir); i += 1) {
        try {
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300)
        } catch {
          /* 拿不到共享内存就直接试 */
        }
        try {
          rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 80 })
        } catch {
          /* 还锁着，下一轮再试 */
        }
      }
      if (existsSync(dir)) {
        try {
          const hide = join(dir, '..', '.removed')
          mkdirSync(hide, { recursive: true })
          renameSync(dir, join(hide, wanted + '-' + stamp))
        } catch {
          /* 实在挪不走就留着，反正 index 里已经没有它了 */
        }
      }
    } catch (error) {
      // 删不掉就至少别把它从名单里抹掉，否则数据变孤儿。
      console.error('[dsh-fish-nursery] 删这只失败：', error)
      throw new Error('搬走这份数据时出错，先没删：' + String((error && error.message) || error))
    }
    // 注意：不能用 readFishIndex() 重读——它内部会 ensureFishIndex()，把旧 list 里
    // 每只鲸鲸的目录 mkdir 出来，刚搬走的空壳会被它重建。直接用开头读到的 idx 改。
    const idx2 = {
      ...idx,
      list: (Array.isArray(idx.list) ? idx.list : []).filter((f) => f.id !== wanted),
    }
    if (idx2.current === wanted) idx2.current = currentId
    saveFishIndex(idx2)
    return { id: wanted, trash, list: fishList() }
  }

  function fishList() {
    try {
      const idx = readFishIndex()
      return idx.list.map((f) => {
        let share = 100
        let day = 1
        try {
          const raw = JSON.parse(readFileSync(join(fishDirOf(f.id), 'fish.json'), 'utf8'))
          if (Number.isFinite(Number(raw.share))) share = normalizeShare(raw.share)
          if (raw.bornAt) day = Math.floor((Date.now() - raw.bornAt) / 86400000) + 1
        } catch {
          /* 没有就按默认 */
        }
        return { id: f.id, name: f.name, bornAt: f.bornAt, share, day, current: f.id === currentId }
      })
    } catch {
      return []
    }
  }

  const state = {
    reflecting: false,
    reflectError: null,
    lastAdded: [],
    dreaming: false,
    journaling: false,
    portrait: false,
    drawing: false,
    swimming: false,
    lastChunkTypes: [],
    lastFinish: null,
    lastError: null,
    // 主动开口：它自己想说一句的时候，写进 proactive 表，面板上亮小红点
    proactive: {
      lastTryAt: 0,
      lastError: null,
      saying: false,
    },
    // 参与工作：攒工具轨迹 → 定期让鲸鲸看一遍并写笔记
    watch: {
      buffer: [],
      reviewing: false,
      lastReviewAt: 0,
      lastError: null,
      lastVerdict: null,
      seen: 0,
      probe: null,
    },
    // 鱼缸：缸里两只鲸鲸偶尔聊一句
    tankChatter: {
      running: false,
      lastError: null,
      lastTryAt: 0,
    },
  }

  /* ---------------- 模型 ---------------- */

  function resolveRoute() {
    const model = store.global().model
    if (model && model.provider && model.model) return model
    try {
      const svc = typeof ctx.get === 'function' ? ctx.get('agentDefaultModel') : null
      const sel = svc && typeof svc.currentSelection === 'function' ? svc.currentSelection() : null
      if (sel && sel.provider && sel.model) return { provider: sel.provider, model: sel.model }
    } catch {
      /* 读不到默认模型就走下面的报错 */
    }
    return null
  }

  /** 给设置页看的一句"现在用哪个模型"。 */
  function routeLine() {
    const r = resolveRoute()
    if (!r) return '还没接上模型（先去主会话里选一次模型）'
    const model = store.global().model
    const own = !!(model && model.provider && model.model)
    return `${own ? '指定' : '跟随主会话'}：${r.model}`
  }

  /** 调模型并拼文本。system 优先走 options.system，不支持时降级拼进消息。
   *  onDelta：每个文本片段实时回调（流式用）；回调抛错不影响攒文本。 */
  async function callLLM({ system, messages, timeoutMs = CHAT_TIMEOUT_MS, onDelta = null }) {
    const llm = typeof ctx.get === 'function' ? ctx.get('llm') : null
    if (!llm || typeof llm.stream !== 'function') throw new Error('模型服务不可用（ctx.llm 没拿到）')
    const route = resolveRoute()
    if (!route) throw new Error('还没有可用的模型：先在新会话里选一次模型，或给鲸鲸指定一个')
    const stream = llm.stream({ provider: route.provider, model: route.model, system, messages })
    let text = ''
    let settled = false
    let finishReason = null
    let usage = null
    const seen = []
    const timer = setTimeout(() => {
      settled = true
    }, timeoutMs)
    try {
      for await (const chunk of stream) {
        if (settled) break
        if (!chunk) continue
        if (seen.length < 40) seen.push(String(chunk.type))
        if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
          text += chunk.text
          if (typeof onDelta === 'function') {
            try {
              onDelta(chunk.text)
            } catch {
              /* 前端断了就继续攒，别把整段回复弄丢 */
            }
          }
        }
        if (chunk.type === 'usage' && chunk.usage) usage = chunk.usage
        if (chunk.type === 'finish') {
          finishReason = chunk.reason || null
          break
        }
      }
    } catch (error) {
      state.lastError = String(error && error.message ? error.message : error)
      throw error
    } finally {
      clearTimeout(timer)
      state.lastChunkTypes = seen
      state.lastFinish = finishReason ? JSON.stringify(finishReason) : null
      // 用量按天记；拿不到 usage 就不写，不瞎猜数字
      if (usage) {
        try {
          store.addUsage(usage.inputTokens, usage.outputTokens)
        } catch (error) {
          state.lastError = '用量记账失败：' + String(error && error.message ? error.message : error)
        }
      }
    }
    if (finishReason && finishReason.kind === 'error') {
      const failure = finishReason.failure || {}
      state.lastError = String(failure.message || failure.code || '模型返回错误')
      throw new Error(state.lastError)
    }
    return text
  }

  function toMessages(turns, route) {
    const provider = route ? route.provider : 'unknown'
    const model = route ? route.model : 'unknown'
    return turns
      .filter((t) => (t.role === 'user' || t.role === 'assistant') && t.text)
      .map((t) =>
        t.role === 'assistant'
          ? {
              role: 'assistant',
              source: { kind: 'model', provider, model },
              content: [{ type: 'text', text: t.text }],
            }
          : { role: 'user', content: [{ type: 'text', text: t.text }] },
      )
  }

  /* ---------------- 参与工作：旁观主会话干活，然后写笔记 ---------------- */

  function watchConfig() {
    return normalizeWatch(store.global().watch)
  }

  function saveWatch(patch) {
    const next = normalizeWatch({ ...watchConfig(), ...(patch || {}) })
    store.saveGlobal({ watch: next })
    return next
  }

  /** 每日 token 限额（单位：千万 token）。0 = 不限。这是全局那份，所有鲸鲸共用。 */
  function saveBudget(patch) {
    const g = store.global()
    const next = normalizeBudget({ ...(g.budget || { dailyUnits: 1 }), ...(patch || {}) })
    store.saveGlobal({ budget: next })
    return next
  }

  /**
   * 当前该用哪个阶段/语气。
   * 锁定打开时用锁定的档位（只改说话方式，记忆与成长值照常累加）。
   */
  function resolveVoice() {
    const fish = store.fish()
    const counts = store.counts()
    const days = Math.max(0, Math.floor((Date.now() - fish.bornAt) / 86400000))
    const growth = growthOf({ counts, turns: store.turnCount(), days, speed: fish.growthSpeed })
    const userTurns = store.userTurnCount()
    const lock = normalizeVoiceLock(fish.voiceLock)
    if (lock.enabled) {
      const stage = lock.stage === null ? stageOf(growth.level, userTurns) : lock.stage
      const percent = lock.percent === null ? growth.percent : lock.percent
      return { stage, percent, growth, userTurns, locked: true, lock }
    }
    const stage = stageOf(growth.level, userTurns)
    return { stage, percent: growth.percent, growth, userTurns, locked: false, lock }
  }

  function saveVoiceLock(patch) {
    return store.saveVoiceLock(patch)
  }

  function briefValue(value, max) {
    let text = ''
    try {
      if (typeof value === 'string') text = value
      else text = JSON.stringify(value)
    } catch {
      text = String(value)
    }
    text = String(text || '').replace(/\s+/g, ' ').trim()
    return text.length > max ? text.slice(0, max) + '…' : text
  }

  function describeTool(exec, result) {
    // 实测 exec 的形状：{ token, callId, rootCallId, name, signal, agent, toolSet,
    //   deferContext, concludeTurn, arguments }——工具名在 name，参数在 arguments。
    // 实测 result 的形状：{ isError, content:[{type,text}], value }。
    const name = String((exec && exec.name) || '').trim()
    if (!name) return null
    const input = exec && exec.arguments !== undefined ? exec.arguments : exec && exec.input
    const failed = !!(result && result.isError === true)
    return { tool: name, args: briefValue(input, 200), ok: !failed, out: flattenToolOutput(result) }
  }

  /** 工具结果是 { isError, content:[{type,text}], value }，只取文字部分。 */
  function flattenToolOutput(result) {
    if (!result) return ''
    const content = result.content
    if (Array.isArray(content)) {
      const text = content
        .map((part) => (part && typeof part.text === 'string' ? part.text : ''))
        .filter(Boolean)
        .join(' ')
      if (text) return briefValue(text, 160)
    }
    if (result.value !== undefined) return briefValue(result.value, 160)
    return briefValue(result, 160)
  }

  /** 总开关：一开它就完全不干预（不旁观、不主动说、不往主会话递话）。 */
  function silentNow() {
    try {
      const s = store.global().silent
      return !!(s && s.enabled === true)
    } catch {
      return false
    }
  }

  function observeTool(exec, result) {
    if (silentNow()) return
    const cfg = watchConfig()
    if (!cfg.enabled) return
    const st = state.watch
    if (!st.probe) {
      try {
        st.probe = {
          execKeys: Object.keys(exec || {}).slice(0, 20),
          resultKeys: Object.keys(result || {}).slice(0, 20),
          resultSample: briefValue(result, 200),
        }
      } catch {
        st.probe = { error: 'probe failed' }
      }
    }
    const item = describeTool(exec, result)
    if (!item) return
    st.seen += 1
    st.buffer.push(item)
    if (st.buffer.length > 80) st.buffer.splice(0, st.buffer.length - 80)
    maybeReview()
  }

  function maybeReview() {
    const cfg = watchConfig()
    const st = state.watch
    if (!cfg.enabled || st.reviewing) return
    if (st.buffer.length < cfg.everyN) return
    if (budgetInfo().exceeded) {
      // 限额用完就别偷偷花额度；攒着，等明天或用户调高上限
      st.lastError = '今天的 token 限额用完了，观摩暂停（攒了 ' + st.buffer.length + ' 条）'
      return
    }
    const now = Date.now()
    if (now - (st.lastReviewAt || 0) < 60000) return
    // 一小时最多 cfg.maxPerHour 次，防止刷屏式观摩把额度烧光
    if (st.recentCount === undefined) st.recentCount = []
    st.recentCount = st.recentCount.filter((t) => now - t < 3600000)
    if (st.recentCount.length >= cfg.maxPerHour) return
    st.recentCount.push(now)
    st.lastReviewAt = now
    const batch = st.buffer.splice(0, cfg.everyN)
    void runReview(batch).catch(() => {})
  }

  async function runReview(batch) {
    const st = state.watch
    if (st.reviewing) return
    st.reviewing = true
    try {
      const prompt = buildWatchPrompt({ items: batch })
      const raw = await callLLM({
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
        timeoutMs: WATCH_TIMEOUT_MS,
      })
      const obj = parseJsonObject(raw)
      const verdict = String(obj.verdict || '').trim().slice(0, 400)
      if (!verdict) return
      const added = []
      for (const level of ['lesson', 'fact']) {
        const content = String(obj[level] || '').trim().slice(0, 240)
        if (!content || content.length < 4) continue
        if (store.isDuplicate(level, content)) continue
        const id = store.insert(level, {
          content,
          keywords: [],
          importance: level === 'lesson' ? 3 : 2,
          source: 'watch',
        })
        added.push({ id, level, content })
        if (level === 'lesson') store.milestone('first-watch-lesson', '看主人干活学会一条')
      }
      store.logReview({ verdict, count: batch.length, added })
      st.lastVerdict = verdict
      st.lastError = null
      // 第 8 条 A：它看完就说一句，写进它自己的面板，侧栏亮红点。
      // 面板上那一句是"它说的话"，所以优先用 lesson（它学到的那句），verdict 是旁白，只做兜底。
      const said = String(parsed.lesson || parsed.verdict || verdict || '').trim()
      if (said) store.addProactive(said.slice(0, 80))
    } catch (error) {
      st.lastError = String((error && error.message) || error)
    } finally {
      st.reviewing = false
    }
  }

  /* ---------------- 成长 ---------------- */

  /* ---------------- 每日 token 限额 ---------------- */

  /** 今日用量 vs 上限。单位「千万 token」：dailyUnits=1 → 1000 万。0 = 不限。 */
  function budgetInfo() {
    const fish = store.fish()
    const g = store.global()
    const budget = g.budget || { dailyUnits: 1 }
    const usage = store.usageToday()
    const used = usage.input + usage.output
    // 全局那份口粮，按这只鲸鲸的配比切一块给它；dailyUnits = 0 表示这一天不限量
    const units = Number(budget.dailyUnits) || 0
    const total = Math.round(units * 1e7)
    const share = typeof fish.share === 'number' ? fish.share : 100
    const unlimited = units <= 0
    const limit = unlimited ? 0 : Math.round((total * share) / 100)
    return {
      dailyUnits: units,
      total,
      share,
      limit,
      unlimited,
      used,
      input: usage.input,
      output: usage.output,
      day: usage.day,
      exceeded: !unlimited && used >= limit,
    }
  }

  function budgetLine() {
    const b = budgetInfo()
    if (b.unlimited) return '今日不限量'
    if (!b.limit) return '这条鲸鲸今天分不到口粮（配比 0%）'
    const pct = Math.min(100, Math.round((b.used / b.limit) * 100))
    return `今日已用 ${(b.used / 1e4).toFixed(1)} 万 / ${(b.limit / 1e4).toFixed(0)} 万（${pct}%）`
  }

  function snapshotData() {
    const fish = store.fish()
    const counts = store.counts()
    const days = Math.max(0, Math.floor((Date.now() - fish.bornAt) / 86400000))
    const turns = store.turnCount()
    const userTurns = store.userTurnCount()
    const growth = growthOf({ counts, turns, days, speed: fish.growthSpeed })
    const rv = resolveVoice()
    const stage = rv.stage
    const memories = {}
    for (const level of LEVELS) {
      memories[level] = store.list(level).map((m) => ({
        id: m.id,
        content: m.content,
        importance: m.importance,
        keywords: m.keywords,
        updatedAt: m.updatedAt,
      }))
    }
    const lastDream = store.lastDreamLog()
    return {
      ok: true,
      fish: {
        id: currentId,
        name: fish.name,
        bornAt: fish.bornAt,
        day: days + 1,
        model: store.global().model,
        share: fish.share,
      },
      fishes: fishList(),
      siblings: siblingDigest(),
      growth,
      stage: { index: stage, name: STAGE_NAMES[stage] },
      voice: (() => {
        const v = voiceOf(stage, rv.percent)
        return { sub: v.sub, name: v.name, locked: rv.locked, percent: rv.percent, lock: rv.lock }
      })(),
      roe: { openAt: ROE_OPEN_AT, userTurns, hatched: !roeOf(userTurns) },
      counts,
      memories,
      levelLabels: LEVEL_LABEL,
      turns: store.recentTurns(MAX_TURNS_IN_SNAPSHOT),
      journal: store.journal(12),
      milestones: store.milestones(),
      lastDream: lastDream
        ? { at: lastDream.run_at, summary: lastDream.summary || '' }
        : null,
      reflect: { running: state.reflecting, error: state.reflectError, lastAdded: state.lastAdded },
      budget: { ...budgetInfo(), line: budgetLine() },
      direction: fish.direction,
      journalToday: store.hasJournalToday(),
      growthSpeed: fish.growthSpeed,
      watch: {
        ...watchConfig(),
        buffered: state.watch.buffer.length,
        seen: state.watch.seen,
        reviewing: state.watch.reviewing,
        lastVerdict: state.watch.lastVerdict,
        lastError: state.watch.lastError,
      },
      debug: { chunkTypes: state.lastChunkTypes, finish: state.lastFinish, lastError: state.lastError },
      unread: store.unreadCount(),
      proactive: store.recentProactive(12),
      proactiveConf: fish.proactive,
      speak: fish.speak,
      silent: store.global().silent,
      proactiveState: {
        today: store.proactiveToday(),
        lastTryAt: state.proactive.lastTryAt,
        lastError: state.proactive.lastError,
      },
      maxTurns: MAX_TURNS_IN_SNAPSHOT,
    }
  }

  /* ---------------- 对话 ---------------- */

  async function chat(rawText, { onDelta = null } = {}) {
    const text = String(rawText || '').trim()
    if (!text) throw new Error('说点什么再发')
    if (text.length > 2000) throw new Error('一次说太多了，拆短一点')

    // 流式回显时把笔记标记挡住，别让它在正文里闪一下
    const filter = typeof onDelta === 'function' ? makeNoteFilter(onDelta) : null

    const prevUserTurns = store.userTurnCount()
    store.appendTurn('user', text)
    store.backup()
    const counts = store.counts()
    const fish = store.fish()
    const days = Math.max(0, Math.floor((Date.now() - fish.bornAt) / 86400000))
    const turns = store.turnCount()
    const userTurns = prevUserTurns + 1
    const growth = growthOf({ counts, turns, days, speed: fish.growthSpeed })
    const rv = resolveVoice()
    const stage = rv.stage

    let reply = ''
    try {
      if (stage === 0) {
        // 鱼子酱：还发不出人话，只会「哦鲸鲸」，语气全在标点上。
        reply = respondAsRoe(text)
        if (typeof onDelta === 'function') {
          try {
            onDelta(reply)
          } catch {
            /* 前端不在就照常返回 */
          }
        }
      } else if (budgetInfo().exceeded) {
        // 限额用完：不调模型，直接说清为什么，别让它装傻
        reply = '今天的饭（token）吃完了……明天再跟我说吧。'
        state.lastError = '每日 token 限额已用完：' + budgetLine()
        if (typeof onDelta === 'function') {
          try {
            onDelta(reply)
          } catch {
            /* 前端不在就照常返回 */
          }
        }
      } else {
        const hits = store.search(text, 6)
        const voice = voiceOf(stage, rv.percent)
        // 上次说话的时间：从历史里取，不额外记账（要排除刚插进去的那条）
        const cutoff = Date.now() - 500
        const prevTurns = store.recentTurns(4)
        const lastAt =
          prevTurns
            .map((t) => t.ts)
            .filter((ts) => Number(ts) > 0 && Number(ts) < cutoff)
            .sort((a, b) => b - a)[0] || 0
        const system = buildSystem({
          level: growth.level,
          stage,
          day: days + 1,
          memories: hits,
          memoryCount: counts.total,
          voice,
          direction: fish.direction,
          style: fish.style,
          name: fish.name,
          now: Date.now(),
          lastAt,
          edits: store.recentEdits(3),
          siblings: siblingDigest(),
        })
        const history = store.recentTurns(24)
        const messages = toMessages(history, resolveRoute())
        if (!messages.length || messages[messages.length - 1].role !== 'user') {
          messages.push({ role: 'user', content: [{ type: 'text', text }] })
        }
        reply = await callLLM({
          system,
          messages,
          onDelta: filter ? (chunk) => filter.push(chunk) : null,
        })
      }
    } catch (error) {
      // 模型挂了也要留一条痕：把这条错误记进 turns，前端能看见，而不是空等。
      const msg = String((error && error.message) || error)
      store.appendTurn('assistant', '……（没接上话：' + msg + '）')
      throw new Error(msg)
    }
    if (filter) filter.end()
    const parsed = parseNotes(reply)
    reply = parsed.text
    if (!reply) {
      reply = '……（这次没说出话）'
    }
    // 它给自己改名（标记已在 parseNotes 里抽出来、并从正文剥掉）
    let renamed = ''
    try {
      if (parsed.rename) {
        const next = store.saveName(parsed.rename)
        if (next && next !== fish.name) {
          renamed = next
          store.milestone('rename', '第一次给自己改名')
        }
      }
    } catch {
      /* 改名失败不影响说话 */
    }
    store.appendTurn('assistant', reply)
    state.lastAdded = []
    const added = applyNotes(parsed.notes)

    // 里程碑：第一次真正说上话；鱼子酱破壳
    if (store.turnCount() >= 2) store.milestone('first-chat', '第一次说上话')
    if (prevUserTurns < ROE_OPEN_AT && userTurns >= ROE_OPEN_AT) {
      store.milestone('hatch', '破壳：第一次开口说人话')
    }

    // 后台跑，不拖慢这一轮：睡前日记、成年自述、成年后自己画自己、整理笔记本
    void maybeJournal().catch(() => {})
    void maybeSelfPortrait().catch(() => {})
    void maybeSelfDrawing().catch(() => {})
    void maybeSelfSwim().catch(() => {})
    maybeDream()

    return { ok: true, reply, added, renamed, stage, turns: store.recentTurns(MAX_TURNS_IN_SNAPSHOT) }
  }

  /* ---------------- 它自己的笔记（回复里的标记） ---------------- */

  /** 流式时挡住 [[记:…]]，避免标记在正文里闪一下。 */
  function makeNoteFilter(onDelta) {
    let pending = ''
    function flush(final) {
      if (!pending) return
      const at = pending.lastIndexOf('[[')
      if (!final && at >= 0 && !pending.slice(at).includes(']]') && pending.length - at < 80) return
      const out = pending.replace(NOTE_RE, '').replace(RENAME_RE, '')
      pending = ''
      if (out) {
        try {
          onDelta(out)
        } catch {
          /* 前端断了不影响后面 */
        }
      }
    }
    return {
      push(chunk) {
        pending += String(chunk || '')
        flush(false)
      },
      end() {
        flush(true)
      },
    }
  }

  /** 把回复里的 [[记:层级|内容]] 与 [[改名:…]] 解析出来，并从正文里剥掉。 */
  function parseNotes(raw) {
    const text = String(raw || '')
    const notes = []
    NOTE_RE.lastIndex = 0
    let m
    while ((m = NOTE_RE.exec(text)) !== null) {
      const level = String(m[1] || '').toLowerCase()
      const content = String(m[2] || '').trim()
      if (LEVELS.includes(level) && content) notes.push({ level, content: content.slice(0, 240) })
    }
    RENAME_RE.lastIndex = 0
    const rn = RENAME_RE.exec(text)
    const rename = rn ? String(rn[1] || '').trim() : ''
    const cleaned = text
      .replace(NOTE_RE, '')
      .replace(RENAME_RE, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
    NOTE_RE.lastIndex = 0
    RENAME_RE.lastIndex = 0
    return { text: cleaned, notes: notes.slice(0, 2), rename }
  }

  /** 它没给关键词，就从内容里切几个词，免得以后搜不到。 */
  function autoKeywords(content) {
    const pieces = String(content)
      .split(/[，,。.、；;：:！!？?\s（）()「」“”"'’]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2 && s.length <= 8)
    return Array.from(new Set(pieces)).slice(0, 6)
  }

  /** 把解析出来的笔记写进它自己的库。 */
  function applyNotes(notes) {
    const added = []
    for (const note of notes || []) {
      const content = String(note.content || '').trim()
      if (content.length < 4) continue
      if (store.isDuplicate(note.level, content)) continue
      const id = store.insert(note.level, {
        content,
        keywords: autoKeywords(content),
        importance: note.level === 'soul' ? 3 : 2,
        source: 'self',
      })
      added.push({ id, level: note.level, content })
      if (note.level === 'lesson') store.milestone('first-lesson', '学会了第一条')
      if (note.level === 'topic') store.milestone('first-topic', '有了第一个话题')
    }
    if (added.length) {
      store.milestone('first-memory', '第一次自己记住')
      state.lastAdded = added
    }
    return added
  }

  /* ---------------- 睡前日记 / 成年自述 ---------------- */

  /** 当天说过几句、还没写过日记，就让它记一句。写不出来就跳过，不强制。 */
  async function maybeJournal() {
    if (state.journaling) return null
    if (store.hasJournalToday()) return null
    if (store.userTurnCount() < 3) return null
    if (budgetInfo().exceeded) return null
    state.journaling = true
    try {
      const fish = store.fish()
      const days = Math.max(0, Math.floor((Date.now() - fish.bornAt) / 86400000))
      const rv = resolveVoice()
      const lines = store
        .recentTurns(12)
        .filter((t) => t.role === 'user')
        .map((t) => '- ' + t.text)
        .join('\n')
      const raw = await callLLM({
        messages: [
          {
            role: 'user',
            content: [{ type: 'text', text: buildJournalPrompt({ day: days + 1, stage: rv.stage, lines }) }],
          },
        ],
        timeoutMs: JOURNAL_TIMEOUT_MS,
      })
      let text = String(raw || '').trim()
      text = text.replace(/^["「『]/, '').replace(/["」』]$/, '').trim()
      if (!text || text === '(空)' || text === '（空）' || text.length < 4) return null
      store.writeJournal(text.slice(0, 120))
      return text
    } catch (error) {
      state.lastError = '写日记失败：' + String((error && error.message) || error)
      return null
    } finally {
      state.journaling = false
    }
  }

  /** 长到成年、且 soul 里还没有它自己写的那条，就让它写一次。 */
  async function maybeSelfPortrait() {
    if (state.portrait) return null
    const rv = resolveVoice()
    if (rv.growth.level < 3) return null
    const all = store.allMemories()
    if (all.some((m) => m.level === 'soul' && m.source === 'self')) return null
    if (budgetInfo().exceeded) return null
    state.portrait = true
    try {
      const raw = await callLLM({
        messages: [
          { role: 'user', content: [{ type: 'text', text: buildSelfPrompt({ memories: all, count: all.length }) }] },
        ],
        timeoutMs: PORTRAIT_TIMEOUT_MS,
      })
      let text = String(raw || '').trim()
      text = text.replace(/^["「『]/, '').replace(/["」』]$/, '').trim()
      if (!text || text.length < 4) return null
      const content = text.slice(0, 120)
      if (store.isDuplicate('soul', content)) return null
      store.insert('soul', {
        content,
        keywords: autoKeywords(content).concat(['自我', '成年', '鲸鲸']).slice(0, 8),
        importance: 4,
        source: 'self',
      })
      store.milestone('self-portrait', '第一次写下自己是谁')
      return content
    } catch (error) {
      state.lastError = '写自己失败：' + String((error && error.message) || error)
      return null
    } finally {
      state.portrait = false
    }
  }

  /**
   * 成年之后，让它用 SVG 给自己画个样子。画完就是它在鱼缸里的身体。
   * 只画一次：已经画过就不再问（它想改画得等以后加接口）。
   */
  async function maybeSelfDrawing({ force = false } = {}) {
    if (state.drawing) return null
    const rv = resolveVoice()
    if (!force && rv.growth.level < 3) return null
    const fish = store.fish()
    if (fish.drawing) return null
    if (!resolveRoute()) return null
    if (budgetInfo().exceeded) return null
    state.drawing = true
    try {
      const memories = store.allMemories()
      const notes = memories.filter((m) => m.level !== 'rules').slice(0, 8)
      const sayRow = store.recentProactive(1)[0]
      const raw = await callLLM({
        system: '你只会回一段 SVG 代码，不写别的。',
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: buildDrawingPrompt({
                  name: fish.name,
                  day: dayOf(fish.bornAt),
                  notes,
                  say: sayRow ? sayRow.text : '',
                }),
              },
            ],
          },
        ],
        timeoutMs: PORTRAIT_TIMEOUT_MS,
      })
      const svg = sanitizeSvg(raw)
      if (!svg) {
        state.lastError = '画自己：它回的东西里没有能用的 SVG'
        return null
      }
      const drawing = store.saveDrawing(svg)
      store.milestone('self-drawn', '第一次画了自己')
      return drawing
    } catch (error) {
      state.lastError = '画自己失败：' + String((error && error.message) || error)
      return null
    } finally {
      state.drawing = false
    }
  }

  /**
   * 长大之后，让它自己定一条游动路线。它给几个点，前端连成环线，它照着游。
   * 只定一次：已经定过就不再问。
   */
  async function maybeSelfSwim({ force = false } = {}) {
    if (state.swimming) return null
    const rv = resolveVoice()
    if (!force && rv.growth.level < 3) return null
    const fish = store.fish()
    if (fish.swimPath && fish.swimPath.length >= 3) return null
    if (!resolveRoute()) return null
    if (budgetInfo().exceeded) return null
    state.swimming = true
    try {
      const notes = store.allMemories().filter((m) => m.level !== 'rules').slice(0, 5)
      const sayRow = store.recentProactive(1)[0]
      const raw = await callLLM({
        system: '你只会回一个 JSON 对象，不写别的。',
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: buildSwimPrompt({
                  name: fish.name,
                  day: dayOf(fish.bornAt),
                  notes,
                  say: sayRow ? sayRow.text : '',
                }),
              },
            ],
          },
        ],
        timeoutMs: PROACTIVE_TIMEOUT_MS,
      })
      const obj = parseJsonObject(raw)
      const points = normalizeSwimPath(obj && obj.points)
      if (!points.length) {
        state.lastError = '定路线：它给的点不够三个'
        return null
      }
      const out = store.saveSwimPath(points, obj.speed)
      store.milestone('self-swim', '第一次自己决定怎么游')
      return out
    } catch (error) {
      state.lastError = '定路线失败：' + String((error && error.message) || error)
      return null
    } finally {
      state.swimming = false
    }
  }

  /* ---------------- 导出 ---------------- */
  /** 把整条鲸鲸写成一份 markdown：记忆、日记、里程碑、最近对话。 */
  function exportMarkdown(dir) {
    mkdirSync(dir, { recursive: true })
    const fish = store.fish()
    const counts = store.counts()
    const rv = resolveVoice()
    const now = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    const days = Math.max(1, Math.floor((Date.now() - fish.bornAt) / 86400000) + 1)
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
    const lines = []
    lines.push(`# 鲸鲸 · ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`)
    lines.push('')
    lines.push(`- 出生第 ${days} 天`)
    lines.push(`- 阶段：${STAGE_NAMES[rv.stage]}（Lv.${rv.growth.level}，${Math.round(rv.growth.percent * 100)}%）`)
    lines.push(`- 笔记本：${counts.total} 条`)
    if (fish.direction) lines.push(`- 成长方向：${fish.direction}`)
    lines.push('')

    const all = store.allMemories()
    for (const level of LEVELS) {
      const items = all.filter((m) => m.level === level && m.status !== 'archived')
      if (!items.length) continue
      lines.push(`## ${LEVEL_LABEL[level]}（${items.length}）`)
      lines.push('')
      for (const m of items) {
        const d = new Date(m.created_at || now)
        lines.push(`- ${m.content}  *${pad(d.getMonth() + 1)}/${pad(d.getDate())}*`)
      }
      lines.push('')
    }

    let journal = []
    try {
      journal = store.db.prepare('SELECT ts, text FROM journal ORDER BY id DESC LIMIT 200').all()
    } catch {
      /* 没有日记表就算了 */
    }
    if (journal.length) {
      lines.push(`## 日记（${journal.length}）`)
      lines.push('')
      for (const j of journal.reverse()) {
        const d = new Date(j.ts)
        lines.push(`- **${pad(d.getMonth() + 1)}/${pad(d.getDate())}** ${j.text}`)
      }
      lines.push('')
    }

    const miles = store.milestones()
    if (miles.length) {
      lines.push(`## 里程碑（${miles.length}）`)
      lines.push('')
      for (const m of miles) {
        const d = new Date(m.ts)
        lines.push(`- **${pad(d.getMonth() + 1)}/${pad(d.getDate())}** ${m.label}`)
      }
      lines.push('')
    }

    const turns = store.recentTurns(200)
    if (turns.length) {
      lines.push(`## 最近的对话（${turns.length} 句）`)
      lines.push('')
      for (const t of turns) {
        lines.push(t.role === 'user' ? `**主人**：${t.text}` : `**鲸鲸**：${t.text}`)
        lines.push('')
      }
    }

    const file = join(dir, `鲸鲸-${stamp}.md`)
    writeFileSync(file, lines.join('\n'), 'utf8')
    return file
  }

  /* ---------------- 反思（旧版：每轮额外调一次模型。已被「回复里的笔记标记」取代，保留备查） ---------------- */

  async function reflect(userText, botText) {
    if (state.reflecting) return
    state.reflecting = true
    state.reflectError = null
    if (budgetInfo().exceeded) {
      // 限额用完：这一轮不反思，但要留痕（下次打开设置能看到）
      state.reflectError = '今天的 token 限额用完了，这一轮没记东西'
      state.reflecting = false
      return
    }
    try {
      const all = store.allMemories()
      const prompt = buildReflectPrompt({
        userText,
        botText,
        existing: all.slice(0, 12),
        memoryCount: all.length,
      })
      let raw = ''
      try {
        raw = await callLLM({
          messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
          timeoutMs: REFLECT_TIMEOUT_MS,
        })
      } catch (error) {
        state.reflectError = '反思调用失败：' + String((error && error.message) || error)
        return
      }
      const list = parseJsonArray(raw)
      const added = []
      for (const item of list.slice(0, 2)) {
        if (!item || typeof item !== 'object') continue
        const level = LEVELS.includes(item.level) ? item.level : 'fact'
        const content = String(item.content || '').trim().slice(0, 240)
        if (!content || content.length < 4) continue
        if (store.isDuplicate(level, content)) continue
        const keywords = Array.isArray(item.keywords)
          ? item.keywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 10)
          : []
        const importance = Math.min(4, Math.max(1, Number(item.importance) || 2))
        const id = store.insert(level, {
          content,
          keywords,
          importance,
          source: 'reflect',
        })
        added.push({ id, level, content })
        if (level === 'lesson') store.milestone('first-lesson', '学会了第一条')
        if (level === 'topic') store.milestone('first-topic', '有了第一个话题')
      }
      if (added.length) {
        store.milestone('first-memory', '第一次自己记住')
        state.lastAdded = added
      }
    } finally {
      state.reflecting = false
    }
  }

  /* ---------------- dream（整理笔记本） ---------------- */

  async function runDream({ force = false } = {}) {
    if (state.dreaming) return { ok: false, skipped: '上一轮整理还没跑完' }
    const fish = store.fish()
    const all = store.allMemories()
    if (!force) {
      if (all.length < 10) return { ok: false, skipped: '记忆还太少（' + all.length + ' 条），先不整理' }
      if (Date.now() - fish.lastDream < 10 * 3600000) return { ok: false, skipped: '今天已经整理过了' }
    }
    state.dreaming = true
    try {
      const prompt = buildDreamPrompt(all.slice(0, 60))
      const raw = await callLLM({
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
        timeoutMs: DREAM_TIMEOUT_MS,
      })
      const list = parseJsonArray(raw)
      const changes = []
      for (const item of list.slice(0, 6)) {
        if (!item || typeof item.id !== 'string') continue
        if (item.action === 'archive' || item.action === 'stale') {
          const ok = store.update(item.id, { status: item.action === 'archive' ? 'archived' : 'stale' })
          if (ok) changes.push({ id: item.id, action: item.action, reason: String(item.reason || '') })
        }
      }
      if (changes.length) {
        store.logDream('整理 ' + changes.length + ' 条', changes)
        store.milestone('first-dream', '第一次整理笔记本')
      } else {
        store.logDream('看了一遍，不用动', [])
      }
      const f = store.fish()
      f.lastDream = Date.now()
      store.saveFish(f)
      return { ok: true, changes }
    } catch (error) {
      return { ok: false, error: String((error && error.message) || error) }
    } finally {
      state.dreaming = false
    }
  }

  let dreamKicked = false
  function maybeDream() {
    if (dreamKicked) return
    dreamKicked = true
    const fish = store.fish()
    if (Date.now() - fish.lastDream < 10 * 3600000) return
    if (store.counts().total < 10) return
    if (budgetInfo().exceeded) {
      state.lastError = '今天的 token 限额用完了，梦先不做'
      return
    }
    void runDream().catch(() => {})
  }

  /* ---------------- 主动开口 ---------------- */

  /** 该不该让它主动说一句：开关、深夜、当天额度、间隔、token。 */
  function proactiveDue(now = Date.now()) {
    if (silentNow()) return { ok: false, why: '总开关关着（不让它干预）' }
    const fish = store.fish()
    const conf = fish.proactive || { enabled: false, perDay: 1, minGapHours: 6 }
    if (!conf.enabled) return { ok: false, why: '主动开口没开' }
    const hour = new Date(now).getHours()
    if (hour >= 23 || hour < 7) return { ok: false, why: '深夜不打扰' }
    if (store.proactiveToday(now) >= conf.perDay) return { ok: false, why: '今天已经说过 ' + conf.perDay + ' 句了' }
    const last = store.recentTurns(1)
    const lastAt = last.length ? last[0].ts : 0
    const gapH = lastAt ? (now - lastAt) / 3600000 : 999
    if (gapH < conf.minGapHours) {
      return { ok: false, why: '刚聊过（' + gapH.toFixed(1) + ' 小时前）' }
    }
    if (budgetInfo().exceeded) return { ok: false, why: '今天 token 用完了' }
    if (!resolveRoute()) return { ok: false, why: '没有可用的模型' }
    return { ok: true, gapH, conf }
  }

  async function saySomething({ force = false } = {}) {
    if (state.proactive.saying) return { ok: false, why: '它正在想' }
    const fish = store.fish()
    const conf = fish.proactive || { enabled: false, perDay: 1, minGapHours: 6 }
    let gapH = 999
    if (!force) {
      const due = proactiveDue()
      if (!due.ok) return { ok: false, why: due.why }
      gapH = due.gapH
    } else {
      const last = store.recentTurns(1)
      gapH = last.length ? (Date.now() - last[0].ts) / 3600000 : 999
      if (budgetInfo().exceeded) return { ok: false, why: '今天 token 用完了' }
    }
    state.proactive.saying = true
    state.proactive.lastError = null
    try {
      const rv = resolveVoice()
      const day = Math.max(0, Math.floor((Date.now() - fish.bornAt) / 86400000)) + 1
      const hour = new Date().getHours()
      const prompt = buildProactivePrompt({
        stage: rv.stage,
        day,
        memories: store.allMemories(),
        hoursSince: Math.max(1, Math.round(gapH)),
        lateNight: hour >= 23 || hour < 7,
      })
      const text = await callLLM({
        system: prompt,
        messages: [{ role: 'user', content: [{ type: 'text', text: '（现在没人说话，你自己待着）' }] }],
        timeoutMs: PROACTIVE_TIMEOUT_MS,
      })
      const clean = String(text || '')
        .replace(/^["“'「]+|["”'」]+$/g, '')
        .trim()
        .slice(0, 200)
      if (!clean) throw new Error('它这次没想出要说什么')
      store.addProactive(clean)
      return { ok: true, text: clean, conf }
    } catch (error) {
      state.proactive.lastError = String((error && error.message) || error)
      return { ok: false, why: state.proactive.lastError }
    } finally {
      state.proactive.saying = false
      state.proactive.lastTryAt = Date.now()
    }
  }

  /** 定时器里跑：条件不满足就安静地跳过。 */
  async function tickProactive() {
    try {
      const due = proactiveDue()
      if (!due.ok) return
      await saySomething({})
    } catch (error) {
      console.error('[dsh-fish-nursery] 主动开口失败：', error)
    }
  }

  /* ---------------- 鱼缸 ---------------- */

  function hashInt(str) {
    let h = 2166136261
    const s = String(str || 'first')
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    return Math.abs(h)
  }

  /** 每条鲸鲸的游动参数：由 id 算出来，稳定，不用存盘。 */
  function swimParams(id) {
    const h = hashInt(id)
    const r = (mod) => (h % mod) / mod
    return {
      speed: Number((0.7 + r(1000) * 0.6).toFixed(2)),
      depth: Number((0.26 + r(997) * 0.44).toFixed(2)),
      phase: Number((r(991) * 6.283).toFixed(2)),
      tail: Number((0.8 + r(983) * 0.5).toFixed(2)),
      dir: h % 2 === 0 ? 1 : -1,
    }
  }

  function dayOf(bornAt) {
    return Math.max(1, Math.floor((Date.now() - (Number(bornAt) || Date.now())) / 86400000) + 1)
  }

  function tankState() {
    const tank = store.tank()
    const idx = readFishIndex()
    const fishes = (idx.list || []).map((f) => ({
      id: f.id,
      name: f.name || '鲸鲸',
      day: dayOf(f.bornAt),
      current: f.id === idx.current,
      swim: swimParams(f.id),
      // 成年后它自己画的形象；没有就画默认的小鲸鱼
      drawing: peekFish(f.id).drawing || '',
      // 它自己定的游动路线（0–1 点），空数组 = 走默认的横穿
      swimPath: peekFish(f.id).swimPath || [],
      swimSpeed: peekFish(f.id).swimSpeed || 1,
    }))
    return { tank, fishes, chats: store.tankChats(80) }
  }

  function chatterDue(now = Date.now()) {
    if (silentNow()) return { ok: false, why: '总开关关着（不让它干预）' }
    const conf = store.tank().chatter
    if (!conf.enabled) return { ok: false, why: '缸里的聊天关着' }
    const list = readFishIndex().list || []
    if (list.length < 2) return { ok: false, why: '缸里只有一条鲸鲸，它没人说话' }
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    const today = store.tankChats(200).filter((c) => c.ts >= start.getTime()).length
    if (today >= conf.perDay) return { ok: false, why: '今天缸里已经说过 ' + today + ' 句' }
    const last = store.tankChats(1)[0]
    if (last && now - last.ts < conf.everyMin * 60000) {
      const min = Math.round((now - last.ts) / 60000)
      return { ok: false, why: '刚聊过（' + min + ' 分钟前）' }
    }
    if (budgetInfo().exceeded) return { ok: false, why: '今天 token 用完了' }
    if (!resolveRoute()) return { ok: false, why: '没有可用的模型' }
    return { ok: true, conf }
  }

  /** 缸里两条鲸鲸碰一句。一次调用生成一来一回，省一半钱。 */
  async function chatterOnce({ force = false } = {}) {
    if (state.tankChatter.running) return { ok: false, why: '它们正在说话' }
    if (!force) {
      const due = chatterDue()
      if (!due.ok) return { ok: false, why: due.why }
    } else if (budgetInfo().exceeded) {
      return { ok: false, why: '今天 token 用完了' }
    }
    const list = (readFishIndex().list || []).slice()
    if (list.length < 2) return { ok: false, why: '缸里只有一条鲸鲸，等再养一条' }
    state.tankChatter.running = true
    state.tankChatter.lastError = null
    try {
      const a = list[Math.floor(Math.random() * list.length)]
      const rest = list.filter((f) => f.id !== a.id)
      const b = rest[Math.floor(Math.random() * rest.length)]
      const pa = peekFish(a.id)
      const pb = peekFish(b.id)
      // 缸里最近说过的话：各自只看得到对方说的（自己的话进上下文只会把它自己当别人）
      const history = store.tankChats(40)
      const recentA = tankContextFor(history, { selfId: a.id, limit: 6, maxChars: 420, oneMax: 60 })
      const recentB = tankContextFor(history, { selfId: b.id, limit: 6, maxChars: 420, oneMax: 60 })
      const prompt = buildTankChatPrompt({
        a: { name: a.name, day: dayOf(a.bornAt), note: (pa.notes || [])[0] || '', say: pa.say || '', recent: recentA },
        b: { name: b.name, day: dayOf(b.bornAt), note: (pb.notes || [])[0] || '', say: pb.say || '', recent: recentB },
      })
      const raw = await callLLM({
        system: '你在写鱼缸里两只小鲸鲸的对话。只输出要求的 JSON，不要解释。',
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
        timeoutMs: TANK_TIMEOUT_MS,
      })
      const parsed = parseJsonObject(raw) || {}
      const clean = (v) => String(v || '').replace(/^["“'「]+|["”'」]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 60)
      const lineA = clean(parsed.a)
      const lineB = clean(parsed.b)
      if (!lineA && !lineB) throw new Error('这次它们没聊出什么')
      const added = []
      if (lineA) added.push(store.addTankChat({ fromId: a.id, fromName: a.name, toId: b.id, toName: b.name, text: lineA }))
      if (lineB) added.push(store.addTankChat({ fromId: b.id, fromName: b.name, toId: a.id, toName: a.name, text: lineB }))
      return { ok: true, chats: added.filter(Boolean), pair: [a.name, b.name] }
    } catch (error) {
      state.tankChatter.lastError = String((error && error.message) || error)
      return { ok: false, why: state.tankChatter.lastError }
    } finally {
      state.tankChatter.running = false
      state.tankChatter.lastTryAt = Date.now()
    }
  }

  async function tickTank() {
    try {
      const due = chatterDue()
      if (!due.ok) return
      await chatterOnce({})
    } catch (error) {
      console.error('[dsh-fish-nursery] 缸里说话失败：', error)
    }
  }

  /* ---------------- 旁观：主会话每次工具调用都过这里 ---------------- */

  try {
    ctx.on('tools/result', (exec, result) => {
      try {
        observeTool(exec, result)
      } catch (error) {
        console.error('[dsh-fish-nursery] 旁观失败：', error)
      }
    })
  } catch (error) {
    console.error('[dsh-fish-nursery] 挂不上 tools/result：', error)
  }

  // 每 15 分钟看一眼：该不该主动说一句。条件不满足就静默跳过，不打扰任何人。
  try {
    ctx.effect(() => {
      const timer = setInterval(() => {
        void tickProactive()
      }, PROACTIVE_TICK_MS)
      return () => {
        try {
          clearInterval(timer)
        } catch {
          /* 已清 */
        }
      }
    }, 'dsh-fish-nursery: proactive ticker')
  } catch (error) {
    console.error('[dsh-fish-nursery] 主动开口定时器没挂上：', error)
  }

  // 每 3 分钟看一眼：缸里两条鲸鲸该不该聊一句。条件不满足就静默跳过。
  try {
    ctx.effect(() => {
      const timer = setInterval(() => {
        void tickTank()
      }, TANK_TICK_MS)
      return () => {
        try {
          clearInterval(timer)
        } catch {
          /* 已清 */
        }
      }
    }, 'dsh-fish-nursery: tank ticker')
  } catch (error) {
    console.error('[dsh-fish-nursery] 鱼缸定时器没挂上：', error)
  }

  // 工具：主人在主会话里让改缸（放水草、挪石头、开气泡）
  try {
    ctx.inject(['tools'], (toolsCtx) => {
      const tools = toolsCtx.tools
      if (!tools || typeof tools.register !== 'function') return
      const def = {
        name: 'fish_tank',
        description:
          '改「鱼缸」页面里的摆设（鲸鲸插件侧栏第二项）。主人说「往缸里放一丛水草」「把石头挪到右边」「加个牌子写…」时用它。坐标 0–1 归一化：x 越小越靠左，y 越大越靠底。',
        parameters: {
          type: 'object',
          properties: {
            action: { type: 'string', description: 'list 看缸里有什么 / add 放一个 / move 挪 / remove 拿走 / clear 清空 / set 调速度与气泡' },
            kind: { type: 'string', description: 'add 用：' + DECOR_KINDS.join(' / ') },
            id: { type: 'string', description: 'move / remove 用：物件 id（先 list）' },
            x: { type: 'number', description: '横向 0–1' },
            y: { type: 'number', description: '纵向 0–1（0 是水面，1 是底砂）' },
            scale: { type: 'number', description: '大小 0.3–2.5，默认 1' },
            text: { type: 'string', description: 'label 的文字' },
            speed: { type: 'number', description: 'set 用：游动速度 0.2–2' },
            bubbles: { type: 'boolean', description: 'set 用：气泡开/关' },
            chatter: { type: 'boolean', description: 'set 用：缸里鲸鲸之间聊不聊' },
          },
          required: ['action'],
        },
        output: {
          schema: { type: 'object', properties: {}, additionalProperties: true },
          render: (_args, value) => [
            { type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) },
          ],
        },
        execute: async (args) => {
          const a = args || {}
          const action = String(a.action || 'list')
          if (action === 'list') {
            const st = tankState()
            return {
              ok: true,
              decor: st.tank.decor,
              speed: st.tank.speed,
              bubbles: st.tank.bubbles,
              chatter: st.tank.chatter,
              fishes: st.fishes.map((f) => ({ name: f.name, day: f.day })),
            }
          }
          if (action === 'add') {
            const item = store.tankAdd({
              kind: a.kind,
              x: a.x,
              y: a.y,
              scale: a.scale,
              text: a.text,
            })
            return { ok: true, added: item, hint: '已经放进缸里了，刷新面板就能看到' }
          }
          if (action === 'move') {
            const hit = store.tankMove(a.id, a.x, a.y)
            return hit ? { ok: true, moved: hit } : { ok: false, message: '没有这个 id' }
          }
          if (action === 'remove') {
            const ok = store.tankRemove(a.id)
            return ok ? { ok: true, removed: a.id } : { ok: false, message: '没有这个 id' }
          }
          if (action === 'clear') {
            store.tankClear()
            return { ok: true, cleared: true }
          }
          if (action === 'set') {
            const tank = store.tankSet({
              speed: a.speed,
              bubbles: a.bubbles,
              chatter: a.chatter === undefined ? undefined : { enabled: a.chatter !== false },
            })
            return { ok: true, speed: tank.speed, bubbles: tank.bubbles, chatter: tank.chatter }
          }
          return { ok: false, message: '不认识的 action：' + action }
        },
      }
      try {
        toolsCtx.effect(() => tools.register(def), 'dsh-fish-nursery: ' + def.name)
      } catch (error) {
        console.error('[dsh-fish-nursery] fish_tank 工具没挂上：', error)
      }
    })
  } catch (error) {
    console.error('[dsh-fish-nursery] 工具注入失败：', error)
  }

  // 第 8 条 B：开关打开时，把它最近一句看法带进主会话的系统提示（每轮热读）。
  // 默认关——开着会让主会话每一轮的前缀缓存失效，也会占掉一点上下文。
  try {
    ctx.inject(['systemPrompt'], (promptCtx) => {
      promptCtx.systemPrompt.context({
        name: 'dsh-fish-nursery:says',
        order: 60,
        text: () => {
          try {
            if (silentNow()) return ''
            const fish = store.fish()
            if (!fish.speak || fish.speak.enabled !== true) return ''
            const latest = store.recentProactive(1)[0]
            if (!latest || !latest.text) return ''
            return '（旁边那条小鲸鲸看着你干活，它说：' + latest.text + '）它只是个刚长大的小家伙，说得不妥就忽略。'
          } catch {
            return ''
          }
        },
      })
    })
  } catch (error) {
    console.error('[dsh-fish-nursery] 没挂上主会话注入：', error)
  }

  /* ---------------- HTTP ---------------- */

  const whenWebServer = (callback) => {
    try {
      ctx.inject(['webServer'], (webCtx) => {
        const server = webCtx.webServer
        if (server && typeof server.register === 'function') callback(server, webCtx)
      })
    } catch {
      /* webServer 不可用：面板拿不到数据，但插件本身不能因此起不来 */
    }
  }

  whenWebServer((webServer, webCtx) => {
    const register = (route) => {
      try {
        webCtx.effect(() => webServer.register(route), 'fish-nursery: ' + route.path)
      } catch (error) {
        console.error('[dsh-fish-nursery] 路由注册失败 ' + route.path, error)
      }
    }

    register({
      kind: 'exact',
      path: PREFIX + '/snapshot',
      handler: async (req, res) => {
        try {
          sendJson(res, 200, snapshotData())
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    register({
      kind: 'exact',
      path: PREFIX + '/chat',
      handler: async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 POST' })
        try {
          const body = await parseBody(req)
          sendJson(res, 200, await chat(body && body.text))
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    // 流式对话：SSE，每个文本片段推一行，最后一行 done 带完整 reply
    register({
      kind: 'exact',
      path: PREFIX + '/chat/stream',
      handler: async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 POST' })
        try {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          })
        } catch (error) {
          return sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
        const push = (obj) => {
          try {
            res.write('data: ' + JSON.stringify(obj) + '\n\n')
          } catch {
            /* 前端断开就静默 */
          }
        }
        try {
          const body = await parseBody(req)
          const out = await chat(body && body.text, { onDelta: (t) => push({ d: t }) })
          push({
            done: true,
            reply: out.reply,
            added: out.added || [],
            stage: out.stage,
            snapshot: snapshotData(),
          })
        } catch (error) {
          push({ error: String((error && error.message) || error) })
        } finally {
          try {
            res.end()
          } catch {
            /* 已经断了 */
          }
        }
      },
    })

    // 往前翻页：拿比 before 更早的一页对话（面板顶部「加载更早」用）
    register({
      kind: 'exact',
      path: PREFIX + '/history',
      handler: async (req, res) => {
        try {
          const url = new URL(req.url || '/', 'http://127.0.0.1')
          const before = Number(url.searchParams.get('before')) || 0
          const limit = Math.min(60, Math.max(1, Number(url.searchParams.get('limit')) || 24))
          if (!before) return sendJson(res, 200, { ok: true, turns: [], hasMore: false })
          const rows = store.turnsBefore(before, limit + 1)
          const hasMore = rows.length > limit
          sendJson(res, 200, { ok: true, turns: hasMore ? rows.slice(1) : rows, hasMore })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    // 未读小红点：侧栏图标每 30 秒问一次
    register({
      kind: 'exact',
      path: PREFIX + '/unread',
      handler: async (req, res) => {
        try {
          sendJson(res, 200, { ok: true, count: store.unreadCount() })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    // 已读：打开面板并滚到底时调一次
    register({
      kind: 'exact',
      path: PREFIX + '/read',
      handler: async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 POST' })
        try {
          sendJson(res, 200, { ok: true, cleared: store.markProactiveRead() })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    // 让它现在就说一句（设置页按钮 / 面板里的「让它说点什么」）
    register({
      kind: 'exact',
      path: PREFIX + '/proactive',
      handler: async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 POST' })
        try {
          const body = await parseBody(req)
          const out = await saySomething({ force: !(body && body.force === false) })
          sendJson(res, out.ok ? 200 : 400, { ...out, unread: store.unreadCount() })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    /* ---------------- 鱼缸 ---------------- */

    register({
      kind: 'exact',
      path: PREFIX + '/tank',
      handler: async (req, res) => {
        try {
          if (req.method === 'POST') {
            const body = await parseBody(req)
            const tank = store.tankSet(body || {})
            return sendJson(res, 200, { ok: true, tank })
          }
          sendJson(res, 200, { ok: true, ...tankState() })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    // 缸里聊天的增量拉取：面板每 20 秒问一次
    register({
      kind: 'exact',
      path: PREFIX + '/tank/chats',
      handler: async (req, res) => {
        try {
          const url = new URL(req.url || '/', 'http://127.0.0.1')
          const after = Number(url.searchParams.get('after')) || 0
          const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit')) || 60))
          const chats = store.tankChats(limit, after)
          const latest = chats.length ? chats[chats.length - 1].ts : after
          sendJson(res, 200, { ok: true, chats, latest })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    // 逗一下：让缸里两只鲸鲸说一句
    register({
      kind: 'exact',
      path: PREFIX + '/tank/chatter',
      handler: async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 POST' })
        try {
          const body = await parseBody(req)
          const out = await chatterOnce({ force: !(body && body.force === false) })
          sendJson(res, out.ok ? 200 : 400, out)
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    // 让它现在就给自己画一张（成年了才画得出来；force 可以跳过成长检查，给调试用）
    register({
      kind: 'exact',
      path: PREFIX + '/drawing',
      handler: async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 POST' })
        try {
          const body = await parseBody(req)
          const out = await maybeSelfDrawing({ force: !(body && body.force === false) })
          sendJson(res, out ? 200 : 400, {
            ok: !!out,
            drawing: out || null,
            why: out ? '' : state.lastError || '它还没长到能给自己画像（要成年）',
          })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    // 让它现在就给自己定一条游动路线（成年了才有；force 给调试用）
    register({
      kind: 'exact',
      path: PREFIX + '/swimming',
      handler: async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 POST' })
        try {
          const body = await parseBody(req)
          const out = await maybeSelfSwim({ force: !(body && body.force === false) })
          sendJson(res, out ? 200 : 400, {
            ok: !!out,
            swimming: out || null,
            why: out ? '' : state.lastError || '它还没长到能自己定路线（要成年）',
          })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    register({
      kind: 'exact',
      path: PREFIX + '/memory',
      handler: async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 POST' })
        try {
          const body = await parseBody(req)
          const level = LEVELS.includes(body.level) ? body.level : 'fact'
          const content = String(body.content || '').trim()
          if (!content) return sendJson(res, 400, { ok: false, message: '内容不能为空' })
          const keywords = Array.isArray(body.keywords) ? body.keywords : []
          const id = store.insert(level, {
            content: content.slice(0, 500),
            keywords,
            importance: Math.min(4, Math.max(1, Number(body.importance) || 2)),
            source: 'user',
          })
          store.logEdit({ level, memoryId: id, action: 'teach', after: content.slice(0, 400) })
          sendJson(res, 200, { ok: true, id })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    register({
      kind: 'exact',
      path: PREFIX + '/memory/update',
      handler: async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 POST' })
        try {
          const body = await parseBody(req)
          const id = String(body.id || '')
          if (!id) return sendJson(res, 400, { ok: false, message: '缺少 id' })
          const found = store.allMemories().find((m) => m.id === id)
          const before = found ? found.content : ''
          const ok = store.update(id, {
            content: body.content,
            status: body.status,
            importance: body.importance,
          })
          if (ok) {
            const archived = String(body.status || '') === 'archived'
            store.logEdit({
              level: found ? found.level : '',
              memoryId: id,
              action: archived ? 'archive' : 'edit',
              before,
              after: archived ? '' : String(body.content || ''),
            })
          }
          sendJson(res, ok ? 200 : 404, ok ? { ok: true } : { ok: false, message: '没有这条' })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    // 多鲸鲸：列出来 / 新建 / 切换 / 改它那份配比
    register({
      kind: 'exact',
      path: PREFIX + '/fishes',
      handler: async (req, res) => {
        try {
          if (req.method === 'GET') {
            return sendJson(res, 200, { ok: true, list: fishList(), current: currentId, siblings: siblingDigest() })
          }
          if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 GET/POST' })
          const body = await parseBody(req)
          if (body.action === 'new') {
            const created = createFish(body.name)
            sendJson(res, 200, { ok: true, created, list: fishList(), current: currentId })
            return
          }
          if (body.action === 'switch') {
            const r = switchToFish(String(body.id || ''))
            sendJson(res, 200, { ok: true, ...r, list: fishList() })
            return
          }
          if (body.action === 'share') {
            const target = String(body.id || currentId)
            const value = normalizeShare(body.share)
            if (target === currentId) {
              store.saveShare(value)
            } else {
              const dir = fishDirOf(target)
              const s = new NurseryStore(dir)
              s.saveShare(value)
              s.close()
            }
            sendJson(res, 200, { ok: true, id: target, share: value, list: fishList() })
            return
          }
          if (body.action === 'delete') {
            const cleared = deleteFish(String(body.id || ''))
            sendJson(res, 200, { ok: true, deleted: cleared.id, trash: cleared.trash, list: fishList(), current: currentId, diag: cleared.diag })
            return
          }
          sendJson(res, 400, { ok: false, message: '不认识的动作' })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    // 导出成一份 markdown：给主人留着看，也方便搬走
    register({
      kind: 'exact',
      path: PREFIX + '/export',
      handler: async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 POST' })
        try {
          const body = await parseBody(req)
          if (body.dir !== undefined) {
            store.saveGlobal({ exportDir: normalizeExportDir(body.dir) })
          }
          const dir = store.global().exportDir || normalizeExportDir('')
          const file = exportMarkdown(dir)
          sendJson(res, 200, { ok: true, path: file, dir })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    register({
      kind: 'exact',
      path: PREFIX + '/dream',
      handler: async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 POST' })
        try {
          sendJson(res, 200, await runDream({ force: true }))
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    // 设置页：读设置 + 观摩记录
    register({
      kind: 'exact',
      path: PREFIX + '/settings',
      handler: async (req, res) => {
        try {
          if (req.method === 'GET') {
            const rv = resolveVoice()
            const voice0 = voiceOf(rv.stage, rv.percent)
            return sendJson(res, 200, {
              ok: true,
              voice: {
                stage: rv.stage,
                stageName: STAGE_NAMES[rv.stage],
                sub: voice0.sub,
                name: voice0.name,
                level: rv.growth.level,
                percent: rv.percent,
                locked: rv.locked,
                lock: rv.lock,
              },
              watch: watchConfig(),
              budget: budgetInfo(),
              growthSpeed: store.fish().growthSpeed,
              direction: store.fish().direction,
              style: store.fish().style,
              name: store.fish().name,
              model: store.global().model,
              modelLine: routeLine(),
              exportDir: store.global().exportDir,
              proactive: store.fish().proactive,
              speak: store.fish().speak,
              silent: store.global().silent,
              share: store.fish().share,
              fishes: fishList(),
              currentFish: currentId,
              proactiveToday: store.proactiveToday(),
              unread: store.unreadCount(),
              proactiveMessages: store.recentProactive(12),
              budgetLine: budgetLine(),
              counts: store.counts(),
              reviews: store.reviews(6),
              state: {
                buffered: state.watch.buffer.length,
                seen: state.watch.seen,
                reviewing: state.watch.reviewing,
                lastVerdict: state.watch.lastVerdict,
                lastError: state.watch.lastError,
                probe: state.watch.probe,
                sample: state.watch.buffer.slice(-2),
              },
            })
          }
          if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 GET/POST' })
          const body = await parseBody(req)
          if (body && body.budget !== undefined) {
            saveBudget(body.budget)
          }
          if (body && body.voiceLock !== undefined) {
            saveVoiceLock(body.voiceLock)
          }
          if (body && body.growthSpeed !== undefined) {
            store.saveGrowthSpeed(body.growthSpeed)
          }
          if (body && body.direction !== undefined) {
            store.saveDirection(body.direction)
          }
          if (body && body.style !== undefined) {
            store.saveStyle(body.style)
          }
          if (body && body.model !== undefined) {
            const g = store.global()
            store.saveGlobal({ model: normalizeModel({ ...(g.model || {}), ...(body.model || {}) }) })
          }
          if (body && body.exportDir !== undefined) {
            store.saveGlobal({ exportDir: normalizeExportDir(body.exportDir) })
          }
          if (body && body.proactive !== undefined) {
            store.saveProactive(body.proactive)
          }
          if (body && body.speak !== undefined) {
            store.saveSpeak(body.speak)
          }
          if (body && body.silent !== undefined) {
            const g = store.global()
            store.saveGlobal({ silent: normalizeSilent({ ...(g.silent || {}), ...(body.silent || {}) }) })
          }
          if (body && body.share !== undefined) {
            store.saveShare(body.share)
          }
          // 只有真的带了 watch 才写，避免把别的字段的提交当成「关掉观摩」
          const next = body && body.watch !== undefined ? saveWatch(body.watch) : watchConfig()
          const rv2 = resolveVoice()
          const v2 = voiceOf(rv2.stage, rv2.percent)
          sendJson(res, 200, {
            ok: true,
            watch: next,
            budget: budgetInfo(),
            growthSpeed: store.fish().growthSpeed,
            direction: store.fish().direction,
            style: store.fish().style,
            name: store.fish().name,
            model: store.global().model,
            modelLine: routeLine(),
            exportDir: store.global().exportDir,
            growth: rv2.growth,
            voiceLock: rv2.lock,
            voice: {
              stage: rv2.stage,
              stageName: STAGE_NAMES[rv2.stage],
              sub: v2.sub,
              name: v2.name,
              level: rv2.growth.level,
              percent: rv2.percent,
              locked: rv2.locked,
            },
            proactive: store.fish().proactive,
            speak: store.fish().speak,
            silent: store.global().silent,
            share: store.fish().share,
            proactiveToday: store.proactiveToday(),
          })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    // 清除记忆：不可逆，必须带 confirm
    register({
      kind: 'exact',
      path: PREFIX + '/reset',
      handler: async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '只支持 POST' })
        try {
          const body = await parseBody(req)
          if (!body || body.confirm !== true) {
            return sendJson(res, 400, { ok: false, message: '清除记忆不可逆，需要 confirm: true' })
          }
          store.resetAll({ birth: buildBirthSetting() })
          state.watch.buffer = []
          state.watch.seen = 0
          state.watch.lastVerdict = null
          state.watch.lastError = null
          state.watch.lastReviewAt = 0
          sendJson(res, 200, { ok: true })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })

    register({
      kind: 'exact',
      path: PREFIX + '/reviews',
      handler: async (req, res) => {
        try {
          sendJson(res, 200, { ok: true, reviews: store.reviews(20) })
        } catch (error) {
          sendJson(res, 500, { ok: false, message: String((error && error.message) || error) })
        }
      },
    })
  })

  return {
    dispose() {
      store.close()
    },
  }
}

/* ---------------- 小工具 ---------------- */

function sendJson(res, status, payload) {
  try {
    const body = JSON.stringify(payload)
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(body)
  } catch {
    try {
      res.end('{}')
    } catch {
      /* 连接已断 */
    }
  }
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 64 * 1024) {
        reject(new Error('请求太大'))
        try {
          req.destroy()
        } catch {
          /* ignore */
        }
      }
    })
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch (error) {
        reject(new Error('请求体不是合法 JSON'))
      }
    })
    req.on('error', reject)
  })
}

function parseJsonArray(text) {
  const raw = String(text || '')
  const start = raw.indexOf('[')
  const end = raw.lastIndexOf(']')
  if (start === -1 || end <= start) return []
  try {
    const v = JSON.parse(raw.slice(start, end + 1))
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

function parseJsonObject(text) {
  const raw = String(text || '')
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end <= start) return {}
  try {
    const v = JSON.parse(raw.slice(start, end + 1))
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch {
    return {}
  }
}

export const __test__ = { parseJsonArray, parseJsonObject, sendJson }
