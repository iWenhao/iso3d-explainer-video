'use strict';
/* TTS 读音机检（防多音字读错、数字/型号乱读）：
 * 1. 句子里含高风险多音字（POLY 表）时必须写 say 字段，且 say 里一个多音字都不能再出现（用同音字锁死）。
 * 2. say 里禁止阿拉伯数字（911→九幺幺、10→十），相邻英文字母必须空格拆开（GT→G T）。
 * 3. 通过后打印「锁音对照清单」；若存在 audio/timeline.json 自动附每句开口秒数 t0，供用户抽听核对。
 * 用法：node lint_tts.js [script.js]
 * 退出码：0 通过，1 有读音风险未锁，2 读文件失败。 */
const fs = require('fs');
const path = require('path');

const file = path.resolve(process.argv[2] || 'script.js');
if (!fs.existsSync(file)) { console.error('找不到文件：' + file); process.exit(2); }
let S;
try {
  const src = fs.readFileSync(file, 'utf8');
  S = new Function('window', src + '\n;return window.SCRIPT;')({});
} catch (e) { console.error('解析 script.js 失败：' + e.message); process.exit(2); }
if (!Array.isArray(S) || !S.length) { console.error('script.js 里没有 window.SCRIPT 数组'); process.exit(2); }

const POLY = {
  '轧': 'yà 义建议直接改写「压/碾」；必须在 say 用「亚」锁 yà',
  '还': 'hái 义在 say 里写「孩」，huán 义在 say 里写「环」',
  '长': 'cháng 在 say 写「肠」，zhǎng 在 say 写「掌」',
  '重': 'chóng 在 say 写「虫」，zhòng 在 say 写「众」',
  '调': 'tiáo 在 say 写「条」，diào 在 say 写「吊」',
  '倒': 'dǎo 在 say 写「导」，dào 在 say 写「到」',
  '弹': 'tán 在 say 写「谈」，dàn 在 say 写「蛋」',
  '差': 'chà 在 say 写「岔」，chā 在 say 写「插」',
  '得': '多音（dé/de/děi），建议直接改写「必须/需要/获得」；say 里也不能再留「得」（dé 可用「德」，de 可用「的」）',
  '地': 'dì 地面/土地义在 say 写「弟」或「第」（尤其词末接标点/停顿时极易被读成轻声 de「的」，如「不易离地；」读成「不易离的」）；de 结构助词义在 say 写「的」',
  '拧': '多音（níng/nǐng），建议直接改写「压/转/扭紧」避开「拧」，say 里也不能再留「拧」',
  '磨': 'mó 摩擦义（磨胎/磨内侧）在 say 写「魔」锁二声（TTS 在「磨内侧轮胎」里易误读四声 mò 像「末」）；mò 义如磨坊/石磨写「末」',
  '空': '空悬/空簧的「空」读 kōng 一声，在 say 里写「崆」（崆悬/崆簧）锁死，防 TTS 误读四声 kòng（用户实测「有空悬的车」的第二个空悬被读成 kòng 空）',
};
/* 「地」只查高风险语境：句末或紧跟标点停顿前的「地」（如「不易离地；」「贴不好地。」，极易被 TTS 弱化成轻声 de「的」）；
   不查「地板/地面/省地方/接地面积/舒服的地方（de 助词）」等无歧义用法，避免误伤好配音。 */
function diRisk(t) { return /地(?=$|[。；，、？！：])/.test(t); }
/* 「磨」只查动词摩擦义高风险搭配（磨内/磨外/磨胎/磨偏/磨边），不查「磨损/磨合/打磨」避免误伤正常配音。 */
function moRisk(t) { return /磨(?=[内外胎偏边])/.test(t); }
/* 「空」只查「空悬/空簧」术语搭配（防「有空悬」读成 kòng），不误伤「空气/空车/空气弹簧」；say 里写成「崆悬/崆簧」即可通过，句中其他「空气」不受影响。 */
function kongRisk(t) { return /空(?=[悬簧])/.test(t); }
const polyChars = Object.keys(POLY).filter(c => c !== '地' && c !== '磨' && c !== '空');
const errs = [];
const locked = [];

