# V2 规则与计算来源

| 来源 | 定位 | 用途及限制 |
|---|---|---|
| 《紫微斗数全书》维基文库转录 [卷二](https://zh.wikisource.org/wiki/紫微斗數全書/卷二) | 三妻妾、五财帛、六疾厄、九官禄、十田宅、十一福德，按具体星段定位 | 本命条目。文本与书的位置已比对，排除项采用保守的可计算子集。不能从古代官职、家庭称谓直接推断现代事件。 |
| 《紫微斗数全书》维基文库转录 [卷三](https://zh.wikisource.org/wiki/紫微斗數全書/卷三) | 论诸星同垣、论大限十年、论二限太岁、论流年太岁、论羊陀迭并、论七杀重逢 | 文昌与太阳同官禄等本命条目，以及有明确时间条件的岁限期内条目。涉及小限和不可形式化修饰语时只实现有依据的子条件，不做完整吉凶断言。 |
| 维基文库《全集》与其他刊本 | 独立版本 | 本次未启用《全集》任何规则。现有上游文摘存在混用，没完成逐条异文校勘前不会用《全集》条目补充《全书》。 |
| iztro 2.6.1 锁定源码 | astro/palace、FunctionalAstrolabe、star/horoscopeStar、star/location | 安星依赖及动态交叉核对。宫干起大限四化、岁干起流年四化是工程明确选配；古籍文句不为全部软件默认项背书。 |
| [香港天文台历表](https://www.hko.gov.hk/en/gts/time/conversion.htm)、lunar-javascript 1.7.7 | 正月、节气、历算边界 | 农历年和立春年分开。分别记录本命农历年干与节气柱的计算方式。 |
| [NOAA](https://gml.noaa.gov/grad/solcalc/solareqns.PDF)、[USNO](https://aa.usno.navy.mil/faq/sun_approx)、[IANA 历史时区](https://www.iana.org/time-zones)、[佛山代表点](https://www.geonames.org/1811103) | 均时差、太阳坐标、历史偏移和市区坐标 | 独立太阳时交叉检查。使用地区代表点而非具体出生地点。 |

精确原句、转录版本、定位、来源 URL、逐条必要／排除／反证条件以及局限性由双盘入口导出到 RULE_CATALOG.json。工程关系用 DOCUMENTED_METHOD 与 EDITORIAL_LINK 标记，没有借用古籍原句。
