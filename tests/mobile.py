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
records['tickets']={'t':dict(id='t',rev=1,seq=1,title='測試票',uploader='m1',origin='drive',fileId='',category='其他',date='',note='',bookingCode='',createdAt='')}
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
    assert '來源：雲端導入' in page.inner_text('#app')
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
    print('Mobile quote, payload, close guard, history, source, food and hotel votes passed')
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
    interval(120)
    assert run("!!kept&&kept===document.querySelector('.trip-list-card')")
    data['seq']=4
    events.append(dict(events[-1],seq=4,time=run('Date.now()'),opId='op-y'))
    run("V7.sync(true)")
    interval(30)
    for seconds in (900,30):
        page.once('dialog',lambda dialog:dialog.accept())
        run("V7.toggleLowData()")
        interval(seconds)
    run("window.offset+=310000; V7.sync(true)")
    interval(300)
    print('Partial rendering and adaptive sync passed')
    browser.close()
