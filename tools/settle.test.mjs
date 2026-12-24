// node tools/settle.test.mjs — 실제 매출판·통장에 접근하지 않는 교차 검증
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const hub = fs.readFileSync('apps-script/허브.gs','utf8');
const html = fs.readFileSync('docs/ops_admin/index.html','utf8');
const ctx = vm.createContext({ Date, S:{}, today:()=> '2026-12-25' });
vm.runInContext(hub,ctx);
ctx.hubRolesV2_=()=>{};
ctx.hubOut_=x=>x;
for(const role of ['직원','관리자']){
  ctx.hubVerify_=()=>({role});
  for(const action of ['bank_list','bank_put','bank_set','settle_paid']){
    const result=ctx.doPost({postData:{contents:JSON.stringify({action})}});
    assert.match(result.error,/총괄만/);
  }
}
vm.runInContext(html.match(/function ymdAdd.*$/m)[0]+'\n'+html.slice(html.indexOf('var ST = {ym:'),html.indexOf('function stLoad()')),ctx);
const day='2026-12-10', corp='셀렉트인', me={name:'테스트'};
ctx.ST.ym='2026-12';
ctx.SALES={cols:['date','corp','platform','settle','payDay'],rows:[]};
const span=[{date:'2026-12-01',ent:corp,memo:'기타',in:1},{date:'2026-12-24',ent:corp,memo:'기타',in:1}];   // 통장 내역이 이달 내내 올라와 있음
const sale=(amount,date=day)=>[day,corp,'크림',amount,date];
for(const [date,amt,diff,status] of [
  ['2026-12-08',100000,0,'미입금'], ['2026-12-09',100000,1000,'통장일치'],
  ['2026-12-14',2000000,-2000,'통장일치'], ['2026-12-15',100000,0,'미입금'],
  [day,100000,1001,'금액 다름'], [day,100000,-3000,'금액 다름'], [day,100000,3001,'미입금']
]){
  ctx.SALES.rows=[sale(amt)];
  ctx.ST.bank=[...span,{date,ent:corp,memo:'크림',in:amt+diff}];
  assert.equal(ctx.stCalc().gs[0].st,status);
}
ctx.SALES.rows=[sale(102000),sale(100000,'2026-12-11')];
ctx.ST.bank=[{date:day,ent:corp,memo:'크림',in:100000}];
assert.equal(ctx.stCalc().gs[1].st,'통장일치');
// 통장 내역이 없으면 「미입금」이 아니라 「확인 전」
ctx.SALES.rows=[sale(100000)]; ctx.ST.bank=[];
assert.equal(ctx.stCalc().gs[0].st,'확인 전');
// 실제 정산(정산일정)이 있으면 그 판매기간의 추정은 빠지고 실제 금액으로 한 번만 셈
const ab=(d,a,pd)=>[d,corp,'에이블리',a,pd];
ctx.S.config={settle_cyc:{value:JSON.stringify([['에이블리','매일']])}};   // 매출판 입금예정일 그대로 쓰는 채널 기준
ctx.SALES.rows=[ab('2026-11-20',500000,'2026-12-02'),ab('2026-11-25',400000,'2026-12-07'),ab('2026-12-20',300000,'2026-12-30')];
const real=(st,amt=850000)=>[{corp,pf:'에이블리',day,amt,from:'2026-11-16',to:'2026-11-30',st,note:'',at:''}];
const view=()=>JSON.parse(JSON.stringify(ctx.stCalc().gs.map(g=>[g.payDay,g.settle,g.st,!!g.real])));
ctx.SALES.real=real('지급완료');
assert.deepEqual(view(),[[day,850000,'확인완료',true],['2026-12-30',300000,'예정',false]]);
ctx.SALES.real=real('예정');
assert.equal(view()[0][2],'확인 전');
ctx.ST.bank=span; assert.equal(view()[0][2],'미입금');
ctx.ST.bank=[...span,{date:day,ent:corp,memo:'에이블리',in:850000}]; assert.equal(view()[0][2],'통장일치');
ctx.SALES.real=real('지급완료');   // 이미 지급완료여도 통장 거래는 짝지어 「안 맞는 입금」에 다시 뜨지 않음
assert.equal(ctx.stCalc().unk.length,0);
ctx.ST.cal='pay'; assert.equal(ctx.stCalData(ctx.stCalc()).L.reduce((n,g)=>n+g.amt,0),1150000);
ctx.SALES.rows=[ab('2026-12-03',300000,'2026-12-15')]; ctx.ST.bank=span;   // 다음 정산 차례 매출은 추정일이 지나도 미입금 아님
assert.equal(view()[1][2],'예정');
delete ctx.SALES.real; ctx.S.config={};
// 섞여 들어오는 채널은 이달 입금 합계로 오래된 정산부터 채우고, 모자라면 그 뒤는 미입금
const ck=(a,pd)=>[pd,corp,'크로켓',a,pd];
ctx.SALES.rows=[ck(100000,'2026-12-05'),ck(200000,'2026-12-08'),ck(300000,'2026-12-11'),ck(1000,'2026-12-14')];
ctx.ST.bank=[...span,{date:'2026-12-11',ent:corp,memo:'크로켓정산',in:310000}];
assert.deepEqual(view().map(x=>x[2]),['합계일치','합계일치','미입금','미입금']);
assert.equal(ctx.stCalc().unk.length,0);
// 두 스토어는 한 묶음, 10% 안쪽 부족은 차액 · 예전 키워드 저장본이 있어도 새 기본 키워드가 적용됨
ctx.S.config={settle_kw:{value:JSON.stringify([['스마트스토어|네이버|스토어팜','네이버']])}};
ctx.SALES.rows=[['2026-12-01',corp,'셀렉트인하우스 공구',600000,'2026-12-10'],['2026-12-01',corp,'모아하우스 공구',400000,'2026-12-10']];
ctx.ST.bank=[...span,{date:day,ent:corp,memo:'스마트스토어정산 네이버파이낸셜',in:500000},{date:'2026-12-11',ent:corp,memo:'스마트스토어정산 네이버파이낸셜',in:420000}];
{ const r=ctx.stCalc(); assert.deepEqual([...r.gs.map(g=>g.st)],['합계일치','합계일치']); assert.equal(r.pools.length,1); assert.equal(r.pools[0].diff,-80000); assert.equal(r.pools[0].st,'차액'); assert.equal(r.unk.length,0); }
ctx.S.config={};
// 정산 주기·영업일: 월2회 / 월1회 / 주말·공휴일 → 다음 영업일
assert.equal(ctx.stEff('에이블리','2026-12-15','x'),'2026-12-28');
assert.equal(ctx.stEff('에이블리','2026-11-16','x'),'2026-12-10');
assert.equal(ctx.stEff('퀸잇','2026-12-31','x'),'2027-01-15');
assert.equal(ctx.stEff('T deal','2026-12-01','2026-12-12'),'2026-12-14');
assert.equal(ctx.stEff('T deal','2026-12-01',''),'');
assert.equal(ctx.stCycParse('월1회 40일'),null);
// 월2회 채널은 여러 날 예정을 한 입금과 비교하고, 확인 때는 원래 입금예정일별로 보내되 통장 거래는 한 번만
ctx.SALES.rows=[ab('2026-11-20',500000,'2026-12-02'),ab('2026-11-25',400000,'2026-12-07')];
ctx.ST.bank=[...span,{id:'z',date:day,ent:corp,memo:'에이블리',in:900000}];
{ const g=ctx.stCalc().gs; assert.equal(g.length,1); assert.equal(g[0].st,'통장일치'); assert.ok(g[0].can); assert.deepEqual(Object.keys(g[0].days),['2026-12-02','2026-12-07']); }
// 매출판 묶음 하나가 두 정산 차례에 걸치면 입금확인 버튼을 막음
ctx.SALES.rows=[ab('2026-11-15',1000,'2026-12-02'),ab('2026-11-16',900000,'2026-12-02')];
assert.equal(ctx.stCalc().gs[0].can,false);
// 겐더샵은 통장이 없으면 확인 불가, 올리면 대사
ctx.SALES.rows=[[day,'겐더샵','크림',100000,day]]; ctx.ST.bank=span;
assert.equal(ctx.stCalc().gs[0].st,'확인 불가');
ctx.ST.bank=[...span,{date:day,ent:'겐더샵',memo:'크림',in:100000}];
assert.equal(ctx.stCalc().gs[0].st,'통장일치');
const sheets={안내:[[],[],[],[]],우리:[['거래일시','출금금액','입금금액','적요','기재내용'],[new Date(2026,11,10,23,59),0,'1,000','이체','크림']]};
const [tx]=ctx.stParse({read:()=>({SheetNames:Object.keys(sheets),Sheets:sheets}),utils:{sheet_to_json:s=>s}},[]);
assert.deepEqual([tx.date,tx.time,tx.in,tx.memo],[day,'23:59',1000,'이체 크림']);

