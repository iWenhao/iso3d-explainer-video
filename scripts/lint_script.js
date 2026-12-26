'use strict';
/* ============================================================
 * 口播稿「去 AI 味」机检
 *   node lint_script.js [script.js]        默认检查当前目录的 script.js
 * 命中禁用句 / 禁用词 / 机械排比 → 打印位置并以退出码 1 结束（必须改掉才能发稿）。
 * 只报机械可查的部分；「像不像人话」还得自己读出声（见 hook-and-retention.md §5）。
 * ============================================================ */
const fs = require('fs'), path = require('path');

const file = path.resolve(process.argv[2] || 'script.js');
if (!fs.existsSync(file)) { console.error('找不到口播稿：' + file); process.exit(2); }
const win = {};
new Function('window', fs.readFileSync(file, 'utf8'))(win);
const S = Array.isArray(win.SCRIPT) ? win.SCRIPT : [];
if (!S.length) { console.error('口播稿里没有 window.SCRIPT 数组：' + file); process.exit(2); }

/* 禁用句 / 禁用词：命中即必须改 */
const BANNED = [
  ['空引导 / 求互动', /评论区见|评论区聊|评论区聊聊|评论区报个数|评论区|你怎么看|你觉得呢|你站哪边|欢迎留言|留言告诉我|点个赞|点个关注|关注我|一键三连|转发收藏/],
  ['主持开场腔 / 收益承诺式预告', /今天就聊|今天我们来聊|今天聊聊|这期视频带你(?:走进|揭开|探索|认识一下)|今天一次说清|大家好|欢迎来到|今天把[^，。]{0,24}全说透|全说透|一次全讲透|买车不踩坑|再也不被[^，。]{0,10}坑|看完[^，。]{0,8}不踩坑/],
  ['空洞评价词', /很稳|非常稳|更稳|相当稳|特别稳|稳得很|更省心|更安全|更高效|更实在|更靠谱|更优秀|表现优秀|相当不错|非常不错|可圈可点|令人印象深刻|值得注意/],
  ['总结 / 套话', /总而言之|总的来说|总体来说|综上|可以说|某种意义上|从某种意义上|说到底|真正的|不得不说|让我们|不仅[^，。]{0,8}而且/],
  ['互联网黑话', /赋能|抓手|闭环|护城河|痛点|赛道|风口|生态位|打法|组合拳/],
  ['「更…更…更…」三连', /更[^，。、]{1,5}更[^，。、]{1,5}更/],
  ['机械排比开头', /^(第一关|第二关|第三关|首先|其次|最后，|更该问|再问|还要)/],
  ['留人预告套话（禁用「看到最后」类偷懒钩子）', /看到最后|看到结尾|看到末尾|留到最后|坚持到最后|看完这条|看完这条视频|一定要看完|看完你就|别划走|先别划走|别急着划走|划走就亏|最后教你|最后告诉你|最后给你[一这那]|最后分享/],
  ['稻草人狠话 / 树靶子骂人收尾（如「只吹连杆根数的人根本不敢跟你聊几何」）', /只吹[^，。！？]{1,12}的人|只信[^，。！？]{1,10}的人|根本不敢跟[^，。]{0,8}聊|不敢跟你聊|不敢跟你谈/],
  ['ELI5 装嫩哄小孩腔（清楚≠把观众当幼儿园小孩）', /小朋友们|小朋友你们|宝宝们|各位宝宝|各位宝贝|宝贝儿们|连小孩都懂|连三岁小孩|这个问题问得(?:真好|很好|棒)|你学会了吗/],
];

/* 结构性警告：不一定错，但要人工确认 */
const hits = [], warns = [];
const heads = S.map(s => String(s.zh || '').trim());

S.forEach((s, i) => {
  const zh = heads[i];
  for (const [name, re] of BANNED) {
    const m = zh.match(re);
    if (m) hits.push({ i: i + 1, scene: s.scene || '', name, word: m[0], zh });
  }
});

