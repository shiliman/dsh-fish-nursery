/**
 * 鲸鲸自己的库。跟主库（.dsh-meow/memory.db）没有任何交叉读取：
 * 路径不同、表名不同、id 前缀不同，连检索算法也是独立的一份。
 */
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync, copyFileSync, readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { randomUUID } from 'node:crypto'

export const LEVELS = ['soul', 'user', 'fact', 'lesson', 'topic', 'rules']
export const LEVEL_LABEL = {
  soul: '我是谁',
  user: '关于你',
  fact: '记住的事',
  lesson: '学会的',
  topic: '聊过的话题',
  rules: '自己的规矩',
}

export function nurseryHome() {
  const base = process.env.DSH_HOME || join(homedir(), '.dsh')
  return join(base, 'fish-nursery')
}

/** 所有鲸鲸都住在这个目录下面，一只一个子目录。 */
export function fishesRoot() {
  return join(nurseryHome(), 'fish')
}

export function fishDirOf(id) {
  return join(fishesRoot(), String(id || 'first'))
}

/** 全局那份：口粮、模型、旁观、总开关、导出目录。所有鲸鲸共用。 */
export function readGlobalFile() {
  try {
    const raw = JSON.parse(readFileSync(join(nurseryHome(), 'global.json'), 'utf8'))
    return raw && typeof raw === 'object' ? raw : {}
  } catch {
    return {}
  }
}

export function writeGlobalFile(obj) {
  mkdirSync(nurseryHome(), { recursive: true })
  const p = join(nurseryHome(), 'global.json')
  const tmp = p + '.tmp'
  writeFileSync(tmp, JSON.stringify(obj || {}, null, 2))
  renameSync(tmp, p)
}

function readIndexFile() {
  try {
    const raw = JSON.parse(readFileSync(join(nurseryHome(), 'index.json'), 'utf8'))
    if (raw && Array.isArray(raw.list) && raw.list.length) return raw
  } catch {
    /* 没有就是没有 */
  }
  return null
}

function writeIndexFile(idx) {
  mkdirSync(nurseryHome(), { recursive: true })
  const p = join(nurseryHome(), 'index.json')
  const tmp = p + '.tmp'
  writeFileSync(tmp, JSON.stringify(idx, null, 2))
  renameSync(tmp, p)
}

/**
 * 第一次跑会把老的「一只鲸鲸」结构迁到 fish/<id>/ 下面：
 *   fish-nursery/memory.db      → fish-nursery/fish/<id>/memory.db
 *   fish-nursery/fish.json      → fish-nursery/fish/<id>/fish.json
 * 全局那几项（口粮/模型/旁观/总开关/导出）抽到 global.json。
 */
export function ensureFishIndex() {
  const home = nurseryHome()
  mkdirSync(home, { recursive: true })
  const existing = readIndexFile()
  if (existing) {
    for (const f of existing.list) mkdirSync(fishDirOf(f.id), { recursive: true })
    return existing
  }

  const id = 'first'
  const dir = fishDirOf(id)
  mkdirSync(dir, { recursive: true })

  const legacyDb = join(home, 'memory.db')
  const targetDb = join(dir, 'memory.db')
  if (existsSync(legacyDb) && !existsSync(targetDb)) {
    for (const suffix of ['', '-wal', '-shm']) {
      const from = legacyDb + suffix
      const to = targetDb + suffix
      if (!existsSync(from) || existsSync(to)) continue
      try {
        renameSync(from, to)
      } catch {
        // 库还开着的时候 rename 会失败（Windows 上文件被占用）：退化成复制，原文件留着当备份
        try {
          copyFileSync(from, to)
        } catch {
          /* 复制也失败就只能下次再来 */
        }
      }
    }
  }

  const legacyFish = join(home, 'fish.json')
  const targetFish = join(dir, 'fish.json')
  if (existsSync(legacyFish) && !existsSync(targetFish)) {
    try {
      renameSync(legacyFish, targetFish)
    } catch {
      try {
        copyFileSync(legacyFish, targetFish)
      } catch {
        /* ignore */
      }
    }
  }

  let local = {}
  try {
    local = JSON.parse(readFileSync(targetFish, 'utf8'))
  } catch {
    local = {}
  }
  const g = readGlobalFile()
  for (const key of ['budget', 'watch', 'model', 'silent', 'exportDir']) {
    if (local[key] !== undefined && g[key] === undefined) g[key] = local[key]
  }
  writeGlobalFile(g)

  const idx = {
    current: id,
    list: [{ id, name: local.name || '鲸鲸', bornAt: local.bornAt || Date.now() }],
  }
  writeIndexFile(idx)
  return idx
}

export function readFishIndex() {
  return ensureFishIndex()
}

export function saveFishIndex(idx) {
  writeIndexFile(idx)
  return idx
}

/**
 * 只读地看一眼别的鲸鲸：名字、第几天、方向、最近一篇笔记、最近一句自己说的话。
 * 用来做「互相看见」——它知道同伴是谁、最近在干嘛，但看不到全库。
 */
export function peekFish(id) {
  const out = { id, name: '另一条鲸鲸', day: 1, bornAt: 0, direction: '', say: '', notes: [], total: 0, drawing: '' }
  const dir = fishDirOf(id)
  try {
    const fish = JSON.parse(readFileSync(join(dir, 'fish.json'), 'utf8'))
    out.name = String(fish.name || out.name)
    out.bornAt = Number(fish.bornAt) || 0
    out.direction = String(fish.direction || '')
    out.drawing = fish.drawing && fish.drawing.svg ? String(fish.drawing.svg) : ''
  } catch {
    return out
  }
  if (out.bornAt) out.day = Math.floor((Date.now() - out.bornAt) / 86400000) + 1
  let db = null
  try {
    // 不用 readOnly：WAL 模式下只读打开会失败，普通打开再关就行（SQLite 允许多连接）
    db = new DatabaseSync(join(dir, 'memory.db'))
    db.exec('PRAGMA busy_timeout = 2000')
    const rows = db
      .prepare('SELECT content FROM fact UNION ALL SELECT content FROM lesson UNION ALL SELECT content FROM topic LIMIT 40')
      .all()
    out.total = rows.length
    out.notes = rows.slice(0, 3).map((r) => String(r.content || '').slice(0, 40))
    const p = db.prepare('SELECT text FROM proactive ORDER BY id DESC LIMIT 1').get()
    if (p) out.say = String(p.text || '')
  } catch {
    /* 读不到就当没这一只 */
  } finally {
    try {
      if (db) db.close()
    } catch {
      /* ignore */
    }
  }
  return out
}

