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
  ['主持开场腔', /今天就聊|今天我们来聊|今天聊聊|这期视频带你|今天一次说清|大家好|欢迎来到/],
  ['空洞评价词', /很稳|非常稳|更稳|相当稳|特别稳|稳得很|更省心|更安全|更高效|更实在|更靠谱|更优秀|表现优秀|相当不错|非常不错|可圈可点|令人印象深刻|值得注意/],
  ['总结 / 套话', /总而言之|总的来说|总体来说|综上|可以说|某种意义上|从某种意义上|说到底|真正的|不得不说|让我们|不仅[^，。]{0,8}而且/],
  ['互联网黑话', /赋能|抓手|闭环|护城河|痛点|赛道|风口|生态位|打法|组合拳/],
  ['「更…更…更…」三连', /更[^，。、]{1,5}更[^，。、]{1,5}更/],
  ['机械排比开头', /^(第一关|第二关|第三关|首先|其次|最后，|更该问|再问|还要)/],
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

console.log(`检查 ${file}`);
console.log(`共 ${S.length} 句`);
if (hits.length) {
  console.log(`\n禁用句 / 禁用词命中 ${hits.length} 处（必须改掉）：`);
  for (const h of hits) console.log(`  第 ${h.i} 句 [${h.name}] 「${h.word}」  ${h.zh}`);
} else {
  console.log('\n禁用句 / 禁用词：0 命中');
}
if (warns.length) {
  console.log('\n需要人工确认：');
  for (const w of warns) console.log('  · ' + w);
}
console.log('\n最后一步：关掉字幕读一遍，像不像跟朋友在店里聊天？不像就重写。');
process.exit(hits.length ? 1 : 0);