/* 开篇 5 秒准话机检（2026-12-25 悬架连杆期复盘：第 2 句枚举 6.24s，准话拖到 8.95s 才开口，5s 完播仅约 30%） */
const waived = [];
const plain = z => String(z || '').replace(/[，。？！、；：“”""《》（）\s·—…-]/g, '');
const isQ = z => /[？?]/.test(String(z || ''));
if (S[0] && isQ(heads[0])) {
  const s0 = S[0] || {};
  const issues = [];
  if (!S[1]) {
    issues.push('第 1 句是问句，但没有第 2 句给准话');
  } else {
    const l1 = plain(heads[1]).length;
    const dun = (heads[1].match(/、/g) || []).length;
    if (l1 > 20 || isQ(heads[1]) || dun >= 2) {
      issues.push(`第 2 句未直接短答（去标点 ${l1} 字、顿号 ${dun} 个、带问号=${isQ(heads[1])}）；要求 ≤20 字、不带问号、顿号 ≤1，开门见「不一定 / 管高低还是管软硬」，枚举名单挪到第 3 句后`);
    }
  }
  const tlPath = process.argv[3] ? path.resolve(process.argv[3]) : path.join(path.dirname(file), 'audio', 'timeline.json');
  if (fs.existsSync(tlPath)) {
    try {
      const tl = JSON.parse(fs.readFileSync(tlPath, 'utf8'));
      const marks = tl.marks || tl.lines || [];
      if (marks[1]) {
        if (marks[1].t0 > 4.2) {
          issues.push(`实测第 2 句 ${marks[1].t0.toFixed(2)}s 才开口（红线 ≤4.20s），准话落在 5s 之外`);
        }
        const d1 = marks[1].t1 - marks[1].t0;
        if (d1 > 3.6) {
          issues.push(`第 2 句配音实测 ${d1.toFixed(2)}s（>3.60s），短答句被拖长`);
        }
      }
      marks.slice(0, 6).forEach((m, i) => {
        if (i >= 2 && m.t0 < 12 && (m.t1 - m.t0) > 4.2) {
          warns.push(`开篇第 ${i + 1} 句配音 ${(m.t1 - m.t0).toFixed(2)}s（t0=${m.t0.toFixed(2)}s）超 4.2s，单句撑长镜头，建议拆句或一句内拆多镜`);
        }
      });
    } catch (e) {
      warns.push('读取时间轴失败，未做开头秒数复核：' + e.message);
    }
  }
  if (issues.length) {
    if (s0.hookWaive) {
      waived.push({ reason: String(s0.hookWaive), items: issues });
    } else {
      issues.forEach(msg => hits.push({ i: 1, scene: s0.scene || '开篇', name: '开篇 5 秒准话过晚', word: msg, zh: heads[1] || heads[0] }));
    }
  }
}

/* 「不是…而是」全片 ≤1 次 */
const nb = heads.filter(z => /不是[^，。]{0,12}而是/.test(z)).length;
if (nb > 1) warns.push(`「不是…而是…」出现 ${nb} 次，全片最多 1 次`);

/* 「第一/第二/第三」成组最多 1 组 */
const ord = heads.filter(z => /^第[一二三]/.test(z)).length;
if (ord > 3) warns.push(`以「第X…」开头的句子有 ${ord} 句，超过一组就成机械编号了`);

/* 句长太整齐：80% 以上都落在 10–16 字 */
const len = heads.map(z => z.replace(/[，。？！、；：“”""《》（）\s]/g, '').length);
const mid = len.filter(n => n >= 10 && n <= 16).length;
if (len.length >= 12 && mid / len.length >= 0.8) {
  warns.push(`句长太整齐：${mid}/${len.length} 句都在 10–16 字，短句和长句要混着来`);
}

/* 每句一个信息点：一句话里塞两个以上分句就算偏长 */
const long = len.filter(n => n > 20).length;
if (long > 0) warns.push(`有 ${long} 句超过 20 字，拆成两句更好念`);

