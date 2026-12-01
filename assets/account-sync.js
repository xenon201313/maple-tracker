/* 넥슨 계정 장부. 기존 API 키 보관함을 수정하지 않고, 전환 전 로컬 원본을 별도 보관합니다. */
(() => {
  'use strict';
  const META='maple:account-ledger:active:v1', VAULT='maple:account-ledger:vault:v1:', ARCHIVE='maple:account-ledger:archive:v1:', TX='maple:account-ledger:transaction:v1';
  const isLedgerKey=key=>/^mapleTracker/i.test(key);
  const validOwner=value=>value==='legacy'||/^friends:[a-f0-9]{64}$/.test(value||'');
  const fresh=()=>({owner:'legacy',revision:0,dirty:false});
  const read=key=>{const text=localStorage.getItem(key);return text?JSON.parse(text):null;};
  const write=(key,value)=>localStorage.setItem(key,JSON.stringify(value));
  const preserved=()=>window.MapleAccountStorage;
  // The Worker measures the entire JSON envelope (including its Base64), not just encrypted bytes.
  const maxEnvelopeBytes=5_000_000;
  const maxSnapshotBytes=24*1024*1024;
  const sizeHelp='장부가 계정 저장 한도를 넘었습니다. 상단 ‘백업’에서 이 기기의 장부 파일을 내려받을 수 있습니다.';
  const browserHelp='이 브라우저에서는 큰 장부를 압축하거나 열 수 없습니다. 브라우저를 업데이트한 뒤 다시 시도해 주세요.';
  const storageMessage=error=>error?.name==='QuotaExceededError'
    ?'브라우저 저장 공간이 부족합니다. 장부는 유지됩니다. 상단 백업으로 기록을 내려받은 뒤 저장 공간을 확인하고 다시 시도해 주세요.'
    :error?.status===413?sizeHelp:(error?.message||'저장 상태를 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
  const capture=()=>Object.fromEntries(Object.keys(localStorage).filter(isLedgerKey).map(key=>[key,localStorage.getItem(key)]));
  function replaceStore(values) {
    if(!values||typeof values!=='object'||Array.isArray(values))throw new Error('전환할 장부 형식을 확인하지 못했습니다. 보관본은 유지됩니다.');
    const entries=Object.entries(values).filter(([key])=>isLedgerKey(key));
    if(entries.some(([,value])=>typeof value!=='string'))throw new Error('전환할 장부 값을 확인하지 못했습니다. 보관본은 유지됩니다.');
    // 이 함수는 원본과 전환 표식을 보관한 뒤에만 호출합니다. 구 장부와
    // 새 장부가 잠시 합쳐져 한도를 넘지 않게 비우고, 실패하면 원본을 복구합니다.
    for(const key of Object.keys(localStorage))if(isLedgerKey(key))localStorage.removeItem(key);
    for(const [key,value] of entries)localStorage.setItem(key,value);
  }
  let fatal='',meta,loadedOwner,interrupted=null,switching=false;
  try {
    interrupted=read(TX);
    if(interrupted&&interrupted.storage!=='indexedDB'){
      if(Date.now()-Number(interrupted.createdAt||0)<15000)throw new Error('장부 전환 진행 중');
      replaceStore(interrupted.before.values);write(META,interrupted.before.meta);localStorage.removeItem(TX);
      interrupted=null;
    }
    meta=read(META)||fresh();
    if(!validOwner(meta.owner)) throw new Error('장부 연결 정보가 올바르지 않습니다.');
    loadedOwner=meta.owner;
    if(interrupted){fatal='중단된 장부 전환을 복구하고 있습니다. 복구가 끝나면 자동으로 다시 엽니다.';loadedOwner='blocked';}
  } catch {fatal='장부 전환 중이거나 보관함을 읽지 못했습니다. 잠시 뒤 새로 열어 주세요. 계속되면 브라우저 저장 공간과 권한을 확인해 주세요.';meta=fresh();loadedOwner='blocked';}
  let context=null, pending=null, busy=false, timer=0, generation=0, statusText='', isError=false, started=false, stale=false;
  let storedMain=localStorage.getItem('mapleTracker.v2'),ledgerVerified=false,archiveRender=0;
  const vaultOwners=new Set();
  const $=id=>document.getElementById(id);
  const bridge=()=>window.MapleAccountBridge;
  const auth=()=>window.MapleFriends?.getState()||{};
  // 큰 보관본은 IndexedDB에 둡니다. 작은 전환 표식만 localStorage에 남겨
  // 새 탭에서도 장부를 쓰기 전에 중단된 전환을 발견할 수 있게 합니다.
  const storageReady=(async()=>{
    if(!preserved())throw new Error('장부 보관 기능을 불러오지 못했습니다. 새로고침해 주세요.');
    await preserved().ready();
    for(const row of await preserved().list(VAULT,{metadataOnly:true}))vaultOwners.add(row.key.slice(VAULT.length));
    if(!interrupted)return;
    const recover=async()=>{
      const current=read(TX);
      if(!current){location.reload();return;}
      if(current.storage!=='indexedDB'||current.key!==interrupted.key)throw new Error('다른 탭에서 장부를 전환하고 있습니다. 잠시 뒤 새로 열어 주세요.');
      const remaining=15000-(Date.now()-Number(current.createdAt||0));
      if(remaining>0)await new Promise(resolve=>setTimeout(resolve,remaining));
      const row=await preserved().get(current.key);
      // Web Locks가 없는 브라우저에서도 다른 탭이 완료한 전환을 되돌리지 않습니다.
      const latest=read(TX);if(!latest){location.reload();return;}
      if(latest.storage!=='indexedDB'||latest.key!==current.key||latest.createdAt!==current.createdAt)throw new Error('다른 탭에서 장부 전환을 변경했습니다. 새로 열어 주세요.');
      if(!row?.values||!validOwner(current.beforeMeta?.owner))throw new Error('전환 전 보관본을 확인하지 못했습니다. 현재 기록과 복구본은 유지됩니다.');
      replaceStore(row.values);write(META,current.beforeMeta);localStorage.removeItem(TX);location.reload();
    };
    if(navigator.locks)await navigator.locks.request('maple-account-ledger-switch',recover);else await recover();
  })();
  // 연결 작업에서 다시 안내하며, 초기 로딩 중에는 거부된 Promise를 방치하지 않습니다.
  storageReady.catch(error=>{if(interrupted){fatal='장부 전환 복구를 완료하지 못했습니다. '+storageMessage(error);render();}});
  // 변경 감지용 지문입니다. 암호화에는 별도의 AES-GCM 키를 사용합니다.
  function mark(value){
    const text=JSON.stringify(value);let a=0x811c9dc5,b=0x9e3779b9,c=0x85ebca6b,d=0xc2b2ae35;
    for(let i=0;i<text.length;i++){const n=text.charCodeAt(i);a=Math.imul(a^n,16777619);b=Math.imul(b^n,2246822519);c=Math.imul(c^n,3266489917);d=Math.imul(d^n,668265263);}
    return [a,b,c,d].map(n=>(n>>>0).toString(16).padStart(8,'0')).join('');
  }
  // Save timestamps can differ after a retry. Compare every record, archived backup and recovery entry.
  function ledgerContents(snapshot){
    return JSON.stringify({...snapshot,updatedAt:0,data:{...snapshot.data,updatedAt:0}},(key,value)=>{
      if(key==='nexonApiKey')return undefined;
      if(!value||typeof value!=='object'||Array.isArray(value))return value;
      return Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]]));
    });
  }
  async function contentHash(text){
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
  }
  function persist(){write(META,meta);}
  function announce(text,error=false){statusText=text;isError=error;render();}
  function checkOwner(allowSwitch=false){
    if(switching&&!allowSwitch)throw new Error('장부 전환 중입니다. 전환이 끝난 뒤 기록해 주세요.');
    if(read(TX))throw new Error(fatal||'다른 탭에서 장부 전환 중입니다. 잠시 뒤 새로 열어 주세요.');
    if(fatal||stale||((read(META)||fresh()).owner!==loadedOwner)) throw new Error(fatal||'다른 탭에서 장부가 전환되었습니다. 이 탭을 새로 열어 주세요.');
    if(loadedOwner!=='legacy'&&localStorage.getItem('mapleTracker.v2')!==storedMain){staleTab();throw new Error('다른 탭에서 장부가 변경되었습니다. 최신 기록을 새로 열어 주세요.');}
  }
  function beforeSave(){checkOwner();if(loadedOwner!=='legacy'){meta.dirty=true;persist();}}
  function stop(){ledgerVerified=false;generation++;clearTimeout(timer);timer=0;context=null;pending=null;busy=false;bridge()?.stopLegacy();}
  function valid(ctx){return context===ctx&&ctx.generation===generation&&auth().connected&&auth().account===ctx.account&&!stale;}
  function summary(data){return '캐릭터 '+(data.chars?.length||0)+'개 · 재획 '+Object.keys(data.records||{}).length+'일 · 손익 '+(data.profits?.length||0)+'건 · 직접 지출 '+(data.expenses?.length||0)+'건';}
  async function archive(label,values=capture(),owner=loadedOwner){
    const id=ARCHIVE+owner+':'+Date.now()+':'+crypto.randomUUID();
    await preserved().put(id,{owner,label,createdAt:Date.now(),values});
    return id;
  }
  async function bank(){checkOwner();const owner=loadedOwner;await preserved().put(VAULT+owner,{meta:{...meta},values:capture()});vaultOwners.add(owner);}
  async function activate(values,nextMeta,label,ctx=null,canStart=null){
    const assertSession=()=>{if(ctx&&!valid(ctx))throw new Error('넥슨 계정이 바뀌어 장부 전환을 중단했습니다.');};
    const perform=async()=>{
    assertSession();
    checkOwner();
    if(canStart&&!canStart())return;
    document.dispatchEvent(new CustomEvent('maple:account-ledger-changing'));
    const before={meta:{...meta},values:capture()};
    switching=true;busy=true;render();let journaled=false;
    try {
      const key=await archive(label,before.values);
      await preserved().put(VAULT+loadedOwner,before);
      assertSession();
      checkOwner(true);
      if(mark(capture())!==mark(before.values))throw new Error('보관 중 장부가 변경되었습니다. 최신 기록을 새로 열어 주세요.');
      write(TX,{storage:'indexedDB',key,beforeMeta:before.meta,createdAt:Date.now()});journaled=true;
      bridge().stopLegacy();
      replaceStore(values);
      write(META,nextMeta);
      localStorage.removeItem(TX);
    } catch(error){
      if(journaled)try{replaceStore(before.values);write(META,before.meta);localStorage.removeItem(TX);}catch{fatal='장부 전환을 복구 중입니다. 전환 전 보관본은 유지됩니다. 상단 백업으로 기록을 보관한 뒤 새로 열어 주세요.';}
      throw error;
    } finally {switching=false;busy=false;render();}
    stop();location.reload();
    };
    if(navigator.locks)await navigator.locks.request('maple-account-ledger-switch',perform);
    else await perform();
  }
  function bytes64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
  function unbase64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
  async function encryptSnapshot(snapshot,key){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const payload={version:1,updatedAt:snapshot.updatedAt,iv:bytes64(iv),ciphertext:''};
    // AES-GCM appends a 16-byte tag; Base64 uses four characters per three bytes.
    const maxPlainBytes=3*Math.floor((maxEnvelopeBytes-JSON.stringify(payload).length)/4)-16;
    let bytes=new TextEncoder().encode(JSON.stringify(snapshot,(k,v)=>k==='nexonApiKey'?undefined:v));
    if(bytes.length>maxSnapshotBytes)throw new Error(sizeHelp);
    if(bytes.length>maxPlainBytes){
      if(typeof CompressionStream!=='function'||typeof DecompressionStream!=='function')throw new Error(browserHelp);
      const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
      bytes=new Uint8Array(await new Response(stream).arrayBuffer());
      if(bytes.length>maxPlainBytes)throw new Error(sizeHelp);
    }
    const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes);
    payload.ciphertext=bytes64(new Uint8Array(ciphertext));
    return payload;
  }
  async function snapshotText(bytes){
    const decoder=new TextDecoder('utf-8',{fatal:true});
    // Older snapshots start with a JSON object. Gzip is only used inside authenticated ciphertext.
    if(bytes[0]!==0x1f||bytes[1]!==0x8b)return decoder.decode(bytes);
    if(typeof DecompressionStream!=='function')throw new Error(browserHelp);
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const reader=stream.getReader(), parts=[];
    let total=0;
    try{
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        total+=value.byteLength;
        if(total>maxSnapshotBytes)throw new Error('장부 복원 용량 초과');
        parts.push(decoder.decode(value,{stream:true}));
      }
      parts.push(decoder.decode());
      return parts.join('');
    }catch{
      await reader.cancel().catch(()=>{});
      throw new Error('압축된 계정 장부를 열지 못했습니다. 현재 기기의 기록은 유지됩니다.');
    }finally{reader.releaseLock();}
  }
  async function decrypt(payload,ctx){
    if(!payload||payload.version!==1||typeof payload.iv!=='string'||typeof payload.ciphertext!=='string')throw new Error('저장된 장부 형식이 올바르지 않습니다.');
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unbase64(payload.iv)},ctx.key,unbase64(payload.ciphertext));
    const result=JSON.parse(await snapshotText(new Uint8Array(plain)));
    if(result?.version!==1||!result.data?.records)throw new Error('장부를 해석하지 못했습니다. 현재 기록은 유지됩니다.');
    return result;
  }
  async function remote(ctx){
    const result=await window.MapleFriends.request('ledger-read');
    if(!valid(ctx))return null;
    if(result.account!==ctx.account||!Number.isSafeInteger(result.revision)||result.revision<0)throw new Error('계정 장부 응답이 일치하지 않습니다.');
    const snapshot=result.payload?await decrypt(result.payload,ctx):null;
    return valid(ctx)?{revision:result.revision,snapshot}:null;
  }
  function offer(ctx,value,kind){
    ledgerVerified=false;pending={ctx,...value,kind};busy=false;
    announce(kind==='connect'?'기존 기록을 보관한 뒤 사용할 장부를 선택해 주세요.':'다른 기기의 변경을 확인했습니다. 자동 덮어쓰기를 멈췄습니다.',kind!=='connect');
  }
  async function matchesLastSync(ctx,revision,local){
    if(meta.base?.revision===revision&&/^[a-f0-9]{64}$/.test(meta.base.hash))return meta.base.hash===await contentHash(local);
    // Older versions did not keep a fingerprint of the recovery records. Check that exact
    // server generation once; if it has expired, keep the user's choice available.
    if(revision<1)return false;
    try{
      const history=await window.MapleFriends.request('ledger-history',{beforeRevision:revision+1});
      if(!valid(ctx)||history.account!==ctx.account)return false;
      const row=history.snapshots?.find(entry=>entry.revision===revision);
      return !!row && local===ledgerContents(await decrypt(row.payload,ctx));
    }catch{return false;}
  }
  function ledgerReady(){
    if(ledgerVerified)return;
    ledgerVerified=true;document.dispatchEvent(new CustomEvent('maple:account-ledger-ready'));
  }
  async function acknowledgeSame(ctx,value,local){
    if(!value.snapshot||loadedOwner!=='friends:'+ctx.account||value.revision<meta.revision)return false;
    local??=ledgerContents(bridge().snapshot());
    if(local!==ledgerContents(value.snapshot))return false;
    const hash=await contentHash(local);
    if(!valid(ctx))return false;checkOwner();
    if(local!==ledgerContents(bridge().snapshot()))return false;
    meta.revision=value.revision;meta.dirty=false;meta.base={revision:value.revision,hash};
    persist();pending=null;ledgerReady();return true;
  }
  async function initialize(){
    if(!started||!bridge()||fatal||stale)return;
    const state=auth();
    if(!state.connected){
      if(context)stop();
      if(state.checking||state.finishing)announce('넥슨 로그인 상태를 확인하고 있습니다. 현재 장부는 유지됩니다.');
      else if(state.hasSession)announce('기존 넥슨 연결을 아직 확인하지 못했습니다. 연결 상태를 다시 확인해 주세요. 현재 장부는 유지됩니다.',true);
      else if(state.error)announce(state.error,true);
      else if(meta.owner!=='legacy')announce('이 기기의 계정 장부는 유지됩니다. 넥슨 로그인 후 동기화를 이어갑니다.');
      else announce('현재 브라우저에 기록합니다. 넥슨 로그인으로 다른 기기에서도 이어서 사용할 수 있습니다.');
      if(meta.owner==='legacy'&&!window.MapleAccountSync.blocksLegacy())bridge().resumeLegacy?.();
      return;
    }
    if(context?.account===state.account)return;
    stop();busy=true;
    const seq=generation, ctx={account:state.account,generation:seq,key:null};context=ctx;
    announce('넥슨 계정 보관함을 확인하는 중…');
    try {
      await storageReady;if(!valid(ctx))return;
      checkOwner();
      const key=await window.MapleFriends.request('ledger-key');
      if(!valid(ctx))return;
      if(key.account!==ctx.account||!/^[a-f0-9]{64}$/.test(key.key))throw new Error('계정 암호화 정보가 올바르지 않습니다.');
      ctx.key=await crypto.subtle.importKey('raw',Uint8Array.from(key.key.match(/../g),s=>parseInt(s,16)),{name:'AES-GCM'},false,['encrypt','decrypt']);
      const value=await remote(ctx);
      if(!value||!valid(ctx))return;
      checkOwner();
      if(loadedOwner!=='friends:'+ctx.account){offer(ctx,value,'connect');return;}
      if(value.revision!==meta.revision){
        if(value.revision<meta.revision||!value.snapshot){offer(ctx,value,'conflict');return;}
        const local=ledgerContents(bridge().snapshot());
        if(!await acknowledgeSame(ctx,value,local)){
          if(!valid(ctx))return;
          const unchanged=!meta.dirty&&await matchesLastSync(ctx,meta.revision,local);
          if(!valid(ctx))return;
          if(unchanged)await useRemote(false,value,local);
          else offer(ctx,value,'conflict');
          return;
        }
      }
      if(value.snapshot && meta.base?.revision!==meta.revision){
        const hash=await contentHash(ledgerContents(value.snapshot));
        if(!valid(ctx))return;checkOwner();
        meta.base={revision:value.revision,hash};persist();
      }
      ledgerReady();
      busy=false;announce('넥슨 계정 장부 연결됨');
      if(meta.dirty)await upload();
    } catch(error){if(valid(ctx)){context=null;announce(storageMessage(error),true);}}
    finally{if(seq===generation){busy=false;render();}}
  }
  async function upload(){
    const ctx=context;
    if(!ctx||!valid(ctx)||!ctx.key||!ledgerVerified||busy||pending||loadedOwner!=='friends:'+ctx.account)return false;
    busy=true;clearTimeout(timer);timer=0;announce('넥슨 계정에 저장하는 중…');
    try {
      checkOwner();
      const snapshot=bridge().snapshot(), contents=ledgerContents(snapshot);
      const hash=await contentHash(contents);
      const payload=await encryptSnapshot(snapshot,ctx.key);
      if(!valid(ctx))return false;
      checkOwner();
      const result=await window.MapleFriends.request('ledger-save',{revision:meta.revision,payload});
      if(!valid(ctx))return false;
      checkOwner();
      if(result.account!==ctx.account||!Number.isSafeInteger(result.revision))throw new Error('저장 결과의 계정이 일치하지 않습니다.');
      meta.revision=result.revision;meta.fingerprint=mark(snapshot.data);meta.base={revision:result.revision,hash};
      meta.dirty=contents!==ledgerContents(bridge().snapshot());persist();
      announce('넥슨 계정에 저장됨 · '+new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}));
      return true;
    } catch(error){
      if(!valid(ctx))return false;
      if(error.status===409){
        try{
          const value=await remote(ctx);if(!value)return false;
          if(await acknowledgeSame(ctx,value)){announce('이미 최신 계정 장부입니다.');return true;}
          if(valid(ctx))offer(ctx,value,'conflict');
        }catch(readError){
          if(valid(ctx))announce('다른 기기의 장부를 비교하지 못했습니다. 최신 장부 확인을 눌러 다시 시도해 주세요. '+storageMessage(readError),true);
        }
      }
      else announce('계정 저장 실패 · '+storageMessage(error)+' 현재 기기 기록은 유지됩니다.',true);
      return false;
    } finally {if(valid(ctx)){busy=false;render();if(meta.dirty&&!pending&&!isError)timer=setTimeout(upload,900);}}
  }
  function changed(){
    storedMain=localStorage.getItem('mapleTracker.v2');
    if(loadedOwner==='legacy')return;
    try{checkOwner();meta.dirty=true;persist();if(context&&!pending){clearTimeout(timer);timer=setTimeout(upload,900);}}
    catch(error){announce(storageMessage(error),true);}
  }
  async function pull(){
    if(!context){await initialize();return;}
    const ctx=context;if(busy||!valid(ctx))return;
    busy=true;announce('계정의 최신 기록을 확인하는 중…');
    try{
      checkOwner();const value=await remote(ctx);if(!value)return;
      checkOwner();
      if((loadedOwner==='friends:'+ctx.account&&value.revision===meta.revision&&!meta.dirty&&!pending)||await acknowledgeSame(ctx,value))announce('이미 최신 계정 장부입니다.');
      else if(valid(ctx))offer(ctx,value,loadedOwner==='friends:'+ctx.account?'conflict':'connect');
    }
    catch(error){if(valid(ctx))announce(error.message,true);}
    finally{if(valid(ctx)){busy=false;render();}}
  }
  async function useRemote(ask=true,given=pending,expectedLocal=null){
    const ctx=context,value=given;if(!value||!ctx||!valid(ctx)||(value.ctx&&value.ctx!==ctx))return;
    try{
      checkOwner();
      if(ask&&!confirm('현재 장부와 복구 기록을 이 기기에 별도로 보관한 뒤 넥슨 계정 장부를 열까요?'))return;
      const owner='friends:'+ctx.account, saved=await preserved().get(VAULT+owner);
      if(!valid(ctx))return;checkOwner();
      // 다른 계정으로 돌아올 때 서버보다 먼저 그 계정의 미전송 로컬 기록을 복원합니다.
      if(loadedOwner!==owner&&saved){if(saved.meta?.owner!==owner)throw new Error('이 계정의 기기 보관본 소유자를 확인해 주세요.');await activate(saved.values,saved.meta,'계정 전환 전 원본',ctx);return;}
      const snapshot=value.snapshot||bridge().emptySnapshot();
      const values=bridge().storeFromSnapshot(snapshot);
      const canStart=expectedLocal===null?null:()=>{
        if(!meta.dirty&&ledgerContents(bridge().snapshot())===expectedLocal)return true;
        offer(ctx,value,'conflict');return false;
      };
      await activate(values,{owner,revision:value.revision,dirty:!value.snapshot,fingerprint:mark(snapshot.data)},'클라우드 장부 열기 전 원본',ctx,canStart);
    }catch(error){if(valid(ctx))announce('원본 보관 또는 장부 전환 실패 · '+storageMessage(error),true);}
  }
  async function useLocal(){
    const ctx=context,value=pending;if(!ctx||!value||!valid(ctx))return;
    if(loadedOwner!=='legacy'&&loadedOwner!=='friends:'+ctx.account)return;
    if(!confirm(value.snapshot?'서버의 현재 장부는 세대 보관본으로 남기고, 이 기기의 장부를 계정의 최신본으로 사용할까요? 자동으로 합치지 않습니다.':'이 기기의 장부와 복구 기록을 넥슨 계정에 연결할까요? 기존 API 키 보관함은 그대로 남습니다.'))return;
    try {
      const owner='friends:'+ctx.account;
      if(loadedOwner!==owner){
        // 다음 로드부터 계정 소유권이 고정됩니다. 기존 저장 원본은 legacy 보관함에 유지됩니다.
        const next={owner,revision:value.revision,dirty:true,fingerprint:''};
        await activate(capture(),next,'기존 기록을 계정으로 복사하기 전',ctx);return;
      }
      busy=true;render();
      await archive('계정 장부 연결 전 원본');await bank();
      if(!valid(ctx))return;checkOwner();busy=false;
      meta.revision=value.revision;meta.dirty=true;persist();pending=null;ledgerVerified=true;document.dispatchEvent(new CustomEvent('maple:account-ledger-ready'));await upload();
    }catch(error){announce('연결 준비 실패 · '+storageMessage(error),true);}
    finally{busy=false;render();}
  }
  async function legacy(){
    if(!confirm('현재 계정 장부를 이 기기에 보관하고, 이전 API 키·브라우저 장부로 돌아갈까요? 넥슨 연결은 해제합니다.'))return;
    try{await bank();const saved=await preserved().get(VAULT+'legacy');if(!saved)throw new Error('이 기기에 보관된 이전 장부가 없습니다.');await window.MapleFriends.disconnect();await activate(saved.values,saved.meta,'이전 장부로 전환 전 원본');}
    catch(error){announce(storageMessage(error),true);}
  }
  function download(snapshot,name){const bundle={...snapshot.data,weeklyDropRecovery:snapshot.weeklyDropRecovery||[],huntRecovery:snapshot.huntRecovery||[],huntJournal:snapshot.huntJournal||[]};const url=URL.createObjectURL(new Blob([JSON.stringify(bundle,(key,value)=>key==='nexonApiKey'?undefined:value,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  async function renderArchives(){
    const select=$('account-local-history');if(!select)return;
    const seq=++archiveRender,owner=loadedOwner;
    try{
      const rows=await preserved().list(ARCHIVE+owner+':',{metadataOnly:true});
      if(seq!==archiveRender||owner!==loadedOwner)return;
      const selected=select.value;select.replaceChildren(new Option('전환 전 보관본 선택',''));
      rows.sort((a,b)=>Number(b.value.createdAt)-Number(a.value.createdAt)).forEach(({key,value:row})=>select.add(new Option(new Date(row.createdAt).toLocaleString('ko-KR')+' · '+row.label,key)));
      if([...select.options].some(o=>o.value===selected))select.value=selected;
    }catch{if(seq===archiveRender)select.replaceChildren(new Option('보관본을 읽지 못했습니다. 새로 열어 주세요.',''));}
  }
  async function history(beforeRevision){
    const ctx=context;if(!ctx||!valid(ctx)||busy)return;busy=true;render();
    try{
      const result=await window.MapleFriends.request('ledger-history',Number.isSafeInteger(beforeRevision)?{beforeRevision}:{});if(!valid(ctx))return;
      if(result.account!==ctx.account)throw new Error('보관본 계정이 일치하지 않습니다.');
      const list=$('account-server-history');if(!Number.isSafeInteger(beforeRevision))list.replaceChildren();list.querySelector('[data-more-history]')?.remove();
      for(const row of result.snapshots||[]){
        const button=document.createElement('button');button.type='button';button.className='ghost';button.textContent=new Date(row.savedAt).toLocaleString('ko-KR')+' · 세대 '+row.revision+' JSON 백업';
        button.onclick=async()=>{try{if(!valid(ctx))return;const snapshot=await decrypt(row.payload,ctx);if(valid(ctx))download(snapshot,'mesobook-account-revision-'+row.revision+'.json');}catch(error){announce(error.message,true);}};
        list.append(button);
      }
      if(!list.children.length)list.textContent='아직 서버 세대 보관본이 없습니다.';
      if(result.nextBeforeRevision){const more=document.createElement('button');more.type='button';more.className='ghost';more.dataset.moreHistory='true';more.textContent='이전 세대 더 보기';more.onclick=()=>history(result.nextBeforeRevision);list.append(more);}
    }catch(error){if(valid(ctx))announce(error.message,true);}
    finally{if(valid(ctx)){busy=false;render();}}
  }
  function render(){
    if(!$('account-status'))return;
    const state=auth(),connected=!!state.connected,mine=connected&&loadedOwner==='friends:'+state.account;
    const checking=!!state.checking||!!state.finishing,unverified=!!state.hasSession&&!connected;
    document.querySelectorAll('[data-desk-account]').forEach(button=>{button.dataset.accountEntry=connected?'account':'login';button.setAttribute('aria-busy',String(checking));button.setAttribute('aria-label',connected?'계정 및 저장 설정':unverified?'넥슨 연결 확인 및 계정 저장':'넥슨 로그인 및 계정 저장');const label=button.querySelector('span');if(label)label.textContent=connected?'계정·저장':unverified?'연결 확인':'넥슨 로그인';});
    $('account-title').textContent=connected?'넥슨 계정으로 연결됨':unverified?'넥슨 연결 상태 확인':'계정으로 이어쓰기';
    const message=fatal||statusText||'로그인 상태를 확인하는 중…';
    $('account-status').textContent=!fatal&&connected&&state.error?message+' · '+state.error:message;
    $('account-status').classList.toggle('err',isError||!!fatal||!!state.error);
    $('account-login').hidden=connected||unverified||checking;$('account-login').disabled=busy||checking||!state.ready;
    if($('account-recheck')){
      $('account-recheck').hidden=(connected&&!state.error)||!!state.finishing||!(state.hasSession||state.checking||state.error);
      $('account-recheck').disabled=busy||checking;$('account-recheck').textContent=state.checking?'연결 상태 확인 중…':'연결 상태 다시 확인';
    }
    $('account-logout').hidden=!connected;$('account-logout').disabled=busy;
    $('account-save').hidden=!mine;$('account-save').disabled=busy||!!pending||!ledgerVerified;
    $('account-pull').hidden=!connected;$('account-pull').disabled=busy;
    $('account-legacy').hidden=loadedOwner==='legacy';$('account-legacy').disabled=busy;
    $('account-history').hidden=!mine;$('account-history').disabled=busy;
    $('account-choice').hidden=!pending;
    if(pending){
      const conflict=pending.kind==='conflict';
      $('account-choice-title').textContent=conflict?'기기와 계정의 변경 내용 확인':'이 계정에서 사용할 장부 선택';
      $('account-choice-current').textContent='이 기기: '+summary(bridge().snapshot().data);
      $('account-choice-remote').textContent=pending.snapshot?'넥슨 계정: '+summary(pending.snapshot.data):'넥슨 계정: 저장된 장부 없음';
      $('account-use-local').hidden=loadedOwner!=='legacy'&&!mine;
      $('account-use-local').disabled=busy;$('account-use-remote').disabled=busy;
      $('account-use-local').textContent=conflict?'이 기기의 기록을 계정에 저장':'이 기기 장부를 계정에 연결';
      $('account-use-remote').textContent=!mine&&vaultOwners.has('friends:'+state.account)?'이 계정의 기기 보관함 열기':'넥슨 계정 장부 열기';
    }
    document.querySelectorAll('.storage-badge').forEach(el=>{el.textContent=mine?'넥슨 계정 저장':loadedOwner==='legacy'?'브라우저 저장':'계정 장부 · 오프라인';el.title='기록은 이 기기에 먼저 저장되며, 연결한 계정에 암호화하여 동기화합니다.';});
    renderArchives();
  }
  function staleTab(){
    if(stale)return;stale=true;stop();
    const modal=document.createElement('dialog');modal.className='account-stale';
    const text=document.createElement('p');text.textContent='다른 탭에서 장부를 변경했습니다. 기록이 섞이지 않도록 이 탭의 저장을 중단했습니다. 이 탭에 저장하지 못한 입력이 있다면 먼저 파일로 내려받은 뒤, 새로 열어 현재 장부를 확인해 주세요.';
    // 새로 열면 이 탭 메모리에만 있던(저장하지 못한) 입력이 사라지므로, 먼저 파일로 받아 둘 수 있게 합니다.
    const keep=document.createElement('button');keep.type='button';keep.className='ghost';keep.textContent='이 탭 기록 내려받기';keep.onclick=()=>window.downloadBackupFile?.();
    const button=document.createElement('button');button.textContent='현재 장부로 새로 열기';button.onclick=()=>location.reload();
    modal.append(text,keep,button);document.body.append(modal);modal.addEventListener('cancel',event=>event.preventDefault());modal.showModal();
  }
  window.MapleAccountSync=Object.freeze({
    beforeSave,changed,guard:checkOwner,
    blocksLegacy(){
      try{return !!fatal||meta.owner!=='legacy'||!!auth().connected||!!auth().hasSession||!!auth().finishing||!!sessionStorage.getItem('maple:friends:session');}catch{return true;}
    },
    canUseAccount(account){return ledgerVerified&&!stale&&loadedOwner==='friends:'+account&&auth().account===account&&auth().connected&&!pending;},
    getState:()=>({owner:loadedOwner,connected:!!context,dirty:!!meta.dirty,pending:!!pending,busy,revision:meta.revision}),
    upload,pull,initialize
  });
  document.addEventListener('maple:friends-session',()=>{if(started){initialize();render();}});
  window.addEventListener('storage',event=>{if(event.key===null||(event.key==='mapleTracker.v2'&&loadedOwner!=='legacy')){staleTab();return;}if(event.key===META){try{if((read(META)||fresh()).owner!==loadedOwner)staleTab();}catch{staleTab();}}});
  document.addEventListener('DOMContentLoaded',()=>{
    started=true;if(!bridge()||!$('account-status'))return;
    $('account-login').onclick=()=>window.MapleFriends.connect('home').catch(error=>announce(error.message,true));
    if($('account-recheck'))$('account-recheck').onclick=()=>window.MapleFriends.recheck().catch(error=>announce(error.message,true));
    $('account-logout').onclick=async()=>{
      busy=true;render();
      const [backup,logout]=await Promise.allSettled([bank(),window.MapleFriends.disconnect()]);
      const messages=[logout.status==='fulfilled'?'넥슨 로그아웃을 완료했습니다.':'이 탭에서 로그아웃했습니다. 서버 또는 기기의 자동 로그인 해제 상태를 다시 확인해 주세요.'];
      if(backup.status==='rejected')messages.push('전환 전 보관본을 만들지 못했습니다. 현재 장부는 이 기기에 남아 있습니다.');
      busy=false;announce(messages.join(' '),backup.status==='rejected'||logout.status==='rejected');
    };
    $('account-save').onclick=upload;$('account-pull').onclick=pull;$('account-legacy').onclick=legacy;
    $('account-use-local').onclick=useLocal;$('account-use-remote').onclick=()=>useRemote();$('account-history').onclick=history;
    $('account-local-download').onclick=async()=>{try{const owner=loadedOwner,row=await preserved().get($('account-local-history').value);if(!row||row.owner!==loadedOwner||owner!==loadedOwner)return;download(bridge().snapshotFromStore(row.values),'mesobook-local-preserved-'+row.createdAt+'.json');}catch(error){announce('보관본을 읽지 못했습니다. '+storageMessage(error),true);}};
    initialize();render();
  });
})();
