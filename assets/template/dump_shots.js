'use strict';
const fs=require('fs'),path=require('path');
const {openPage}=require('./cdp3');
(async()=>{
  const p=await openPage(path.resolve('index.html'));
  fs.writeFileSync('shots.json',JSON.stringify({total:p.info.total,shots:p.info.shotTimes},null,1));
  console.log('镜头',p.info.shotTimes.length);
  await p.close();process.exit(0);
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