/* ELI5 科普讲法检查（非阻断提醒，需人工确认已先用大白话铺垫） */
const TERMS = [
  '阻尼', '刚度', '簧下质量', '簧载质量', '偏频', '固有频率', '共振', '模态', '传递函数', '冲量', '动量',
  '力矩', '扭矩', '预紧力', '主销后倾', '主销内倾', '外倾角', '前束', '侧倾中心', '侧倾刚度', '纵向力', '侧向力', '附着力', '滑移率', '制动力分配',
  '闭式', '开式', '双腔', '单腔', '三腔', '单阀', '双阀', '电磁阀', '比例阀', '占空比', '执行器', '换向阀', '溢流阀', '节流阀', '蓄能器',
  '半主动', '全主动', '被动悬架', '空气弹簧', '膜式', '囊式', '帘布层', '气缸压力',
  '热失控', '电解液', '隔膜', '锂离子', '正负极', '内阻', '极化', '倍率', '能量密度', '功率密度', '热泵', '冷凝器', '膨胀阀', '冷媒',
  '逆变器', '整流', '永磁同步', '异步电机', '励磁', '磁通', '涡流', '集肤效应', '减速比', '扭矩密度', '扁线', '油冷'
];
const jargonWarns = [], loopWarns = [], abbrWarns = [];
S.forEach((s, i) => {
  const zh = heads[i];
  const found = [...new Set(TERMS.filter(t => zh.includes(t)))];
  if (found.length >= 4) {
    jargonWarns.push(`第 ${i + 1} 句塞了 ${found.length} 个专业术语（${found.slice(0, 6).join('、')}${found.length > 6 ? '…' : ''}）：ELI5 建议拆句，先用现象/类比讲清，一次最多教一个新名词`);
  }
  /* 循环定义：「X …就是/是指… X」同一术语（≥2 字）在 18 字内两侧重复出现，如「阻尼就是减振器阻尼力」 */
  const mLoop = zh.match(/([\u4e00-\u9fa5]{2,5})(?:系统|装置|模式|方式|技术|减振器|悬架)?就是[^，。？！]{0,12}\1/);
  if (mLoop) loopWarns.push(`第 ${i + 1} 句疑似循环解释（${mLoop[1]}…就是…${mLoop[1]}）：「${zh}」——ELI5 要求用生活现象解释，不能拿术语解释术语`);
  const abbrs = [...new Set((zh.match(/\b[A-Z]{2,6}\b/g) || []).filter(a => !['CLTC', 'WLTC', 'NEDC', 'EPA', 'OTA', 'SUV', 'MPV', 'AEB', 'ABS', 'ESP', 'TCS'].includes(a)))];
  if (abbrs.length >= 2) {
    abbrWarns.push(`第 ${i + 1} 句同屏出现 ${abbrs.length} 个英文代号（${abbrs.join('、')}）：确认首现时口播已用大白话说清各自管什么`);
  }
});
if (jargonWarns.length || loopWarns.length || abbrWarns.length) {
  warns.push('ELI5 科普讲法人工确认项（先现象/类比后术语、禁循环定义）：');
  jargonWarns.slice(0, 12).forEach(w => warns.push('  [术语扎堆] ' + w));
  if (jargonWarns.length > 12) warns.push(`  [术语扎堆] 另有 ${jargonWarns.length - 12} 句未展开`);
  loopWarns.forEach(w => warns.push('  [循环定义] ' + w));
  abbrWarns.slice(0, 8).forEach(w => warns.push('  [英文缩写] ' + w));
}

console.log(`检查 ${file}`);
console.log(`共 ${S.length} 句`);
if (hits.length) {
  console.log(`\n禁用句 / 禁用词命中 ${hits.length} 处（必须改掉）：`);
  for (const h of hits) console.log(`  第 ${h.i} 句 [${h.name}] 「${h.word}」  ${h.zh}`);
} else {
  console.log('\n禁用句 / 禁用词：0 命中');
}
if (waived.length) {
  console.log('\n已显式豁免的开篇准话机检（须在阶段一/二向用户说明秒数代价并获确认）：');
  for (const w of waived) console.log(`  · 豁免理由「${w.reason}」：` + w.items.join('；'));
}
if (warns.length) {
  console.log('\n需要人工确认：');
  for (const w of warns) console.log('  · ' + w);
}
console.log('\n最后一步：关掉字幕读一遍，像不像跟朋友在店里聊天？不像就重写。');
process.exit(hits.length ? 1 : 0);
