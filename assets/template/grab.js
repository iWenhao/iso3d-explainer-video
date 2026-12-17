'use strict';
/* 抓指定时刻的帧：node grab.js --t 3,5.5,12 --out _chk */
const fs=require('fs'),path=require('path');
const {openPage,parseArgs}=require('./cdp3');
const a=parseArgs(process.argv.slice(2));
const ts=(a.t||'1').split(',').map(Number);
const outDir=a.out||'_chk';
/* --gl 2：3D 层 2× 超采样 */
const PAGE=path.resolve('index.html')+(a.gl?'?gl='+a.gl:'');
(async()=>{
  fs.mkdirSync(outDir,{recursive:true});
  const p=await openPage(PAGE);
  console.log('ready',JSON.stringify({total:p.info.total,shots:p.info.shots}));
  for(const t of ts){
    const s=await p.evalJS('window.__grab('+t+',0.92)',true);
    const f=path.join(outDir,'f_'+String(t).replace('.','_')+'.jpg');
    fs.writeFileSync(f,Buffer.from(s.split(',')[1],'base64'));
    console.log('ok',f);
  }
  await p.close();process.exit(0);
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
