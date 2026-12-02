# 运行说明

推荐 Node 22.15+。使用包锁安装，于公开仓库目录执行：

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm test
NEXT_TELEMETRY_DISABLED=1 npm run build -- --webpack
node --import tsx scripts/audit/generate-candidates.ts scripts/audit/example-candidate-input.json /tmp/ziwei-demo
python3 scripts/audit/solar-reference.py 2000-01-20T17:30 Asia/Shanghai 113 --tt-minus-utc 64.184
```

输入文件示例为替代案例。输出显式使用用户给定时基参数和历法选项。用生成的 FREEZE.json 检查文件 SHA-256。迁移其他已知时辰可调用 `node --import tsx scripts/audit/read-chart.ts INPUT.json json`，输入包含 birth、config、timingProfile、years，详见 CLI 源码。

v4 扫描：先下载和解包 v4.0-13d 全年压缩资产，然后 `python3 scripts/audit/check-v4.py /path/to/shards`，需要 Python 3.11+ 和 zstd。v3 扫描：先校验发行页的三个分卷，然后顺序拼合为 combined.zip，运行 `python3 scripts/audit/check-v3.py /path/to/combined.zip`。

v3 单独应用：在 v3.0-samples 发布包的 ziwei-samples-toolkit 根目录执行 `git apply /path/to/audit-evidence/v3-toolkit.patch`。安装锁定依赖后，执行 `node --import tsx scripts/audit-release-regression.ts`。生成数据必须选择新目录。例如 `node --import tsx scripts/generate-samples.ts --mode=full --year-start=1983 --year-end=1983 --limit=1416 --out=/tmp/v3-audit-repro`。

## V2 双盘

```sh
export ZIWEI_BLIND_SEED="$(cat /private/path/BLIND_SEED_PRIVATE.txt)"
node --import tsx scripts/audit/run-phase2.ts /private/path/INPUT_PRIVATE.json /tmp/ziwei-v2-results
python scripts/audit/solar-reference.py YYYY-MM-DDT17:00 Asia/Shanghai LONGITUDE --tt-minus-utc 64.184
```

最后一个命令中日期、角度与 TT−UTC 均为输入参数，示例偏移只适用于相应日期。新增入口拒绝覆盖输出目录。包含个人输入、真实分支与盲样对照的文件只在私包内。公开源码中只有替代案例。使用相同版本、输入、盲种子即可复现所有哈希，实测跨进程主机时区也是逐字节相同。分享给第三方时只给无对照信息的盲样，不附原盘、个人输入、私种子和对应表。

## V3 双盘

在仓库根目录执行。需要 Node 22.15+、Python 3 及系统 IANA 时区数据库。完整私有交付包的输入与种子放在 private-repro。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm test
NEXT_TELEMETRY_DISABLED=1 npm run build -- --webpack
ZIWEI_BLIND_SEED="$(cat /path/private-repro/BLIND_SEED_PRIVATE.txt)" \
  node --import tsx scripts/audit/run-v3.ts /path/private-repro/INPUT_PRIVATE.json /tmp/ziwei-v3-new
```

复核 FREEZE.json 所列的 SHA-256。另存 LOCKED_PREDICTIONS.json 的散列，评分时传入独立保存的值。病例身份表和种子归保管人。

```sh
node --import tsx scripts/audit/score-v3-blind.ts LOCKED_PREDICTIONS.json RECORDED_SHA256 OBSERVATIONS.json
```

观察文件字段为 revealedAt、custodian、observations。每条 observation 指定窗口索引 window 与 PRESENT、ABSENT 或 UNKNOWN。先明确每种事件的编码规则、最大时窗、时间分块和对照假设并冻结；既往已披露事历的分析选 RETROSPECTIVE。V3 的冻结文件没有正式事件定义与断言，评分因此返回 NO_ELIGIBLE_NON_ABSTAINING_PREDICTIONS。
