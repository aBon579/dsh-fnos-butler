/**
 * 「飞牛管家人格」设置页 —— 浏览器端。
 *
 * 侧边栏「插件」下方多一个入口，点开后在主栏打开一个全局面板（不属于任何
 * 会话），用来编辑这份预设的人格设定。保存后写进预设目录的 `persona.json`，
 * 宿主在下一次组装系统提示时读它，所以下一条回复就换人格，不用重启。
 *
 * 面板自己不存文案：字段标签、模板、档位、时区列表与预览正文全部来自
 * `GET /fnos-butler/persona`，改措辞只要改宿主那一份。
 *
 * 本文件是给 `window.__ModuleLoader__` 的打包产物形式：纯 JavaScript，没有
 * JSX、没有 TypeScript，也不能 import 其它插件（只能 require('react')）；
 * 样式走 `<style>` 标签与主题变量 `--dsw-alias-*`。
 */
window.__ModuleLoader__.load({
  id: '@abon579/dsh-fnos-butler',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const react = require('react')
    const h = react.createElement

    //#region 与宿主共享的常量（protocol.js）
    /** 人格设定接口。 */
    const PERSONA_PATH = '/fnos-butler/persona'
    /** 检查更新接口。 */
    const UPDATE_PATH = '/fnos-butler/update'
    //#endregion

    /** 侧边栏条目 id 与主栏面板 key 共用同一个值。 */
    const PANEL_ID = 'fnos-butler-persona'
    /** 侧边栏顺序：紧挨在「插件」(0) 之后，排在定时任务(10)、QQ 机器人(10) 前面。 */
    const PANEL_ORDER = 1
    /** 样式标签 id，防止重复注入。 */
    const STYLE_ID = 'fnos-butler-persona-styles'

    /**
     * 以指定尺寸渲染管家图标。
     * @param props - 侧边栏给出的尺寸与选中态。
     * @returns 图标元素。
     */
    function ButlerIcon(props) {
      const size = typeof props?.size === 'number' ? props.size : 18
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        },
        // lucide: id-card-lanyard —— 证件挂绳，取"管家身份/服务台"的意象。
        h('path', { d: 'M13.5 8h-3' }),
        h('path', { d: 'm15 2-1 2h3a2 2 0 012 2v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6a2 2 0 012-2h3' }),
        h('path', { d: 'M16 22a4 4 0 00-8 0' }),
        h('path', { d: 'm9 2 3 6' }),
        h('circle', { cx: 12, cy: 15, r: 3 }),
      )
    }

    /** 注入一次页面样式。 */
    function installStyles() {
      if (typeof document === 'undefined') return
      if (document.getElementById(STYLE_ID) !== null) return
      const style = document.createElement('style')
      style.id = STYLE_ID
      style.textContent = `
.fnb-page {
  box-sizing: border-box;
  height: 100%;
  overflow: auto;
  padding: 28px clamp(20px, 4vw, 48px) 56px;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
}
.fnb-shell { max-width: 760px; margin: 0 auto; display: flex; flex-direction: column; gap: 18px; }
.fnb-head { display: flex; flex-direction: column; gap: 6px; }
.fnb-title { margin: 0; font-size: 19px; font-weight: 600; letter-spacing: 0.01em; }
.fnb-sub { margin: 0; font-size: 13px; line-height: 1.65; color: var(--dsw-alias-label-secondary); }

.fnb-card {
  display: flex; flex-direction: column; gap: 12px;
  padding: 16px 18px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1));
}
.fnb-card-title { font-size: 14px; font-weight: 600; }
.fnb-field { display: flex; flex-direction: column; gap: 7px; }
.fnb-field-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.fnb-label { font-size: 13px; font-weight: 500; }
.fnb-hint { font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-tertiary); }
.fnb-count { font-size: 11px; color: var(--dsw-alias-label-caption); font-variant-numeric: tabular-nums; }

.fnb-input, .fnb-textarea, .fnb-select {
  box-sizing: border-box; width: 100%;
  padding: 9px 11px;
  font: inherit; font-size: 13.5px; line-height: 1.5;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 9px;
  outline: none;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}
.fnb-textarea { min-height: 104px; resize: vertical; }
.fnb-input:focus, .fnb-textarea:focus, .fnb-select:focus {
  border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 3px var(--dsw-alias-interactive-bg-hover);
}
.fnb-select { appearance: none; cursor: pointer; }

.fnb-templates { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 8px; }
.fnb-template {
  display: flex; flex-direction: column; gap: 3px; align-items: flex-start;
  padding: 10px 12px; text-align: left;
  font: inherit; cursor: pointer;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l3);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  transition: border-color 120ms ease, background 120ms ease;
}
.fnb-template-name { font-size: 13px; font-weight: 600; }
.fnb-template-sub { font-size: 11.5px; line-height: 1.45; color: var(--dsw-alias-label-tertiary); }
.fnb-template:hover { background: var(--dsw-alias-interactive-bg-hover); }
.fnb-template[data-active='true'] {
  border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-interactive-bg-active);
}
.fnb-template[data-active='true'] .fnb-template-sub { color: var(--dsw-alias-label-secondary); }

.fnb-segments { display: flex; flex-wrap: wrap; gap: 8px; }
.fnb-segment {
  padding: 7px 13px; font: inherit; font-size: 12.5px; cursor: pointer;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l3);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  transition: border-color 120ms ease, color 120ms ease, background 120ms ease;
}
.fnb-segment:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.fnb-segment[data-active='true'] {
  border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-interactive-bg-active);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}

.fnb-range-row { display: flex; align-items: center; gap: 12px; }
.fnb-range { flex: 1; accent-color: var(--dsw-alias-brand-primary); }
.fnb-range-value { min-width: 84px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); }

.fnb-switch { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.fnb-switch input { accent-color: var(--dsw-alias-brand-primary); }

.fnb-preview {
  margin: 0; padding: 13px 15px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px; line-height: 1.7;
  white-space: pre-wrap; word-break: break-word;
  color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  max-height: 260px; overflow: auto;
}

.fnb-actions {
  position: sticky; bottom: 0;
  display: flex; align-items: center; gap: 10px;
  padding: 12px 0 4px;
  background: linear-gradient(to top, var(--dsw-alias-bg-base) 70%, transparent);
}
.fnb-btn {
  padding: 9px 16px; font: inherit; font-size: 13px; font-weight: 500;
  border-radius: 9px; cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l3);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  transition: background 120ms ease, opacity 120ms ease;
}
.fnb-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.fnb-btn:disabled { opacity: 0.45; cursor: default; }
.fnb-btn-primary {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary));
  color: var(--dsw-alias-label-primary-foreground, #fff);
}
.fnb-btn-primary:hover:not(:disabled) {
  background: var(--dsw-alias-button-primary-hover, var(--dsw-alias-brand-primary));
}
.fnb-btn-danger:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover-danger); }

.fnb-status { font-size: 12.5px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); }
.fnb-status[data-tone='ok'] { color: var(--dsw-alias-state-success-primary); }
.fnb-status[data-tone='error'] { color: var(--dsw-alias-state-error-primary); }
.fnb-status[data-tone='warn'] { color: var(--dsw-alias-state-warn-label, var(--dsw-alias-state-warn-primary)); }
.fnb-empty { padding: 40px 0; text-align: center; font-size: 13px; color: var(--dsw-alias-label-tertiary); }
@media (max-width: 600px) {
  .fnb-templates { grid-template-columns: 1fr 1fr; }
  .fnb-range-value { min-width: 64px; }
}
`
      document.head.appendChild(style)
    }

    /**
     * 调一次宿主接口。
     * @param method - HTTP 方法。
     * @param body - 需要发送的 JSON 体；省略则不带体。
     * @param path - 接口路径，默认人格设定。
     * @returns 响应对象。
     * @throws {Error} 网络失败或宿主返回 `ok: false` 时。
     */
    async function callHost(method, body, path) {
      const response = await fetch(path ?? PERSONA_PATH, {
        method,
        cache: 'no-store',
        headers: body === undefined ? undefined : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      let data = null
      try {
        data = await response.json()
      } catch {
        data = null
      }
      if (!response.ok || data === null || data.ok !== true) {
        const reason = data !== null && typeof data.error === 'string' ? data.error : `HTTP ${response.status}`
        throw new Error(reason)
      }
      return data
    }

    /**
     * 把检查更新的返回值翻译成界面文案。
     *
     * 宿主已经把所有异常收敛成 `{ ok: false, reason }`，这里只负责措辞：
     * 连不上 GitHub 是家常便饭（NAS 在局域网里），所以语气要平，不当成错误。
     * @param result - `/fnos-butler/update` 的响应。
     * @returns `{ tone, text, url }`。
     */
    function describeUpdate(result) {
      if (result.ok !== true) {
        if (result.reason === 'not-published') {
          return { tone: 'plain', text: `已装 v${result.installed}，仓库还没发布版本信息，暂时无法比较。` }
        }
        return { tone: 'plain', text: `已装 v${result.installed}，但这台机器现在连不上 GitHub，无法检查更新。` }
      }
      if (result.updateAvailable !== true) {
        return { tone: 'ok', text: `已是最新版本 v${result.installed}。` }
      }
      return {
        tone: 'warn',
        text: `发现新版本 v${result.latest}（已装 v${result.installed}）。DSH 不会为 Git 安装的插件提供一键更新，请到「插件」页卸载「飞牛管家」后，重新粘贴安装地址。人格设定不会被删除。`,
        notes: typeof result.notes === 'string' ? result.notes : undefined,
        url: typeof result.url === 'string' ? result.url : undefined,
      }
    }

    /**
     * 模板点选后应该得到的表单值：套用模板的性格描述、语气与表情策略。
     * @param templates - 宿主下发的模板列表。
     * @param id - 模板 id。
     * @param draft - 当前草稿。
     * @returns 新草稿。
     */
    function applyTemplate(templates, id, draft) {
      const template = templates.find((item) => item.id === id)
      if (template === undefined) return { ...draft, template: id }
      return { ...draft, template: template.id, personality: template.personality, tone: template.tone, emoji: template.emoji }
    }

    /**
     * 主面板：读取设定、编辑、预览、保存。
     * @returns 面板元素。
     */
    function PersonaPage() {
      installStyles()
      const [data, setData] = react.useState(null)
      const [draft, setDraft] = react.useState(null)
      const [preview, setPreview] = react.useState('')
      const [status, setStatus] = react.useState({ tone: 'plain', text: '正在读取设定…' })
      const [busy, setBusy] = react.useState(false)
      const [updateCheck, setUpdateCheck] = react.useState({ phase: 'idle' })
      const loadedRef = react.useRef(false)

      /** 用宿主返回的载荷更新界面状态。 */
      const adopt = react.useCallback((payload, message) => {
        setData(payload)
        setDraft(payload.settings)
        setPreview(payload.preview)
        setStatus({ tone: 'plain', text: message })
        loadedRef.current = true
      }, [])

      react.useEffect(() => {
        let alive = true
        callHost('GET')
          .then((payload) => {
            if (!alive) return
            const note =
              typeof payload.warning === 'string' && payload.warning.length > 0
                ? payload.warning
                : payload.source === 'legacy'
                  ? '已从旧版 persona.md 导入，保存后改用 persona.json 保存。'
                  : payload.source === 'file'
                    ? '已读取本机保存的设定。'
                    : '当前是出厂设定，改完记得保存。'
            adopt(payload, note)
          })
          .catch((error) => {
            if (!alive) return
            setStatus({ tone: 'error', text: `读取失败：${error.message}` })
          })
        return () => {
          alive = false
        }
      }, [adopt])

      // 预览：草稿变化后去抖，请宿主渲染（正文只在宿主那一份代码里维护）。
      react.useEffect(() => {
        if (draft === null || !loadedRef.current) return undefined
        const timer = window.setTimeout(() => {
          callHost('POST', { action: 'preview', settings: draft })
            .then((payload) => {
              setPreview(payload.preview)
            })
            .catch(() => {
              /* 预览失败不打扰用户，保存时会再报一次 */
            })
        }, 220)
        return () => window.clearTimeout(timer)
      }, [draft])

      /** 改一个字段；改到性格/语气/表情时把模板切成自定义。 */
      const patch = react.useCallback((changes) => {
        setDraft((current) => {
          if (current === null) return current
          const next = { ...current, ...changes }
          if (changes.personality !== undefined || changes.tone !== undefined || changes.emoji !== undefined) {
            next.template = 'custom'
          }
          return next
        })
      }, [])

      const save = react.useCallback(async () => {
        if (draft === null) return
        setBusy(true)
        setStatus({ tone: 'plain', text: '正在保存…' })
        try {
          const payload = await callHost('POST', { action: 'save', settings: draft })
          adopt(payload, '已保存。这条设置对之后新建的会话生效，当前会话刷新后也会用上。')
          setStatus({ tone: 'ok', text: '已保存，下一条回复就按新人格说话。' })
        } catch (error) {
          setStatus({ tone: 'error', text: `保存失败：${error.message}` })
        } finally {
          setBusy(false)
        }
      }, [draft, adopt])

      const reset = react.useCallback(async () => {
        setBusy(true)
        setStatus({ tone: 'plain', text: '正在恢复默认…' })
        try {
          const payload = await callHost('POST', { action: 'reset' })
          adopt(payload, '已恢复出厂设定。')
          setStatus({ tone: 'ok', text: '已恢复出厂设定。' })
        } catch (error) {
          setStatus({ tone: 'error', text: `恢复失败：${error.message}` })
        } finally {
          setBusy(false)
        }
      }, [adopt])

      /**
       * 点「检查更新」时才去问 GitHub：页面加载不发任何外部请求。
       * `force=1` 跳过宿主一分钟缓存，因为这是用户主动点的。
       */
      const checkUpdate = react.useCallback(async () => {
        setUpdateCheck({ phase: 'checking' })
        try {
          const result = await callHost('GET', undefined, `${UPDATE_PATH}?force=1`)
          setUpdateCheck({ phase: 'done', ...describeUpdate(result) })
        } catch (error) {
          setUpdateCheck({ phase: 'done', tone: 'plain', text: `检查失败：${error.message}` })
        }
      }, [])

      if (draft === null || data === null) {
        return h('div', { className: 'fnb-page' }, h('div', { className: 'fnb-empty' }, status.text))
      }

      const dirty = JSON.stringify(draft) !== JSON.stringify(data.settings)
      const tone = data.tones.find((item) => item.value === draft.tone) ?? data.tones[1]

      /** 一个分段选择器。 */
      const segments = (label, hint, options, value, onPick) =>
        h(
          'div',
          { className: 'fnb-field' },
          h('div', { className: 'fnb-field-head' }, h('span', { className: 'fnb-label' }, label)),
          h(
            'div',
            { className: 'fnb-segments' },
            ...options.map((option) =>
              h(
                'button',
                {
                  key: String(option.value),
                  type: 'button',
                  className: 'fnb-segment',
                  'data-active': String(option.value === value),
                  title: option.hint ?? '',
                  onClick: () => onPick(option.value),
                },
                option.label,
              ),
            ),
          ),
          hint ? h('div', { className: 'fnb-hint' }, hint) : null,
        )

      return h(
        'div',
        { className: 'fnb-page' },
        h(
          'div',
          { className: 'fnb-shell' },

          h(
            'div',
            { className: 'fnb-head' },
            h('h1', { className: 'fnb-title' }, '飞牛管家人格'),
            h(
              'p',
              { className: 'fnb-sub' },
              '这里的名字、称呼、性格与语气，会写进「飞牛管家」预设的系统提示词，对这台机器上的所有飞牛管家会话生效。改完记得保存。',
            ),
          ),

          // 称呼
          h(
            'div',
            { className: 'fnb-card' },
            h('div', { className: 'fnb-card-title' }, '怎么称呼'),
            h(
              'div',
              { className: 'fnb-field' },
              h(
                'div',
                { className: 'fnb-field-head' },
                h('span', { className: 'fnb-label' }, '管家名字'),
                h('span', { className: 'fnb-count' }, `${draft.assistantName.length}/${data.limits.assistantName}`),
              ),
              h('input', {
                className: 'fnb-input',
                type: 'text',
                value: draft.assistantName,
                maxLength: data.limits.assistantName,
                placeholder: '管家',
                onChange: (event) => patch({ assistantName: event.target.value }),
              }),
              h('div', { className: 'fnb-hint' }, '助手怎么称呼自己。留空就用预设名「飞牛管家」。'),
            ),
            h(
              'div',
              { className: 'fnb-field' },
              h(
                'div',
                { className: 'fnb-field-head' },
                h('span', { className: 'fnb-label' }, '用户称呼'),
                h('span', { className: 'fnb-count' }, `${draft.userAddress.length}/${data.limits.userAddress}`),
              ),
              h('input', {
                className: 'fnb-input',
                type: 'text',
                value: draft.userAddress,
                maxLength: data.limits.userAddress,
                placeholder: '你',
                onChange: (event) => patch({ userAddress: event.target.value }),
              }),
              h('div', { className: 'fnb-hint' }, '它该怎么叫你，例如名字、昵称、「老大」。'),
            ),
          ),

          // 人格模板
          h(
            'div',
            { className: 'fnb-card' },
            h('div', { className: 'fnb-card-title' }, '人格模板'),
            h(
              'div',
              { className: 'fnb-templates' },
              ...data.templates.map((template) =>
                h(
                  'button',
                  {
                    key: template.id,
                    type: 'button',
                    className: 'fnb-template',
                    'data-active': String(template.id === draft.template),
                    onClick: () => setDraft((current) => (current === null ? current : applyTemplate(data.templates, template.id, current))),
                  },
                  h('span', { className: 'fnb-template-name' }, template.label),
                  h('span', { className: 'fnb-template-sub' }, template.summary),
                ),
              ),
            ),
            h('div', { className: 'fnb-hint' }, '点一个模板会填好下面三项；之后再改其中任何一项，就自动变成「自定义」。'),
          ),

          // 性格与语气
          h(
            'div',
            { className: 'fnb-card' },
            h('div', { className: 'fnb-card-title' }, '性格与语气'),
            h(
              'div',
              { className: 'fnb-field' },
              h(
                'div',
                { className: 'fnb-field-head' },
                h('span', { className: 'fnb-label' }, '性格描述'),
                h('span', { className: 'fnb-count' }, `${draft.personality.length}/${data.limits.personality}`),
              ),
              h('textarea', {
                className: 'fnb-textarea',
                value: draft.personality,
                maxLength: data.limits.personality,
                placeholder: '例如：沉稳、干练，先给结论再给依据；不说客套话。',
                onChange: (event) => patch({ personality: event.target.value }),
              }),
              h('div', { className: 'fnb-hint' }, '用日常语言描述就行，这段话会原样进入提示词。'),
            ),
            h(
              'div',
              { className: 'fnb-field' },
              h('div', { className: 'fnb-field-head' }, h('span', { className: 'fnb-label' }, '语气强度')),
              h(
                'div',
                { className: 'fnb-range-row' },
                h('input', {
                  className: 'fnb-range',
                  type: 'range',
                  min: 1,
                  max: 5,
                  step: 1,
                  value: draft.tone,
                  onChange: (event) => patch({ tone: Number(event.target.value) }),
                }),
                h('span', { className: 'fnb-range-value' }, `${draft.tone}/5 ${tone.label}`),
              ),
              h('div', { className: 'fnb-hint' }, tone.hint),
            ),
            segments('表情与颜文字', null, data.emojiOptions, draft.emoji, (value) => patch({ emoji: value })),
            segments('语言与方言', null, data.languageOptions, draft.language, (value) => patch({ language: value })),
          ),

          // 时间
          h(
            'div',
            { className: 'fnb-card' },
            h('div', { className: 'fnb-card-title' }, '时间与时区'),
            h(
              'div',
              { className: 'fnb-field' },
              h('div', { className: 'fnb-field-head' }, h('span', { className: 'fnb-label' }, '时区')),
              h(
                'select',
                {
                  className: 'fnb-select',
                  value: draft.timeZone,
                  onChange: (event) => patch({ timeZone: event.target.value }),
                },
                ...data.timeZones.map((zone) => h('option', { key: zone, value: zone }, zone)),
              ),
              h('div', { className: 'fnb-hint' }, '默认跟随这台机器的时区；换机器部署时不用改配置。'),
            ),
            segments('时间制式', null, data.clockOptions, draft.clock, (value) => patch({ clock: value })),
            h(
              'label',
              { className: 'fnb-switch' },
              h('input', {
                type: 'checkbox',
                checked: draft.relativeTime,
                onChange: (event) => patch({ relativeTime: event.target.checked }),
              }),
              '允许使用「3 分钟前」这类相对时间',
            ),
          ),

          // 版本与更新
          h(
            'div',
            { className: 'fnb-card' },
            h('div', { className: 'fnb-card-title' }, '版本与更新'),
            h(
              'div',
              { className: 'fnb-range-row' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'fnb-btn',
                  disabled: updateCheck.phase === 'checking',
                  onClick: checkUpdate,
                },
                updateCheck.phase === 'checking' ? '正在检查…' : '检查更新',
              ),
              updateCheck.phase === 'done'
                ? h('span', { className: 'fnb-status', 'data-tone': updateCheck.tone ?? 'plain' }, updateCheck.text)
                : h('span', { className: 'fnb-status' }, '只在你点这个按钮时联网查询 GitHub。'),
            ),
            updateCheck.phase === 'done' && updateCheck.url !== undefined
              ? h(
                  'div',
                  { className: 'fnb-hint' },
                  '更新说明：',
                  updateCheck.notes === undefined ? '（仓库里没有写说明）' : updateCheck.notes,
                  ' · ',
                  h(
                    'a',
                    { href: updateCheck.url, target: '_blank', rel: 'noreferrer noopener' },
                    '在 GitHub 查看',
                  ),
                )
              : null,
          ),

          // 预览
          h(
            'div',
            { className: 'fnb-card' },
            h('div', { className: 'fnb-card-title' }, '注入到提示词的样子'),
            h('pre', { className: 'fnb-preview' }, preview.length > 0 ? preview : '（正在生成预览…）'),
          ),

          h(
            'div',
            { className: 'fnb-actions' },
            h(
              'button',
              { type: 'button', className: 'fnb-btn fnb-btn-primary', disabled: busy || !dirty, onClick: save },
              dirty ? '保存' : '已保存',
            ),
            h('button', { type: 'button', className: 'fnb-btn fnb-btn-danger', disabled: busy, onClick: reset }, '恢复默认'),
            h('span', { className: 'fnb-status', 'data-tone': status.tone }, status.text),
          ),
        ),
      )
    }

    exports.apply = function apply(ctx) {
      installStyles()
      // 侧边栏按钮的点击由 ui-sidebar 自己调 layout.selectPanel(PANEL_ID)，
      // 所以这里只需要注册两个席位：主栏面板与侧边栏图标。
      ctx.effect(() => {
        const stopMain = ctx.slots.inject('main', () =>
          ctx.slots.register({ name: 'main', key: PANEL_ID }, PersonaPage),
        )
        const stopSidebar = ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            { name: 'sidebar.panellist', id: PANEL_ID, order: PANEL_ORDER, label: '飞牛管家人格' },
            ButlerIcon,
          ),
        )
        return () => {
          stopSidebar()
          stopMain()
        }
      }, 'fnos-butler-persona-client: slots')
    }
    exports.inject = ['slots']
    exports.name = 'fnos-butler-persona-client'
    return module.exports
  },
})
