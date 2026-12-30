"""Run with python tests/mobile.py and Playwright Chromium. All requests intercepted."""
import shutil
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
members = [dict(id='m'+str(i), label='旅伴'+str(i)) for i in range(1,5)]
day = dict(main='vancouver', match=[], display='溫哥華')
meta = dict(members=members, days={'Day1':day}, startDate='2027-02-24', cadTwdRate=22.965)
record = dict(name='測試', rev=1, seq=1, region='溫哥華', category='測試', time='', address='',
              feature='', note='', cad=76, twd=1745, rating='', images=[], linkUrl='', checked=False)
records = {k:{k:dict(record,id=k)} for k in ('exp','food','hotel')}
records['hotel']['hotel'].update(nights='',checkIn='',checkOut='',checkInTime='',checkOutTime='',ticketIds=[])
records['tickets']={'t':dict(id='t',rev=1,seq=1,title='測試票',uploader='m1',origin='drive',fileId='upload-a',category='其他',date='',note='',bookingCode='',createdAt='2026-12-09 10:05:23')}
records['files']={'upload-a':dict(id='upload-a',size=5,mime='application/pdf',fileRevision='r0',rev=1,seq=1)}
records['todo']={'a':dict(id='a',deleted=False,rev=1,seq=1,title='A',section='tasks',priority='中',owner='m1',due='',budget='',note='',linkUrl='',done=False)}
events = [dict(seq=i, actor=actor, opId=op, kind='exp', action='修改', title=title, time=1)
          for i,actor,op,title in [(1,'sheet','sheet-1','試算表異動'),(2,'m1','drive-import-a','自動導入'),(3,'m2','op-x','旅伴異動')]]