S.forEach((l, i) => {
  const zh = l.zh || '', say = l.say || zh;
  const clean = t => t.replace(/弹簧/g, ''); const inZh = polyChars.filter(c => clean(zh).includes(c));
  const inSay = polyChars.filter(c => clean(say).includes(c));
  if (diRisk(zh)) {
    if (!inZh.includes('地')) inZh.push('地');
    if (diRisk(say) && !inSay.includes('地')) inSay.push('地');
  }
  if (moRisk(zh)) {
    if (!inZh.includes('磨')) inZh.push('磨');
    if (moRisk(say) && !inSay.includes('磨')) inSay.push('磨');
  }
  if (kongRisk(zh)) {
    if (!inZh.includes('空')) inZh.push('空');
    if (kongRisk(say) && !inSay.includes('空')) inSay.push('空');
  }
  const hasDigit = /\d/.test(say);
  const gluedLetter = /[A-Z]{2,}/.test(say);
  const hasLetter = /[A-Za-z]/.test(say);
  if (hasDigit) errs.push(`第 ${i + 1} 句 say 含阿拉伯数字，请全部写成汉字读音：「${say}」`);
  if (gluedLetter) errs.push(`第 ${i + 1} 句 say 有连写英文大写缩写，请用空格拆开按字母念（如 GT3 → G T 三；注意自然英文单词如 Frequency/Control 含小写字母，允许直接按英文词读、不要拆字母）：「${say}」`);
  // v2 实测新增：① 年份紧贴「款」→ 末字「二」在「款」前触发变调读成「两」（2022 读成 202 两）；年份后加半角空格可让年份合并为单一数字词。
  if (/[一二三四五六七八九十零]款/.test(say)) errs.push(`第 ${i + 1} 句 say 数字紧贴「款」易把「二」变调成「两」（实测 2022 被读成「202 两」），请在年份后加半角空格如「二零二二 款」：「${say}」`);
  // ② zh 的问号在 say 里被改成逗号 → 句末疑问词（哪）轻声弱化像被吞，且拖垮下一句开头字（它）。字幕疑问句 say 必须保留 ？。
  const qZh = (zh.match(/？/g) || []).length, qSay = (say.match(/？/g) || []).length;
  if (qSay < qZh) errs.push(`第 ${i + 1} 句 say 把字幕里的问号删/改成了逗号（${qZh}→${qSay}），会弱化句末疑问词（如「好在哪」的「哪」被吞）。say 必须保留「？」：「${say}」`);
  // ③ 「拆减振器」会被分词成「拆减 + 振器」，听感在「减/振」之间断开；在「拆」后加逗号让停顿落在「拆」与「减振器」之间。
  if (/拆减振/.test(say)) errs.push(`第 ${i + 1} 句 say 的「拆减振…」会被切成「拆减|振器」，停顿位置错误；请改为「拆，减振…」：「${say}」`);
  if (inZh.length && !l.say) {
    errs.push(`第 ${i + 1} 句含多音字「${inZh.join('、')}」但没写 say 锁音。提示：${inZh.map(c => c + '：' + POLY[c]).join('；')}`);
  } else if (inSay.length) {
    errs.push(`第 ${i + 1} 句 say 中仍残留多音字「${inSay.join('、')}」（TTS 仍可能读错）。提示：${inSay.map(c => c + '：' + POLY[c]).join('；')}`);
  } else if (l.say && l.say !== l.zh) {
    locked.push({ i, zh, say, reason: inZh.length ? `多音字锁音(${inZh.join('')})` : (hasLetter ? '英文读音' : '读音指定') });
  }
});

console.log(`共 ${S.length} 句；显式 say 锁音 ${locked.length} 句，无 say 原样朗读 ${S.length - locked.length} 句。`);
let marks = null;
try {
  const tf = path.resolve(path.dirname(file), 'audio/timeline.json');
  if (fs.existsSync(tf)) marks = JSON.parse(fs.readFileSync(tf, 'utf8')).marks;
} catch (e) { /* 无时间轴则只打印句序 */ }

if (locked.length) {
  console.log('\n读音锁音对照（交付时附给用户抽听）：');
  locked.forEach(x => {
    const t = marks && marks[x.i] ? `t=${marks[x.i].t0.toFixed(2)}s  ` : '';
    console.log(`  第 ${x.i + 1} 句  ${t}[${x.reason}]  字幕「${x.zh}」 → 朗读「${x.say}」`);
  });
}

if (errs.length) {
  console.log(`\n读音风险命中 ${errs.length} 处（必须改到 0 才能跑 make_audio.js）：`);
  errs.forEach(e => console.log('  - ' + e));
  process.exit(1);
}
console.log('\nTTS 读音机检通过（0 命中）。');
process.exit(0);
