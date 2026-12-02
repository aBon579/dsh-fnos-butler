# 飞牛管家（fnOS Butler）

通过 `fnos-cli` 管理飞牛 fnOS 设备的 DSH 插件。装好后：

- 新建会话时，预设选择器里多一个「**飞牛管家**」；
- 侧边栏「插件」下方多一个「**飞牛管家人格**」，可以改管家怎么自称、怎么称呼你、性格语气、表情、语言方言和时区。

## 安装

在 DSH Web 里打开 **设置 → 插件 → 添加插件**，粘贴：

```
github:abon579/dsh-fnos-butler
```

装完按提示重启 DSH。重启后在 **设置 → 插件** 里能看到「飞牛管家」，说明装好了。

> **版本要求**：DSH `>=0.2.2-rc.5` 且 `<0.3.0`。低于这个版本会被插件管理器直接拒绝安装
> （高于 0.3.0 也不装），不会装到一半才出错。
>
> 装之前请确认 `fnos-cli` 技能已经能用（`~/.agents/skills/fnos-cli`），
> 否则管家能聊天但没法操作设备。

## 更新

- 想升到某个版本：把安装规格换成 `github:abon579/dsh-fnos-butler#<完整 commit SHA>`。
  这里必须是 40 位完整 commit，分支名或 tag 不行——插件管理器只认完整 commit。
- 你的**人格设定不会丢**：它保存在 `$DSH_HOME/fnos-butler/persona.json`
  （默认 `~/.dsh/fnos-butler/persona.json`），在包目录之外，更新、卸载、重装都不会碰它。

## 人格设定

三种改法，效果一样：

1. **设置页**（推荐）：左侧栏「飞牛管家人格」，改完点保存，下一条回复就生效。
2. **直接编辑文件**：照 [`persona.example.json`](persona.example.json) 的字段写
   `$DSH_HOME/fnos-butler/persona.json`。
3. **对管家说**：「把人格改成俏皮一点」，它会自己改。

字段都有默认值，缺项不会报错：

| 字段 | 含义 |
| --- | --- |
| `assistantName` | 管家怎么称呼自己（默认「管家」，留空则用预设名） |
| `userAddress` | 管家怎么称呼你（默认「你」） |
| `template` | 人格模板 id：`steady` / `gentle` / `cheerful` / `playful` / `blunt` / `custom` |
| `personality` | 性格描述，原样进入提示词，最多 800 字 |
| `tone` | 语气强度 1–5（克制 / 平和 / 鲜明 / 热情 / 夸张） |
| `emoji` | `none` / `light` / `often` |
| `language` | `follow`（跟随用户）/ `cantonese` / `mandarin` |
| `timeZone` | IANA 时区；出厂值取运行环境时区，换机器不用改 |
| `clock` | `24h` / `12h` |
| `relativeTime` | 是否允许「3 分钟前」这类相对时间 |

`persona.json` 只写风格与称呼偏好；角色职责与安全规则固定在预设里，两者冲突时以安全规则为准。

## 包含什么

- **persona**：飞牛管家人格与安全规则（授权、高风险操作确认、只读优先、中文回复、定时提醒）。
- **extra-persona（可编辑人格）**：`persona.js` 每次组装系统提示时读取人格文件，作为第二层
  「管家个性设定」注入；保存后下一条回复即生效，无需重启。
- **settings**：常驻宿主插件，给设置页提供 `GET/POST /fnos-butler/persona`；
  `settings-store.js` 负责读写与迁移，`protocol.js` 是宿主与浏览器共用的常量。
- **client**：浏览器端面板（侧边栏入口 + 主栏页面），只依赖 `react`，样式走 `--dsw-alias-*` 主题变量。
- **skill-filesystem + tool-skill**：扫描默认技能根目录，加载 `fnos-cli` 技能
  （用户技能 `~/.agents/skills/fnos-cli`，随包技能 `$DSH_BUNDLED_SKILL_DIR`）。
- **工具**：bash / pwsh、文件读写与搜索、后台任务、todo、ask_user_question、定时任务，以及压缩与上下文整理。

## 安全说明

- 设置接口挂在 `/fnos-butler/persona`，走 DSH 的连接鉴权：没有有效的浏览器会话一律 401。
- 服务端是唯一写入方，写入前统一规范化（枚举校验、长度截断、丢弃未知字段）；请求体上限 64 KiB。
- 写文件用临时文件 + 改名，避免写一半留下坏文件。
- 本插件不联网、不上报、不读凭据。设备操作全部由 `fnos-cli` 在你本机执行。

## 卸载

**设置 → 插件 → 飞牛管家 → 卸载**。卸载不会删你的人格设定；想一起清掉就删
`$DSH_HOME/fnos-butler/`。

## 许可

MIT。侧边栏图标的图形取自 [lucide](https://lucide.dev) 的 `id-card-lanyard`，
依 ISC 许可使用，版权归 Lucide Contributors 所有（原文见 [LICENSE](LICENSE) 末尾）。