data = dict(full=True, seq=3, meta=meta, records=records, events=events, itinerary={'rows':[]})
sent = []
def route(r):
    url=urlsplit(r.request.url)
    if url.hostname=='app.test':
        path=root/(url.path.strip('/') or 'index.html')
        if path.is_file() and path.parent==root:
            return r.fulfill(path=path)
        return r.fulfill(status=404)
    if r.request.method!='POST':
        return r.abort()
    req=r.request.post_data_json
    action=req['action']
    if action=='health':
        result=dict(members=members,pinRequired=False)
    elif action=='login':
        result=dict(token='mock',expires=4102444800000,member=members[0],bootstrap=data)
    elif action=='mutate':
        sent.append(req['op'])
        return r.fulfill(json={'ok':False,'code':'BUSY','message':'test'},headers={'Access-Control-Allow-Origin':'*'})
    else:
        result=data
    r.fulfill(json={'ok':True,'data':result},headers={'Access-Control-Allow-Origin':'*'})

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,service_workers='block')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',route)
    page.set_default_timeout(3500)
    page.goto('https://app.test/')
    page.locator('.v7-person').first.click()
    page.wait_for_selector('body[data-access="member"]')
    run=page.evaluate
    run("V7.openSettings();V7.openActivity()")
    history=page.inner_text('#v7-settings-body')
    assert '旅伴異動' in history and '試算表異動' not in history and '自動導入' not in history
    run("V7.closeSettings();switchTab('tickets')")
    for layout in ['list','grid']:
        page.click('[data-layout="'+layout+'"]')
        card = page.locator('.ticket-card')
        text = card.inner_text()
        assert '來源' not in text and '雲端導入' not in text and '10:05' not in text
        assert '尚未綁定行程或住宿' in text
        card.locator('[data-card-menu]').click()
        assert page.inner_text('#record-action-summary') == '上傳時間 2026-12-09 10:05'
        assert '雲端導入' not in page.inner_text('#record-action-menu')
        page.keyboard.press('Escape')
    run("switchTab('exp');editTrip('exp','exp')")
    page.fill('#vf-cad','80')
    assert page.input_value('#vf-twd')=='1837'
    assert page.locator('#vf-twd').evaluate('el=>el.readOnly')
    page.once('dialog',lambda dialog:dialog.dismiss())
    page.click('#v7-editor .form-close')
    assert page.input_value('#vf-cad')=='80'
    page.click('#v7-editor-save')
    page.wait_for_function("V7.data().records.exp.exp.cad===80&&!V7.syncing&&!V7.busy")
    assert sent and sent[0]['edits'][0]['patch']=={'cad':80,'twd':1837},sent
    assert 'original' not in sent[0]
    for k in ['food','hotel']:
        run("k=>switchTab(k)",k)
        run("window.kept=document.querySelector('.trip-list-card')")
        page.click('[data-card-menu="'+k+'"]')
        page.click('[data-record-action="vote-yes"]')
        page.wait_for_function("k=>V7.data().records.votes[k+'-m1']?.choice==='yes'&&!V7.busy",arg=k)
        assert run("kept===document.querySelector('.trip-list-card') && !!kept.querySelector('.trip-reaction-stack')")
        run("k=>editTrip(k,k)",k)
        page.fill('#vf-cad','100')
        assert page.input_value('#vf-twd')=='2297'
        page.check('[name=manualPrice]')
        page.fill('#vf-twd','2222')
        assert page.input_value('#vf-twd')=='2222'
        run('closeEditor()')
    run("switchTab('todo'); window.kept=document.querySelector('.todo-card')")
    page.click('.todo-check')
    page.wait_for_function("document.querySelector('.todo-check').getAttribute('aria-pressed')==='true'")
    assert run("kept===document.querySelector('.todo-card') && kept.classList.contains('done')")
    assert not errors,errors
    print('Mobile quote, payload, close guard, history, ticket metadata, food and hotel votes passed')
    # A text edit may be retried over an unrelated change, never over another note.
    for overlap in (False,True):
        page=browser.new_page(service_workers='block')
        page.set_default_timeout(4000)
        attempts=[]
        server=dict(records['exp']['exp'],rev=2,seq=4,address='新版地址',note='雲端備註' if overlap else '')
        def conflict_route(r):
            if r.request.method!='POST':
                return route(r)
            req=r.request.post_data_json
            action=req['action']
            if action not in ('mutate','sync') or (action=='sync' and not attempts):
                return route(r)
            result={'ok':True,'data':dict(seq=4,events=[],records={'exp':{'exp':server}})}
            if action=='mutate':
                op=req['op']
                attempts.append(op)
                if len(attempts)==1:
                    result={'ok':False,'code':'CONFLICT','message':'版本衝突'}
                else:
                    result['data'].update(seq=5,records={'exp':{'exp':dict(server,rev=3,seq=5,note='手機備註')}})
            r.fulfill(json=result,headers={'Access-Control-Allow-Origin':'*'})
        page.route('**/*',conflict_route)
        page.goto('https://app.test/')
        page.locator('.v7-person').first.click()
        page.wait_for_selector('body[data-access="member"]')
        page.evaluate("editTrip('exp','exp')")
        page.fill('#vf-note','手機備註')
        page.click('#v7-editor-save')
        page.wait_for_function("!V7.busy&&!V7.syncing&&!document.querySelector('#v7-editor.open')&&V7.data().records.exp.exp.rev>=2")
        if overlap:
            page.evaluate("V7.openSettings()")
            text=page.inner_text('#v7-settings-body')
            assert '雲端備註' in text and '手機備註' in text and len(attempts)==1
        else:
            assert [op['edits'][0]['baseRev'] for op in attempts]==[1,2],attempts
            assert all('original' not in op for op in attempts)
            assert page.evaluate("V7.data().records.exp.exp.address")=='新版地址'
        page.close()
    print('Independent and overlapping edits passed')
    page=browser.new_page(service_workers='block')
    page.route('**/*',route)
    page.set_default_timeout(4000)
    page.add_init_script('''
        const originalTimer=window.setTimeout,actualNow=Date.now;
        window.offset=0;
        Date.now=()=>actualNow()+window.offset;
        window.setTimeout=(fn,delay,...args)=>{
          if(fn.name==='autoSyncTick')window.intervalMs=delay;
          return originalTimer(fn,delay,...args)
        };
    ''')
    page.goto('https://app.test/')
    page.locator('.v7-person').first.click()
    page.wait_for_function("V7.isMember()&&!V7.syncing&&!V7.busy")
    run=page.evaluate
    def interval(seconds):
        delay=run('window.intervalMs')
        assert seconds*1000-2000<delay<=seconds*1000,delay
    run("switchTab('exp');window.kept=document.querySelector('.trip-list-card');V7.sync(true)")
    interval(30)
    assert run("!!kept&&kept===document.querySelector('.trip-list-card')")
    data['seq']=4
    events.append(dict(events[-1],seq=4,time=run('Date.now()'),opId='op-y'))
    run("V7.sync(true)")
    interval(30)
    for seconds in (300,30):
        page.once('dialog',lambda dialog:dialog.accept())
        run("V7.toggleLowData()")
        interval(seconds)
    run("window.offset+=310000; V7.sync(true)")
    interval(30)
    print('Partial rendering, foreground and low data intervals passed')
    # Lose the server reply after commit and restart with a persisted queue.
    page=browser.new_page(service_workers='block')
    page.set_default_timeout(5000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    mutations=[]
    uploads=[]
    replies=[]
    def recovery_route(r):
        if r.request.method!='POST':
            return route(r)
        req=r.request.post_data_json
        action=req['action']
        headers={'Access-Control-Allow-Origin':'*'}
        if action=='mutate':
            op=req['op']
            if op['edits'][0]['kind']=='expenses':
                return r.fulfill(json=dict(ok=False,code='BUSY',message='retry'),headers=headers)
            mutations.append(op)
            data['seq']+=1
            records['exp']['exp'].update(note='行動版',seq=data['seq'],rev=2)
            events.append(dict(events[-1],seq=data['seq'],actor='m1',opId=op['opId']))
            return r.abort()
        if action=='upload':
            uploads.append(req)
            if len(uploads)==1:
                return r.abort()
            data['seq']+=1
            records['tickets']['t'].update(fileId=req['fileId'],rev=2,seq=data['seq'])
            records['files']={req['fileId']:dict(id=req['fileId'],size=5,mime='application/pdf',fileRevision='r',rev=1,seq=data['seq'])}
            return r.fulfill(json=dict(ok=True,data=data),headers=headers)
        if action=='file':
            replies.append(req)
            payload=dict(mime='application/pdf',revision='r',name='sample.pdf',
                         base64='JVBE' if len(replies)==1 else 'JVBERi0=')
            return r.fulfill(json=dict(ok=True,data=payload),headers=headers)
        return route(r)
    page.route('**/*',recovery_route)
    page.goto('https://app.test/')
    page.locator('.v7-person').first.click()
    ready="V7.isMember()&&!V7.busy&&!V7.syncing"
    page.wait_for_function(ready)
    run=page.evaluate
    # A failed replacement must roll back both deletion and insertion.
    run("""async()=>{const saved=await CAStore.get('private:state');
      try{await CAStore.savePrivate(null,{queue:[()=>{}]},true)}catch(e){return}
      throw Error('expected a cloning failure')}""")
    assert run("(async()=>!!(await CAStore.get('private:state')).session)()")
    page.context.set_offline(True)
    page.wait_for_function('!navigator.onLine')
    run("V7.submit([V7.edit('exp','exp',{note:'行動版'})])")
    queue="async()=> (await CAStore.get('private:state')).queue"
    opid=run(queue)[0]['opId']
    assert not mutations
    assert run("V7.preparePageUpdate()")
    page.reload()
    page.wait_for_function(ready)
    assert run("V7.data().records.exp.exp.note")== '行動版'
    page.context.set_offline(False)
    page.wait_for_function("document.querySelector('#v7-status').innerText.includes('失敗')")
    assert run(queue)[0]['opId']==opid==mutations[0]['opId']
    page.reload()
    page.wait_for_function("V7.isMember()&&!V7.syncing&&V7.data()?.records.exp.exp.rev===2&&document.querySelector('#v7-status').innerText.includes('已同步')")
    assert not run(queue)
    assert len(mutations)==1
    assert run("V7.data().records.exp.exp.note")== '行動版'
    print('Atomic recovery, offline update, reconnect and lost mutation reply passed')
    upload="V7.upload('tickets','t',new File(['%PDF-'],'test.pdf',{type:'application/pdf'}))"
    # The form returns after the atomic local save, before the upload.
    assert run(upload)
    page.wait_for_function("V7.pendingAttachment('tickets','t')?.state==='retry'&&!V7.syncing")
    pending_id=run("V7.pendingAttachment('tickets','t').opId")
    assert len(uploads)==1 and pending_id==uploads[0]['opId']
    page.reload()
    page.wait_for_function(ready)
    run("id=>V7.pendingAction(id,'retry')",pending_id)
    page.wait_for_function("!V7.pendingAttachment('tickets','t')&&!V7.syncing")
    assert len(uploads)==2 and all(uploads[0][k]==uploads[1][k] for k in ['fileId','opId','base64'])
    run("V7.toggleTicket('t')")
    assert not run("V7.hasTicket('t')")
    run("V7.toggleTicket('t')")
    assert run("V7.hasTicket('t')")
    run("""async()=>{const k='private:file:'+V7.data().records.tickets.t.fileId;
      const f=await CAStore.get(k);f.bytes=new TextEncoder().encode('xxxxx').buffer;
      await CAStore.put(k,f)}""")
    page.reload()
    page.wait_for_function(ready)
    assert not run("V7.hasTicket('t')")
    print('Upload identity, truncated file and same-size corruption checks passed')
    page.context.set_offline(True)
    page.wait_for_function('!navigator.onLine')
    expense=dict(title='午餐',type='餐飲',card='現金',date='2027-02-24',currency='TWD',
                 amount=100,rate=1,payer='m1',shares={'m1':10000},note='',fileIds=[])
    run("p=>V7.submit([V7.edit('expenses','e1',p)])",expense)
    page.once('dialog',lambda d:d.dismiss())
    assert '已取消' in run("p=>V7.submit([V7.edit('expenses','e2',p)]).catch(e=>e.message)",expense)
    assert len(run(queue))==1
    run("window.savePrivate=CAStore.savePrivate;CAStore.savePrivate=async()=>{throw new DOMException('full','QuotaExceededError')};true")
    page.once('dialog',lambda d:d.accept())
    run("V7.discardLast()")
    assert run("!!V7.data().records.expenses.e1")
    assert '空間不足' in run("V7.submit([V7.edit('exp','exp',{note:'quota'})]).catch(e=>e.message)")
    assert run("V7.data().records.exp.exp.note")=='行動版'
    run("CAStore.savePrivate=window.savePrivate;true")
    assert len(run(queue))==1
    assert not errors,errors
    print('Duplicate expense prompt and storage failure rollback passed')
    run('''async()=>{const state=await CAStore.get('private:state');
        state.session.expires=1;await CAStore.put('private:state',state)}''')
    page.reload()
    page.wait_for_selector('.v7-person')
    assert run("async()=>!(await CAStore.get('private:state'))")
    held="async()=> (await CAStore.get('private:recovery')).queue"
    assert len(run(held))==1
    page.context.set_offline(False)
    page.locator('.v7-person').first.click()
    page.wait_for_function(ready)
    assert run("!!V7.data().records.expenses.e1")
    assert len(run(queue))==1
    assert run("async()=>!(await CAStore.get('private:recovery'))")
    assert not errors,errors
    print('Expired login and original member recovery passed')
    browser.close()
