/** 离线自检：不装插件、不连宿主，只验 store 与纯函数。跑：node test-smoke.mjs */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NurseryStore, growthOf, LEVELS, normalizeBudget, normalizeUsage, normalizeVoiceLock, normalizeGrowthSpeed, normalizeDirection, normalizeStyle, normalizeName, normalizeProactive, normalizeSpeak, normalizeSilent, tokenizeQuery, dayKey, normalizeTank, normalizeChatter, normalizeDecorItem, tankContextFor, seedTank, sanitizeSvg, normalizeDrawing, normalizeSwimPath } from './lib/store.js'
import { buildSystem, buildReflectPrompt, buildJournalPrompt, buildSelfPrompt, buildProactivePrompt, stageOf, respondAsRoe, roeOf, ROE_OPEN_AT, STAGE_NAMES, voiceOf, VOICES } from './lib/prompts.js'

const dir = mkdtempSync(join(tmpdir(), 'fish-nursery-'))
let pass = 0
const ok = (name, fn) => {
  fn()
  pass += 1
  console.log('  ✓ ' + name)
}

try {
  const s = new NurseryStore(dir)

  ok('首次启动写入出生设定（soul + rules 各一条）', () => {
    assert.equal(s.ensureBirth({ birth: '你叫鲸鲸，刚出生。' }), true)
    assert.equal(s.counts().soul, 1)
    assert.equal(s.counts().rules, 1)
    assert.equal(s.counts().fact, 0)
    assert.equal(s.ensureBirth({ birth: '不该再写一次' }), false)
    assert.equal(s.counts().soul, 1)
  })

  ok('写入 / 去重', () => {
    const id = s.insert('fact', { content: '用户是浙江工业大学的学生', keywords: ['学生', '学校'], importance: 2 })
    assert.ok(id.includes('-'))
    assert.equal(s.isDuplicate('fact', '用户是浙江工业大学的学生'), true)
    assert.equal(s.isDuplicate('fact', '用户是浙江工业大学的学生，在机械学院'), true)
    assert.equal(s.isDuplicate('fact', '鲸鲸喜欢下雨天'), false)
  })

  ok('分表隔离：同一条内容进不同层级不算重复', () => {
    s.insert('lesson', { content: '用户是浙江工业大学的学生', keywords: [], importance: 1 })
    assert.equal(s.counts().fact, 1)
    assert.equal(s.counts().lesson, 1)
  })

  ok('检索命中 + 排序', () => {
    s.insert('fact', { content: '用户喜欢冰美式', keywords: ['咖啡', '口味'], importance: 3 })
    const hits = s.search('咖啡 口味')
    assert.ok(hits.length >= 1)
    assert.equal(hits[0].content, '用户喜欢冰美式')
    assert.equal(s.search('完全无关的词组').length, 0)
  })

  ok('更新状态 = 归档', () => {
    const all = s.allMemories()
    const target = all.find((m) => m.content === '用户喜欢冰美式')
    assert.equal(s.update(target.id, { status: 'archived' }), true)
    assert.equal(s.counts().fact, 1)
    assert.equal(s.search('咖啡').length, 0, '归档后不该被检索到')
  })

  ok('对话轮次', () => {
    s.appendTurn('user', '你好')
    s.appendTurn('assistant', '你好呀')
    const turns = s.recentTurns(10)
    assert.equal(turns.length, 2)
    assert.equal(turns[0].role, 'user')
    assert.equal(s.turnCount(), 2)
  })

  ok('检索：切 bigram，长句里的片段也能命中', () => {
    assert.ok(tokenizeQuery('下雨').includes('下雨'))
    assert.ok(tokenizeQuery('我的电脑坏了').includes('电脑'))
    s.insert('fact', { content: '昨天下了雨，地还没干', keywords: [], importance: 1 })
    const hits = s.search('下了雨')
    assert.ok(hits.length >= 1, '「下了雨」应该能命中「昨天下了雨」')
    assert.ok(hits.some((m) => m.content.includes('昨天下了雨')))
  })

  ok('检索：词频高的排前面，不全打平', () => {
    s.insert('fact', { content: '电脑电脑电脑', keywords: ['电脑'], importance: 1 })
    s.insert('fact', { content: '一台电脑', keywords: [], importance: 1 })
    const hits = s.search('电脑')
    assert.ok(hits.length >= 2)
    assert.ok(hits[0].content.includes('电脑电脑电脑'), '词频高的应该排前面')
  })

  ok('主动开口：默认关，参数夹断', () => {
    const p = normalizeProactive(undefined)
    assert.equal(p.enabled, false)
    assert.equal(p.perDay, 1)
    assert.equal(p.minGapHours, 6)
    const q = normalizeProactive({ enabled: true, perDay: 99, minGapHours: 0 })
    assert.equal(q.enabled, true)
    assert.equal(q.perDay, 3)
    assert.equal(q.minGapHours, 1)
  })

  ok('它的话进主会话：默认关，只认 true', () => {
    assert.equal(normalizeSpeak(undefined).enabled, false)
    assert.equal(normalizeSpeak({}).enabled, false)
    assert.equal(normalizeSpeak({ enabled: 'yes' }).enabled, false)
    assert.equal(normalizeSpeak({ enabled: true }).enabled, true)
    assert.equal(s.fish().speak.enabled, false)
    assert.equal(s.saveSpeak({ enabled: true }).enabled, true)
    s.saveSpeak({ enabled: false })
  })

  ok('总开关：默认关，存得住', () => {
    assert.equal(normalizeSilent(undefined).enabled, false)
    assert.equal(normalizeSilent({ enabled: 1 }).enabled, false)
    assert.equal(normalizeSilent({ enabled: true }).enabled, true)
    assert.equal(s.fish().silent.enabled, false)
    assert.equal(s.saveSilent({ enabled: true }).enabled, true)
    assert.equal(s.fish().silent.enabled, true)
    assert.equal(s.saveSilent({ enabled: false }).enabled, false)
  })

  ok('它自己说的话：写入 / 未读 / 已读清零', () => {
    const before = s.unreadCount()
    s.addProactive('我在想那台机械。')
    s.addProactive('你上次说的那个，我还记得。')
    assert.equal(s.unreadCount(), before + 2)
    assert.equal(s.proactiveToday(), 2)
    const list = s.recentProactive(5)
    assert.equal(list.length, 2)
    assert.equal(list[1].text, '你上次说的那个，我还记得。')
    assert.equal(s.addProactive('   '), 0, '空白不该写进去')
    assert.equal(s.markProactiveRead(), 2)
    assert.equal(s.unreadCount(), 0)
  })

  ok('历史上翻：最早一条之前没有更早的', () => {
    const all = s.recentTurns(10)
    const older = s.turnsBefore(all[0].ts, 10)
    assert.equal(older.length, 0)
  })

  ok('主动开口 prompt：深夜措辞更轻，记忆只从笔记本里取', () => {
    const night = buildProactivePrompt({ stage: 1, day: 5, memories: [], hoursSince: 9, lateNight: true })
    assert.ok(night.includes('深夜'))
    const day = buildProactivePrompt({ stage: 1, day: 5, memories: [{ content: '用户喜欢冰美式' }], hoursSince: 2, lateNight: false })
    assert.ok(day.includes('用户喜欢冰美式'))
    assert.ok(!day.includes('深夜'))
  })

  ok('里程碑幂等', () => {    s.milestone('born', '出生')
    s.milestone('born', '出生')
    assert.equal(s.milestones().length, 1)
  })

  ok('成长值单调 + 等级封顶', () => {
    const g1 = growthOf({ counts: { total: 0, topic: 0 }, turns: 0, days: 0 })
    assert.equal(g1.level, 1)
    const g2 = growthOf({ counts: { total: 200, topic: 10 }, turns: 500, days: 60 })
    assert.ok(g2.level >= 2)
    assert.ok(g2.percent <= 1)
  })

  ok('system 里带上阶段与记忆', () => {
    const sys = buildSystem({
      level: 1,
      stage: stageOf(1, 5),
      day: 3,
      memories: [{ level: 'fact', content: '用户喜欢冰美式' }],
      memoryCount: 5,
    })
    assert.ok(sys.includes('第 3 天'))
    assert.ok(sys.includes('用户喜欢冰美式'))
    assert.ok(sys.includes('不假装记得'))
  })

  ok('鱼子酱只会说「哦鲸鲸」，语气靠标点', () => {
    assert.deepEqual(STAGE_NAMES, ['鱼子酱', '幼体', '少年', '成年'])
    assert.equal(stageOf(1, 0), 0)
    assert.equal(stageOf(1, ROE_OPEN_AT - 1), 0)
    assert.equal(stageOf(1, ROE_OPEN_AT), 1)
    assert.ok(roeOf(0) && !roeOf(ROE_OPEN_AT))
    assert.equal(respondAsRoe('你叫什么名字？'), '哦鲸鲸？')
    assert.equal(respondAsRoe('你好呀'), '哦鲸鲸！')
    assert.equal(respondAsRoe('我今天在学校机房调了一下午的机器人手臂'), '哦鲸鲸……')
    assert.equal(respondAsRoe('嗯'), '哦鲸鲸。')
    for (const s of ['你叫什么名字？', '你好呀', '嗯']) {
      assert.ok(respondAsRoe(s).startsWith('哦鲸鲸'))
    }
  })

  ok('反思 prompt 带上本轮与已有记忆', () => {
    const p = buildReflectPrompt({ userText: '我叫主人', botText: '记住了', existing: [{ level: 'fact', content: '用户在杭州' }], memoryCount: 3 })
    assert.ok(p.includes('我叫主人'))
    assert.ok(p.includes('用户在杭州'))
    assert.ok(p.includes('只输出 JSON 数组'))
  })

  ok('六个层级都存在', () => {
    assert.deepEqual(LEVELS, ['soul', 'user', 'fact', 'lesson', 'topic', 'rules'])
  })

  ok('每日用量：按天记、跨天归零、限额单位是千万', () => {
    // 限额：缺省 1（=1000 万），0 = 不限，夹在 0–100
    assert.deepEqual(normalizeBudget(null), { dailyUnits: 1 })
    assert.deepEqual(normalizeBudget({ dailyUnits: 0 }), { dailyUnits: 0 })
    assert.deepEqual(normalizeBudget({ dailyUnits: 3.5 }), { dailyUnits: 3.5 })
    assert.deepEqual(normalizeBudget({ dailyUnits: 999 }), { dailyUnits: 100 })
    // 跨天：不是今天的数据一律归零
    const today = dayKey()
    assert.deepEqual(normalizeUsage({ day: '2000-01-01', input: 99, output: 1 }), { day: today, input: 0, output: 0 })
    assert.deepEqual(normalizeUsage({ day: today, input: 5, output: 2 }), { day: today, input: 5, output: 2 })
    // 记账：同一份 store 上累加
    s.addUsage(1000, 200)
    assert.equal(s.usageToday().input, 1000)
    s.addUsage(500, 50)
    const u = s.usageToday()
    assert.equal(u.input, 1500)
    assert.equal(u.output, 250)
    assert.equal(u.day, today)
    // fish() 里 budget 缺省也有值
    assert.equal(s.fish().budget.dailyUnits, 1)
  })

  ok('语气：每个阶段三档，按本级进度切换', () => {
    // 鱼子酱没有语气档
    assert.equal(voiceOf(0, 0.5).name, '卵里')
    // 幼体：0/33%/66% 三档
    assert.equal(voiceOf(1, 0).name, '刚会说话')
    assert.equal(voiceOf(1, 0.32).name, '刚会说话')
    assert.equal(voiceOf(1, 0.33).name, '学舌')
    assert.equal(voiceOf(1, 0.65).name, '学舌')
    assert.equal(voiceOf(1, 0.66).name, '话变多')
    assert.equal(voiceOf(1, 1).name, '话变多')
    // 少年 / 成年各三档，且名字不重复
    assert.deepEqual(VOICES[2].map((v) => v.name), ['会串话', '会解释', '有看法'])
    assert.deepEqual(VOICES[3].map((v) => v.name), ['讲得清', '有判断', '沉下来'])
    // 每档都有 hint 与至少两条样例
    for (const stage of [1, 2, 3]) {
      for (const v of VOICES[stage]) {
        assert.ok(v.hint.length > 10, v.name + ' 缺 hint')
        assert.ok(v.samples.length >= 2, v.name + ' 缺样例')
      }
    }
    // 越界不炸
    assert.equal(voiceOf(9, 0.5).stage, 9)
    assert.equal(voiceOf(1, -1).name, '刚会说话')
    assert.equal(voiceOf(1, 9).name, '话变多')
  })

  ok('system 里注入语气档与样例，但没有样例时不乱写', () => {
    const v = voiceOf(1, 0.7)
    const sys = buildSystem({ level: 1, stage: 1, day: 2, memories: [], memoryCount: 0, voice: v })
    assert.ok(sys.includes('话变多'))
    assert.ok(sys.includes(v.hint))
    assert.ok(sys.includes(v.samples[0]))
    const bare = buildSystem({ level: 1, stage: 1, day: 2, memories: [], memoryCount: 0 })
    assert.ok(!bare.includes('像这样说话'))
  })

  ok('锁定阶段：只改语气，越界夹断、可落盘', () => {
    assert.deepEqual(normalizeVoiceLock(null), { enabled: false, stage: null, percent: null })
    assert.deepEqual(normalizeVoiceLock({ enabled: true, stage: 2, percent: 0.5 }), { enabled: true, stage: 2, percent: 0.5 })
    assert.equal(normalizeVoiceLock({ stage: 9 }).stage, 3)
    assert.equal(normalizeVoiceLock({ stage: -3 }).stage, 0)
    assert.equal(normalizeVoiceLock({ percent: 5 }).percent, 1)
    assert.equal(normalizeVoiceLock({ percent: -1 }).percent, 0)
    assert.equal(normalizeVoiceLock({ enabled: 'yes' }).enabled, false, '非布尔 true 一律当没开')
    assert.equal(s.fish().voiceLock.enabled, false)
    const saved = s.saveVoiceLock({ enabled: true, stage: 3, percent: 0.8 })
    assert.deepEqual(saved, { enabled: true, stage: 3, percent: 0.8 })
    assert.equal(s.fish().voiceLock.stage, 3)
    assert.equal(s.saveVoiceLock({ enabled: false }).stage, 3, '关掉锁定不丢上次选的档位')
  })

  ok('成长速度：倍率生效、下限 0.1 步进 0.1、越界夹断', () => {
    const base = { counts: { total: 20, topic: 2 }, turns: 10, days: 3 }
    const g1 = growthOf({ ...base, speed: 1 })
    const g2 = growthOf({ ...base, speed: 2 })
    const gLow = growthOf({ ...base, speed: 0.1 })
    const gZero = growthOf({ ...base, speed: 0 })
    assert.ok(Math.abs(g2.score - g1.score * 2) < 0.11, '2 倍速分数应翻倍：' + g1.score + ' → ' + g2.score)
    assert.ok(Math.abs(gLow.score - g1.score * 0.1) < 0.11, '0.1 倍速应为十分之一：' + gLow.score)
    assert.ok(gLow.level >= 1)
    // 0 不再放行，夹到下限 0.1
    assert.equal(gZero.score, gLow.score, '0 倍速应被夹成 0.1 倍')
    assert.equal(normalizeGrowthSpeed(0), 0.1)
    assert.equal(normalizeGrowthSpeed(-3), 0.1)
    // 夹断
    assert.equal(normalizeGrowthSpeed(9), 5)
    assert.equal(normalizeGrowthSpeed('abc'), 1)
    assert.equal(normalizeGrowthSpeed(1.26), 1.3)
    assert.equal(normalizeGrowthSpeed(0.26), 0.3)
    assert.equal(normalizeGrowthSpeed(0.04), 0.1)
    // 落盘
    assert.equal(s.fish().growthSpeed, 1)
    assert.equal(s.saveGrowthSpeed(0.7), 0.7)
    assert.equal(s.fish().growthSpeed, 0.7)
    s.saveGrowthSpeed(1)
  })

  ok('成长方向：空着是自由发展，长句子截到 120 字', () => {
    assert.equal(normalizeDirection(null), '')
    assert.equal(normalizeDirection(undefined), '')
    assert.equal(normalizeDirection('   '), '')
    assert.equal(normalizeDirection('稳重点，别一惊一乍  '), '稳重点，别一惊一乍')
    assert.equal(normalizeDirection('a  b\n c'), 'a b c')
    assert.equal(normalizeDirection('长'.repeat(200)).length, 120)
    assert.equal(s.fish().direction, '')
    assert.equal(s.saveDirection('多问为什么，少下结论'), '多问为什么，少下结论')
    assert.equal(s.fish().direction, '多问为什么，少下结论')
    s.saveDirection('')
    assert.equal(s.fish().direction, '')
  })

  ok('日记：今天写过没有按本地日期算', () => {
    assert.equal(s.hasJournalToday(), false)
    s.writeJournal('今天知道主人在杭州。')
    assert.equal(s.hasJournalToday(), true)
    const dir2 = mkdtempSync(join(tmpdir(), 'fish-nursery-j-'))
    try {
      const s2 = new NurseryStore(dir2)
      s2.writeJournal('昨天的一句', Date.now() - 36 * 3600000)
      assert.equal(s2.hasJournalToday(), false, '昨天写的不算今天')
      s2.close()
    } finally {
      rmSync(dir2, { recursive: true, force: true })
    }
  })

  ok('system：带成长方向时出现「耳边的风」，不带时不出现', () => {
    const base = { level: 1, stage: 1, day: 2, memories: [], memoryCount: 0, voice: voiceOf(1, 0.1) }
    const plain = buildSystem(base)
    assert.ok(!plain.includes('耳边的风'), '没方向时不该有这一段')
    const withDir = buildSystem({ ...base, direction: '多问为什么，少下结论' })
    assert.ok(withDir.includes('耳边的风'), '有方向时应注入')
    assert.ok(withDir.includes('多问为什么，少下结论'))
    assert.ok(withDir.includes('[[记:'), 'system 里应教它怎么写笔记标记')
    assert.ok(buildJournalPrompt({ day: 2, stage: 1, lines: '- 你好' }).includes('只写一句'))
    assert.ok(buildSelfPrompt({ memories: [], count: 0 }).includes('什么样的鲸鲸'))
  })

  ok('说话的样子：反鲸八股与语言习惯进 system，空着就不注入', () => {
    assert.equal(normalizeStyle(null), '')
    assert.equal(normalizeStyle('  '), '')
    assert.equal(normalizeStyle('a\n\n\n\nb'), 'a\n\nb', '多余空行压成一个')
    assert.equal(normalizeStyle('x'.repeat(500)).length, 400, '最多 400 字')
    const base = { level: 1, stage: 1, day: 2, memories: [], memoryCount: 0, voice: voiceOf(1, 0.1) }
    assert.ok(!buildSystem(base).includes('说话习惯'), '没填时不该有这一段')
    const styled = buildSystem({ ...base, style: '把话说短\n别用「不是…而是…」' })
    assert.ok(styled.includes('主人给你定下的说话习惯'))
    assert.ok(styled.includes('把话说短'))
    assert.ok(styled.includes('别用「不是…而是…」'), '换行要保留')
  })

  ok('名字：它自己的名字能带进 system，也能从标记里读出来', () => {
    assert.equal(normalizeName('  小白  '), '小白')
    assert.equal(normalizeName('「鲸鲸」'), '鲸鲸', '去掉引号')
    assert.equal(normalizeName('一二三四五六七八九十十一十二十三'), '一二三四五六七八九十十一', '最多 12 字')
    assert.equal(normalizeName(''), '')
    const base = { level: 1, stage: 1, day: 2, memories: [], memoryCount: 0, voice: voiceOf(1, 0.1) }
    assert.ok(buildSystem({ ...base, name: '小白' }).includes('你是小白'), 'system 里应带当前名字')
    assert.ok(buildSystem({ ...base, name: '小白' }).includes('[[改名:'), 'system 里应教它改名标记')
  })

  ok('改名：写完落盘，出生设定里的旧名一起换掉', () => {
    const s2 = new NurseryStore(join(dir, 'rename'))
    s2.ensureBirth({ birth: '你叫鲸鲸，是一条刚出生的小肥鱼。' })
    assert.equal(s2.fish().name, '鲸鲸')
    const next = s2.saveName('小白')
    assert.equal(next, '小白')
    assert.equal(s2.fish().name, '小白', '名字要落盘')
    const soul = s2.allMemories().find((m) => m.source === 'birth' && m.level === 'soul')
    assert.ok(soul && soul.content.includes('小白'), '出生设定里的旧名要换掉')
    assert.ok(!soul.content.includes('鲸鲸'), '不该同时留两个名字')
    assert.equal(s2.saveName('   '), '小白', '空名字不生效')
    s2.close()
  })

  ok('鱼缸：位置归一化、只认认识的物件、第一次给一缸基础摆设', () => {
    const a = normalizeDecorItem({ kind: 'plant', x: 2, y: -1, scale: 9, hue: 999 })
    assert.equal(a.x, 1, 'x 夹到 0–1')
    assert.equal(a.y, 0, 'y 夹到 0–1')
    assert.equal(a.scale, 2.5, 'scale 上限 2.5')
    assert.equal(a.hue, 360, 'hue 夹到 360')
    assert.equal(normalizeDecorItem({ kind: 'nope' }), null, '不认识的物件直接丢掉')
    assert.equal(normalizeDecorItem({ kind: 'label' }).text, '我的水族箱', 'label 有默认文字')
    assert.equal(normalizeDecorItem({ kind: 'label', text: '我的水族箱' }).text, '我的水族箱')
    assert.ok(normalizeDecorItem({ kind: 'label', text: 'x'.repeat(40) }).text.length <= 24, 'label 文字截断')
    const seed = seedTank()
    assert.equal(seed.decor.length, 6, '第一次给 6 件摆设')
    assert.equal(seed.bubbles, true)
    assert.equal(seed.chatter.enabled, true)
  })

  ok('鱼缸：聊天默认开、每天封顶 6 句、至少隔 15 分钟', () => {
    assert.deepEqual(normalizeChatter(null), { enabled: true, perDay: 6, everyMin: 15 })
    assert.equal(normalizeChatter({ enabled: false }).enabled, false, '只认显式关闭')
    assert.equal(normalizeChatter({ perDay: 999 }).perDay, 24, 'perDay 上限 24')
    assert.equal(normalizeChatter({ perDay: -3 }).perDay, 0, 'perDay 下限 0')
    assert.equal(normalizeChatter({ everyMin: 1 }).everyMin, 2, 'everyMin 下限 2')
    const t = normalizeTank({ decor: [{ kind: 'rock' }, { kind: 'bad' }], speed: 9, bubbles: false })
    assert.equal(t.decor.length, 1, '坏物件被过滤')
    assert.equal(t.speed, 2, 'speed 上限 2')
    assert.equal(t.bubbles, false, '显式关掉气泡')
  })

  ok('鱼缸：缸里的东西存得住、挪得动、也拿得走', () => {
    const s3 = new NurseryStore(join(dir, 'tank'), { tankDir: join(dir, 'tank') })
    s3.ensureBirth({ birth: '你叫鲸鲸。' })
    const base = s3.tank()
    assert.equal(base.decor.length >= 1, true, '第一次打开就有基础摆设')
    const added = s3.tankAdd({ kind: 'plant', x: 0.5, y: 0.9, scale: 1.2 })
    assert.ok(added && added.id, '放进去要有 id')
    const moved = s3.tankMove(added.id, 0.2, 0.8)
    assert.equal(moved.x, 0.2, '挪得动')
    assert.equal(s3.tankRemove(added.id), true, '拿得走')
    assert.equal(s3.tankRemove(added.id), false, '拿第二次就没了')
    s3.tankSet({ speed: 1.5, bubbles: false })
    assert.equal(s3.tank().speed, 1.5, '调速要落盘')
    s3.tankClear()
    assert.equal(s3.tank().decor.length, 0, '清空')
    s3.close()
  })

  ok('同伴：只写名字和天数，不写对方的笔记与说过的话（它们只在鱼缸里见面）', () => {
    const base = { level: 1, stage: 1, day: 2, memories: [], memoryCount: 0, voice: voiceOf(1, 0.1) }
    const withMate = buildSystem({
      ...base,
      siblings: [{ name: '小白', day: 3, direction: '多问为什么', notes: ['不该出现的事'], say: '不该出现的话' }],
    })
    assert.ok(withMate.includes('小白'), '要有同伴名字')
    assert.ok(withMate.includes('出生第 3 天'), '要有天数')
    assert.ok(!withMate.includes('不该出现的事'), '不能带对方的笔记')
    assert.ok(!withMate.includes('不该出现的话'), '不能带对方说过的话')
    assert.ok(withMate.includes('只在鱼缸里'), '要写明只在鱼缸碰面')
    assert.ok(!buildSystem(base).includes('同伴'), '没有同伴时不出现这一段')
  })

  ok('鱼缸：上下文去掉自己说的、超预算丢最旧、单条截断', () => {
    const now = Date.now()
    const chats = [
      { ts: now - 50000, fromId: 'a', fromName: '鲸鲸', text: '最早那句' },
      { ts: now - 40000, fromId: 'b', fromName: '小白', text: '小白说的' },
      { ts: now - 30000, fromId: 'a', fromName: '鲸鲸', text: '我自己说的' },
      { ts: now - 20000, fromId: 'b', fromName: '小白', text: 'x'.repeat(120) },
      { ts: now - 10000, fromId: 'b', fromName: '小白', text: '最近一句' },
    ]
    const mine = tankContextFor(chats, { selfId: 'a', limit: 6, maxChars: 420, oneMax: 60 })
    assert.equal(mine.some((l) => l.includes('我自己说的')), false, '不能把这条鲸鲸自己说的当别人说的')
    assert.equal(mine.some((l) => l.includes('最早那句')), false, '最早那句是它自己说的，也不该有')
    assert.ok(mine.length >= 2, '别人的话要带上')
    assert.ok(mine.every((l) => /^\d{2}:\d{2} \S+: /.test(l)), '格式是「HH:MM 名字: 内容」')
    assert.ok(mine.some((l) => l.includes('…')), '超长单条要截断')
    assert.ok(mine[mine.length - 1].includes('最近一句'), '时间升序，最近的排最后')
    const tight = tankContextFor(chats, { selfId: 'a', limit: 6, maxChars: 30, oneMax: 60 })
    assert.equal(tight.length, 1, '预算很紧时只留最近那条')
    assert.ok(tight[0].includes('最近一句'), '丢的是最旧的，留下最近')
    assert.deepEqual(tankContextFor([], { selfId: 'a' }), [], '空缸给空数组')
  })

  ok('自画像：只留画图用得上的元素，脚本与事件全删掉', () => {
    const good = '<svg viewBox="0 0 120 80"><path d="M0 0 L10 10" fill="#3fa9c9"/><circle cx="10" cy="10" r="3"/></svg>'
    const kept = sanitizeSvg(good)
    assert.ok(kept.includes('<path') && kept.includes('<circle'), '正常图形要留下')
    const bad = '<svg viewBox="0 0 1 1"><script>alert(1)</script><path d="M0 0" onload="x()" fill="url(http://e/x.png)"/><foreignObject><div>x</div></foreignObject></svg>'
    const out = sanitizeSvg(bad)
    assert.ok(!/script|onload|foreignObject|http/i.test(out), '危险内容要清干净，实际：' + out)
    assert.ok(out.includes('<path'), 'path 本身要留下')
    assert.equal(sanitizeSvg('你好呀'), '', '不是 SVG 就返回空')
    assert.equal(sanitizeSvg('<svg><a href="javascript:1">x</a></svg>'), '', '带 javascript: 的整段不要')
    assert.ok(sanitizeSvg('<svg><path d="M0 0"/></svg>').includes('viewBox'), '没写 viewBox 的补一个')
    assert.equal(normalizeDrawing(null), null, '没画过就是 null')
    assert.ok(normalizeDrawing({ svg: good }).svg.includes('<path'), '画过就存下来')
  })

  ok('游动路线：至少三个点才算数，挨太近的合并，越界的夹回缸里', () => {
    assert.equal(normalizeSwimPath([]).length, 0, '没给点就没有路线')
    assert.equal(normalizeSwimPath([[0.2, 0.2], [0.8, 0.8]]).length, 0, '两个点不算数')
    const p = normalizeSwimPath([[0.2, 0.3], [0.5, 0.2], [0.85, 0.35], [0.7, 0.65], [1.4, -0.2]])
    assert.equal(p.length, 5, '五个点都要留下')
    assert.ok(p[4][0] <= 1 && p[4][0] >= 0 && p[4][1] >= 0, '越界的点要夹回 0–1')
    assert.equal(normalizeSwimPath([[0.2, 0.3], [0.205, 0.302], [0.5, 0.2], [0.8, 0.8]]).length, 3, '挨太近的点要合并')
    assert.equal(normalizeSwimPath('nope').length, 0, '不是数组就当没给')
  })

  s.close()
  console.log(`\nSMOKE PASS ${pass} 项`)
} finally {
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {
    /* 清理失败不影响结论 */
  }
}
