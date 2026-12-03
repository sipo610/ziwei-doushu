# 紫微斗数 V3 本地使用

这份交付以公开项目的命盘页面为入口。浏览器负责排盘、点宫和运限查阅。通用命令可将单盘或任意一对兼容时辰另存为 Markdown 和 JSON。打开解读时，请区分星曜事实、已核验条文的条件匹配与需要结合专业资料的综合判断。

## 安装与启动

使用 Node.js 20.9 或以上及 npm。本次验收环境为 Node.js 24、npm 11、Linux 和 Chromium。解压后进入含 package.json 的根目录。

```bash
npm ci
npm run dev -- --hostname 127.0.0.1
```

打开 [本地起盘页](http://127.0.0.1:3000/chart)。生产运行可改用 `npm run build` 和 `npm run start -- --hostname 127.0.0.1`。排盘、规则查阅和 V3 通用导出均无需 API Key。新安装需要能访问依赖镜像。依赖版本由 package-lock.json 固定。

## 在原页面读盘

1. 在 `/chart` 输入公历出生日期、出生地、北京时间和性别，点击起盘。网页日期下拉范围为 1900–2026。地点选项提供城市经度，界面显示所用真太阳时结果。出生地在表单范围之外或需要独立核定历史时区时，先核定排盘日及地支，再用通用导出。
2. 在「本命」点命宫或要看的宫，打开「查看四宫会照」。空宫会列出借对宫的主星，实坐星曜依原位读取。需要全文命盘时，点「下载命盘与本命解读」。
3. 在「大限」可查看参照时间的一限并下载。要批量看其他大限，传入相应农历年份走通用导出。「流年」用两侧年份按钮查指定年度，点宫可聚焦领域，再下载当年解读。流年 Markdown 会列太岁、小限、四化与守照。
4. `/library` 提供古籍摘编阅读与搜索，`/knowledge` 提供星曜参考。资料库显示的 `UNVERIFIED` 意味着按摘编查阅。V3 条文的追溯入口见 [来源登记](SOURCE_REGISTRY.md)、[规则规范](RULE_SPEC.md)、[已知限制](KNOWN_LIMITATIONS.md) 和验收报告。

网页勾选「不知道出生时间」会返回 `UNKNOWN`。如果依据钟表误差已有两个时辰候选，可在同一口径下用下列命令比较结构。比较不产生真实时辰或概率。

## 单盘与双盘通用导出

复制 [示例输入](examples/v3-report-input.json)，按需修改。运行以下命令，末参数用一个尚不存在的目录。无需盲测种子，也不需要 Python。

```bash
npm run export:v3 -- examples/v3-report-input.json ./out-v3
```

| 字段 | 输入含义 |
|---|---|
| `chartDate` | `YYYY-MM-DD`，已经确认的公历排盘日，包括选用口径下必要的跨日处理。 |
| `gender` | `male` 或 `female`，用于传统限运顺逆。 |
| `hours` | 一或两个不同的数字索引，子、丑、寅、卯、辰、巳、午、未、申、酉、戌、亥依次为 0–11。双盘用共同排盘日及性别，比较顺序与输入相同。 |
| `years` | 要查的农历年度标签，从小到大且不重复，最多 150 个。不早于出生农历年，不晚于 2099。大限文件覆盖这些年所在的大限。 |
| `asOfDate` | `YYYY-MM-DD`，用来计算参照农历年，以及标注已结束、进行中或前瞻。 |
| `leapMonth` | 可省略，默认 `split`。引擎也支持 `next-month`、`prev-month`、`origin-month`。V3 传统规则采用 `QS` 亮度和 `stem-overlays-v2` 运限标注。 |

正常使用时先读「命盘」「本命解读」「大限解读」「年度解读」四份 Markdown。需要复核数据时再读每张盘的 V3 JSON，其中 `chart` 为本命，`annual[].frame` 为三层叠宫、四化及运星，`graph` 与 `domains` 保留规则、反证和适用边界。输入两支会另出一份时辰对照 Markdown 和一份 JSON。通用入口采用使用者已经确定的日和时辰，钟表、平太阳时和真太阳时转换见项目中的 `scripts/audit/generate-candidates.ts`，网页使用其现有表单校正入口。若两候选跨排盘日，可分别导出，每盘使用自己的排盘日，交由专业阅读时比较。本交付没有提供跨日双盘自动导出。

`scripts/audit/run-v3.ts` 包含原研究的 17:00 边界、17:30 探针与盲样冻结，属于历史验收入口。日常使用走上述通用命令。

## 能力与限制

| 层级 | 当前能力 |
|---|---|
| 确定性计算 | 历法、安星落位、宫位、四化、运限及守照，可在网页或命令查阅与下载。 |
| 传统条件匹配 | V3 按可定位的古籍分句核实所需星位、限制条件和反证。资料缺失可标为未知。 |
| 专业综合 | 需依据命例、所问领域和上下文判断什么证据值得采用。历史研究稿为人工综合验证。 |
| 公开范围 | 线上商业断语、AI 流式解读、相关后端及商用分享卡流程不随公开源交付。独立的大型公开数据集按上游 Release 获取，排盘不依赖该数据集。 |
| 现实效力 | 传统术数取象与科学预测有效性是不同问题。回归检验检的是计算、出处和读盘操作。 |

## 测试与交付记录

运行完整回归还需 Python 3（可通过 python3 调用，系统提供 IANA 时区数据）。

```bash
npm test
npm run build
npm run typecheck
```

可选浏览器回归脚本为 `scripts/regression/v3-browser-smoke.cjs`。先启动本地实例。在单独目录安装 Playwright 与 Chromium，设置 `NODE_PATH` 指向该目录的 node_modules 后运行。可用 `ZIWEI_CHROMIUM_EXECUTABLE` 指定已有二进制。

```bash
node scripts/regression/v3-browser-smoke.cjs http://127.0.0.1:3000 ./browser-results
```

[发布验收](Ziwei-V3-Release-Validation.md) 记录实际结果。`verification/current` 保存本次日志和合成输入证据。`verification/archive` 保存既有验证记录，其中有过往个案和历史对照，请在转发前按需删除该档案目录。通用运行入口仅读使用者当前给出的参数。

## 恢复原作者十三维本命

以[复验报告](V3_NATAL_BASELINE.md)中的本机启动方式启用，或在通用导出末尾加 `--with-upstream`。原作者本命成品与 V3 运限和文献核验分别读取。