const writes=[];
let formula=false;
function sheet(rows){
  return {
    getLastRow:()=>rows.length,getLastColumn:()=>rows[0].length,getDataRange:()=>({getValues:()=>rows}),
    getRange:(r,c,n=1,w=1)=>({
      getValues:()=>rows.slice(r-1,r-1+n).map(row=>row.slice(c-1,c-1+w)),
      getFormulas:()=>rows.map((_,i)=>[formula&&i===1?'=1':'']),
      getA1Notation:()=>String.fromCharCode(64+c)+r,
      setValues:values=>rows.push(...values),setValue:v=>{rows[r-1][c-1]=v;}
    }),
    getRangeList:cells=>({setValue:v=>writes.push(...cells.map(c=>c+'='+v))})
  };
}
const bank=[[...ctx.HUB_TABS['통장내역']].reverse()];
ctx.hubSheet_=()=>sheet(bank);
ctx.hubNow_=()=>day;
const entry={...tx,id:'a',ent:corp,memo:'=1'};
assert.equal(ctx.hubBankPut_([entry,entry],me).dup,1);
assert.equal(ctx.hubBankPut_([entry],me).dup,1);
assert.ok(ctx.hubBankPut_(Array(5001).fill(entry),me).error);
assert.equal(ctx.hubBankPut_(Array(5000).fill(entry),me).dup,5000);
assert.equal(bank[1][bank[0].indexOf('시간')],"'23:59");
assert.equal(bank[1][bank[0].indexOf('적요')],"'=1");
const row=[day,'','사방넷',1,100,'사방넷','','크림',day,''];
const change=(i,v)=>row.map((x,j)=>j===i?v:x);
const sales=sheet([['날짜','법인','채널그룹','주문건수','매출액','채널','쇼핑몰ID','쇼핑몰','입금예정일','입금확인(Y)'],
  row,change(1,'제외'),change(6,ctx.HUB_SBN_SKIP[0]),change(1,corp),change(7,'다른몰'),change(8,'2026-12-12'),change(9,'Y')]);
