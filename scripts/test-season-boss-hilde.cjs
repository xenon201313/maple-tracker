// 챌린저스 시즌 5의 시즌 보스 힐데: 보상 금액, 입장 기간, 챌린저스 전용, 주간 12종 선택과 별도 집계를 검사합니다.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright'),{fixtureDismissPatchNotes}=require('./helpers/patch-notes.cjs');
const root=path.resolve(__dirname,'..'),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.woff2':'font/woff2','.webp':'image/webp','.png':'image/png'};
const server=http.createServer((req,res)=>{let name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(name.endsWith('/'))name+='index.html';const file=path.resolve(root,'.'+name);if(!file.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(file,(e,b)=>e?res.writeHead(404).end():res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'}).end(b));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{
 const origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||'chrome'});
 const context=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'Asia/Seoul'});await fixtureDismissPatchNotes(context);
 await context.route('**/*',r=>r.request().url().startsWith(origin)||r.request().url().startsWith('data:')?r.continue():r.abort());
 const page=await context.newPage(),errors=[],dialogs=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{dialogs.push(d.message());return d.accept();});
 await page.clock.setFixedTime('2026-12-17T05:00:00Z');await page.goto(origin+'/?page=boss');

 const rules=await page.evaluate(()=>{
  clearInterval(nexonAutoRefresh.timer);clearTimeout(nexonAutoRefresh.timeout);
  const challenger=normalizeChar({name:'힐데 검증',server:'challenger'}),main=normalizeChar({name:'본서버 검증',server:'main'});
  const ids=['nhilde','hhilde','xhilde'],group=BOSS_GROUPS.w.find(g=>g.name==='힐데');
  return {
   week:currentWeekKey(),
   bosses:ids.map(id=>[BOSS_MAP[id][1],bossCrystalPrice(BOSS_MAP[id],currentWeekKey(),challenger),bossPartyMax(BOSS_MAP[id]),isLimitFreeBoss(BOSS_MAP[id]),isChallengerOnlyBoss(BOSS_MAP[id])]),
   groupIds:group.bosses.map(b=>b[0]),image:IMG[group.imgKey],
   main:bossLockReason(main,BOSS_MAP.nhilde,currentWeekKey()),none:bossLockReason(null,BOSS_MAP.xhilde,currentWeekKey()),
   locks:Object.fromEntries(['2026-12-10','2026-12-17','2027-03-11','2027-03-18'].map(week=>[week,bossLockReason(challenger,BOSS_MAP.hhilde,week)])),
   exact:Object.fromEntries(['2026-12-16','2026-12-17','2027-03-17','2027-03-18'].map(day=>[day,bossLockReason(challenger,BOSS_MAP.hhilde,day,true)])),
   meirin:bossLockReason(challenger,BOSS_MAP.nmeirin,currentWeekKey())
  };
 });
 assert.equal(rules.week,'2026-12-17');
 assert.deepEqual(rules.bosses,[['힐데 (노멀)',200000000,1,true,true],['힐데 (하드)',450000000,1,true,true],['힐데 (익스트림)',750000000,1,true,true]],'황금 메소 주머니 20·45·75개 × 1,000만 메소, 1인 전용');
 assert.deepEqual(rules.groupIds,['nhilde','hhilde','xhilde']);
 assert.equal(rules.image,'assets/boss/normalized/hilde.webp');
 const art=fs.readFileSync(path.join(root,rules.image));assert.equal(art.subarray(0,4).toString('latin1'),'RIFF');assert.equal(art.subarray(8,12).toString('latin1'),'WEBP');
 assert.equal(rules.main,'챌린저스 전용');assert.equal(rules.none,'챌린저스 전용','공개 가격표에는 나오지 않음');
 assert.match(rules.locks['2026-12-10'],/12월 17일부터/);assert.equal(rules.locks['2026-12-17'],'');assert.equal(rules.locks['2027-03-11'],'');assert.match(rules.locks['2027-03-18'],/힐데 종료/);
 assert.match(rules.exact['2026-12-16'],/12월 17일부터/);assert.equal(rules.exact['2026-12-17'],'');assert.equal(rules.exact['2027-03-17'],'');assert.match(rules.exact['2027-03-18'],/힐데 종료/);
 assert.match(rules.meirin,/메이린 종료/,'지난 시즌 메이린은 그대로 종료');
 console.log('PASS 힐데 보상 2억·4억 5,000만·7억 5,000만, 챌린저스 전용, 12/17 ~ 2027/3/17 경계');

 const picked=await page.evaluate(()=>{
  const c=normalizeChar({name:'힐데 검증',server:'challenger',worldName:'챌린저스5'}),week=currentWeekKey(),date=todayStr();db.chars=[c];
  const ordinary=BOSS_GROUPS.w.map(g=>g.bosses.find(b=>canUseBoss(c,b,week)&&!isSelectionFreeBoss(b))).filter(Boolean);
  window.hildeFixture={ordinary:ordinary.map(b=>b[0])};
  const first=ordinary.slice(0,12).map(b=>applySchedulerBossCompletion(c,b,'weekly',date).added);
  const before=weeklyProgressForChar(c,week).expected;
  const hilde=applySchedulerBossCompletion(c,BOSS_MAP.hhilde,'weekly',date),other=applySchedulerBossCompletion(c,BOSS_MAP.xhilde,'weekly',date),blocked=applySchedulerBossCompletion(c,ordinary[12],'weekly',date);
  const sum=charSum(c,week),totals=bossTotals(week);openChars.add(c.name);save();renderAll();
  return {first:first.every(Boolean),expectedBefore:String(before),hilde:hilde.added,otherConflict:other.conflict,blocked:blocked.added,conflict:blocked.conflict,selection:weeklyBossSelectionCount(c,week),season:weeklySeasonBossCount(c,week),
   wc:sum.wc,crystals:sum.crystals,special:sum.specialMeso,reward:totals.specialRewardWeek,weeklyCrystals:totals.weeklyCrystals,worlds:totals.worldCrystals.map(w=>w.count??w.crystals??w),count:weeklyBossCountHtml(c,sum.wc,week),details:weeklyIncomeDetails({crystalWeek:sum.crystalMeso,specialRewardWeek:sum.specialMeso,dropMeso:0})};
 });
 assert.equal(picked.first,true);assert.equal(picked.expectedBefore,'200000000','주간 12종을 다 골라도 남은 예상 수입에 힐데(기본 선택 노멀)가 남음');
 assert.equal(picked.hilde,true,'주간 12종을 채운 뒤에도 힐데 기록');assert.match(picked.otherConflict,/현재 힐데 \(하드\) 선택/);
 assert.equal(picked.blocked,false);assert.match(picked.conflict,/12/);
 assert.equal(picked.selection,12);assert.equal(picked.season,1);assert.equal(picked.wc,13);assert.equal(picked.crystals,12,'힐데는 결정석이 아님');
 assert.equal(picked.special,450000000);assert.equal(picked.reward,450000000);assert.equal(picked.weeklyCrystals,12);
 assert.match(picked.count,/\(12 \/ 12개 선택 \+ 힐데\)/);assert.match(picked.details,/황금 메소 주머니 4억 5,?000만/);
 console.log('PASS 주간 12종과 별도로 힐데 기록, 결정석 수에는 넣지 않고 황금 메소 주머니로 집계');

 const hildeBox=page.locator('#charlist .boss-check[data-id="hhilde"]');
 assert.equal(await hildeBox.isChecked(),true);assert.equal(await hildeBox.isDisabled(),false);
 await hildeBox.uncheck();assert.equal(await page.evaluate(()=>charSum(db.chars[0]).wc),12);
 const again=page.locator('#charlist .boss-check[data-id="hhilde"]');assert.equal(await again.isDisabled(),false,'12종을 채운 상태에서도 힐데 체크 가능');
 await again.check();assert.equal(await page.evaluate(()=>charSum(db.chars[0]).specialMeso),450000000);
 const thirteenth=page.locator('#charlist .boss-check[data-id="'+(await page.evaluate(()=>hildeFixture.ordinary[12]))+'"]');assert.equal(await thirteenth.isDisabled(),true,'일반 주간 보스 13번째는 계속 막음');
 assert.deepEqual(dialogs,[]);
 console.log('PASS 화면에서 12종 선택 뒤 힐데 체크·해제');

 const copied=await page.evaluate(()=>{
  const c=normalizeChar({name:'지난주 복사',server:'challenger'}),week=currentWeekKey(),previous=addDays(week,-7);db.chars=[c];
  const ordinary=BOSS_GROUPS.w.map(g=>g.bosses.find(b=>canUseBoss(c,b,week)&&!isSelectionFreeBoss(b))).filter(Boolean).slice(0,12);
  c.bossWeeks={[previous]:Object.fromEntries(ordinary.map(b=>[b[0],1]).concat([['xhilde',1]]))};
  const count=copyPreviousWeeklyBosses(c),store=bossStore(c,week);
  return {count,hilde:store.xhilde,selection:weeklyBossSelectionCount(c,week),income:charSum(c,week).specialMeso};
 });
 assert.deepEqual(copied,{count:13,hilde:1,selection:12,income:750000000});
 console.log('PASS 지난주 복사: 주간 12종 + 힐데');

 for(const width of [390,1440]){await page.setViewportSize({width,height:1000});await page.evaluate(()=>{save();renderAll();return document.fonts.ready;});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'가로 넘침 '+width);}
 assert.deepEqual(errors,[]);await context.close();
 console.log('시즌 보스 힐데 검증 완료');
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
