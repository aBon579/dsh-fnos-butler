# 飞牛管家 · fnOS Butler

一个 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）插件：
把 `fnos-cli` 封装成一个专属的飞牛 **fnOS** 设备管理 Agent 预设，附带可视化的人格设定页。

装上之后，多两样东西：

| 位置 | 内容 |
| --- | --- |
| 新会话的预设选择器 | 「**飞牛管家**」——专职管理 fnOS 设备的助手 |
| 侧边栏「插件」下方 | 「**飞牛管家人格**」——改管家怎么说话 |

> 管家能管理文件、照片、应用中心、Docker、下载、日志、监控、网络、存储、用户和百度网盘。
> 所有设备操作都在**你本机**通过 `fnos-cli` 执行，插件本身不接触你的设备。

---

## 目录

- [环境要求](#环境要求)
- [安装](#安装)
- [使用](#使用)
- [人格设定](#人格设定)
- [更新](#更新)
- [配置项参考](#配置项参考)
- [工作原理](#工作原理)
- [安全边界](#安全边界)
- [卸载](#卸载)
- [故障排查](#故障排查)
- [维护者：发布新版本](#维护者发布新版本)
- [许可](#许可)

---

## 环境要求

| 依赖 | 要求 | 说明 |
| --- | --- | --- |
| DSH | `>=0.2.2-rc.5` 且 `<0.3.0` | 由插件管理器的 `engines` 校验，版本不符会在安装前直接拒绝，不会装到一半才报错 |
| `fnos-cli` 技能 | 已可用 | 装在 `~/.agents/skills/fnos-cli`；缺少它管家仍能聊天，但无法操作设备 |

检查 `fnos-cli` 是否就位：

```bash
ls ~/.agents/skills/fnos-cli
```

## 安装

在 DSH Web 中打开 **设置 → 插件 → 添加插件**，粘贴安装地址：

```
github:abon579/dsh-fnos-butler
```

安装完成后按提示**重启 DSH**。重启后在 **设置 → 插件** 中看到「飞牛管家」，即表示安装成功。

<details>
<summary>想固定到某个提交（可复现安装）</summary>

把安装地址换成：

```
github:abon579/dsh-fnos-butler#<40 位完整 commit SHA>
```

必须是**完整的 40 位 commit**，分支名和 tag 都不被接受（DSH 的安装规格解析只认完整 commit）。
固定到某个 commit 后，插件页同样不会显示更新提示——上面关于 Git 安装的限制依然适用。
</details>

## 使用

1. **新建会话**，在预设里选「飞牛管家」。
2. 第一次操作设备时，管家会先加载 `fnos-cli` 技能，再引导你完成授权。
3. 之后直接用日常语言提要求即可，例如：

> 看一下存储池还剩多少空间
> 把 `/vol1/media` 下昨天新增的照片按日期归档
> 每天早上八点提醒我检查一次下载任务

管家的行为约定写在预设提示词里，几条关键规则：

- **授权由你完成**。它只接收你主动发来的登录 code，不复述、不写入文件、不转发，也不会读取 CLI 的凭据存储。
- **高风险操作先问**。格式化、扩容、磁盘替换、删除数据、卸载应用、重启、关机、清除日志等，必须先说明影响与不可逆性，得到你明确确认后才动手，且不会用 `--yes` 绕过确认。
- **只读优先**。汇报时先给结论，再给关键数据、时间范围与异常点；大结果做摘要并保留可继续查看的路径。
- **定时提醒真的会建**。你说「某时间提醒我」时，它必须用 `schedule_create` 真实创建任务，而不是口头答应。

## 人格设定

左侧栏点「**飞牛管家人格**」。这一页改的是**风格**，不改变上面那些安全规则。

三种改法，效果一致：

| 方式 | 操作 |
| --- | --- |
| 设置页（推荐） | 侧边栏「飞牛管家人格」，改完点**保存**，下一条回复即生效 |
| 直接编辑文件 | 照 [`persona.example.json`](persona.example.json) 的字段写 `$DSH_HOME/fnos-butler/persona.json` |
| 对管家说 | 「把人格改成俏皮一点」，它会自己改 |

页面右侧的「注入到提示词的样子」会实时显示这段设定最终拼成的文本，所见即所得。

### 保存位置

```
$DSH_HOME/fnos-butler/persona.json      # DSH_HOME 未设置时退回 ~/.dsh
```

这个路径**刻意留在包目录之外**。DSH 更新插件时会先删掉整个包目录再重装，放在里面就会被一起删掉。

### 字段

所有字段都有默认值，缺项或类型不对不会报错，服务端会补齐并规范化。

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `assistantName` | string | `管家` | 管家怎么称呼自己，最多 24 字；留空则用预设名「飞牛管家」 |
| `userAddress` | string | `你` | 管家怎么称呼你，最多 24 字 |
| `template` | enum | `steady` | 人格模板，见下表；手动改风格字段会自动切到 `custom` |
| `personality` | string | 见下 | 性格描述，**原样进入提示词**，最多 800 字 |
| `tone` | number | `2` | 语气强度 1–5，超出范围会被夹到边界并取整 |
| `emoji` | enum | `none` | `none` / `light` / `often` |
| `language` | enum | `follow` | `follow`（跟随你）/ `cantonese`（粤语）/ `mandarin`（普通话） |
| `timeZone` | string | 运行环境时区 | IANA 时区名，写入前用 `Intl` 校验，非法值回落默认 |
| `clock` | enum | `24h` | `24h` / `12h` |
| `relativeTime` | boolean | `true` | 是否允许「3 分钟前」这类相对时间 |

`template` 可取值：

| id | 名称 |
| --- | --- |
| `steady` | 专业的（默认） |
| `gentle` | 温柔的 |
| `cheerful` | 可爱的 |
| `playful` | 俏皮的 |
| `blunt` | 毒舌的 |
| `custom` | 自定义 |

`personality` 出厂文本：

> 沉稳、干练、可靠。先给结论，再给依据；不说客套话，也不卖萌。例行汇报只突出最值得关注的一两项，其余一句话带过。

> **注意**：`persona.json` 只影响风格与称呼。角色职责与安全规则固定在预设里，
> 两者冲突时**以安全规则为准**——改人格不会让管家绕过确认流程。

## 更新

**先说清楚 DSH 的限制。** 插件管理器对 Git 安装的包**不提供版本列表、不显示更新角标，
也没有一键更新按钮**。这是上游的既定行为，不是本插件的阉割。所以更新方式只有一种：

> **卸载 → 重新安装。**

为了让你知道「什么时候该更新」，本插件内置了检查功能：

**侧边栏「飞牛管家人格」→ 页面底部「版本与更新」→ 点「检查更新」**

它会读取本仓库的 [`version.json`](version.json)，与你的已装版本比较。四种结果：

| 情况 | 显示 |
| --- | --- |
| 有新版本 | 橙色提示，含版本号、更新说明和 GitHub 链接 |
| 已是最新 | 绿色提示 |
| 仓库未发布版本信息 | 灰色提示，暂时无法比较 |
| 连不上 GitHub | 灰色提示，无法检查 |

设计上刻意做了三点：**只有点按钮时才联网**（页面加载不发任何外部请求）、结果缓存一分钟、
连不上 GitHub 时**安静降级而非报错**（NAS 常年待在局域网里，网络不通是常态不是故障）。

完整更新步骤：

1. 「飞牛管家人格」→ 点**检查更新**，确认有新版本；
2. 到 **设置 → 插件**，卸载「飞牛管家」；
3. 重新粘贴 `github:abon579/dsh-fnos-butler`。

**人格设定不会丢。** 它存在包目录之外（见[保存位置](#保存位置)），卸载和重装都不碰它。

## 配置项参考

### HTTP 接口

插件在 DSH 的 Web 服务上注册两个精确匹配路由，均要求有效的浏览器会话（无会话一律 `401`）。

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| `GET` | `/fnos-butler/persona` | 读取当前设定、模板、选项列表与预览文本 |
| `POST` | `/fnos-butler/persona` | 提交 `{ action: 'preview' \| 'save' \| 'reset', settings? }` |
| `GET` | `/fnos-butler/update` | 比对已装版本与仓库最新版本，`?force=1` 跳过一分钟缓存 |

响应约束：`Cache-Control: no-store`；请求体上限 **64 KiB**；未知字段一律丢弃。

`GET /fnos-butler/update` 的返回形状：

```jsonc
// 查询成功
{ "ok": true, "installed": "1.1.0", "latest": "1.1.0",
  "updateAvailable": false, "url": "https://github.com/abon579/dsh-fnos-butler" }

// 有新版时附带说明
{ "ok": true, "installed": "1.0.0", "latest": "1.1.0",
  "updateAvailable": true, "notes": "…", "url": "…" }

// 查询失败（不抛错，界面安静降级）
{ "ok": false, "installed": "1.1.0", "reason": "unreachable" }   // 或 "not-published"
```

## 工作原理

安装为一个 DSH **profile bundle**，通过 [`cordis.patch.yml`](cordis.patch.yml) 向 profile 插入两行：

```
insert:
  - id: fnos-butler-persona-settings        # 常驻：提供设置页接口
    name: '@abon579/dsh-fnos-butler'
  - id: preset-fnos-butler                  # 预设：新会话可选「飞牛管家」
    name: '@deepseek-ai/dsh-agent-preset'
```

几个关键设计及其原因：

- **两行分开注册，而非只用预设。** 设置页接口挂在预设之外，这样**还没开过任何会话**时也能打开人格页面。
- **第一行必须写裸包名。** 浏览器端（`client.js`）由 `client-modules` 按行名解析到包根来发现；
  写成 `@abon579/dsh-fnos-butler/settings` 这类子路径会导致**客户端半边被静默跳过**，页面缺一块。
- **人格分两层注入。** 预设自带的 `persona` 提供职责与安全规则；`extra-persona`（`persona.js`）
  在 `order: 100` 处叠加个性设定，每次组装系统提示时读文件，所以保存后**下一条回复即生效，无需重启**。
- **预设只影响新会话。** 已存在的会话，其插件组合在创建时就固定了。

文件构成：

| 文件 | 作用 |
| --- | --- |
| `cordis.patch.yml` | bundle 补丁，声明上面两行 |
| `persona.js` | 第二层人格注入 |
| `persona-render.js` | 设定规范化与提示词渲染（唯一渲染入口） |
| `settings.js` | 宿主插件，注册两个 HTTP 路由 |
| `settings-store.js` | 读写 `persona.json`，含旧版迁移 |
| `protocol.js` | 宿主与浏览器共用的常量 |
| `update-check.js` | 版本查询与比较 |
| `client.js` | 浏览器端面板，只依赖 `react` |
| `locale/*.json` | 插件管理器中的标题与介绍 |
| `icon.svg`、`version.json` | 侧边栏图标、版本声明 |

预设自带的工具：bash / pwsh（按平台二选一）、文件读写与搜索、后台任务、`todo`、
`ask_user_question`、`schedule`，以及 `skill-filesystem` + `tool-skill`（扫描
`~/.agents/skills`、项目技能与随包技能）和一组上下文压缩工具。

## 安全边界

| 方面 | 做法 |
| --- | --- |
| 鉴权 | 两个路由都走 DSH 的连接鉴权，无有效浏览器会话一律 `401`；缺少连接服务时也是硬 `401` |
| 写入 | **服务端是唯一写入方**：枚举校验、长度截断、丢弃未知字段；客户端提交的值不会被直接信任 |
| 原子性 | 先写临时文件再 `rename`，避免写入中断留下坏文件 |
| 请求体 | 上限 64 KiB，超出直接拒绝 |
| 对外网络 | **只有**「检查更新」一个出口：只读 `raw.githubusercontent.com` 上的 `version.json`（失败回落 `package.json`），只取版本号与说明文字 |
| 本机信息 | 不上报任何本机信息，不读取凭据；不点检查更新就完全不联网 |

设备操作全部由 `fnos-cli` 在**你本机**执行，插件不代理、不中转任何设备数据。

## 卸载

**设置 → 插件 → 飞牛管家 → 卸载**，然后重启 DSH。

卸载**不会**删除你的人格设定。想彻底清干净：

```bash
rm -rf "$DSH_HOME/fnos-butler"     # 未设置 DSH_HOME 时为 ~/.dsh/fnos-butler
```

## 故障排查

| 现象 | 原因与处理 |
| --- | --- |
| 安装时被拒绝，提示版本不符 | DSH 不在 `>=0.2.2-rc.5 <0.3.0` 区间内；升级或降级 DSH |
| 装好了但预设里没有「飞牛管家」 | 没重启 DSH；或当前会话是重启前创建的——**新建**一个会话 |
| 侧边栏没有「飞牛管家人格」 | 同上，需重启；确认已在 **设置 → 插件** 中启用本插件 |
| 管家能聊天，但不会操作设备 | `fnos-cli` 技能不可用，检查 `~/.agents/skills/fnos-cli` |
| 改了人格但没有变化 | 需点**保存**；且仅对**之后新建**的会话生效，旧会话组合已固定 |
| 人格页面显示「已从旧版 persona.md 导入」 | 正常迁移提示，保存一次即改用 `persona.json` |
| 「检查更新」说连不上 GitHub | NAS 到 GitHub 的网络不通。可给 DSH 进程配置 `HTTPS_PROXY` 后重试 |
| 「检查更新」说仓库未发布版本信息 | 仓库里没有 `version.json`，或还没推送到 `main` |

## 维护者：发布新版本

**两处版本号必须一起改**，否则「检查更新」会判错：

1. `package.json` 的 `version`
2. `version.json` 的 `version` —— 顺手写 `notes`，会显示在设置页

```json
{
  "version": "1.2.0",
  "notes": "一句话说明这次改了什么"
}
```

然后提交并推送：

```bash
git add -A
git commit -m "简明说明改动"
git push
```

推送后立即生效，**不需要发 Release**——`version.json` 读的是 `main` 分支的最新内容。

## 许可

[MIT](LICENSE) © 2026 abon579

侧边栏图标的图形取自 [lucide](https://lucide.dev) 的 `id-card-lanyard`，依 ISC 许可使用，
版权归 Lucide Contributors 所有（许可见 [LICENSE](LICENSE) 末尾）。