ctx.SpreadsheetApp={openById:()=>({getSheetByName:()=>sales})};
const confirm=()=>ctx.hubSettlePaid_([{payDay:day,corp:'확인필요',pf:'크림',bank:['a']}],me);
formula=true;
assert.ok(confirm().error);
assert.equal(writes.length,0);
formula=false;
assert.equal(confirm().rows,1);
assert.ok(confirm().error); // 이미 매칭한 통장 거래
assert.deepEqual(writes,['J2=Y']);
// 셀렉트인하우스·모아하우스는 달력에서 스마트스토어 한 줄로 묶고 합계는 그대로 (법인은 섞지 않음)
const mg=ctx.stStoreMerge([['셀렉트인하우스 공구',100],['모아하우스 일반',50],['크로켓',7]].map(([pf,amt])=>({day,corp,pf,amt,st:'예정'})).concat({day,corp:'겐더샵',pf:'스마트스토어',amt:3,st:'예정'}));
assert.deepEqual(JSON.parse(JSON.stringify(mg.map(g=>[g.corp,g.pf,g.amt,g.parts?g.parts.length:0]))),[[corp,'스마트스토어',150,2],[corp,'크로켓',7,0],['겐더샵','스마트스토어',3,0]]);
console.log('정산 대사·우리은행·통장 저장·입금확인 검증 통과');
