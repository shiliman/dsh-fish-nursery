/**
 * 培养哦鲸鲸 · 面板
 *
 * 左：跟它说话；右：它自己的笔记本（soul/user/fact/lesson/topic）、日记、里程碑。
 * 数据全部走 /fish-nursery/*（见 lib/index.js），面板不碰任何别的插件。
 */
window.__ModuleLoader__.load({
  id: 'dsh-fish-nursery',
  factory(require) {
    try {
      const React = require('react')
      const h = React.createElement
      const { useEffect, useState, useRef, useCallback } = React

      const CSS = `
.nur-page { height:100%; box-sizing:border-box; display:flex; flex-direction:column; overflow:hidden; color:var(--dsw-alias-label-primary,#e6e6e6); }
.nur-head { display:flex; align-items:center; gap:12px; padding:16px 20px 12px; border-bottom:1px solid var(--dsw-alias-border-l1,#262626); }
.nur-avatar { width:40px; height:40px; border-radius:12px; background:linear-gradient(135deg,#0d2a3a,#134a5c); display:flex; align-items:center; justify-content:center; flex:0 0 auto; }
.nur-name { font-size:15px; font-weight:600; letter-spacing:.2px; }
.nur-name-row { position:relative; display:flex; align-items:center; gap:6px; }
.nur-name-btn { display:inline-flex; align-items:center; gap:5px; padding:0; border:0; background:transparent; color:inherit; font-family:inherit; font-size:15px; font-weight:600; letter-spacing:.2px; cursor:pointer; }
.nur-name-btn:hover { color:#9fd8e8; }
.nur-caret { font-size:10px; opacity:.6; }
.nur-fishmenu { position:absolute; top:25px; left:0; z-index:40; min-width:196px; padding:5px; border-radius:11px; border:1px solid rgba(255,255,255,.12); background:var(--dsw-alias-bg-layer-2,#161616); box-shadow:0 12px 32px rgba(0,0,0,.5); }
.nur-fishitem { display:flex; align-items:center; justify-content:space-between; gap:10px; width:100%; padding:7px 9px; border:0; border-radius:8px; background:transparent; color:var(--dsw-alias-label-primary,#e2e2e2); font-family:inherit; font-size:12.5px; text-align:left; cursor:pointer; }
.nur-fishitem:hover { background:rgba(255,255,255,.06); }
.nur-fishitem.cur { background:rgba(63,169,201,.14); color:#9fd8e8; }
.nur-fishday2 { font-size:10.5px; color:#8a8a8a; }
.nur-fishmenu-hint { margin-top:4px; padding:6px 9px 3px; font-size:10.5px; line-height:1.5; color:#7d7d7d; border-top:1px solid rgba(255,255,255,.07); }
.nur-meta { font-size:11px; color:var(--dsw-alias-label-secondary,#8f8f8f); margin-top:3px; }
.nur-grow { margin-left:auto; display:flex; flex-direction:column; gap:5px; min-width:190px; }
.nur-grow-top { display:flex; align-items:baseline; gap:8px; font-size:11px; color:var(--dsw-alias-label-secondary,#8f8f8f); }
.nur-grow-lv { font-size:12px; font-weight:600; color:#7fd8e8; }
.nur-grow-top .sp { margin-left:auto; }
.nur-bar { height:6px; border-radius:999px; background:rgba(255,255,255,.08); overflow:hidden; }
.nur-bar > i { display:block; height:100%; border-radius:999px; background:linear-gradient(90deg,#3fa9c9,#7fe0d8); transition:width .45s ease; }
.nur-body { flex:1; display:flex; min-height:0; }
.nur-chat { flex:1; display:flex; flex-direction:column; min-width:0; border-right:1px solid var(--dsw-alias-border-l1,#232323); }
.nur-chat-head { display:flex; align-items:center; gap:8px; padding:10px 20px; font-size:11px; color:var(--dsw-alias-label-secondary,#8b8b8b); }
.nur-dot { width:6px; height:6px; border-radius:50%; background:#54be78; flex:0 0 auto; }
.nur-dot.busy { background:#ffb43c; animation:nur-blink 1.1s ease-in-out infinite; }
@keyframes nur-blink { 0%,100%{opacity:.35} 50%{opacity:1} }
.nur-msgs { flex:1; overflow-y:auto; padding:6px 20px 18px; scrollbar-width:thin; scrollbar-color:var(--dsw-alias-scrollbar-bg-l2,rgba(255,255,255,.16)) transparent; }
.nur-msgs::-webkit-scrollbar { width:8px; }
.nur-msgs::-webkit-scrollbar-thumb { border-radius:999px; background:var(--dsw-alias-scrollbar-bg-l2,rgba(255,255,255,.16)); }
.nur-msg { display:flex; margin-top:14px; }
.nur-msg.me { justify-content:flex-end; }
.nur-bubble { max-width:78%; padding:9px 13px; border-radius:12px; font-size:13px; line-height:1.7; white-space:pre-wrap; word-break:break-word; }
.nur-msg.bot .nur-bubble { background:var(--dsw-alias-bg-layer-2,#171717); border:1px solid var(--dsw-alias-border-l1,#2a2a2a); border-top-left-radius:4px; }
.nur-msg.me .nur-bubble { background:rgba(63,169,201,.16); border:1px solid rgba(63,169,201,.38); border-top-right-radius:4px; }
.nur-bubble.said { border-left:2px solid rgba(63,169,201,.6); }
.nur-older { display:flex; justify-content:center; padding:6px 0 2px; }
.nur-icon { position:relative; display:inline-flex; }
.nur-badge { position:absolute; top:-3px; right:-5px; min-width:8px; height:8px; padding:0 2px; box-sizing:border-box; border-radius:999px; background:#e85a5a; color:#fff; font-size:8px; line-height:8px; text-align:center; font-weight:600; }
.nur-bubble.dim { color:#9a9a9a; font-style:normal; }
.nur-bubble.err { border-color:rgba(230,90,90,.45); background:rgba(230,90,90,.10); color:#ff9d9d; }
.nur-empty { margin:26px 0 0; border:1px dashed var(--dsw-alias-border-l1,#333); border-radius:12px; padding:26px 22px; font-size:12px; line-height:2; color:var(--dsw-alias-label-secondary,#8f8f8f); }
.nur-empty b { color:#7fd8e8; font-weight:600; }
.nur-input { border-top:1px solid var(--dsw-alias-border-l1,#232323); padding:12px 16px 14px; }
.nur-input-row { display:flex; align-items:flex-end; gap:8px; }
.nur-ta { flex:1; min-height:40px; max-height:150px; resize:none; padding:10px 12px; border-radius:10px; border:1px solid var(--dsw-alias-border-l1,#333); background:var(--dsw-alias-bg-layer-2,#141414); color:var(--dsw-alias-label-primary,#e8e8e8); font-family:inherit; font-size:13px; line-height:1.6; outline:none; }
.nur-ta:focus { border-color:rgba(63,169,201,.55); }
.nur-btn { font-size:12px; padding:9px 16px; border-radius:10px; border:1px solid var(--dsw-alias-border-l1,#3a3a3a); background:transparent; color:var(--dsw-alias-label-primary,#dedede); cursor:pointer; font-family:inherit; white-space:nowrap; }
.nur-btn:hover:not(:disabled) { border-color:var(--dsw-alias-label-secondary,#8a8a8a); }
.nur-btn.primary { border-color:rgba(63,169,201,.55); background:rgba(63,169,201,.14); color:#9ee6f2; }
.nur-btn.primary:hover:not(:disabled) { border-color:rgba(63,169,201,.9); }
.nur-btn.mini { font-size:11px; padding:4px 9px; border-radius:8px; }
.nur-btn:disabled { opacity:.45; cursor:default; }
.nur-hint { margin-top:6px; font-size:10px; color:var(--dsw-alias-label-secondary,#777); }
.nur-side { width:330px; flex:0 0 auto; display:flex; flex-direction:column; min-height:0; background:var(--dsw-alias-bg-layer-1,#161616); }
.nur-tabs { display:flex; gap:4px; padding:10px 12px 8px; border-bottom:1px solid var(--dsw-alias-border-l1,#252525); }
.nur-tab { font-size:12px; padding:5px 10px; border-radius:8px; border:1px solid transparent; background:transparent; color:var(--dsw-alias-label-secondary,#8f8f8f); cursor:pointer; font-family:inherit; }
.nur-tab.on { border-color:var(--dsw-alias-border-l1,#333); background:var(--dsw-alias-bg-layer-2,#1d1d1d); color:var(--dsw-alias-label-primary,#e6e6e6); }
.nur-side-body { flex:1; overflow-y:auto; padding:10px 12px 20px; scrollbar-width:thin; scrollbar-color:var(--dsw-alias-scrollbar-bg-l2,rgba(255,255,255,.16)) transparent; }
.nur-speak { padding:8px 12px 9px; border-bottom:1px solid var(--dsw-alias-border-l1,#252525); display:flex; flex-direction:column; gap:5px; }
.nur-speak-in { display:flex; align-items:center; gap:6px; font-size:11px; color:var(--dsw-alias-label-primary,#d8d8d8); cursor:pointer; user-select:none; }
.nur-speak-in input { width:13px; height:13px; accent-color:#3fa9c9; cursor:pointer; }
.nur-speak-hint { font-size:10px; line-height:1.65; color:#7d7d7d; }
.fns-note code { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:10.5px; padding:1px 4px; border-radius:4px; background:var(--dsw-alias-bg-layer-2,#1e1e1e); color:#9fd8e8; }
.nur-side-body::-webkit-scrollbar { width:8px; }
.nur-side-body::-webkit-scrollbar-thumb { border-radius:999px; background:var(--dsw-alias-scrollbar-bg-l2,rgba(255,255,255,.16)); }
.nur-group { margin-bottom:6px; }
.nur-group-head { display:flex; align-items:center; gap:8px; padding:7px 8px; border-radius:8px; cursor:pointer; user-select:none; }
.nur-group-head:hover { background:rgba(255,255,255,.04); }
.nur-group-name { font-size:12px; font-weight:600; }
.nur-group-n { font-size:10px; color:var(--dsw-alias-label-secondary,#8a8a8a); }
.nur-group-arrow { margin-left:auto; font-size:10px; color:var(--dsw-alias-label-secondary,#777); }
.nur-mem { position:relative; margin:2px 0 2px 10px; padding:8px 24px 8px 10px; border-left:2px solid rgba(63,169,201,.35); font-size:12px; line-height:1.65; color:#d6d6d6; white-space:pre-wrap; word-break:break-word; }
.nur-mem-time { display:block; margin-top:3px; font-size:10px; color:#7d7d7d; }
.nur-mem-del { position:absolute; top:6px; right:4px; width:18px; height:18px; line-height:16px; text-align:center; border-radius:6px; border:1px solid transparent; background:transparent; color:#8a8a8a; cursor:pointer; font-size:12px; padding:0; }
.nur-mem-del:hover { border-color:rgba(230,90,90,.5); color:#ff9d9d; }
.nur-mem-edit { position:absolute; top:6px; right:24px; width:18px; height:18px; line-height:16px; text-align:center; border-radius:6px; border:1px solid transparent; background:transparent; color:#8a8a8a; cursor:pointer; font-size:11px; padding:0; }
.nur-mem-edit:hover { border-color:rgba(63,169,201,.55); color:#8fd6ea; }
.nur-mem-editbox { width:100%; box-sizing:border-box; font-size:12px; line-height:1.6; padding:6px 8px; border-radius:8px; border:1px solid var(--dsw-alias-border-l1,#333); background:var(--dsw-alias-bg-layer-2,#141414); color:#e6e6e6; font-family:inherit; resize:vertical; outline:none; }
.nur-mem-editrow { display:flex; gap:6px; margin-top:6px; }
.nur-mini { font-size:11px; padding:4px 10px; border-radius:7px; border:1px solid var(--dsw-alias-border-l1,#3a3a3a); background:transparent; color:var(--dsw-alias-label-primary,#dedede); cursor:pointer; font-family:inherit; }
.nur-mem-add { margin-top:10px; padding:10px; border:1px dashed var(--dsw-alias-border-l1,#333); border-radius:10px; }
.nur-mem-add-row { display:flex; gap:6px; }
.nur-select { font-size:11px; padding:5px 6px; border-radius:8px; border:1px solid var(--dsw-alias-border-l1,#333); background:var(--dsw-alias-bg-layer-2,#141414); color:#dedede; font-family:inherit; outline:none; }
.nur-add-input { flex:1; font-size:11px; padding:5px 8px; border-radius:8px; border:1px solid var(--dsw-alias-border-l1,#333); background:var(--dsw-alias-bg-layer-2,#141414); color:#dedede; font-family:inherit; outline:none; }
.nur-journal { padding:9px 4px; border-bottom:1px dashed var(--dsw-alias-border-l1,#262626); font-size:12px; line-height:1.7; color:#cfcfcf; }
.nur-journal-time { font-size:10px; color:#7d7d7d; margin-bottom:2px; }
.nur-mile { display:flex; align-items:center; gap:8px; padding:7px 4px; font-size:12px; color:#d8d8d8; }
.nur-mile-dot { width:6px; height:6px; border-radius:50%; background:#54be78; flex:0 0 auto; }
.nur-mile-meta { margin-left:auto; font-size:10px; color:#7d7d7d; }
.nur-side-empty { padding:22px 10px; text-align:center; font-size:11px; line-height:1.9; color:#858585; }
.nur-err { margin:10px 16px 0; padding:8px 12px; border-radius:8px; font-size:12px; background:rgba(230,90,90,.12); border:1px solid rgba(230,90,90,.4); color:#ff9d9d; }
@media (max-width: 900px) { .nur-side { width:280px; } }
@media (max-width: 720px) { .nur-body { flex-direction:column; } .nur-side { width:100%; border-top:1px solid var(--dsw-alias-border-l1,#232323); max-height:42%; } }
`

      async function api(path, init) {
        const res = await fetch(path, init)
        let data = null
        try {
          data = await res.json()
        } catch {
          data = null
        }
        if (!res.ok || !data || data.ok === false) {
          const msg = (data && (data.message || data.code)) || '请求失败（HTTP ' + res.status + '）'
          throw new Error(msg)
        }
        return data
      }

      function fmtTokens(n) {
        const v = Number(n) || 0
        if (v >= 1e8) return (v / 1e8).toFixed(2) + ' 亿 tokens'
        if (v >= 1e4) return (v / 1e4).toFixed(1) + ' 万 tokens'
        return v + ' tokens'
      }

      function fmt(ts) {
        const d = new Date(Number(ts) || 0)
        const p = (n) => String(n).padStart(2, '0')
        return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
      }

      function WhaleMark() {
        return h(
          'svg',
          { width: 26, height: 26, viewBox: '0 0 64 64', 'aria-hidden': true },
          h('path', {
            d: 'M12 35c0-8.4 7.4-13.6 16.8-13.6 7.2 0 12.5 2.9 14.6 7.1 2.2-1 3.9-3 4.9-5.9 1.2 5.1.4 9.3-1.8 12.3 1.9 3.8 2.9 7.7 2.9 11.7-3.2-3-6.3-4.7-9.6-4.7-2.1 4-6.4 6.3-11.4 6.3-9.2 0-16.4-5.2-16.4-13.2z',
            fill: '#5fd0e0',
          }),
          h('circle', { cx: 21.5, cy: 31.5, r: 2.1, fill: '#0d1e2b' }),
        )
      }

      function SidebarIcon() {
        const [unread, setUnread] = useState(0)

        useEffect(() => {
          let alive = true
          const tick = async () => {
            try {
              const r = await fetch('/fish-nursery/unread', { headers: { accept: 'application/json' } })
              const d = await r.json()
              if (alive) setUnread((d && d.count) || 0)
            } catch {
              /* 宿主还没起来或面板关了：静默 */
            }
          }
          tick()
          const timer = setInterval(tick, 30000)
          return () => {
            alive = false
            clearInterval(timer)
          }
        }, [])

        return h(
          'span',
          { className: 'nur-icon' },
          h(
            'svg',
            {
            width: 16,
            height: 16,
            viewBox: '0 0 16 16',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.3,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
          },
          h('path', { d: 'M2.4 8.6c0-2.2 2-3.5 4.4-3.5 1.9 0 3.3.8 3.8 1.9.6-.3 1-.8 1.3-1.6.3 1.4.1 2.5-.5 3.3.5 1 .8 2 .8 3-1-.8-1.9-1.2-2.7-1.2-.6 1-1.8 1.7-3.1 1.7-2.3 0-4-1.4-4-3.6z' }),
          h('circle', { cx: 5.2, cy: 7.9, r: 0.7, fill: 'currentColor', stroke: 'none' }),
          ),
          unread > 0 ? h('span', { className: 'nur-badge' }, unread > 9 ? '9+' : String(unread)) : null,
        )
      }

      const CSS_SETTINGS = `
.fns-page { height:100%; overflow-y:auto; padding:18px 20px 36px; box-sizing:border-box; color:var(--dsw-alias-label-primary,#e6e6e6); scrollbar-width:thin; }
.fns-h { font-size:15px; font-weight:600; margin:0 0 6px; }
.fns-sub { font-size:11px; line-height:1.85; color:var(--dsw-alias-label-secondary,#8f8f8f); margin:0 0 16px; max-width:640px; }
.fns-card { border:1px solid var(--dsw-alias-border-l1,#2a2a2a); border-radius:12px; padding:14px 16px; margin-bottom:14px; background:var(--dsw-alias-bg-layer-1,#151515); max-width:720px; }
.fns-card h3 { font-size:13px; font-weight:600; margin:0 0 8px; }
.fns-note { font-size:11px; line-height:1.85; color:var(--dsw-alias-label-secondary,#8a8a8a); margin:6px 0 0; }
.fns-row { display:flex; align-items:center; gap:10px; margin-top:12px; font-size:12px; }
.fns-check { display:flex; align-items:center; gap:8px; font-size:12px; cursor:pointer; margin-top:6px; user-select:none; }
.fns-check input { width:14px; height:14px; accent-color:#3fa9c9; cursor:pointer; }
.fns-num { width:62px; font-size:12px; padding:5px 8px; border-radius:8px; border:1px solid var(--dsw-alias-border-l1,#333); background:var(--dsw-alias-bg-layer-2,#141414); color:#e6e6e6; font-family:inherit; outline:none; }
.fns-wide { width:260px; }
.fns-num:disabled { opacity:.45; }
.fns-sel { font-size:12px; padding:5px 8px; border-radius:8px; border:1px solid var(--dsw-alias-border-l1,#333); background:var(--dsw-alias-bg-layer-2,#141414); color:#e6e6e6; font-family:inherit; outline:none; }
.fns-sel:disabled { opacity:.45; }
.fns-input { width:220px; font-size:12px; padding:7px 10px; border-radius:9px; border:1px solid var(--dsw-alias-border-l1,#333); background:var(--dsw-alias-bg-layer-2,#141414); color:#e6e6e6; font-family:inherit; outline:none; }
.fns-inline { display:flex; align-items:center; gap:8px; margin-top:12px; flex-wrap:wrap; }
.fns-fishlist { display:flex; flex-direction:column; gap:6px; margin-top:10px; }
.fns-fishrow { display:flex; align-items:center; gap:8px; font-size:12px; padding:6px 8px; border-radius:9px; background:rgba(255,255,255,.025); }
.fns-fishrow.cur { background:rgba(63,169,201,.10); }
.fns-fishname { flex:1 1 auto; text-align:left; background:transparent; border:0; color:var(--dsw-alias-label-primary,#e2e2e2); font-family:inherit; font-size:12px; padding:2px 0; cursor:pointer; }
.fns-fishname:hover:not(:disabled) { color:#9fd8e8; }
.fns-fishname:disabled { cursor:default; opacity:.85; }
.fns-fishday { font-size:10.5px; color:#7d7d7d; }
.fns-fishdel { flex:0 0 auto; height:22px; padding:0 8px; border-radius:7px; border:1px solid rgba(255,255,255,.12); background:transparent; color:#8f8f8f; font-family:inherit; font-size:11px; line-height:1; cursor:pointer; white-space:nowrap; }
.fns-fishdel:hover:not(:disabled) { color:#e8c78f; border-color:rgba(232,199,143,.45); }
.fns-fishdel.on { color:#ffd9a8; border-color:rgba(232,199,143,.6); background:rgba(232,199,143,.12); }
.fns-fishdel:disabled { opacity:.35; cursor:default; }
.fns-range { width:190px; accent-color:#3fa9c9; }
.fns-range:disabled { opacity:.45; }
.fns-text { width:100%; box-sizing:border-box; font-size:12px; line-height:1.6; padding:8px 10px; border-radius:9px; border:1px solid var(--dsw-alias-border-l1,#333); background:var(--dsw-alias-bg-layer-2,#141414); color:#e6e6e6; font-family:inherit; resize:vertical; outline:none; margin-top:8px; }
.fns-text:disabled { opacity:.45; }
.fns-text::placeholder { color:var(--dsw-alias-label-tertiary,#777); }
.fns-btn { font-size:12px; padding:7px 14px; border-radius:9px; border:1px solid var(--dsw-alias-border-l1,#3a3a3a); background:transparent; color:var(--dsw-alias-label-primary,#dedede); cursor:pointer; font-family:inherit; }
.fns-btn:hover:not(:disabled) { border-color:var(--dsw-alias-label-secondary,#8a8a8a); }
.fns-btn:disabled { opacity:.45; cursor:default; }
.fns-btn.danger { border-color:rgba(230,90,90,.5); color:#ff9d9d; }
.fns-btn.danger:hover:not(:disabled) { border-color:#e65a5a; background:rgba(230,90,90,.10); }
.fns-ok { color:#7fd8a8; }
.fns-err { color:#ff9d9d; }
.fns-stat { display:flex; flex-wrap:wrap; gap:16px; margin-top:10px; font-size:11px; color:var(--dsw-alias-label-secondary,#8a8a8a); }
.fns-review { padding:8px 0; border-bottom:1px dashed var(--dsw-alias-border-l1,#262626); font-size:12px; line-height:1.7; color:#cfcfcf; }
.fns-review:last-child { border-bottom:0; }
.fns-review-time { font-size:10px; color:#7d7d7d; margin-bottom:2px; }
.fns-cell { display:inline-flex; gap:8px; margin-left:auto; }
.fns-check input { accent-color:#3fa9c9; }
`

      /** 设置页：参与工作 + 清除记忆。挂在 设置 → 培养哦鲸鲸。 */
      function SettingsPage() {
        const [data, setData] = useState(null)
        const [err, setErr] = useState('')
        const [note, setNote] = useState('')
        const [busy, setBusy] = useState('')
        const [confirmClear, setConfirmClear] = useState(false)
        const [dirDraft, setDirDraft] = useState(null)
        const [styleDraft, setStyleDraft] = useState(null)
        const [provDraft, setProvDraft] = useState(null)
        const [modelDraft, setModelDraft] = useState(null)
        const [exportDraft, setExportDraft] = useState(null)
        const [exportPath, setExportPath] = useState('')
        const [fishName, setFishName] = useState('')
        const [confirmDel, setConfirmDel] = useState('')

        const load = useCallback(async () => {
          try {
            setData(await api('/fish-nursery/settings'))
            setErr('')
          } catch (e) {
            setErr(String((e && e.message) || e))
          }
        }, [])

        useEffect(() => {
          load()
        }, [load])

        const patch = useCallback(async (next) => {
          setBusy('save')
          setNote('')
          try {
            const r = await api('/fish-nursery/settings', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ watch: next }),
            })
            setData((d) => (d ? { ...d, watch: r.watch } : d))
            setNote('已保存')
            setTimeout(() => setNote(''), 1800)
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [])

        /** 多鲸鲸：切到另一只 */
        const switchTo = useCallback(async (id) => {
          if (!id) return
          setBusy('fish')
          setNote('')
          try {
            await api('/fish-nursery/fishes', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ action: 'switch', id }),
            })
            await load()
            setNote('换过来了')
            setTimeout(() => setNote(''), 1800)
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [load])

        /** 多鲸鲸：新建一只 */
        const createFish = useCallback(async () => {
          const name = (fishName || '').trim()
          setBusy('fish')
          setNote('')
          try {
            const r = await api('/fish-nursery/fishes', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ action: 'new', name }),
            })
            setFishName('')
            await load()
            setNote(`新养了一条：${(r.created && r.created.name) || '鲸鲸'}`)
            setTimeout(() => setNote(''), 2400)
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [fishName, load])

        /** 多鲸鲸：删掉一只（数据先挪进 backups/deleted，能捞回来） */
        const delFish = useCallback(async (id) => {
          setBusy('fish')
          setNote('')
          try {
            await api('/fish-nursery/fishes', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ action: 'delete', id }),
            })
            setConfirmDel('')
            await load()
            setNote('收起来了。它不在名单里了，东西都还在 backups/deleted 里——想找回来跟我说一声。')
            setTimeout(() => setNote(''), 3600)
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [load])

        /** 多鲸鲸：改它从口粮里分多少 */
        const patchShare = useCallback(async (id, share) => {
          try {
            await api('/fish-nursery/fishes', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ action: 'share', id, share }),
            })
            await load()
          } catch (e) {
            setErr(String((e && e.message) || e))
          }
        }, [load])

        /** 总开关：让它彻底不干预 */
        const patchSilent = useCallback(async (on) => {          setBusy('silent')
          setNote('')
          try {
            const r = await api('/fish-nursery/settings', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ silent: { enabled: !!on } }),
            })
            setData((d) => (d ? { ...d, silent: r.silent } : d))
            setNote(on ? '已静默：它不会再打扰你' : '已恢复')
            setTimeout(() => setNote(''), 1800)
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [])

        const patchProactive = useCallback(async (next) => {
          setBusy('proactive')
          setNote('')
          try {
            const r = await api('/fish-nursery/settings', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ proactive: next }),
            })
            setData((d) => (d ? { ...d, proactive: r.proactive, proactiveToday: r.proactiveToday } : d))
            setNote('已保存')
            setTimeout(() => setNote(''), 1800)
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [])

        const sayNow = useCallback(async () => {
          setBusy('say')
          setNote('')
          try {
            const r = await api('/fish-nursery/proactive', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ force: true }),
            })
            setNote(r && r.ok ? '它说：' + r.text : '它没说：' + ((r && r.why) || '不知道'))
            load()
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [load])

        const patchBudget = useCallback(async (next) => {
          setBusy('budget')
          setNote('')
          try {
            const r = await api('/fish-nursery/settings', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ budget: next }),
            })
            setData((d) => (d ? { ...d, budget: r.budget } : d))
            setNote('已保存')
            setTimeout(() => setNote(''), 1800)
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [])

        const patchVoiceLock = useCallback(async (next) => {
          setBusy('voice')
          setNote('')
          try {
            const r = await api('/fish-nursery/settings', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ voiceLock: next }),
            })
            setData((d) => (d ? { ...d, voice: { ...(d.voice || {}), ...r.voice, lock: r.voiceLock }, voiceLock: r.voiceLock } : d))
            setNote('已保存')
            setTimeout(() => setNote(''), 1800)
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [])

        const patchGrowthSpeed = useCallback(async (next) => {
          setBusy('speed')
          setNote('')
          try {
            const r = await api('/fish-nursery/settings', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ growthSpeed: next }),
            })
            setData((d) => (d ? { ...d, growthSpeed: r.growthSpeed, voice: { ...(d.voice || {}), ...r.voice, lock: r.voiceLock } } : d))
            setNote('已保存')
            setTimeout(() => setNote(''), 1800)
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [])

        const patchDirection = useCallback(async (next) => {
          setBusy('dir')
          setNote('')
          try {
            const r = await api('/fish-nursery/settings', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ direction: next }),
            })
            setData((d) => (d ? { ...d, direction: r.direction } : d))
            setNote(r.direction ? '方向已保存' : '已清空，它自由发展')
            setTimeout(() => setNote(''), 1800)
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [])

        const patchStyle = useCallback(async (next) => {
          setBusy('style')
          setNote('')
          try {
            const r = await api('/fish-nursery/settings', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ style: next }),
            })
            setData((d) => (d ? { ...d, style: r.style } : d))
            setNote(r.style ? '记下了，它以后照这个说话' : '已清空，它按自己的性子说')
            setTimeout(() => setNote(''), 2000)
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [])

        const patchModel = useCallback(async (next) => {
          setBusy('model')
          setNote('')
          try {
            const r = await api('/fish-nursery/settings', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ model: next }),
            })
            setData((d) => (d ? { ...d, model: r.model, modelLine: r.modelLine } : d))
            setNote(r.model && r.model.model ? '已改用它来陪聊' : '已回到跟随主会话')
            setTimeout(() => setNote(''), 1800)
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [])

        const doExport = useCallback(async (dir) => {
          setBusy('export')
          setNote('')
          setExportPath('')
          try {
            const r = await api('/fish-nursery/export', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ dir }),
            })
            setData((d) => (d ? { ...d, exportDir: r.dir } : d))
            setExportDraft(null)
            setExportPath(r.path || '')
            setNote('导出好了')
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [])

        const doClear = useCallback(async () => {
          setBusy('reset')
          try {
            await api('/fish-nursery/reset', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ confirm: true }),
            })
            setConfirmClear(false)
            await load()
            setNote('记忆已清除，它又回到刚出生')
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [load])

        const watch = (data && data.watch) || { enabled: false, everyN: 8 }
        const st = (data && data.state) || {}
        const counts = (data && data.counts) || {}
        const budget = (data && data.budget) || {
          dailyUnits: 1,
          limit: 1e7,
          used: 0,
          exceeded: false,
        }
        const pct = budget.limit ? Math.min(100, Math.round((budget.used / budget.limit) * 100)) : 0

        const STAGES = ['鱼子酱', '幼体', '少年', '成年']
        const voice = (data && data.voice) || {
          stage: 1,
          stageName: '幼体',
          name: '刚会说话',
          level: 1,
          percent: 0,
          locked: false,
          lock: { enabled: false, stage: null, percent: null },
        }
        const vlock = voice.lock || { enabled: false, stage: null, percent: null }
        const lockStage = vlock.stage === null || vlock.stage === undefined ? voice.stage || 1 : vlock.stage
        const lockPercent = vlock.percent === null || vlock.percent === undefined ? voice.percent || 0 : vlock.percent
        const speed = data && data.growthSpeed !== undefined ? data.growthSpeed : 1

        return h('div', { className: 'fns-page' },
          h('style', null, CSS_SETTINGS),
          h('h2', { className: 'fns-h' }, '培养哦鲸鲸'),
          h('p', { className: 'fns-sub' },
            '一条自己长大的小肥鱼。它有自己的库、自己的记忆，不跟主库共用任何东西——不认识我的技能，也拿不到我的权限。'),
          err ? h('p', { className: 'fns-note fns-err' }, err) : null,
          note ? h('p', { className: 'fns-note fns-ok' }, note) : null,

          h('div', { className: 'fns-card' },
            h('h3', null, '鲸鲸们'),
            h('p', { className: 'fns-note' },
              '这里养着几条，一次只看一条。口粮、模型、旁观、总开关是它们共用的；名字、记忆、成长、语气各是各的。它们互相看得见对方最近在干嘛。'),
            h('div', { className: 'fns-fishlist' },
              ((data && data.fishes) || []).map((f) =>
                h('div', { className: 'fns-fishrow' + (f.current ? ' cur' : ''), key: f.id },
                  h('button', {
                    className: 'fns-fishname',
                    disabled: f.current || busy === 'fish',
                    onClick: () => switchTo(f.id),
                  }, f.name + (f.current ? '（正在看）' : '')),
                  h('span', { className: 'fns-fishday' }, `第 ${f.day} 天`),
                  h('span', { className: 'fns-note' }, '口粮'),
                  h('input', {
                    type: 'number',
                    min: 0,
                    max: 100,
                    step: 10,
                    className: 'fns-num',
                    value: f.share === undefined ? 100 : f.share,
                    onChange: (e) => patchShare(f.id, Number(e.target.value)),
                  }),
                  h('span', { className: 'fns-note' }, '%'),
                  h('button', {
                    className: 'fns-fishdel' + (confirmDel === f.id ? ' on' : ''),
                    disabled: busy === 'fish' || ((data && data.fishes) || []).length <= 1,
                    title: ((data && data.fishes) || []).length <= 1
                      ? '只剩这一条了，至少得留一条'
                      : '把这条收起来（数据挪进 backups/deleted，想找回来跟我说一声）',
                    onClick: () => {
                      if (confirmDel === f.id) delFish(f.id)
                      else setConfirmDel(f.id)
                    },
                  }, confirmDel === f.id ? '确定回收' : '回收'))),
            ),
            h('div', { className: 'fns-inline' },
              h('input', {
                className: 'fns-input',
                placeholder: '新的一条叫什么（比如 小白）',
                maxLength: 12,
                value: fishName,
                onChange: (e) => setFishName(e.target.value),
              }),
              h('button', { className: 'fns-btn', disabled: busy === 'fish', onClick: createFish }, '再养一条'))),

          h('div', { className: 'fns-card' },
            h('h3', null, '先别让它说话'),
            h('p', { className: 'fns-note' },
              '总开关。打开后它不再旁观我干活、不会主动开口、也不会把话递进主会话——彻底不干预你。你主动找它聊天仍然正常（那是你在找它，不是它插嘴）。'),
            h('label', { className: 'fns-check' },
              h('input', {
                type: 'checkbox',
                checked: !!(data && data.silent && data.silent.enabled),
                disabled: busy === 'silent',
                onChange: (e) => patchSilent(e.target.checked),
              }),
              '静默：我干活时别来打扰'),
            (data && data.silent && data.silent.enabled)
              ? h('p', { className: 'fns-note fns-err' },
                  '现在它在静默状态：旁观、主动开口、进主会话，三项都停了。松手就恢复。')
              : null),

          h('div', { className: 'fns-card' },
            h('h3', null, '参与工作'),
            h('p', { className: 'fns-note' },
              '打开后，我在主会话里干活时它会旁观：看我用了什么工具、成功还是失败。攒够 N 次它就写一条观摩笔记（这次在干什么、学到什么），存进它自己的笔记本。它只是看和记，不接手、不改动任何东西。'),
            h('label', { className: 'fns-check' },
              h('input', {
                type: 'checkbox',
                checked: watch.enabled === true,
                disabled: busy === 'save',
                onChange: (e) => patch({ enabled: e.target.checked }),
              }),
              '让它跟着学（默认关，会花模型调用）'),
            h('div', { className: 'fns-row' },
              h('span', null, '每看'),
              h('input', {
                className: 'fns-num',
                type: 'number',
                min: 3,
                max: 30,
                value: watch.everyN,
                disabled: busy === 'save' || watch.enabled !== true,
                onChange: (e) => {
                  const n = Math.min(30, Math.max(3, Number(e.target.value) || 8))
                  patch({ everyN: n })
                },
              }),
              h('span', null, '次操作，写一条笔记')),
            h('div', { className: 'fns-stat' },
              h('span', null, '已经看过 ' + (st.seen || 0) + ' 次操作'),
              h('span', null, '手里攒着 ' + (st.buffered || 0) + ' 条'),
              h('span', null, st.reviewing ? '正在看…' : '现在闲着')),
            st.lastError ? h('p', { className: 'fns-note fns-err' }, '上次没写成：' + st.lastError) : null,
            st.lastVerdict ? h('p', { className: 'fns-note' }, '它上次的看法：' + st.lastVerdict) : null,
            data && data.reviews && data.reviews.length
              ? h('div', null, data.reviews.map((r, i) =>
                  h('div', { className: 'fns-review', key: i },
                    h('div', { className: 'fns-review-time' }, fmt(r.at) + ' · 看了 ' + r.count + ' 步'),
                    r.verdict)))
              : null),

          h('div', { className: 'fns-card' },
            h('h3', null, '它现在的样子'),
            h('p', { className: 'fns-note' },
              '它会随着成长换说话方式：同一个阶段里，记忆攒得越多、开口越像样。想固定看某一档，就锁定——锁定只改它怎么说，笔记本和成长值照常累加。'),
            h('div', { className: 'fns-stat' },
              h('span', null, '现在：' + (voice.stageName || '幼体') + ' · ' + (voice.name || '刚会说话') +
                (voice.lock && voice.lock.enabled ? '（锁定中）' : '')),
              h('span', null, 'Lv.' + (voice.level || 1) + '（本级 ' + Math.round((voice.percent || 0) * 100) + '%）')),
            h('label', { className: 'fns-check' },
              h('input', {
                type: 'checkbox',
                checked: !!(voice.lock && voice.lock.enabled),
                disabled: busy === 'voice',
                onChange: (e) => patchVoiceLock({ enabled: e.target.checked, stage: lockStage, percent: lockPercent }),
              }),
              '锁定阶段（先不让它再长大）'),
            h('div', { className: 'fns-row' },
              h('span', null, '阶段'),
              h('select', {
                className: 'fns-sel',
                value: String(lockStage),
                disabled: !(voice.lock && voice.lock.enabled) || busy === 'voice',
                onChange: (e) => patchVoiceLock({ stage: Number(e.target.value), percent: lockPercent }),
              }, STAGES.map((n, i) => h('option', { value: String(i), key: i }, n)))),
            h('div', { className: 'fns-row' },
              h('span', null, '阶内进度'),
              h('input', {
                className: 'fns-range',
                type: 'range',
                min: 0,
                max: 100,
                step: 5,
                value: Math.round(lockPercent * 100),
                disabled: !(voice.lock && voice.lock.enabled) || busy === 'voice',
                onChange: (e) => patchVoiceLock({ percent: Math.max(0, Math.min(100, Number(e.target.value) || 0)) / 100 }),
              }),
              h('span', null, Math.round(lockPercent * 100) + '%')),
            h('p', { className: 'fns-note' },
              '阶内 33%、66% 各换一次语气；阶段本身决定能力边界。锁成「鱼子酱」它就只会「哦鲸鲸」，但笔记本照记。')),

          h('div', { className: 'fns-card' },
            h('h3', null, '长得快慢'),
            h('p', { className: 'fns-note' },
              '它长得快慢。1 = 正常：记一条记忆 +1 分、聊一句 +0.2 分、过一天 +2 分。最低 0.1 倍（几乎不动），最大 5 倍，0.1 一档。改的是倍率，不重算已经攒下的分。'),
            h('div', { className: 'fns-row' },
              h('span', null, '速度'),
              h('input', {
                className: 'fns-range',
                type: 'range',
                min: 0.1,
                max: 5,
                step: 0.1,
                value: speed,
                disabled: busy === 'speed',
                onChange: (e) => patchGrowthSpeed(Number(e.target.value)),
              }),
              h('span', null, speed + '×')),
            h('p', { className: 'fns-note' },
              '现在 ' + speed + '×：记一条记忆 +' + (1 * speed).toFixed(1) + ' 分，聊一句 +' + (0.2 * speed).toFixed(1) + ' 分，过一天 +' + (2 * speed).toFixed(1) + ' 分。')),

          h('div', { className: 'fns-card' },
            h('h3', null, '成长方向'),
            h('p', { className: 'fns-note' },
              '写一句话，告诉它你希望它往哪边长——比如「稳重点，别一惊一乍」「多问为什么，少下结论」。它不是你给的命令，是耳边的风：每次说话都会往这个方向偏一点点。空着就是自由发展。'),
            h('textarea', {
              className: 'fns-text',
              rows: 2,
              maxLength: 120,
              placeholder: '（空着 = 自由发展）',
              value: dirDraft !== null ? dirDraft : (data && data.direction) || '',
              disabled: busy === 'dir',
              onChange: (e) => setDirDraft(e.target.value),
            }),
            h('div', { className: 'fns-row' },
              h('span', null, ((dirDraft !== null ? dirDraft : (data && data.direction) || '') + '').length + '/120'),
              h('span', { className: 'fns-cell' },
                h('button', {
                  className: 'fns-btn',
                  disabled: busy === 'dir',
                  onClick: () => {
                    patchDirection(dirDraft !== null ? dirDraft : (data && data.direction) || '')
                    setDirDraft(null)
                  },
                }, busy === 'dir' ? '保存中…' : '保存方向')))),

          h('div', { className: 'fns-card' },
            h('h3', null, '它说话的样子'),
            h('p', { className: 'fns-note' },
              '往这里塞你要挡的东西和你要它养成的习惯——「反鲸八股」（别用「不是…而是…」、别每句都加「其实」、别一上来就总结）和「语言习惯」（把话说短、少用感叹号、叫我主人就行）都可以，一行一条。它说话前会先看这一段。空着就是它自己的性子。'),
            h('textarea', {
              className: 'fns-text',
              rows: 4,
              maxLength: 400,
              placeholder: '例：\n把话说短，一句能说完就别分两段\n别用「不是…而是…」这种对仗\n少用感叹号，也别问「你还好吗」这种客套话\n叫我主人，不用「主人」',
              value: styleDraft !== null ? styleDraft : (data && data.style) || '',
              disabled: busy === 'style',
              onChange: (e) => setStyleDraft(e.target.value),
            }),
            h('div', { className: 'fns-row' },
              h('span', null, ((styleDraft !== null ? styleDraft : (data && data.style) || '') + '').length + '/400'),
              h('span', { className: 'fns-cell' },
                h('button', {
                  className: 'fns-btn',
                  disabled: busy === 'style',
                  onClick: () => {
                    patchStyle(styleDraft !== null ? styleDraft : (data && data.style) || '')
                    setStyleDraft(null)
                  },
                }, busy === 'style' ? '保存中…' : '保存')))),

          h('div', { className: 'fns-card' },
            h('h3', null, '每天的口粮'),
            h('p', { className: 'fns-note' },
              '它每次说话、记事、做梦想事都会烧 token。这里设它每天能烧多少，单位是「千万 token」——填 1 就是每天 1000 万，填 0 就不限。当天用完之后它就不再调模型（观摩与做梦也停下），第二天自动恢复。'),
            h('div', { className: 'fns-row' },
              h('span', null, '每天最多'),
              h('input', {
                className: 'fns-num',
                type: 'number',
                min: 0,
                max: 100,
                step: 0.1,
                value: budget.dailyUnits,
                disabled: busy === 'budget',
                onChange: (e) => {
                  const n = Math.max(0, Math.min(100, Number(e.target.value) || 0))
                  patchBudget({ dailyUnits: n })
                },
              }),
              h('span', null, '千万 token')),
            h('div', { className: 'fns-stat' },
              h('span', null, '今天已用 ' + fmtTokens(budget.used)),
              h('span', null, budget.limit ? '上限 ' + budget.dailyUnits + ' 千万（已用 ' + pct + '%）' : '不限量'),
              h('span', null, budget.exceeded ? '今天用完了' : (budget.limit > 0 ? '今天还能用 ' + fmtTokens(Math.max(0, budget.limit - budget.used)) : '不限量'))),
            budget.exceeded
              ? h('p', { className: 'fns-note fns-err' },
                  '今天的 token 限额已用完：它不会再多说一句、也不会再做观摩笔记，明天零点自动恢复。想继续用就把上面的数字调大。')
              : null),

          h('div', { className: 'fns-card' },
            h('h3', null, '它说话用的模型'),
            h('p', { className: 'fns-note' }, '这一项决定「它用谁家的模型说话」。填之前先看清两步：'),
            h('p', { className: 'fns-note' },
              h('b', null, '第 1 步：先有钥匙。'),
              '去主界面左下角点你的名字 →「设置」→ 左边选「API 秘钥」，把供应商给的 Key 填进去（DeepSeek 官方就填 DeepSeek 那一栏）。这一步不在这个页面里做，这里只是告诉它「用哪把钥匙」。'),
            h('p', { className: 'fns-note' },
              h('b', null, '第 2 步：告诉它用哪家、哪个型号。'),
              '下面两格：'),
            h('p', { className: 'fns-note' },
              '· provider = 供应商名字，照抄一个单词。例：',
              h('code', null, 'deepseek'),
              '（深度求索）。别的家可能是 ',
              h('code', null, 'openai'),
              '、',
              h('code', null, 'doubao'),
              '，要跟你填 Key 的那一家对上。'),
            h('p', { className: 'fns-note' },
              '· model = 型号名，也是照抄。例：',
              h('code', null, 'deepseek-chat'),
              '（便宜、快）、',
              h('code', null, 'deepseek-reasoner'),
              '（会想、贵一点）。这个名字错一个字就会连不上。'),
            h('p', { className: 'fns-note' },
              h('b', null, '两格都留空 = 跟着主会话走'),
              '（你在主界面右下角选的那个模型），这是默认、最省事的方式。填错了它只会回你「（这次没说出话）」，改回来或清空就恢复，不会坏别的东西。'),
            h('div', { className: 'fns-row' },
              h('span', null, 'provider'),
              h('input', {
                className: 'fns-num fns-wide',
                placeholder: '例：deepseek（留空 = 跟随主会话）',
                value: provDraft !== null ? provDraft : ((data && data.model && data.model.provider) || ''),
                disabled: busy === 'model',
                onChange: (e) => setProvDraft(e.target.value),
              })),
            h('div', { className: 'fns-row' },
              h('span', null, 'model'),
              h('input', {
                className: 'fns-num fns-wide',
                placeholder: '例：deepseek-chat（留空 = 跟随主会话）',
                value: modelDraft !== null ? modelDraft : ((data && data.model && data.model.model) || ''),
                disabled: busy === 'model',
                onChange: (e) => setModelDraft(e.target.value),
              })),
            h('div', { className: 'fns-stat' },
              h('span', null, '现在用：' + (((data && data.modelLine) || '未知')))),
            h('div', { className: 'fns-row' },
              h('span', null, ''),
              h('span', { className: 'fns-cell' },
                h('button', {
                  className: 'fns-btn',
                  disabled: busy === 'model',
                  onClick: () => {
                    patchModel({
                      provider: provDraft !== null ? provDraft : ((data && data.model && data.model.provider) || ''),
                      model: modelDraft !== null ? modelDraft : ((data && data.model && data.model.model) || ''),
                    }).then(() => {
                      setProvDraft(null)
                      setModelDraft(null)
                    })
                  },
                }, busy === 'model' ? '保存中…' : '保存模型')))),

          h('div', { className: 'fns-card' },
            h('h3', null, '它会主动找你吗'),
            h('p', { className: 'fns-note' },
              '开着的时候，它会在你很久没说话的时候自己搭一句话，面板和侧栏上会亮一个小红点。夜里（23 点到早上 7 点）它不会打扰你。'),
            h('label', { className: 'fns-check' },
              h('input', {
                type: 'checkbox',
                checked: !!(data && data.proactive && data.proactive.enabled),
                disabled: busy === 'proactive',
                onChange: (e) => patchProactive({ enabled: e.target.checked }),
              }),
              h('span', null, '让它偶尔先说一句（默认关）')),
            h('div', { className: 'fns-row' },
              h('span', null, '每天最多'),
              h('input', {
                className: 'fns-num',
                type: 'number',
                min: 1,
                max: 3,
                value: (data && data.proactive && data.proactive.perDay) || 1,
                disabled: busy === 'proactive',
                onChange: (e) => patchProactive({ perDay: Number(e.target.value) || 1 }),
              }),
              h('span', null, '句，且距上次说话至少'),
              h('input', {
                className: 'fns-num',
                type: 'number',
                min: 1,
                max: 72,
                value: (data && data.proactive && data.proactive.minGapHours) || 6,
                disabled: busy === 'proactive',
                onChange: (e) => patchProactive({ minGapHours: Number(e.target.value) || 6 }),
              }),
              h('span', null, '小时')),
            h('div', { className: 'fns-stat' },
              h('span', null, '今天已经说了 ' + ((data && data.proactiveToday) || 0) + ' 句'),
              h('span', null, '未读 ' + ((data && data.unread) || 0) + ' 条')),
            h('div', { className: 'fns-row' },
              h('span', null, ''),
              h('span', { className: 'fns-cell' },
                h('button', {
                  className: 'fns-btn',
                  disabled: busy === 'say',
                  onClick: () => sayNow(),
                }, busy === 'say' ? '它在想…' : '现在让它说一句')))),

          h('div', { className: 'fns-card' },
            h('h3', null, '给它留个档'),
            h('p', { className: 'fns-note' },
              '把它整条写成一份 markdown：笔记本、日记、里程碑、最近两百句对话。默认存到 Downloads\\鲸鲸备份\\，文件名带日期。想换地方就在下面改，空着就回到默认。'),
            h('div', { className: 'fns-row' },
              h('span', null, '目录'),
              h('input', {
                className: 'fns-num fns-wide',
                value: exportDraft !== null ? exportDraft : ((data && data.exportDir) || ''),
                disabled: busy === 'export',
                onChange: (e) => setExportDraft(e.target.value),
              })),
            h('div', { className: 'fns-row' },
              h('span', { className: 'fns-note', style: { wordBreak: 'break-all', flex: 1 } },
                exportPath ? '已导出：' + exportPath : ''),
              h('span', { className: 'fns-cell' },
                h('button', {
                  className: 'fns-btn',
                  disabled: busy === 'export',
                  onClick: () => doExport(exportDraft !== null ? exportDraft : ((data && data.exportDir) || '')),
                }, busy === 'export' ? '导出中…' : '导出')))),

          h('div', { className: 'fns-card' },
            h('h3', null, '从头再来'),
            h('p', { className: 'fns-note' },
              '把它记过的东西全部抹掉：笔记本、对话、里程碑、观摩记录。出生设定会重新写一遍，其余归零。这一步撤不回来。'),
            h('div', { className: 'fns-row' },
              h('span', null, '现在有 ' + (counts.total || 0) + ' 条记忆'),
              h('span', { className: 'fns-cell' },
                confirmClear
                  ? h('span', { className: 'fns-cell' },
                      h('button', {
                        className: 'fns-btn danger',
                        disabled: busy === 'reset',
                        onClick: doClear,
                      }, busy === 'reset' ? '清除中…' : '确定清掉'),
                      h('button', { className: 'fns-btn', onClick: () => setConfirmClear(false) }, '算了'))
                  : h('button', {
                      className: 'fns-btn danger',
                      disabled: busy === 'reset',
                      onClick: () => setConfirmClear(true),
                    }, '全部清掉')))))
      }

      /* ---------------- 鱼缸 ---------------- */

      const CSS_TANK = `
.tk-page{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-layer-1,#0d1117)}
.tk-bar{display:flex;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid var(--dsw-alias-border-l1,#252525);flex:0 0 auto}
.tk-h{font-size:13px;font-weight:600;color:var(--dsw-alias-text-l1,#e6e6e6)}
.tk-sub{font-size:11px;color:var(--dsw-alias-text-l5,#8a8a8a);margin-left:2px}
.tk-sp{flex:1}
.tk-btn{height:26px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,#3a3a3a);background:transparent;color:var(--dsw-alias-text-l2,#cfcfcf);font-size:12px;cursor:pointer}
.tk-btn:hover{background:var(--dsw-alias-bg-layer-2,#1b1b1b)}
.tk-btn:disabled{opacity:.5;cursor:default}
.tk-stage{position:relative;flex:1 1 auto;min-height:0;overflow:hidden}
.tk-svg{width:100%;height:100%;display:block}
.tk-stop-a{stop-color:color-mix(in srgb, var(--dsw-alias-bg-layer-1,#0d1117) 52%, #1d6480)}
.tk-stop-b{stop-color:color-mix(in srgb, var(--dsw-alias-bg-layer-1,#0d1117) 84%, #0a2b3c)}
.tk-rays polygon{fill:color-mix(in srgb, #a8e6ff 14%, transparent);animation:tk-ray 9s ease-in-out infinite alternate}
.tk-rays polygon:nth-child(2){animation-delay:-3s;opacity:.55}
.tk-rays polygon:nth-child(3){animation-delay:-6s;opacity:.4}
@keyframes tk-ray{from{opacity:.25;transform:translateX(-14px)}to{opacity:.55;transform:translateX(14px)}}
.tk-sand{fill:color-mix(in srgb, var(--dsw-alias-bg-layer-1,#0d1117) 32%, #b9a583)}
.tk-rock{fill:color-mix(in srgb, var(--dsw-alias-bg-layer-1,#0d1117) 40%, #6d7784)}
.tk-wood{fill:color-mix(in srgb, var(--dsw-alias-bg-layer-1,#0d1117) 30%, #8a6a45)}
.tk-shell{fill:color-mix(in srgb, var(--dsw-alias-bg-layer-1,#0d1117) 25%, #e6c9b0)}
.tk-toy{fill:color-mix(in srgb, var(--dsw-alias-bg-layer-1,#0d1117) 20%, #d98f5a)}
.tk-label{fill:var(--dsw-alias-text-l5,#9a9a9a);font-size:13px;letter-spacing:.08em}
.tk-blade{fill:none;stroke:hsl(var(--hue,152) 46% 44%);stroke-width:5;stroke-linecap:round;transform-box:fill-box;transform-origin:bottom center;animation:tk-sway 5.2s ease-in-out infinite alternate}
.tk-blade:nth-child(2){stroke:hsl(calc(var(--hue,152) + 14) 42% 50%)}
.tk-blade:nth-child(3){stroke:hsl(calc(var(--hue,152) - 12) 40% 38%)}
@keyframes tk-sway{from{transform:rotate(-6deg)}to{transform:rotate(7deg)}}
.tk-bubble{fill:color-mix(in srgb, #cdefff 60%, transparent);animation:tk-rise 7s linear infinite}
@keyframes tk-rise{0%{transform:translateY(0);opacity:0}12%{opacity:.85}100%{transform:translateY(-420px);opacity:0}}
.tk-lane{animation:tk-cross linear infinite}
@keyframes tk-cross{from{transform:translateX(-140px)}to{transform:translateX(1160px)}}
.tk-body{fill:#57c3d7;stroke:#0d3a48;stroke-width:3}
.tk-tail{fill:#57c3d7;stroke:#0d3a48;stroke-width:3;transform-box:fill-box;transform-origin:100% 50%;animation:tk-flap 1s ease-in-out infinite alternate}
@keyframes tk-flap{from{transform:rotate(-13deg)}to{transform:rotate(13deg)}}
.tk-fin{fill:color-mix(in srgb, #7fd7ea 70%, #2a6d80);opacity:.85}.tk-mouth{fill:none;stroke:#123c4a;stroke-width:2.2;stroke-linecap:round;opacity:.75}
.tk-eye{fill:#0b2a34}
.tk-name{fill:var(--dsw-alias-text-l3,#bbb);font-size:13px;text-anchor:middle}
.tk-say rect{fill:rgba(8,22,30,.84);stroke:rgba(127,214,232,.35);stroke-width:1.5}
.tk-say text{fill:#d9f2fb;font-size:21px;font-weight:500}
.tk-self-img{pointer-events:none}
.tk-drawer{position:absolute;right:0;top:0;bottom:0;width:340px;max-width:80%;background:var(--dsw-alias-bg-layer-2,#161616);border-left:1px solid var(--dsw-alias-border-l1,#2a2a2a);display:flex;flex-direction:column;z-index:5}
.tk-drawer-h{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1,#2a2a2a);font-size:12px;color:var(--dsw-alias-text-l2,#ccc)}
.tk-drawer-body{flex:1;overflow:auto;padding:10px 12px}
.tk-line{margin-bottom:10px;font-size:12px;line-height:1.6;color:var(--dsw-alias-text-l3,#c4c4c4)}
.tk-line .tk-who{color:#7fd6e8;font-weight:600}
.tk-line .tk-when{color:var(--dsw-alias-text-l5,#777);font-size:11px;margin-left:6px}
.tk-empty{color:var(--dsw-alias-text-l5,#888);font-size:12px;padding:16px 4px}
`

      function tkTime(ts) {
        const d = new Date(ts)
        const p = (n) => String(n).padStart(2, '0')
        return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
      }

      function tkDecor(item) {
        const X = item.x * 1000
        const Y = item.y * 560
        const s = item.scale || 1
        if (item.kind === 'plant') {
          return h('g', { key: item.id, transform: `translate(${X} ${Y}) scale(${s})`, style: { '--hue': item.hue } },
            h('path', { className: 'tk-blade', d: 'M0,0 C -12,-56 -26,-112 -10,-168' }),
            h('path', { className: 'tk-blade', d: 'M8,0 C 28,-48 32,-104 16,-158', style: { animationDelay: '.6s' } }),
            h('path', { className: 'tk-blade', d: 'M-8,0 C -36,-42 -48,-88 -30,-136', style: { animationDelay: '1.1s' } }))
        }
        if (item.kind === 'rock') {
          return h('ellipse', { key: item.id, className: 'tk-rock', cx: X, cy: Y - 8 * s, rx: 48 * s, ry: 26 * s })
        }
        if (item.kind === 'driftwood') {
          return h('path', {
            key: item.id,
            className: 'tk-wood',
            d: `M${X - 60 * s},${Y} C ${X - 30 * s},${Y - 34 * s} ${X + 34 * s},${Y - 30 * s} ${X + 66 * s},${Y - 2 * s} L ${X + 60 * s},${Y + 8 * s} C ${X + 30 * s},${Y - 12 * s} ${X - 30 * s},${Y - 14 * s} ${X - 66 * s},${Y + 10 * s} Z`,
          })
        }
        if (item.kind === 'shell') {
          return h('path', {
            key: item.id,
            className: 'tk-shell',
            d: `M${X - 22 * s},${Y} C ${X - 22 * s},${Y - 26 * s} ${X + 22 * s},${Y - 26 * s} ${X + 22 * s},${Y} Z`,
          })
        }
        if (item.kind === 'toy') {
          return h('g', { key: item.id, transform: `translate(${X} ${Y - 20 * s}) scale(${s})` },
            h('circle', { className: 'tk-toy', r: 16, cx: 0, cy: 0 }),
            h('rect', { className: 'tk-toy', x: -6, y: 12, width: 12, height: 10, rx: 3 }))
        }
        return h('text', { key: item.id, className: 'tk-label', x: X, y: Y, textAnchor: 'middle' }, item.text || '')
      }

      // Catmull-Rom：用四个控制点算中间那一段，闭合环线也不突兀
      function tkCr(a, b, c, d, t) {
        const t2 = t * t
        const t3 = t2 * t
        return 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      }

      /**
       * 它自己定的游动路线 → 一段 CSS keyframes。
       * 点存的是 0–1，映射到鱼缸里能游的那块（x 40–940、y 90–470），
       * 再按 Catmull-Rom 采 36 帧，交给 CSS 做补间（不用每帧跑 JS）。
       */
      function tkSwimFrames(f) {
        const pts = f.swimPath
        if (!Array.isArray(pts) || pts.length < 3) return null
        const P = pts.map((p) => ({ x: 40 + p[0] * 900, y: 90 + p[1] * 380 }))
        const m = P.length
        const n = 36
        const frames = []
        for (let i = 0; i < n; i += 1) {
          const t = (i / n) * m
          const i0 = Math.floor(t) % m
          const k = t - Math.floor(t)
          const p0 = P[(i0 - 1 + m) % m]
          const p1 = P[i0]
          const p2 = P[(i0 + 1) % m]
          const p3 = P[(i0 + 2) % m]
          const x = tkCr(p0.x, p1.x, p2.x, p3.x, k)
          const y = tkCr(p0.y, p1.y, p2.y, p3.y, k)
          frames.push(`${((i / n) * 100).toFixed(2)}%{transform:translate(${x.toFixed(1)}px,${y.toFixed(1)}px)}`)
        }
        const name = 'tkp-' + String(f.id || 'x').replace(/[^a-zA-Z0-9]/g, '')
        return { id: f.id, name, css: `@keyframes ${name}{${frames.join('')}}` }
      }

      function tkFish(f, i, swimFrames) {
        const swim = f.swim || { speed: 1, depth: 0.4, phase: 0, tail: 1 }
        const speed = Math.max(0.4, swim.speed * (f.swimSpeed || 1))
        const dur = (30 / speed).toFixed(1)
        // 一条一条分带，别都挤在同一条水平线上（不然它们会叠在一起）
        const y = 96 + (0.2 + ((i % 5) * 0.14)) * 300
        // 成年之后它自己画了形象，就用它画的那个当身体：
        // 走 <image> + data URI 而不是 innerHTML，尺寸完全由 width/height 属性说话，
        // 也顺便把它那张画隔离在独立文档里，脏东西进不来。
        const body = f.drawing
          ? h('image', {
              className: 'tk-self-img',
              x: 0,
              y: 0,
              width: 360,
              height: 240,
              transform: 'translate(-180 -120)',
              href: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(f.drawing),
            })
          : [ // 圆头短身、横尾巴——是鲸不是鱼
              h('path', { key: 't', className: 'tk-tail', d: 'M6,0 L-26,-15 L-18,0 L-26,15 Z', style: { animationDuration: (0.9 / Math.max(0.5, swim.tail)).toFixed(2) + 's' } }),
              h('path', { key: 'b', className: 'tk-body', d: 'M4,0 C 12,-28 52,-36 84,-20 C 102,-10 104,8 92,18 C 56,32 14,24 4,0 Z' }),
              h('path', { key: 'f', className: 'tk-fin', d: 'M40,-22 C 46,-34 58,-34 64,-22 Z' }),
              h('path', { key: 'm', className: 'tk-mouth', d: 'M92,9 q -10,5 -19,2' }),
              h('circle', { key: 'e', className: 'tk-eye', cx: 74, cy: -7, r: 3.2 }),
            ]
        // 有自己定的路线：位置的 x/y 都由 keyframes 给，内层不再叠 y
        const laneStyle = swimFrames
          ? { animationName: swimFrames.name, animationDuration: (dur * 1.6) + 's', animationDelay: '-' + (swim.phase + i * 2.6) + 's' }
          : { animationDuration: dur + 's', animationDelay: '-' + (swim.phase + i * 2.6) + 's' }
        return h('g', { key: f.id, className: 'tk-lane', style: laneStyle },
          h('g', { transform: swimFrames ? 'scale(1.25)' : `translate(0 ${y}) scale(1.25)` },
            body,
            h('text', { className: 'tk-name', x: swimFrames ? 0 : 48, y: -44 }, f.name)))
      }

      function TankIcon() {
        return h('span', { style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center' } },
          h('svg', {
            width: 16,
            height: 16,
            viewBox: '0 0 16 16',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.4,
            strokeLinecap: 'round',
          },
            h('rect', { x: 1.4, y: 3, width: 13.2, height: 10, rx: 2.2 }),
            h('path', { d: 'M3.8 6.2 C 5.2 5.2 6.4 5.2 7.8 6.2', opacity: 0.65 }),
            h('path', { d: 'M3.4 11.4 C 5.6 10.8 8.2 11.6 10.2 11', opacity: 0.7 }),
            h('circle', { cx: 6.4, cy: 8.6, r: 1.05, fill: 'currentColor', stroke: 'none' }),
            h('circle', { cx: 10.2, cy: 7.4, r: 0.8, fill: 'currentColor', stroke: 'none' })))
      }

      function TankPanel() {
        const [data, setData] = useState(null)
        const [err, setErr] = useState('')
        const [busy, setBusy] = useState(false)
        const [drawer, setDrawer] = useState(false)
        const latest = useRef(0)

        const load = useCallback(async () => {
          try {
            const res = await fetch('/fish-nursery/tank')
            const d = await res.json()
            if (!d || !d.ok) throw new Error((d && d.message) || '鱼缸打不开')
            setData(d)
            if (d.chats && d.chats.length) latest.current = d.chats[d.chats.length - 1].ts
            setErr('')
          } catch (e) {
            setErr(String((e && e.message) || e))
          }
        }, [])

        useEffect(() => {
          load()
        }, [load])

        // 每 15 秒：先拉新说的话（冒气泡），再整缸刷一遍（新养的鲸鲸要出现在缸里）
        useEffect(() => {
          const timer = setInterval(async () => {
            try {
              const res = await fetch('/fish-nursery/tank/chats?after=' + (latest.current || 0))
              const d = await res.json()
              if (d && d.ok && d.chats && d.chats.length) {
                latest.current = d.chats[d.chats.length - 1].ts
                setData((prev) => (prev ? { ...prev, chats: (prev.chats || []).concat(d.chats).slice(-200) } : prev))
              }
            } catch {
              /* 拉不到就下次 */
            }
            load()
          }, 15000)
          return () => clearInterval(timer)
        }, [load])

        const poke = async () => {
          if (busy) return
          setBusy(true)
          setErr('')
          try {
            const res = await fetch('/fish-nursery/tank/chatter', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ force: true }),
            })
            const d = await res.json()
            if (d && d.ok && d.chats && d.chats.length) {
              const add = d.chats
              latest.current = Math.max(latest.current, add[add.length - 1].ts)
              setData((prev) => (prev ? { ...prev, chats: (prev.chats || []).concat(add).slice(-200) } : prev))
              load()
            } else {
              setErr((d && d.why) || '这次没聊起来')
            }
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy(false)
          }
        }

        // 让它重画自己：画一张新的覆盖旧的（会花一次调用）
        const redraw = async () => {
          if (busy) return
          setBusy(true)
          setErr('')
          try {
            const res = await fetch('/fish-nursery/drawing', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ force: true }),
            })
            const d = await res.json()
            if (!d || !d.ok) setErr((d && d.why) || '这次没画出来')
            load()
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy(false)
          }
        }

        const tank = data && data.tank
        const chats = (data && data.chats) || []
        // 刚说过的话才冒泡：五分钟内有效，过时不显示（免得旧话一直挂在缸里）
        const recentChat = (() => {
          const last = chats.length ? chats[chats.length - 1] : null
          if (!last) return null
          return Date.now() - Number(last.ts || 0) < 300000 ? last : null
        })()
        const fishes = (data && data.fishes) || []
        const swimFrames = fishes.map(tkSwimFrames).filter(Boolean)

        return h('div', { className: 'tk-page' },
          h('style', null, CSS_TANK),
          h('div', { className: 'tk-bar' },
            h('span', { className: 'tk-h' }, '鱼缸'),
            h('span', { className: 'tk-sub' }, fishes.length + ' 条' + (chats.length ? ' · 说过 ' + chats.length + ' 句' : '')),
            h('div', { className: 'tk-sp' }),
            h('button', { className: 'tk-btn', disabled: busy || fishes.length < 2, onClick: poke }, busy ? '说话中…' : '逗一下'),
            h('button', { className: 'tk-btn', onClick: () => setDrawer(!drawer) }, drawer ? '收起记录' : '聊天记录'),
            fishes.some((f) => f.drawing)
              ? h('button', { className: 'tk-btn', disabled: busy, onClick: redraw }, busy ? '画着…' : '重画自己')
              : null),
          err ? h('div', { className: 'tk-sub', style: { padding: '6px 16px', color: '#d98f5a' } }, err) : null,
          h('div', { className: 'tk-stage' },
            tank
              ? h('svg', { className: 'tk-svg', viewBox: '0 0 1000 560', preserveAspectRatio: 'xMidYMid slice' },
                  h('defs', null,
                    h('linearGradient', { id: 'tkWater', x1: '0', y1: '0', x2: '0', y2: '1' },
                      h('stop', { offset: '0%', className: 'tk-stop-a' }),
                      h('stop', { offset: '100%', className: 'tk-stop-b' }))),
                  h('rect', { x: 0, y: 0, width: 1000, height: 560, fill: 'url(#tkWater)' }),
                  h('g', { className: 'tk-rays' },
                    h('polygon', { points: '120,-40 300,-40 216,320 56,320' }),
                    h('polygon', { points: '520,-40 700,-40 640,320 456,320' }),
                    h('polygon', { points: '820,-40 972,-40 906,320 762,320' })),
                  h('path', { className: 'tk-sand', d: 'M0,476 C 160,452 300,492 460,478 C 620,462 780,496 1000,472 L1000,560 L0,560 Z' }),
                  (tank.decor || []).map(tkDecor),
                  tank.bubbles
                    ? h('g', { className: 'tk-bubbles' },
                        [0, 1, 2, 3, 4, 5, 6].map((i) =>
                          h('circle', {
                            key: 'b' + i,
                            className: 'tk-bubble',
                            cx: 90 + i * 138,
                            cy: 530,
                            r: 3 + (i % 3) * 2,
                            style: { animationDelay: (i * 0.9).toFixed(1) + 's' },
                          })))
                    : null,
                  // 它自己定的路线 → 动态 keyframes（没定就走默认的横穿）
                  swimFrames.length ? h('style', { key: 'swimkf' }, swimFrames.map((s) => s.css).join('\n')) : null,
                  fishes.map((f, i) => tkFish(f, i, swimFrames.find((s) => s.id === f.id))),
                  recentChat
                    ? h('g', { className: 'tk-say' },
                        h('rect', { x: 110, y: 336, width: 780, height: 52, rx: 14 }),
                        h('text', { x: 500, y: 371, textAnchor: 'middle' },
                          recentChat.fromName + '：' + String(recentChat.text || '').slice(0, 34)))
                    : null)
              : h('div', { className: 'tk-empty' }, '缸还没打开…'),
            drawer
              ? h('div', { className: 'tk-drawer' },
                  h('div', { className: 'tk-drawer-h' },
                    h('span', null, '缸里说过的话'),
                    h('button', { className: 'tk-btn', onClick: () => setDrawer(false) }, '收起')),
                  h('div', { className: 'tk-drawer-body' },
                    chats.length
                      ? chats.slice().reverse().map((c) =>
                          h('div', { className: 'tk-line', key: c.id },
                            h('span', { className: 'tk-who' }, c.fromName + '：'),
                            c.text,
                            h('span', { className: 'tk-when' }, tkTime(c.ts))))
                      : h('div', { className: 'tk-empty' }, '还没说过话。缸里养两条鲸鲸，它们才会碰上。')))
              : null))
      }

      function Panel() {
        const [snap, setSnap] = useState(null)
        const [err, setErr] = useState('')
        const [input, setInput] = useState('')
        const [sending, setSending] = useState(false)
        const [local, setLocal] = useState([])
        const [tab, setTab] = useState('mem')
        const [busy, setBusy] = useState('')
        const [newMem, setNewMem] = useState({ level: 'fact', content: '' })
        const [editingId, setEditingId] = useState('')
        const [editDraft, setEditDraft] = useState('')
        const [closedGroups, setClosedGroups] = useState({})
        const [older, setOlder] = useState([])
        const [hasMore, setHasMore] = useState(true)
        const [loadingOlder, setLoadingOlder] = useState(false)
        const [sideOpen, setSideOpen] = useState(() => {
          try {
            return localStorage.getItem('fish-nursery.side') !== '0'
          } catch {
            return true
          }
        })
        const [switcher, setSwitcher] = useState(false)
        const listRef = useRef(null)

        const toggleSide = useCallback(() => {
          setSideOpen((v) => {
            const next = !v
            try {
              localStorage.setItem('fish-nursery.side', next ? '1' : '0')
            } catch {
              /* 存不了就只在这次生效 */
            }
            return next
          })
        }, [])

        const load = useCallback(async () => {
          try {
            const d = await api('/fish-nursery/snapshot')
            setSnap(d)
            setErr('')
          } catch (e) {
            setErr(String((e && e.message) || e))
          }
        }, [])

        /** 换一条鲸鲸看（面板头部那个 ▾ 用的）。 */
        const switchFish = useCallback(async (id) => {
          setSwitcher(false)
          try {
            await api('/fish-nursery/fishes', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ action: 'switch', id }),
            })
            setOlder([])
            setHasMore(true)
            await load()
          } catch (e) {
            setErr(String((e && e.message) || e))
          }
        }, [load])

        /**
         * 标记已读。只在「真的在看」的时候调用——面板挂在后台时也会每 5 秒轮询，
         * 若在 load 里标记，未读会被无声清掉，小红点永远亮不起来。
         */
        const markRead = useCallback(() => {          api('/fish-nursery/read', { method: 'POST' })
            .then(() => setSnap((s) => (s ? { ...s, unread: 0 } : s)))
            .catch(() => {})
        }, [])

        const readAtRef = useRef(0)
        /** 滚动到底这类高频动作用的限频版：3 秒内只发一次 */
        const touchRead = useCallback(() => {
          const now = Date.now()
          if (now - readAtRef.current < 3000) return
          readAtRef.current = now
          markRead()
        }, [markRead])

        /** 面板刚挂上、且窗口有焦点时，视为「打开即读」 */
        useEffect(() => {
          const timer = setTimeout(() => {
            try {
              if (typeof document !== 'undefined' && document.hasFocus()) markRead()
            } catch {
              /* 拿不到焦点信息就当作没看过，红点留着 */
            }
          }, 1500)
          return () => clearTimeout(timer)
        }, [markRead])

        /** 第 8 条 B：它的话要不要跟着主会话一起送给我 */
        const setSpeak = useCallback(async (on) => {
          try {
            const r = await api('/fish-nursery/settings', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ speak: { enabled: !!on } }),
            })
            setSnap((s) => (s ? { ...s, speak: r.speak } : s))
          } catch (e) {
            setErr(String((e && e.message) || e))
          }
        }, [])

        /** 往前翻一页更早的对话 */
        const loadOlder = useCallback(async () => {
          if (loadingOlder) return
          const first = older.length ? older[0].ts : (snap && snap.turns && snap.turns[0] ? snap.turns[0].ts : 0)
          if (!first) return
          setLoadingOlder(true)
          try {
            const d = await api('/fish-nursery/history?before=' + first + '&limit=24')
            if (d && Array.isArray(d.turns) && d.turns.length) {
              setOlder((list) => d.turns.concat(list))
            }
            setHasMore(!!(d && d.hasMore))
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setLoadingOlder(false)
          }
        }, [loadingOlder, older, snap])

        useEffect(() => {
          load()
        }, [load])

        useEffect(() => {
          const timer = setInterval(() => {
            if (!sending) load()
          }, 5000)
          return () => clearInterval(timer)
        }, [load, sending])

        const turns = (snap && snap.turns) || []
        const proactiveMsgs = ((snap && snap.proactive) || []).map((p) => ({
          role: 'assistant',
          text: p.text,
          ts: p.ts,
          proactive: true,
          seen: p.seen,
        }))
        const merged = older
          .concat(turns)
          .concat(proactiveMsgs)
          .sort((a, b) => a.ts - b.ts)
        const shown = sending ? merged.concat(local) : merged

        useEffect(() => {
          const el = listRef.current
          if (el) el.scrollTop = el.scrollHeight
        }, [shown.length, sending])

        const send = useCallback(async () => {
          const text = input.trim()
          if (!text || sending) return
          setInput('')
          setSending(true)
          setLocal([
            { role: 'user', text, ts: Date.now() },
            { role: 'assistant', text: '', ts: Date.now(), typing: true },
          ])
          let acc = ''
          const patchLast = (patch) =>
            setLocal((list) => {
              const copy = list.slice()
              const last = copy[copy.length - 1]
              if (last && last.role === 'assistant') copy[copy.length - 1] = { ...last, ...patch }
              return copy
            })
          try {
            const res = await fetch('/fish-nursery/chat/stream', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ text }),
            })
            if (!res.ok || !res.body) {
              throw new Error('连接失败 ' + res.status)
            }
            const reader = res.body.getReader()
            const decoder = new TextDecoder()
            let buf = ''
            for (;;) {
              const chunk = await reader.read()
              if (chunk.done) break
              buf += decoder.decode(chunk.value, { stream: true })
              let cut = buf.indexOf('\n\n')
              while (cut >= 0) {
                const line = buf.slice(0, cut).trim()
                buf = buf.slice(cut + 2)
                if (line.startsWith('data:')) {
                  const payload = line.slice(5).trim()
                  let msg = null
                  if (payload) {
                    try {
                      msg = JSON.parse(payload)
                    } catch {
                      msg = null
                    }
                  }
                  if (msg && typeof msg.d === 'string') {
                    acc += msg.d
                    patchLast({ text: acc })
                  } else if (msg && msg.done) {
                    acc = msg.reply || acc
                    patchLast({ text: acc, typing: false })
                  } else if (msg && msg.error) {
                    throw new Error(msg.error)
                  }
                }
                cut = buf.indexOf('\n\n')
              }
            }
            setLocal([])
            markRead()
            load()
          } catch (e) {
            setLocal([
              { role: 'user', text, ts: Date.now() },
              {
                role: 'assistant',
                text: acc || '（没接上话：' + String((e && e.message) || e) + '）',
                ts: Date.now(),
                error: true,
              },
            ])
          } finally {
            setSending(false)
          }
        }, [input, sending, load, markRead])

        const onKey = useCallback(
          (e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          },
          [send],
        )

        const dreamNow = useCallback(async () => {
          if (busy) return
          setBusy('dream')
          try {
            const r = await api('/fish-nursery/dream', { method: 'POST' })
            if (r && r.ok) await load()
            else if (r && r.skipped) setErr(r.skipped)
          } catch (e) {
            setErr(String((e && e.message) || e))
          } finally {
            setBusy('')
          }
        }, [busy, load])

        const delMem = useCallback(
          async (id) => {
            try {
              await api('/fish-nursery/memory/update', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ id, status: 'archived' }),
              })
              load()
            } catch (e) {
              setErr(String((e && e.message) || e))
            }
          },
          [load],
        )

        const saveMem = useCallback(
          async (id) => {
            const content = editDraft.trim()
            if (!content) return
            try {
              await api('/fish-nursery/memory/update', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ id, content }),
              })
              setEditingId('')
              setEditDraft('')
              load()
            } catch (e) {
              setErr(String((e && e.message) || e))
            }
          },
          [editDraft, load],
        )

        const addMem = useCallback(async () => {
          const content = newMem.content.trim()
          if (!content) return
          try {
            await api('/fish-nursery/memory', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ level: newMem.level, content }),
            })
            setNewMem({ level: newMem.level, content: '' })
            load()
          } catch (e) {
            setErr(String((e && e.message) || e))
          }
        }, [newMem, load])

        if (!snap) {
          return h('div', { className: 'nur-page' }, h('style', null, CSS), err
            ? h('div', { className: 'nur-err' }, err)
            : h('div', { className: 'nur-side-empty', style: { paddingTop: 60 } }, '正在打开鲸鲸的笔记本…'))
        }

        const levels = ['soul', 'user', 'fact', 'lesson', 'topic', 'rules']
        const labels = snap.levelLabels || {}
        const growth = snap.growth || { level: 1, percent: 0, into: 0, need: 50 }
        const reflect = snap.reflect || {}

        const side = (() => {
          if (tab === 'journal') {
            const items = snap.journal || []
            if (!items.length) return h('div', { className: 'nur-side-empty' }, '还没有日记。它第一次想明白什么的时候，会写一句。')
            return items.map((it, i) =>
              h('div', { className: 'nur-journal', key: i },
                h('div', { className: 'nur-journal-time' }, fmt(it.ts)),
                h('div', null, it.text)),
            )
          }
          if (tab === 'mile') {
            const items = snap.milestones || []
            if (!items.length) return h('div', { className: 'nur-side-empty' }, '刚出生，还没有里程碑。')
            return items.map((m) =>
              h('div', { className: 'nur-mile', key: m.id },
                h('span', { className: 'nur-mile-dot' }),
                h('span', null, m.label),
                h('span', { className: 'nur-mile-meta' }, fmt(m.ts))),
            )
          }
          const blocks = levels.map((level) => {
            const list = (snap.memories && snap.memories[level]) || []
            if (!list.length) return null
            const closed = !!closedGroups[level]
            const rows = list.map((m) =>
              editingId === m.id
                ? h('div', { className: 'nur-mem', key: m.id },
                    h('textarea', {
                      className: 'nur-mem-editbox',
                      rows: 3,
                      value: editDraft,
                      onChange: (e) => setEditDraft(e.target.value),
                    }),
                    h('div', { className: 'nur-mem-editrow' },
                      h('button', { className: 'nur-mini', onClick: () => saveMem(m.id) }, '保存'),
                      h('button', {
                        className: 'nur-mini',
                        onClick: () => {
                          setEditingId('')
                          setEditDraft('')
                        },
                      }, '取消')))
                : h('div', { className: 'nur-mem', key: m.id },
                    h('button', {
                      className: 'nur-mem-edit',
                      title: '改这一条（改完它自己会知道）',
                      onClick: () => {
                        setEditingId(m.id)
                        setEditDraft(m.content)
                      },
                    }, '✎'),
                    h('button', {
                      className: 'nur-mem-del',
                      title: '从笔记本里划掉',
                      onClick: () => delMem(m.id),
                    }, '×'),
                    m.content,
                    h('span', { className: 'nur-mem-time' }, fmt(m.updatedAt))),
            )
            return h('div', { className: 'nur-group', key: level },
              h('div', {
                className: 'nur-group-head',
                onClick: () => setClosedGroups((s) => ({ ...s, [level]: !s[level] })),
              },
                h('span', { className: 'nur-group-name' }, labels[level] || level),
                h('span', { className: 'nur-group-n' }, list.length + ' 条'),
                h('span', { className: 'nur-group-arrow' }, closed ? '▸' : '▾')),
              closed ? null : rows)
          })
          return h('div', null,
            blocks,
            h('div', { className: 'nur-mem-add' },
              h('div', { className: 'nur-mem-add-row' },
                h('select', {
                  className: 'nur-select',
                  value: newMem.level,
                  onChange: (e) => setNewMem({ ...newMem, level: e.target.value }),
                }, levels.map((lv) => h('option', { value: lv, key: lv }, labels[lv] || lv))),
                h('input', {
                  className: 'nur-add-input',
                  placeholder: '你教它一件要记住的事',
                  value: newMem.content,
                  onChange: (e) => setNewMem({ ...newMem, content: e.target.value }),
                  onKeyDown: (e) => {
                    if (e.key === 'Enter') addMem()
                  },
                }),
                h('button', { className: 'nur-btn mini', onClick: addMem }, '记下'))))
        })()

        return h('div', { className: 'nur-page' },
          h('style', null, CSS),
          h('div', { className: 'nur-head' },
            h('div', { className: 'nur-avatar' }, h(WhaleMark)),
            h('div', null,
              h('div', { className: 'nur-name-row' },
                h('button', {
                  className: 'nur-name-btn',
                  onClick: () => setSwitcher((v) => !v),
                  title: '换一条鲸鲸',
                }, snap.fish.name, h('span', { className: 'nur-caret' }, '▾')),
                switcher
                  ? h('div', { className: 'nur-fishmenu' },
                      ((snap.fishes) || []).map((f) =>
                        h('button', {
                          key: f.id,
                          className: 'nur-fishitem' + (f.current ? ' cur' : ''),
                          onClick: () => switchFish(f.id),
                        }, f.name, h('span', { className: 'nur-fishday2' }, '第 ' + f.day + ' 天'))),
                      h('div', { className: 'nur-fishmenu-hint' }, '再养一条、改配比、删掉，都在「设置 → 培养哦鲸鲸」'))
                  : null),
              h('div', { className: 'nur-meta' },
                '出生第 ' + snap.fish.day + ' 天 · ' + (snap.stage ? snap.stage.name : '幼体') +
                (snap.voice && snap.voice.name ? ' · ' + snap.voice.name : '') +
                ' · 笔记本 ' + (snap.counts ? snap.counts.total : 0) + ' 条' +
                (snap.roe && !snap.roe.hatched
                  ? ' · 再听 ' + (snap.roe.openAt - snap.roe.userTurns) + ' 句就破壳'
                  : ''))),
            h('div', { className: 'nur-grow' },
              h('div', { className: 'nur-grow-top' },
                h('span', { className: 'nur-grow-lv' }, 'Lv.' + growth.level),
                h('span', null, growth.into + ' / ' + growth.need),
                h('span', { className: 'sp' },
                  h('button', {
                    className: 'nur-btn mini',
                    disabled: !!busy,
                    onClick: dreamNow,
                    title: '让它整理一遍笔记本：去重、归档过时的',
                  }, busy === 'dream' ? '整理中…' : '整理笔记本'),
                  h('button', {
                    className: 'nur-btn mini nur-fold',
                    onClick: toggleSide,
                    title: sideOpen ? '收起右边的笔记本，让聊天区变宽' : '把笔记本展开回来',
                  }, sideOpen ? '收起 ›' : '‹ 笔记本'))),
              h('div', { className: 'nur-bar' }, h('i', { style: { width: Math.round((growth.percent || 0) * 100) + '%' } })))),
          err ? h('div', { className: 'nur-err' }, err) : null,
          h('div', { className: 'nur-body' },
            h('div', { className: 'nur-chat' },
              h('div', { className: 'nur-chat-head' },
                h('span', { className: 'nur-dot' + (sending || reflect.running ? ' busy' : '') }),
                sending
                  ? '它在想…'
                  : reflect.running
                    ? '它在翻笔记本，想记住点什么…'
                    : reflect.error
                      ? '反思没跑通：' + reflect.error
                      : (reflect.lastAdded && reflect.lastAdded.length
                          ? '刚记下 ' + reflect.lastAdded.length + ' 条'
                          : '它记得的事都在右边，你可以随时改')),
              h('div', {
                className: 'nur-msgs',
                ref: listRef,
                onScroll: (e) => {
                  const el = e.currentTarget
                  if (el.scrollHeight - el.scrollTop - el.clientHeight < 40) touchRead()
                },
              },
                shown.length === 0
                  ? h('div', { className: 'nur-empty' },
                      h('b', null, '它刚出生。'),
                      h('br'),
                      '笔记本是空的，除了你给它写的出生设定，它什么都不知道。',
                      h('br'),
                      '跟它说句话吧——说你是谁、你在做什么，它会挑值得记的记下来。')
                  : h('div', null,
                      hasMore
                        ? h('div', { className: 'nur-older' },
                            h('button', {
                              className: 'nur-mini',
                              disabled: loadingOlder,
                              onClick: () => loadOlder(),
                            }, loadingOlder ? '翻…' : '加载更早'))
                        : null,
                      shown.map((t, i) =>
                        h('div', { className: 'nur-msg ' + (t.role === 'user' ? 'me' : 'bot'), key: i },
                          h('div', {
                            className:
                              'nur-bubble' +
                              (t.typing ? ' dim' : '') +
                              (t.error ? ' err' : '') +
                              (t.proactive ? ' said' : ''),
                          }, t.text))))),
              h('div', { className: 'nur-input' },
                h('div', { className: 'nur-input-row' },
                  h('textarea', {
                    className: 'nur-ta',
                    rows: 1,
                    placeholder: (snap.roe && !snap.roe.hatched)
                      ? '它还在卵里，只会回你一声「哦鲸鲸」——随便说，它在听'
                      : '跟鲸鲸说点什么…（Enter 发送，Shift+Enter 换行）',
                    value: input,
                    onChange: (e) => setInput(e.target.value),
                    onKeyDown: onKey,
                  }),
                  h('button', {
                    className: 'nur-btn primary',
                    disabled: sending || !input.trim(),
                    onClick: send,
                  }, sending ? '…' : '发送')),
                h('div', { className: 'nur-hint' }, '它自己决定记什么；记错了就点右边那条的 ×，或者直接教它一条。'))),
            sideOpen
              ? h('div', { className: 'nur-side' },
                  h('div', { className: 'nur-tabs' },
                    h('button', { className: 'nur-tab' + (tab === 'mem' ? ' on' : ''), onClick: () => setTab('mem') }, '笔记本'),
                    h('button', { className: 'nur-tab' + (tab === 'journal' ? ' on' : ''), onClick: () => setTab('journal') }, '日记'),
                    h('button', { className: 'nur-tab' + (tab === 'mile' ? ' on' : ''), onClick: () => setTab('mile') }, '里程碑'),
                    h('button', {
                      className: 'nur-tab nur-tab-fold',
                      onClick: toggleSide,
                      title: '收起',
                    }, '›')),
                  h('div', { className: 'nur-speak' },
                    h('label', { className: 'nur-speak-in' },
                      h('input', {
                        type: 'checkbox',
                        checked: !!(snap && snap.speak && snap.speak.enabled),
                        disabled: !!(snap && snap.silent && snap.silent.enabled),
                        onChange: (e) => setSpeak(e.target.checked),
                      }),
                      '让它的话进主会话'),
                    h('div', { className: 'nur-speak-hint' },
                      (snap && snap.silent && snap.silent.enabled)
                        ? '总开关「先别让它说话」开着：它现在完全不干预。要在设置里先把它关掉，这里才能开。'
                        : (snap && snap.speak && snap.speak.enabled)
                          ? '已开：我干活时，它最近一句看法会跟着上下文一起送到我这儿（只送一句）。'
                          : '关着：它只在自己的面板里说话。打开后我干活时能顺带看到它一句，代价是我的上下文变慢一点。')),
                  h('div', { className: 'nur-side-body' }, side))
              : null))
      }

      return {
        inject: ['slots'],
        apply(ctx) {
          try {
            ctx.slots.inject('sidebar.panellist', () => {
              ctx.slots.register({ name: 'main', key: 'fish-nursery' }, Panel)
              ctx.slots.register({ name: 'main', key: 'fish-tank' }, TankPanel)
              ctx.slots.register(
                { name: 'sidebar.panellist', id: 'fish-nursery', order: 9, label: '培养哦鲸鲸' },
                SidebarIcon,
              )
              ctx.slots.register(
                { name: 'sidebar.panellist', id: 'fish-tank', order: 9.05, label: '鱼缸' },
                TankIcon,
              )
            })
          } catch (error) {
            console.error('[dsh-fish-nursery] client apply failed', error)
          }
          try {
            ctx.slots.inject('settings.section', () =>
              ctx.slots.register(
                { name: 'settings.section', id: 'fish-nursery', order: 63, label: '培养哦鲸鲸' },
                SettingsPage,
              ),
            )
          } catch (error) {
            console.error('[dsh-fish-nursery] 设置页挂不上：', error)
          }
        },
      }
    } catch (error) {
      console.error('[dsh-fish-nursery] factory failed', error)
      return { apply() {} }
    }
  },
})
