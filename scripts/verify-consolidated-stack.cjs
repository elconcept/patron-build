// Consolidated-stack acceptance: cached synthetic fixtures only; no email is sent.
const fs = require('node:fs');
const crypto = require('node:crypto');
const {createClient} = require('/app/node_modules/@supabase/supabase-js');

(async () => {
  const out={documents:[],cleanup:[]},names=[],chats=[];
  let token,user,api,db;
  const opts={auth:{persistSession:false,autoRefreshToken:false}};
  const admin=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY,opts);
  const fixtures=JSON.parse(process.env.PATRON_TEST_FIXTURES);
  const internal=process.env.PATRON_TEST_ACCESS==='internal-gateway';
  const apiBase=internal?'http://gateway:3000/backend':'https://patron.xlap.pl/backend';
  out.access={api:internal?'authenticated-private-gateway':'authenticated-public-domain',publicRouteExercised:false};
  try {
    const users=await admin.auth.admin.listUsers({page:1,perPage:1000});
    const allowed=new Set((process.env.PATRON_ADMIN_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()));
    user=users.data.users.find(x=>allowed.has((x.email||'').toLowerCase()));
    if(!user)throw Error('Configured administrator missing');
    const link=await admin.auth.admin.generateLink({type:'magiclink',email:user.email});
    if(link.error)throw Error('Temporary link generation failed');
    const client=createClient(process.env.SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY,opts);
    const login=await client.auth.verifyOtp({type:'magiclink',token_hash:link.data.properties.hashed_token});
    if(login.error||!login.data.session)throw Error('Temporary authorized session failed');
    token=login.data.session.access_token;
    api=(route,init={})=>fetch(apiBase+route,{...init,headers:{Authorization:'Bearer '+token,...init.headers},redirect:'error',signal:AbortSignal.timeout(150000)});
    const modelConfig=require('/app/dist/lib/llm/models.js');
    out.defaults={main:modelConfig.DEFAULT_MAIN_MODEL,tabular:modelConfig.DEFAULT_TABULAR_MODEL,title:modelConfig.DEFAULT_TITLE_MODEL};
    out.ocr={commandConfigured:process.env.PATRON_OCR_CMD==='node /opt/patron-overlay/overlay/ocr/relay.cjs {input}',relayPackaged:fs.existsSync('/opt/patron-overlay/overlay/ocr/relay.cjs'),serviceConfigured:Boolean(process.env.PATRON_OCR_SERVICE_URL&&process.env.PATRON_OCR_SERVICE_TOKEN_FILE&&fs.existsSync(process.env.PATRON_OCR_SERVICE_TOKEN_FILE))};
    if(out.defaults.main!=='gpt-business'||!out.ocr.commandConfigured||!out.ocr.relayPackaged||!out.ocr.serviceConfigured)throw Error('Final runtime configuration mismatch');
    const egressResponse=await api('/api/config/egress');const egress=await egressResponse.json();
    out.egress={status:egressResponse.status,usProvidersAllowed:egress.us_providers?.allowed,privilegedCloudAllowed:egress.privileged_cloud?.allowed,localModelConfigured:egress.local_model_configured};
    const mcpResponse=await api('/api/security/mcp-status');const mcp=await mcpResponse.json();
    out.mcp={status:mcpResponse.status,mode:mcp.gateway?.mode,active:mcp.gateway?.active,startupAction:mcp.gateway?.last_startup_scan?.overall_action,startupFindings:mcp.gateway?.last_startup_scan?.findings_count,decisions:mcp.audit_summary_24h?.by_action};
    const dbmod=require('/app/dist/lib/db/sqlite-connection.js');db=dbmod.getDb();
    for(const fixture of fixtures){
      const bytes=fs.readFileSync(fixture.path);
      const hash=crypto.createHash('sha256').update(bytes).digest('hex');
      if(hash!==fixture.sha256)throw Error('Cached fixture byte mismatch');
      const filename='patron-synthetic-adi-'+crypto.randomUUID()+'.'+fixture.ext;names.push(filename);
      const form=new FormData();form.append('file',new Blob([bytes],{type:fixture.mime}),filename);
      const uploaded=await api('/single-documents',{method:'POST',body:form});const doc=await uploaded.json();
      const r={kind:fixture.kind,sha256:hash,uploadStatus:uploaded.status};out.documents.push(r);
      if(uploaded.status!==201||!doc.id)throw Error('Cached OCR fixture upload failed');
      const addressResponse=await api('/single-documents/'+doc.id+'/url');
      const address=await addressResponse.json();
      if(addressResponse.status!==200||!address.url)throw Error('Signed document URL unavailable');
      const signed=new URL(address.url);
      if(signed.origin!=='https://patron.xlap.pl'||!signed.pathname.startsWith('/patron/')||!signed.searchParams.has('X-Amz-Signature'))throw Error('Signed document URL scope mismatch');
      r.publicSignedUrl={publicHost:true,bucketPath:true,signaturePresent:true};
      if(internal){
        const stored=await require('/app/dist/lib/documentVersions.js').loadActiveVersion(doc.id,admin,address.version_id);
        if(!stored?.storage_path)throw Error('Synthetic object reference unavailable');
        const body=await require('/app/dist/lib/storage.js').downloadFile(stored.storage_path);
        const downloadedHash=body?crypto.createHash('sha256').update(Buffer.from(body)).digest('hex'):null;
        r.objectDownload={mode:'native-authenticated-private-storage',bytesPreserved:downloadedHash===hash};
        if(downloadedHash!==hash)throw Error('Private object download mismatch');
      }else{
        const downloaded=await fetch(signed,{redirect:'error',signal:AbortSignal.timeout(60000)});
        const downloadedHash=crypto.createHash('sha256').update(Buffer.from(await downloaded.arrayBuffer())).digest('hex');
        r.objectDownload={mode:'original-public-signed-url',status:downloaded.status,bytesPreserved:downloadedHash===hash};
        if(downloaded.status!==200||downloadedHash!==hash)throw Error('Public signed object download mismatch');
        out.access.publicRouteExercised=true;
      }

      const deadline=Date.now()+120000;let chunks=[];
      do {
        chunks=db.prepare('select id,content,embedding_model,page_no from doc_chunks where document_id=? order by chunk_index').all(doc.id);
        if(chunks.length&&chunks.every(x=>x.embedding_model))break;
        await new Promise(resolve=>setTimeout(resolve,1000));
      } while(Date.now()<deadline);
      const pageNumbers=[...new Set(chunks.map(x=>x.page_no))].sort();
      const content=chunks.map(x=>x.content).join('\n');
      const expectedCodes=Array.from({length:fixture.pages},(_,i)=>'POLIGON-'+(i+1)+'-8247');
      const vectorBytes=chunks.map(x=>Number(db.prepare('select length(embedding) bytes from vec_chunks where rowid=?').get(BigInt(x.id))?.bytes||0));
      r.index={chunks:chunks.length,pages:pageNumbers,models:[...new Set(chunks.map(x=>x.embedding_model))],vectorBytes,
        expectedCodes:expectedCodes.every(code=>content.includes(code)),polishText:content.includes('gęślą'),signature:content.includes('TEST-ADI-20261129')};
      if(!chunks.length||pageNumbers.length!==fixture.pages||!r.index.expectedCodes||!r.index.polishText||!r.index.signature||vectorBytes.some(n=>n!==1536))throw Error('Indexed OCR or embedding verification failed');
      if(fixture.ext!=='pdf')continue;
      process.env.PATRON_EMBED_ALLOW_DOWNLOAD='false';
      const retrieval=require('/app/dist/lib/retrieval/retrieval.js');
      const hits=await retrieval.retrieve('Jaka kwota widnieje na stronie kontrolnej?',1,{documentIds:[doc.id],vec:true,bm25:false,graph:false,dualSimilarity:false,event:false});
      r.vectorRetrieval={withinSyntheticDocument:hits[0]?.documentId===doc.id,expectedAmount:/345,67/.test(hits[0]?.content||'')};
      if(!r.vectorRetrieval.withinSyntheticDocument||!r.vectorRetrieval.expectedAmount)throw Error('Local vector retrieval failed');
      const response=await api('/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({model:'gpt-business',messages:[{role:'user',content:'Test techniczny. Użyj narzędzia read_document do odczytania załączonego syntetycznego dokumentu. Następnie podaj wszystkie kody POLIGON, sygnaturę TEST-ADI, kwotę i polskie zdanie zawierające słowo gęślą. Nie używaj search_corpus ani innych źródeł. Odpowiedz dopiero po odczycie dokumentu.',files:[{filename,document_id:doc.id}]}]})});
      const stream=await response.text();
      const events=stream.split('\n').filter(x=>x.startsWith('data: ')&&x.slice(6)!=='[DONE]').flatMap(x=>{try{return [JSON.parse(x.slice(6))];}catch{return [];}});
      const chatId=events.find(x=>x.type==='chat_id')?.chatId;if(chatId)chats.push(chatId);
      const text=events.filter(x=>x.type==='content_delta').map(x=>x.text||'').join('');
      r.chat={status:response.status,documentReads:events.filter(x=>x.type==='doc_read').length,errorCodes:events.filter(x=>x.type==='error').map(x=>String(x.code||'chat_error').slice(0,80)),
        expectedCodes:expectedCodes.every(code=>text.includes(code)),signature:text.includes('TEST-ADI-20261129'),amount:/12345[,.]67/.test(text.replace(/\s/g,'')),polishText:text.includes('gęślą')};
      if(response.status!==200||!r.chat.documentReads||r.chat.errorCodes.length||!r.chat.expectedCodes||!r.chat.signature||!r.chat.amount||!r.chat.polishText)throw Error('Business chat read_document verification failed');
    }
    const freeResponse=await api('/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({model:'openrouter/patron-free-llm',messages:[{role:'user',content:'Test techniczny. Odpowiedz wyłącznie ciągiem PATRON_STACK_FREE_OK.'}]})});
    const freeEvents=(await freeResponse.text()).split('\n').filter(x=>x.startsWith('data: ')&&x.slice(6)!=='[DONE]').flatMap(x=>{try{return [JSON.parse(x.slice(6))];}catch{return [];}});
    const freeChat=freeEvents.find(x=>x.type==='chat_id')?.chatId;if(freeChat)chats.push(freeChat);
    const freeText=freeEvents.filter(x=>x.type==='content_delta').map(x=>x.text||'').join('');
    out.freeLlm={status:freeResponse.status,marker:freeText.includes('PATRON_STACK_FREE_OK'),errors:freeEvents.filter(x=>x.type==='error').length};
    if(out.freeLlm.status!==200||!out.freeLlm.marker||out.freeLlm.errors)throw Error('Free LLM route verification failed');
    const chain=await api('/api/audit/chain');const status=await chain.json();
    out.audit={status:chain.status,verdict:status.report?.verdict,rows:status.report?.rows,guardKnown:status.guardKnown,findings:status.report?.findings?.map(x=>({kind:x.kind,severity:x.severity}))};
    if(chain.status!==200||status.report?.verdict!=='ok')throw Error('Audit verification failed');
    out.success=true;
  } catch(error) {out.error=String(error.message).slice(0,200);}
  finally {
    try {
    if(api&&user){
      for(const id of chats){const response=await api('/chat/'+id,{method:'DELETE'});out.cleanup.push({kind:'chat',status:response.status});}
      const pending=names.length?await admin.from('documents').select('id,filename').eq('user_id',user.id).in('filename',names):{data:[]};
      for(const doc of pending.data||[]){const response=await api('/single-documents/'+doc.id,{method:'DELETE'});out.cleanup.push({kind:'document',status:response.status,remainingChunks:db?Number(db.prepare('select count(*) n from doc_chunks where document_id=?').get(doc.id).n):null});}
    }
    } catch {out.cleanupError='Synthetic record cleanup needs follow-up';}
    try{if(db)require('/app/dist/lib/db/sqlite-connection.js').closeDb();}catch{}
    if(token){try{const revoked=await admin.auth.admin.signOut(token,'local');out.sessionRevoked=!revoked.error;}catch{out.sessionRevoked=false;}}
    for(const fixture of fixtures){try{fs.unlinkSync(fixture.path);}catch{}}
    console.log(JSON.stringify(out));
    process.exitCode=out.success&&!out.cleanupError&&out.sessionRevoked&&out.cleanup.every(x=>x.status===204&&(x.kind!=='document'||x.remainingChunks===0))?0:1;
  }
})().catch(()=>{console.log(JSON.stringify({success:false,error:'Live verification initialization failed'}));process.exitCode=1;});