export function newId(now = Date.now()) {
  const t = now.toString(36).padStart(9, '0')
  return t + '-' + randomUUID().replace(/-/g, '').slice(0, 22)
}

/**
 * 把一段文字切成检索词：中文取 bigram（相邻两字），英文/数字取整词。
 * 这样「昨天下了雨」能命中查询「下雨」，不必整句包含。
 */
export function tokenizeQuery(text) {
  const out = new Set()
  const s = String(text || '').toLowerCase()
  for (const w of s.match(/[a-z0-9_]+/g) || []) {
    if (w.length >= 2) out.add(w)
  }
  const cjk = s.replace(/[^\u4e00-\u9fff]+/g, ' ')
  for (const seg of cjk.split(/\s+/)) {
    if (!seg || seg.length < 2) continue
    for (let i = 0; i + 2 <= seg.length; i++) out.add(seg.slice(i, i + 2))
  }
  return Array.from(out)
}

const COMMON = `
  id TEXT PRIMARY KEY,
  title TEXT,
  content TEXT NOT NULL,
  importance INTEGER NOT NULL DEFAULT 1,
  keywords TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',
  source TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
`

export class NurseryStore {
  constructor(dir = nurseryHome(), options = {}) {
    this.dir = dir
    // 鱼缸是全局一个，跟某只鲸鲸的库目录无关；测试时可以指定到临时目录，别写进真缸。
    this.tankDir = (options && options.tankDir) || nurseryHome()
    mkdirSync(dir, { recursive: true })
    this.dbPath = join(dir, 'memory.db')
    this.db = new DatabaseSync(this.dbPath)
    this.db.exec('PRAGMA journal_mode = WAL')
    this.db.exec('PRAGMA busy_timeout = 4000')
    for (const level of LEVELS) {
      this.db.exec(`CREATE TABLE IF NOT EXISTS ${level} (${COMMON})`)
    }
    this.db.exec(`CREATE TABLE IF NOT EXISTS turns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL,
      text TEXT NOT NULL,
      ts INTEGER NOT NULL
    )`)
    this.db.exec(`CREATE TABLE IF NOT EXISTS journal (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts INTEGER NOT NULL,
      text TEXT NOT NULL
    )`)
    this.db.exec(`CREATE TABLE IF NOT EXISTS milestones (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      ts INTEGER NOT NULL
    )`)
    this.db.exec(`CREATE TABLE IF NOT EXISTS dream_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_at INTEGER NOT NULL,
      summary TEXT,
      changes TEXT
    )`)
    this.db.exec(`CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT
    )`)
    // 参与工作时，它看主人干活后留下的审查记录（不是记忆，是"观摩笔记"）
    this.db.exec(`CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at INTEGER NOT NULL,
      verdict TEXT,
      count INTEGER,
      added TEXT
    )`)
    // 主人动过它的笔记本：每次教、改、划掉都留一条，它下次说话会知道
    this.db.exec(`CREATE TABLE IF NOT EXISTS edits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts INTEGER NOT NULL,
      level TEXT NOT NULL,
      memory_id TEXT,
      action TEXT NOT NULL,
      before TEXT,
      after TEXT
    )`)
    // 它自己想说的话（不是回话）。seen=0 就是面板/侧栏上那个小红点。
    this.db.exec(`CREATE TABLE IF NOT EXISTS proactive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts INTEGER NOT NULL,
      text TEXT NOT NULL,
      seen INTEGER NOT NULL DEFAULT 0
    )`)
  }

  close() {
    try {
      this.db.close()
    } catch {
      /* 已关就不管 */
    }
  }

