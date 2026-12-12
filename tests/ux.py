"""Run with python tests/mobile.py and Playwright Chromium. All requests intercepted."""
import shutil
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
members = [dict(id='m'+str(i), label='旅伴'+str(i)) for i in range(1,5)]
day = dict(main='vancouver', match=[], display='溫哥華')
meta = dict(members=members, days={'Day1':day}, startDate='2027-02-24', cadTwdRate=22.965,priceColumns=True)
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
events.extend(dict(events[-1],seq=i,opId='op-'+str(i),title='紀錄'+str(i)) for i in range(4,32))
data['seq']=31
meta['days']['Day2']=day
records['food'].update({str(i):dict(record,id=str(i),region='班夫',category='麵食',checked=True) for i in range(14)})
records['hotel']['hotel']['ticketIds']=['t']
records['plans']={'pl':dict(id='pl',rev=1,seq=1,day='Day1',slot='早',title='第一站',meta='',order=1,editor='m1',source='自訂',state='pending',address='',sourceId='',ticketIds=['t'],reason='',start='',end='',timezone='')}
records['wardrobe']={'w':dict(id='w',rev=1,seq=1,name='外套',category='外套',owner='m1',note='',borrowers=[],image='',fileId='',createdAt='')}
records['expenses']={'e':dict(id='e',rev=1,seq=1,title='交通',type='交通',card='',date='2027-02-24',currency='TWD',amount=128,rate=1,payer='m1',shares={'m1':12800},note='',fileIds=[])}
records['expenses']['bus']=dict(records['expenses']['e'],id='bus',title='接送',amount=1200,payer='m3',shares={'m1':40000,'m2':40000,'m3':0,'m4':40000})
records['expenses']['odd']=dict(records['expenses']['bus'],id='odd',title='不均分',payer='m1',shares={'m1':30000,'m2':50000,'m3':0,'m4':40000})
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    page=browser.new_page(viewport={'width':360,'height':740},is_mobile=True,has_touch=True,service_workers='block')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',route)
    page.set_default_timeout(3000)
    page.goto('https://app.test/')
    page.locator('.v7-person').first.click()
    page.wait_for_function("V7.isMember()&&!V7.busy&&!V7.syncing")
    run=page.evaluate
    run("V7.openSettings();V7.openActivity()")
    page.click('[data-settings-key=more]')
    assert '旅伴異動' in page.inner_text('#v7-settings-body')
    run("V7.closeSettings();switchTab('tickets')")
    assert all(t in page.inner_text('#app') for t in ('住宿 · 測試','第一站'))
    assert page.get_attribute('.ticket-status','aria-label')=='尚無附件'
    assert not page.locator('.ticket-card [onclick*="toggleTicket"]').count()
    page.click('.ticket-status')
    assert '尚無附件' in page.inner_text('#toast')
    run("switchTab('food');setTripFilter('category','測試');setTripFilter('region','班夫')")
    assert run("tripFilter.category==='ALL' && document.querySelectorAll('.trip-list-card').length===14")
    run("scrollTo(0,500)")
    page.wait_for_timeout(400)
    run("switchTab('exp');switchTab('food')")
    assert run("scrollY>350 && tripFilter.region==='班夫'")
    run("switchTab('food')")
    assert run('scrollY===0')
    page.context.set_offline(True)
    page.wait_for_function('!navigator.onLine')
    def save():
        page.click('#v7-editor-save')
        page.wait_for_selector('#v7-editor',state='hidden')
    run("switchTab('todo');editTodo('a')")
    page.once('dialog',lambda d:d.accept())
    page.click('#v7-editor .sheet-btn-danger')
    page.wait_for_selector('#toast button')
    assert run('V7.data().records.todo.a.deleted')
    page.click('#toast button')
    page.wait_for_function("!V7.data().records.todo.a.deleted&&!V7.busy")
    run("editTodo('a')")
    page.fill('#vf-due','2027-02-25')
    page.fill('#vf-dueText','付款')
    save()
    assert run("rec('todo','a').due==='2027-02-25 · 付款'")
    run("switchTab('exp');editTrip('exp','exp')")
    def mode(name):
        page.click('[name=priceMode][value='+name+'] + span')
    mode('TWD')
    page.fill('#vf-twd','200')
    mode('CAD')
    assert page.input_value('#vf-cad')=='76'
    mode('TWD')
    assert page.input_value('#vf-twd')=='200'
    save()
    assert run("rec('exp','exp').twd===200 && rec('exp','exp').cad===0")
    run("editTrip('exp','exp')")
    mode('free')
    page.fill('#vf-note','公園')
    save()
    assert run("tripMode(rec('exp','exp'))==='free' && rec('exp','exp').note==='公園' && rec('exp','exp').priceMode==='free'")
    run("editTrip('exp','exp')")
    mode('unknown')
    save()
    assert run("tripMode(rec('exp','exp'))==='unknown' && rec('exp','exp').note==='公園'")
    run("switchTab('hotel');editTrip('hotel','hotel')")
    assert run("document.querySelector('#v7-editor-form').scrollTop===0")
    page.fill('#vf-checkIn','2027-02-27')
    page.fill('#vf-checkOut','2027-03-02')
    assert page.input_value('#vf-nights')=='3'
    for width in [320,375,390,414,430,768]:
        page.set_viewport_size({'width':width,'height':740})
        assert run('''["checkIn","checkOut"].every(name=>{
          const input=document.getElementById("vf-"+name);
          return Math.abs(input.offsetWidth-input.parentElement.clientWidth)<=1 &&
           input.form.scrollWidth<=input.form.clientWidth+1;
        })'''),width
    page.set_viewport_size({'width':360,'height':740})
    run("closeEditor();switchTab('itinerary');editPlan('pl')")
    page.select_option('#vf-day','Day2')
    save()
    assert run("rec('plans','pl').day==='Day2'")
    # Imported Sheet formulas return every member, including zero amounts.
    run("switchTab('expenses')")
    card='.exp-card[data-record-id="bus"] .exp-meta'
    assert page.inner_text(card).split('分攤：')[1]=='旅伴1、旅伴2、旅伴4',page.inner_text(card)
    assert run("M.totals(V7.data()).s.m3.spent===0 && M.totals(V7.data()).s.m3.settle===120000")
    run("editExpense('bus')")
    assert page.input_value('#vf-payer')=='m3'
    assert page.input_value('#vf-splitMode')=='equal'
    assert page.locator('[name=who]:checked').evaluate_all('els=>els.map(e=>e.value)')==['m1','m2','m4']
    assert page.inner_text('[data-share=m3]')=='不參與分攤'
    page.fill('#vf-amount','1500')
    assert all(page.inner_text('[data-share='+x+']')=='NT$ 500' for x in ['m1','m2','m4'])
    page.fill('#vf-amount','1200')
    page.fill('#vf-note','接送費')
    save()
    assert run("async () => (await CAStore.get('private:state')).queue.at(-1).edits[0].patch")=={'note':'接送費'}
    run("editExpense('odd')")
    assert page.input_value('#vf-splitMode')=='custom'
    assert page.locator('[name=who]:checked').count()==3
    run("closeEditor();editExpense()")
    assert page.locator('[name=who]:checked').count()==4
    page.keyboard.press('Shift+Tab')
    assert run("document.activeElement.id==='v7-editor-save'")
    page.select_option('#vf-currency','TWD')
    page.fill('#vf-amount','100')
    page.select_option('#vf-splitMode','custom')
    page.fill('[name=share-m1]','150')
    assert '已超出 NT$ 50' in page.inner_text('#expense-balance')
    run("closeEditor();setExpFilter('payer','旅伴1')")
    assert '篩選小計' in page.inner_text('#filters')
    run("switchTab('wardrobe');setWFilter('owner','旅伴2')")
    assert '清除篩選' in page.inner_text('#app')
    run("switchTab('packing');editPacking()")
    page.fill('#vf-title','防風衣物')
    page.click('.form-picker summary')
    page.click('.form-picker-options button:last-child')
    assert page.input_value('#vf-title')=='防風衣物'
    page.click('[data-use-name]')
    assert page.input_value('#vf-title')=='外套'
    run("closeEditor();V7.meta().cadTwdRate=null;editExpense()")
    assert page.input_value('#vf-rate')=='' and '請輸入交易匯率' in page.inner_text('#expense-rate-source')
    run("closeEditor()")
    page.set_viewport_size({'width':320,'height':680})
    for k in ('food','exp','hotel','todo','packing','expenses','itinerary','tickets','wardrobe'):
        run('k=>switchTab(k)',k)
        assert run('document.body.scrollWidth<=innerWidth'),k
    assert not errors,errors
    browser.close()
    print('Mobile UX and offline edit checks passed')