  /**
   * 每天留一份快照。
   * 用 VACUUM INTO 而不是 copyFile：WAL 模式下刚写进去的东西还在 -wal 里，
   * 只拷主文件会丢（2026-12-01 22:28 那次进程被关，就是这么丢掉一打观摩笔记的）。
   * 当天已经有一份就跳过，保留最近 keep 份。
   */
  backup(keep = 7, now = Date.now()) {
    try {
      const dir = join(this.dir, 'backups')
      mkdirSync(dir, { recursive: true })
      const d = new Date(now)
      const stamp =
        d.getFullYear() +
        String(d.getMonth() + 1).padStart(2, '0') +
        String(d.getDate()).padStart(2, '0')
      const dst = join(dir, 'memory-' + stamp + '.db')
      if (!existsSync(dst)) {
        const safe = dst.replace(/\\/g, '/').replace(/'/g, "''")
        this.db.exec("VACUUM INTO '" + safe + "'")
      }
      const files = readdirSync(dir)
        .filter((f) => f.startsWith('memory-') && f.endsWith('.db'))
        .sort()
      while (files.length > keep) {
        const old = files.shift()
        try {
          unlinkSync(join(dir, old))
        } catch {
          /* 旧文件删不掉就算了 */
        }
      }
      return dst
    } catch {
      return null
    }
  }

  /* ---------- 出生 ---------- */

  fish() {
    const file = join(this.dir, 'fish.json')
    let raw = null
    try {
      raw = JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      raw = null
    }
    const bornAt = (raw && Number(raw.bornAt)) || Date.now()
    const fish = {
      name: (raw && raw.name) || '鲸鲸',
      bornAt,
      model: (raw && raw.model) || null, // { provider, model } | null = 跟随默认
      lastDream: (raw && Number(raw.lastDream)) || 0,
      createdAt: (raw && Number(raw.createdAt)) || Date.now(),
      // 参与工作：默认关。everyN = 攒够多少次工具调用看一遍。
      watch: normalizeWatch(raw && raw.watch),
      // 每日 token 限额（单位：千万 token），usage 按天记、跨天自动归零
      budget: normalizeBudget(raw && raw.budget),
      usage: normalizeUsage(raw && raw.usage),
      // 锁定阶段：只改说话方式，不动记忆与成长值
      voiceLock: normalizeVoiceLock(raw && raw.voiceLock),
      // 成长速度倍率（0.1 = 几乎不动，1 = 正常，5 = 飞快）
      growthSpeed: normalizeGrowthSpeed(raw && raw.growthSpeed),
      // 成长方向：一句话，空着 = 自由发展
      direction: normalizeDirection(raw && raw.direction),
      // 它说话的样子：主人塞进来的"反鲸八股""语言习惯"，空着 = 不额外约束
      style: normalizeStyle(raw && raw.style),
      // 陪聊用哪个模型：provider/model 都空着 = 跟随当前会话默认
      model: normalizeModel(raw && raw.model),
      // 导出目录，空着用默认（Downloads\鲸鲸备份）
      exportDir: normalizeExportDir(raw && raw.exportDir),
      // 主动开口：默认关，开着也限每天几条、间隔几小时
      proactive: normalizeProactive(raw && raw.proactive),
      // 它的话要不要带进主会话（B 选项），默认关
      speak: normalizeSpeak(raw && raw.speak),
      // 总开关：一开就完全不让它干预，默认关
      silent: normalizeSilent(raw && raw.silent),
      // 它从「今天的口粮」里分到多少（百分比），默认 100
      share: normalizeShare(raw && raw.share),
      // 成年后它自己画的形象（SVG），null = 还没画
      drawing: normalizeDrawing(raw && raw.drawing),
      // 它给自己定的游动路线（0–1 坐标点），空 = 用默认那条直线
      swimPath: normalizeSwimPath(raw && raw.swimPath),
      // 它想要的游速倍率
      swimSpeed: tankNum(raw && raw.swimSpeed, 0.4, 2, 1),
    }
    if (!raw) this.saveFish(fish)
    return fish
  }

  saveFish(fish) {
    const file = join(this.dir, 'fish.json')
    const tmp = file + '.tmp'
    writeFileSync(tmp, JSON.stringify(fish, null, 2), 'utf8')
    renameSync(tmp, file)
  }

  /** 第一次启动：写出生设定 + 一条自己的规矩。之后不再碰它。 */
  ensureBirth(prompts) {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM soul').get()
    if (row && row.n > 0) return false
    const now = Date.now()
    this.insert('soul', {
      content: prompts.birth,
      keywords: ['鲸鲸', '出生', '自我', '身份'],
      importance: 3,
      source: 'birth',
      now,
    })
    this.insert('rules', {
      content: '不知道的事就说不知道，不编；答应过的事要记住，忘了就承认忘了。',
      keywords: ['规矩', '诚实', '承认忘记'],
      importance: 3,
      source: 'birth',
      now,
    })
    this.milestone('born', '出生')
    return true
  }

  /* ---------- 记忆 ---------- */

  insert(level, { id, title, content, keywords, importance, source, now }) {
    const t = now || Date.now()
    const rid = id || newId(t)
    const kw = Array.isArray(keywords) ? JSON.stringify(keywords) : (keywords || '[]')
    this.db
      .prepare(
        `INSERT INTO ${level} (id, title, content, importance, keywords, status, source, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
      )
      .run(rid, title || null, content, importance | 0 || 1, kw, source || null, t, t)
    return rid
  }

  list(level, { status = 'active' } = {}) {
    const rows = this.db
      .prepare(`SELECT * FROM ${level} WHERE status = ? ORDER BY created_at ASC`)
      .all(status)
    return rows.map(shape)
  }

  allMemories({ status = 'active' } = {}) {
    const out = []
    for (const level of LEVELS) {
      for (const m of this.list(level, { status })) out.push({ ...m, level })
    }
    out.sort((a, b) => b.updatedAt - a.updatedAt)
    return out
  }

  counts() {
    const out = {}
    let total = 0
    for (const level of LEVELS) {
      const row = this.db.prepare(`SELECT COUNT(*) AS n FROM ${level} WHERE status = 'active'`).get()
      out[level] = (row && row.n) || 0
      total += out[level]
    }
    out.total = total
    return out
  }

  update(id, patch = {}) {
    for (const level of LEVELS) {
      const row = this.db.prepare(`SELECT * FROM ${level} WHERE id = ?`).get(id)
      if (!row) continue
      const content = typeof patch.content === 'string' && patch.content.trim() ? patch.content.trim() : row.content
      const importance = Number.isFinite(Number(patch.importance)) ? Number(patch.importance) : row.importance
      const keywords = Array.isArray(patch.keywords) ? JSON.stringify(patch.keywords) : row.keywords
      const status = typeof patch.status === 'string' ? patch.status : row.status
      this.db
        .prepare(`UPDATE ${level} SET content = ?, importance = ?, keywords = ?, status = ?, updated_at = ? WHERE id = ?`)
        .run(content, importance, keywords, status, Date.now(), id)
      return true
    }
    return false
  }

  /**
   * 检索：BM25 打分（中文切 bigram、英文按词）+ 重要度 + 新近度。
   * 原来只做「包含」判断，记得一多就全打平；改成按词频/稀有度算，长句、生僻词能分开。
   */
  search(query, k = 6) {
    const q = String(query || '').trim()
    if (!q) return []
    const terms = tokenizeQuery(q)
    if (!terms.length) return []
    const now = Date.now()
    const docs = this.allMemories()
    if (!docs.length) return []
    const N = docs.length
    const df = new Map()
    const prepared = docs.map((m) => {
      const hay = (m.content + ' ' + (m.keywords || []).join(' ')).toLowerCase()
      const toks = tokenizeQuery(hay)
      for (const t of new Set(toks)) df.set(t, (df.get(t) || 0) + 1)
      return { m, toks, len: toks.length || 1 }
    })
    const avgdl = prepared.reduce((s, d) => s + d.len, 0) / prepared.length
    const K1 = 1.2
    const B = 0.75
    const scored = []
    for (const d of prepared) {
      const tf = new Map()
      for (const t of d.toks) tf.set(t, (tf.get(t) || 0) + 1)
      let bm = 0
      for (const t of terms) {
        const f = tf.get(t) || 0
        if (!f) continue
        const n = df.get(t) || 0
        const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5))
        bm += idf * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * d.len) / avgdl)))
      }
      if (bm <= 0) continue
      let score = bm + (d.m.importance || 1) * 0.15
      const ageDays = (now - d.m.updatedAt) / 86400000
      if (ageDays < 7) score += 0.8
      else if (ageDays < 30) score += 0.35
      else if (ageDays > 180) score -= 0.2
      scored.push({ ...d.m, score: Math.round(score * 1000) / 1000 })
    }
    scored.sort((a, b2) => b2.score - a.score)
    return scored.slice(0, k)
  }

  /** 检索词切片：中文取 bigram（「下雨」从「昨天下了雨」里切得出来），英文/数字取整词。 */
  tokenizeQuery(text) {
    return tokenizeQuery(text)
  }

  /** 去重：内容完全一样或包含关系且层级相同时视为重复。 */
  isDuplicate(level, content) {
    const text = String(content || '').trim()
    if (!text) return true
    for (const m of this.list(level)) {
      if (m.content === text) return true
      const shorter = m.content.length < text.length ? m.content : text
      const longer = m.content.length < text.length ? text : m.content
      if (shorter.length >= 8 && longer.includes(shorter)) return true
    }
    return false
  }

  /* ---------- 对话 ---------- */

  appendTurn(role, text, ts = Date.now()) {
    this.db.prepare('INSERT INTO turns (role, text, ts) VALUES (?, ?, ?)').run(role, text, ts)
  }

  recentTurns(limit = 20) {
    const rows = this.db
      .prepare('SELECT role, text, ts FROM turns ORDER BY id DESC LIMIT ?')
      .all(limit)
    return rows.reverse()
  }

  /** 往前翻一页：取比 beforeTs 更早的 limit 条（用于「加载更早」）。 */
  turnsBefore(beforeTs, limit = 24) {
    const rows = this.db
      .prepare('SELECT role, text, ts FROM turns WHERE ts < ? ORDER BY id DESC LIMIT ?')
      .all(beforeTs, limit)
    return rows.reverse()
  }

  /* ---------- 它想说的话 ---------- */

  addProactive(text) {
    const clean = String(text || '').trim().slice(0, 200)
    if (!clean) return 0
    const info = this.db
      .prepare('INSERT INTO proactive (ts, text, seen) VALUES (?, ?, 0)')
      .run(Date.now(), clean)
    return Number(info.lastInsertRowid) || 0
  }

  unreadCount() {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM proactive WHERE seen = 0').get()
    return (row && row.n) || 0
  }

  recentProactive(limit = 20) {
    const rows = this.db
      .prepare('SELECT id, ts, text, seen FROM proactive ORDER BY id DESC LIMIT ?')
      .all(limit)
    return rows.reverse()
  }

  markProactiveRead() {
    const info = this.db.prepare('UPDATE proactive SET seen = 1 WHERE seen = 0').run()
    return Number(info.changes) || 0
  }

  /** 今天已经主动说过几句（限频用）。 */
  proactiveToday(now = Date.now()) {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM proactive WHERE ts >= ?')
      .get(d.getTime())
    return (row && row.n) || 0
  }

  turnCount() {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM turns').get()
    return (row && row.n) || 0
  }

  /** 只数用户说的话——鱼子酱靠它判断什么时候破壳。 */
  userTurnCount() {
    const row = this.db.prepare("SELECT COUNT(*) AS n FROM turns WHERE role = 'user'").get()
    return (row && row.n) || 0
  }

  /* ---------- 日记 / 里程碑 / dream ---------- */

  writeJournal(text, ts = Date.now()) {
    this.db.prepare('INSERT INTO journal (ts, text) VALUES (?, ?)').run(ts, text)
  }

  journal(limit = 30) {
    return this.db
      .prepare('SELECT ts, text FROM journal ORDER BY id DESC LIMIT ?')
      .all(limit)
      .map((r) => ({ ts: r.ts, text: r.text }))
  }

  /** 今天写过日记没有（按本地日期）。 */
  hasJournalToday(now = Date.now()) {
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM journal WHERE ts >= ?')
      .get(start.getTime())
    return !!row && Number(row.n) > 0
  }

  milestone(id, label, ts = Date.now()) {
    try {
      this.db.prepare('INSERT OR IGNORE INTO milestones (id, label, ts) VALUES (?, ?, ?)').run(id, label, ts)
    } catch {
      /* 重复里程碑忽略 */
    }
  }

  milestones() {
    return this.db.prepare('SELECT id, label, ts FROM milestones ORDER BY ts ASC').all()
  }

  logDream(summary, changes) {
    this.db
      .prepare('INSERT INTO dream_log (run_at, summary, changes) VALUES (?, ?, ?)')
      .run(Date.now(), summary || '', JSON.stringify(changes || []))
  }

  lastDreamLog() {
    return this.db.prepare('SELECT run_at, summary, changes FROM dream_log ORDER BY id DESC LIMIT 1').get() || null
  }

  /* ---------- 每日 token 用量 ---------- */

  /** 记一笔用量（输入 + 输出），跨天自动从头算。 */
  addUsage(inputTokens, outputTokens) {
    const fish = this.fish()
    const usage = normalizeUsage(fish.usage)
    usage.input += Math.max(0, Number(inputTokens) || 0)
    usage.output += Math.max(0, Number(outputTokens) || 0)
    usage.day = dayKey()
    fish.usage = usage
    this.saveFish(fish)
    return usage
  }

  usageToday() {
    return normalizeUsage(this.fish().usage)
  }

  /* ---------- 主人动过笔记本：留档 ---------- */

  /**
   * action: teach（教了一条）/ edit（改了一条）/ archive（划掉一条）
   * before / after 用来让它知道"主人把它改成了什么"。
   */
  logEdit({ level, memoryId, action, before, after }) {
    try {
      this.db
        .prepare('INSERT INTO edits (ts, level, memory_id, action, before, after) VALUES (?, ?, ?, ?, ?, ?)')
        .run(
          Date.now(),
          String(level || ''),
          memoryId || null,
          String(action || ''),
          String(before || '').slice(0, 400),
          String(after || '').slice(0, 400)
        )
    } catch {
      /* 留档失败不该拖垮正事 */
    }
  }

  recentEdits(limit = 3) {
    return this.db
      .prepare('SELECT ts, level, action, before, after FROM edits ORDER BY id DESC LIMIT ?')
      .all(limit)
      .map((r) => ({
        ts: r.ts,
        level: r.level,
        action: r.action,
        before: r.before || '',
        after: r.after || '',
      }))
  }

  /* ---------- 参与工作：观摩记录 ---------- */

  logReview({ verdict, count, added }) {
    this.db
      .prepare('INSERT INTO reviews (at, verdict, count, added) VALUES (?, ?, ?, ?)')
      .run(Date.now(), String(verdict || '').slice(0, 600), count | 0, JSON.stringify(added || []))
  }

  reviews(limit = 20) {
    return this.db
      .prepare('SELECT at, verdict, count, added FROM reviews ORDER BY id DESC LIMIT ?')
      .all(limit)
      .map((r) => ({
        at: r.at,
        verdict: r.verdict || '',
        count: r.count,
        added: safeJson(r.added),
      }))
  }

  /** 改锁定阶段（只改语气，不动成长值）。 */
  saveVoiceLock(patch) {
    const fish = this.fish()
    fish.voiceLock = normalizeVoiceLock({ ...fish.voiceLock, ...(patch || {}) })
    this.saveFish(fish)
    return fish.voiceLock
  }

  /** 改成长速度倍率。 */
  saveGrowthSpeed(value) {
    const fish = this.fish()
    fish.growthSpeed = normalizeGrowthSpeed(value)
    this.saveFish(fish)
    return fish.growthSpeed
  }

  /** 改成长方向（空字符串 = 自由发展）。 */
  saveDirection(value) {
    const fish = this.fish()
    fish.direction = normalizeDirection(value)
    this.saveFish(fish)
    return fish.direction
  }

  /** 改"它说话的样子"（反鲸八股 / 语言习惯；空 = 不额外约束）。 */
  saveStyle(value) {
    const fish = this.fish()
    fish.style = normalizeStyle(value)
    this.saveFish(fish)
    return fish.style
  }

  /**
   * 它给自己改名。名字是它自己的事——设置里没有给主人改的地方。
   * 出生设定那条 soul 里的旧名一起换掉，免得 system 里同时出现两个名字。
   */
  saveName(value) {
    const next = normalizeName(value)
    const fish = this.fish()
    const oldName = String(fish.name || '').trim()
    if (!next || next === oldName) return oldName
    fish.name = next
    this.saveFish(fish)
    if (oldName) {
      try {
        const row = this.db
          .prepare("SELECT id, content FROM soul WHERE source = 'birth' ORDER BY id LIMIT 1")
          .get()
        if (row && String(row.content).includes(oldName)) {
          this.db
            .prepare('UPDATE soul SET content = ?, updated_at = ? WHERE id = ?')
            .run(String(row.content).split(oldName).join(next), Date.now(), row.id)
        }
      } catch {
        /* 改不动就算了，system 里会写当前名字 */
      }
    }
    return next
  }

  /** 选陪聊模型（两个都空着 = 跟随当前会话默认）。 */
  saveModel(patch) {
    const fish = this.fish()
    fish.model = normalizeModel({ ...fish.model, ...(patch || {}) })
    this.saveFish(fish)
    return fish.model
  }

  /** 改导出目录（空 = 回到默认）。 */
  saveExportDir(value) {
    const fish = this.fish()
    fish.exportDir = normalizeExportDir(value)
    this.saveFish(fish)
    return fish.exportDir
  }

  /** 改主动开口设置（合并式）。 */
  saveProactive(patch) {
    const fish = this.fish()
    fish.proactive = normalizeProactive({ ...fish.proactive, ...(patch || {}) })
    this.saveFish(fish)
    return fish.proactive
  }

  /** 它的话是否带进主会话（B 选项）。 */
  saveSpeak(patch) {
    const fish = this.fish()
    fish.speak = normalizeSpeak({ ...fish.speak, ...(patch || {}) })
    this.saveFish(fish)
    return fish.speak
  }

  /** 总开关：一开就完全不让它干预。 */
  saveSilent(patch) {
    const fish = this.fish()
    fish.silent = normalizeSilent({ ...fish.silent, ...(patch || {}) })
    this.saveFish(fish)
    return fish.silent
  }

  /** 全局那份配置（口粮/模型/旁观/总开关/导出目录），所有鲸鲸共用。 */
  global() {
    return readGlobalFile()
  }

  saveGlobal(patch) {
    const next = { ...readGlobalFile(), ...(patch || {}) }
    writeGlobalFile(next)
    return next
  }

  /** 从今天的口粮里分多少（百分比）。 */
  saveShare(value) {
    const fish = this.fish()
    fish.share = normalizeShare(value)
    this.saveFish(fish)
    return fish.share
  }

  /** 它自己画的形象：清洗后再落盘，画不出像样的 SVG 就报错。 */
  saveDrawing(input) {
    const clean = sanitizeSvg(input)
    if (!clean) throw new Error('画出来的东西里没有 SVG')
    const fish = this.fish()
    fish.drawing = { svg: clean, at: Date.now() }
    this.saveFish(fish)
    return fish.drawing
  }

  /** 它自己定的游动路线：点不够三个就当没定，保留默认。 */
  saveSwimPath(points, speed) {
    const clean = normalizeSwimPath(points)
    const fish = this.fish()
    if (clean.length >= 3) fish.swimPath = clean
    if (speed !== undefined) fish.swimSpeed = tankNum(speed, 0.4, 2, fish.swimSpeed || 1)
    this.saveFish(fish)
    return { swimPath: fish.swimPath || [], swimSpeed: fish.swimSpeed }
  }

  /* ---------- 鱼缸 ---------- */

  tank() {
    const file = join(this.tankDir, 'tank.json')
    let raw = null
    try {
      raw = JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      raw = null
    }
    const tank = raw ? normalizeTank(raw) : seedTank()
    if (!raw) this.saveTank(tank)
    return tank
  }

  saveTank(tank) {
    mkdirSync(this.tankDir, { recursive: true })
    const file = join(this.tankDir, 'tank.json')
    const tmp = file + '.tmp'
    writeFileSync(tmp, JSON.stringify(normalizeTank(tank), null, 2), 'utf8')
    renameSync(tmp, file)
  }

  /** 往缸里放一件东西。 */
  tankAdd(partial) {
    const tank = this.tank()
    const item = normalizeDecorItem({ ...(partial || {}), id: partial && partial.id })
    if (!item) throw new Error('不认识的物件：' + String(partial && partial.kind))
    tank.decor = tank.decor.concat([item]).slice(-40)
    this.saveTank(tank)
    return item
  }

  tankMove(id, x, y) {
    const tank = this.tank()
    const hit = tank.decor.find((d) => d.id === id)
    if (!hit) return null
    hit.x = tankNum(x, 0, 1, hit.x)
    hit.y = tankNum(y, 0, 1, hit.y)
    this.saveTank(tank)
    return hit
  }

  tankRemove(id) {
    const tank = this.tank()
    const before = tank.decor.length
    tank.decor = tank.decor.filter((d) => d.id !== id)
    this.saveTank(tank)
    return before !== tank.decor.length
  }

  tankClear() {
    const tank = this.tank()
    tank.decor = []
    this.saveTank(tank)
    return tank
  }

  tankSet(patch) {
    const tank = this.tank()
    const o = patch || {}
    if (o.speed !== undefined) tank.speed = tankNum(o.speed, 0.2, 2, tank.speed)
    if (o.bubbles !== undefined) tank.bubbles = o.bubbles !== false
    if (o.chatter !== undefined) tank.chatter = normalizeChatter({ ...tank.chatter, ...o.chatter })
    this.saveTank(tank)
    return tank
  }

  /** 缸里鲸鲸之间说的话：全局一份，跟谁的记忆库都无关。 */
  tankDb() {
    if (this._tankDb) return this._tankDb
    mkdirSync(this.tankDir, { recursive: true })
    const db = new DatabaseSync(join(this.tankDir, 'tank.db'))
    db.exec(`CREATE TABLE IF NOT EXISTS tank_chat (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts INTEGER NOT NULL,
      from_id TEXT, from_name TEXT,
      to_id TEXT, to_name TEXT,
      text TEXT NOT NULL
    )`)
    this._tankDb = db
    return db
  }

  addTankChat({ fromId, fromName, toId, toName, text } = {}) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 160)
    if (!clean) return null
    const ts = Date.now()
    const info = this.tankDb()
      .prepare('INSERT INTO tank_chat (ts, from_id, from_name, to_id, to_name, text) VALUES (?,?,?,?,?,?)')
      .run(ts, String(fromId || ''), String(fromName || ''), String(toId || ''), String(toName || ''), clean)
    return {
      id: Number(info.lastInsertRowid),
      ts,
      fromId: String(fromId || ''),
      fromName: String(fromName || ''),
      toId: String(toId || ''),
      toName: String(toName || ''),
      text: clean,
    }
  }

  tankChats(limit = 60, afterTs = 0) {
    const rows = this.tankDb()
      .prepare(
        'SELECT id, ts, from_id, from_name, to_id, to_name, text FROM tank_chat WHERE ts > ? ORDER BY id DESC LIMIT ?',
      )
      .all(Number(afterTs) || 0, Math.min(200, Math.max(1, Number(limit) || 60)))
    return rows
      .reverse()
      .map((r) => ({
        id: r.id,
        ts: r.ts,
        fromId: r.from_id,
        fromName: r.from_name,
        toId: r.to_id,
        toName: r.to_name,
        text: r.text,
      }))
  }

  /** 清除记忆：抹掉所有记忆与对话，只留出生设定（并重新写一遍）。 */
  resetAll({ birth }) {
    for (const level of LEVELS) this.db.exec(`DELETE FROM ${level}`)
    for (const table of ['turns', 'journal', 'milestones', 'dream_log', 'reviews', 'edits', 'proactive']) {
      this.db.exec(`DELETE FROM ${table}`)
    }
    const fish = this.fish()
    fish.lastDream = 0
    this.saveFish(fish)
    const now = Date.now()
    this.insert('soul', {
      content: birth,
      keywords: ['鲸鲸', '出生', '自我', '身份'],
      importance: 3,
      source: 'birth',
      now,
    })
    this.insert('rules', {
      content: '不知道的事就说不知道，不编；答应过的事要记住，忘了就承认忘了。',
      keywords: ['规矩', '诚实', '承认忘记'],
      importance: 3,
      source: 'birth',
      now,
    })
    this.milestone('born', '出生')
    // 这是唯一一件"它该知道自己被清理过"的事：给它自己的日志留第一条。
    try {
      this.logEdit({ level: 'all', action: 'reset', before: '', after: '' })
    } catch {
      /* 记不上也不影响重置 */
    }
    return true
  }
}

function shape(row) {
  const m = {
    id: row.id,
    title: row.title || '',
    content: row.content,
    importance: row.importance,
    keywords: safeJson(row.keywords),
    status: row.status,
    source: row.source || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
  return m
}

function safeJson(raw) {
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

/** 参与工作的设置：缺省全关，everyN 夹在 3–30。 */
export function normalizeWatch(raw) {
  const w = raw && typeof raw === 'object' ? raw : {}
  return {
    enabled: w.enabled === true,
    everyN: Math.min(30, Math.max(3, Number(w.everyN) || 8)),
    maxPerHour: Math.min(20, Math.max(1, Number(w.maxPerHour) || 6)),
    lastReviewAt: Number(w.lastReviewAt) || 0,
  }
}

/**
 * 它的话要不要带进主会话（第 8 条的 B 选项）。
 * 默认关：打开后每轮主会话都会把它最近一句看法塞进系统提示，会拖慢、也会让前缀缓存失效。
 */
export function normalizeSpeak(raw) {
  const s = raw && typeof raw === 'object' ? raw : {}
  return { enabled: s.enabled === true }
}

/**
 * 总开关「先别让它说话」：一开，它不再旁观、不主动开口、也不往主会话里递话。
 * 你主动找它聊天仍然正常（那是你在找它，不是它干预你）。
 */
export function normalizeSilent(raw) {
  const s = raw && typeof raw === 'object' ? raw : {}
  return { enabled: s.enabled === true }
}

/** 这条鲸鲸能从「今天的口粮」里分到多少（百分比，0–100）。 */
export function normalizeShare(raw) {
  // 必须先挡空值：Number(null) === 0，会让新出生的一只当场被饿死（这个坑踩过两次）
  if (raw === null || raw === undefined || raw === '') return 100
  const v = Number(raw)
  if (!Number.isFinite(v)) return 100
  return Math.min(100, Math.max(0, Math.round(v)))
}

/** 本地日期键，用于按天记用量。 */
export function dayKey(now = Date.now()) {
  const d = new Date(now)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** 每日 token 限额：单位「千万 token」。默认 1 = 1000 万/天；0 = 不限。 */
export function normalizeBudget(raw) {
  const b = raw && typeof raw === 'object' ? raw : {}
  const v = Number(b.dailyUnits)
  return { dailyUnits: Number.isFinite(v) && v >= 0 ? Math.min(100, Math.round(v * 1000) / 1000) : 1 }
}

/** 今日用量；不是今天的数据返回零（跨天自动重置，不写盘）。 */
export function normalizeUsage(raw, now = Date.now()) {
  const u = raw && typeof raw === 'object' ? raw : {}
  const day = dayKey(now)
  if (u.day !== day) return { day, input: 0, output: 0 }
  return { day, input: Math.max(0, Number(u.input) || 0), output: Math.max(0, Number(u.output) || 0) }
}

/**
 * 锁定阶段：enabled 打开后，说话方式固定为 stage（0–3）+ percent（0–1）这一档，
 * 不再随成长值变化。只影响语气，记忆与成长值照常累加。
 */
export function normalizeVoiceLock(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const s = r.stage === null || r.stage === undefined || r.stage === '' ? null : Math.round(Number(r.stage))
  const p = r.percent === null || r.percent === undefined || r.percent === '' ? null : Number(r.percent)
  return {
    enabled: r.enabled === true,
    stage: s === null || !Number.isFinite(s) ? null : Math.min(3, Math.max(0, s)),
    percent: p === null || !Number.isFinite(p) ? null : Math.min(1, Math.max(0, p)),
  }
}

/** 成长速度倍率：1 = 正常，下限 0.1 倍、上限 5 倍，步进 0.1。 */
export function normalizeGrowthSpeed(raw) {
  // 注意：Number(null) === 0，不先挡空值会把「没设置过」当成 0
  if (raw === null || raw === undefined || raw === '') return 1
  const v = Number(raw)
  if (!Number.isFinite(v)) return 1
  // 0 与负数一律夹到下限 0.1（原「0 = 冻住」已按用户要求取消）
  return Math.min(5, Math.max(0.1, Math.round(v * 10) / 10))
}

/** 成长方向：一句话，最长 120 字；空 = 自由发展。 */
export function normalizeDirection(raw) {
  if (raw === null || raw === undefined) return ''
  return String(raw).replace(/\s+/g, ' ').trim().slice(0, 120)
}

/**
 * 它说话的样子：主人塞进来的"反鲸八股""语言习惯"，最多 400 字，保留换行。
 * 空 = 不额外约束（它按自己的阶段说话）。
 */
export function normalizeStyle(raw) {
  if (raw === null || raw === undefined) return ''
  return String(raw)
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 400)
}

/** 名字：2–12 个字，去掉换行与引号，空 = 不改。 */
export function normalizeName(raw) {
  const s = String(raw === null || raw === undefined ? '' : raw)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[「」『』""'']/g, '')
    .trim()
  if (!s) return ''
  return s.slice(0, 12)
}

/* ---------- 鱼缸（全局一个缸，所有鲸鲸都在里面） ---------- */

export const DECOR_KINDS = ['plant', 'rock', 'driftwood', 'shell', 'toy', 'label']

const tankNum = (v, lo, hi, dft) => {
  const n = Number(v)
  if (!Number.isFinite(n)) return dft
  return Math.min(hi, Math.max(lo, n))
}

/** 缸里一件东西：位置用 0–1 归一化，换屏幕大小不用重摆。 */
export function normalizeDecorItem(raw) {
  if (!raw || typeof raw !== 'object') return null
  const kind = String(raw.kind || '').trim()
  if (!DECOR_KINDS.includes(kind)) return null
  const item = {
    id: String(raw.id || ('d-' + Math.random().toString(36).slice(2, 8))).slice(0, 40),
    kind,
    x: tankNum(raw.x, 0, 1, 0.5),
    y: tankNum(raw.y, 0, 1, 0.9),
    scale: tankNum(raw.scale, 0.3, 2.5, 1),
    hue: Math.round(tankNum(raw.hue, 0, 360, kind === 'plant' ? 152 : 208)),
  }
  if (kind === 'label') item.text = String(raw.text || '我的水族箱').slice(0, 24)
  return item
}

/** 缸里鲸鲸之间说话的频率：默认开，每天 6 句封顶，至少隔 15 分钟。 */
export function normalizeChatter(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}
  return {
    enabled: o.enabled !== false,
    perDay: Math.round(tankNum(o.perDay, 0, 24, 6)),
    everyMin: Math.round(tankNum(o.everyMin, 2, 240, 15)),
  }
}

/**
 * 它自己定的游动路线：一串 0–1 的坐标点，前端插值成一条闭合路径。
 * 至少三个点才算数（两个点只是一条线，跟默认没区别）；挨太近的点合并掉。
 */
export function normalizeSwimPath(raw) {
  const src = Array.isArray(raw) ? raw : []
  const pts = []
  for (const item of src.slice(0, 16)) {
    if (!Array.isArray(item) || item.length < 2) continue
    const x = Number(item[0])
    const y = Number(item[1])
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    const px = Math.min(1, Math.max(0, x))
    const py = Math.min(1, Math.max(0, y))
    const last = pts[pts.length - 1]
    if (last && Math.abs(last[0] - px) < 0.02 && Math.abs(last[1] - py) < 0.02) continue
    pts.push([Number(px.toFixed(3)), Number(py.toFixed(3))])
  }
  return pts.length >= 3 ? pts : []
}

export function normalizeTank(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}
  const arr = Array.isArray(o.decor) ? o.decor : []
  return {
    decor: arr.map(normalizeDecorItem).filter(Boolean).slice(-40),
    speed: tankNum(o.speed, 0.2, 2, 1),
    bubbles: o.bubbles !== false,
    chatter: normalizeChatter(o.chatter),
  }
}

/**
 * 把缸里的聊天洗成「几点 谁：说了什么」，给其中一条鲸鲸当上下文。
 *
 * 规矩借自 QQ 桥的群历史（dsh-qq-bridge/lib/engine/group-history.js:100）：
 * - 跳过它自己说的：自己的话进上下文，只会让它把自己当别人
 * - 单条太长截断
 * - 整体超预算时从**最旧的开始丢**（近的更重要）
 * 宁可少给，也别给错的。
 */
export function tankContextFor(chats, { selfId = '', limit = 6, maxChars = 420, oneMax = 60 } = {}) {
  const picked = []
  const list = Array.isArray(chats) ? chats : []
  for (let i = list.length - 1; i >= 0 && picked.length < limit; i -= 1) {
    const c = list[i]
    if (!c || !c.text) continue
    if (selfId && c.fromId === selfId) continue
    const d = new Date(Number(c.ts) || Date.now())
    const hh = String(d.getHours()).padStart(2, '0')
    const mm = String(d.getMinutes()).padStart(2, '0')
    const name = String(c.fromName || '另一条')
    const body = c.text.length > oneMax ? c.text.slice(0, oneMax) + '…' : c.text
    picked.push(`${hh}:${mm} ${name}: ${body}`)
  }
  let chars = picked.reduce((n, l) => n + l.length + 1, 0)
  while (picked.length > 1 && chars > maxChars) {
    const last = picked.pop()
    chars -= (last || '').length + 1
  }
  picked.reverse()
  return picked
}

/**
 * 鲸鲸自己画的形象（SVG）。
 *
 * 这段字符串来自模型，属于不可信内容：注入到页面前必须先过这里。
 * 只留画图用得上的元素，脚本、事件、外链、外部图片一律删掉。
 */
export const SVG_ALLOWED = new Set([
  'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'line', 'text', 'tspan',
  'defs', 'linearGradient', 'radialGradient', 'stop',
])

const SVG_BAD_TAGS = /<\s*(script|style|foreignObject|iframe|image|use|animate|animateTransform|animateMotion|set|audio|video|canvas|object|embed|a)\b[\s\S]*?<\s*\/\s*\1\s*>/gi
const SVG_BAD_SELF = /<\s*(script|style|foreignObject|iframe|image|use|animate|animateTransform|animateMotion|set|audio|video|canvas|object|embed|a)\b[^>]*\/?>/gi

export function sanitizeSvg(raw) {
  let s = String(raw === null || raw === undefined ? '' : raw)
  if (!s) return ''
  s = s.replace(/\r/g, ' ').replace(/\n/g, ' ')
  s = s.replace(/<\?xml[\s\S]*?\?>/gi, '').replace(/<!doctype[^>]*>/gi, '').replace(/<!--[\s\S]*?-->/g, '')
  if (/javascript\s*:/i.test(s)) return ''
  const start = s.search(/<svg[\s>]/i)
  const end = s.lastIndexOf('</svg>')
  if (start < 0 || end < start) return ''
  s = s.slice(start, end + 6)
  // 危险标签（连内容一起扔掉，再兜一遍自闭合写法）
  s = s.replace(SVG_BAD_TAGS, '').replace(SVG_BAD_SELF, '')
  // 事件属性、外链引用
  s = s.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
  s = s.replace(/\s(xlink:)?href\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
  // url(...) 只留内部引用 url(#id)
  s = s.replace(/url\(\s*(['"]?)([^)'"]*)\1\s*\)/gi, (m, q, v) => (/^#/.test(String(v || '').trim()) ? m : 'none'))
  // 标签白名单：不认识的标签去掉，内容留着
  s = s.replace(/<\/?\s*([a-zA-Z][\w:-]*)([^>]*)>/g, (m, tag) => (SVG_ALLOWED.has(tag) ? m : ''))
  if (!/<svg[\s>]/i.test(s)) return ''
  if (!/<svg[^>]*viewBox/i.test(s)) s = s.replace(/<svg/i, '<svg viewBox="0 0 120 80"')
  s = s.replace(/\s{2,}/g, ' ').trim()
  return s.slice(0, 6000)
}

/** 自己画的形象：{ svg, at } 或 null（还没画）。 */
export function normalizeDrawing(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}
  const svg = sanitizeSvg(o.svg)
  if (!svg) return null
  return { svg, at: Number(o.at) || Date.now() }
}

/** 第一次打开鱼缸时的样子：几丛水草 + 一块石头 + 一段沉木 + 一个贝壳。 */export function seedTank() {  return normalizeTank({
    decor: [
      { kind: 'plant', x: 0.1, y: 0.94, scale: 1.1, hue: 150 },
      { kind: 'plant', x: 0.18, y: 0.98, scale: 0.8, hue: 168 },
      { kind: 'plant', x: 0.87, y: 0.95, scale: 1.0, hue: 138 },
      { kind: 'rock', x: 0.68, y: 0.97, scale: 1.1 },
      { kind: 'driftwood', x: 0.43, y: 0.96, scale: 1.0 },
      { kind: 'shell', x: 0.3, y: 0.98, scale: 0.8 },
    ],
    speed: 1,
    bubbles: true,
    chatter: { enabled: true, perDay: 6, everyMin: 15 },
  })
}

/**
 * 主动开口：默认关。开着也有限制——每天最多 perDay 句，且距上次说话至少 minGapHours 小时。
 */
export function normalizeProactive(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}
  const num = (v, lo, hi, dft) => {
    const n = Number(v)
    if (!Number.isFinite(n)) return dft
    return Math.min(hi, Math.max(lo, Math.round(n)))
  }
  return {
    enabled: o.enabled === true,
    perDay: num(o.perDay, 1, 3, 1),
    minGapHours: num(o.minGapHours, 1, 72, 6),
  }
}

/** 陪聊模型：provider/model 都空着 = 跟随当前会话默认。 */
export function normalizeModel(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}
  return {
    provider: String(o.provider || '').trim().slice(0, 60),
    model: String(o.model || '').trim().slice(0, 120),
  }
}

/** 导出目录：空着用默认 Downloads\鲸鲸备份。 */
export function normalizeExportDir(raw) {
  const s = raw === null || raw === undefined ? '' : String(raw).trim().slice(0, 260)
  if (!s) return join(homedir(), 'Downloads', '鲸鲸备份')
  return s
}

/** 成长：记忆 1 分、话题 3 分、天数 2 分、对话轮 0.2 分；阈值 50 起每级 ×1.8。
 *  speed 是倍率（设置里可调）：1 = 正常，0.1 = 几乎不动，2 = 长一倍快。 */
export function growthOf({ counts, turns, days, speed = 1 }) {
  const mult = normalizeGrowthSpeed(speed)
  const raw =
    (counts.total || 0) * 1 + (counts.topic || 0) * 3 + Math.max(0, days) * 2 + Math.max(0, turns) * 0.2
  const score = raw * mult
  const scoreRounded = Math.round(score * 10) / 10
  let level = 1
  let need = 50
  let acc = 0
  while (level < 12) {
    if (scoreRounded < acc + need) {
      return { level, score: scoreRounded, into: scoreRounded - acc, need, percent: Math.min(1, (scoreRounded - acc) / need) }
    }
    acc += need
    level += 1
    need = Math.round(need * 1.8)
  }
  return { level, score: scoreRounded, into: scoreRounded - acc, need, percent: 1 }
}
