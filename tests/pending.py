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
# The simulated service rejects two independent records. Never touch the live API.
def service(r):
    if r.request.method!='POST' or r.request.post_data_json.get('action')!='mutate':
        return route(r)
    op=r.request.post_data_json['op']
    assert not set(op).intersection({'original','failure','uncertain'})
    sent.append(op)
    e=op['edits'][0]
    k,i=e['kind'],e['id']
    if e['patch'].get('note')=='reject':
        reply=dict(ok=False,code='SHEET_CONFLICT',message='[note] 備註需修正')
    else:
        data['seq']+=1
        row=records[k][i]
        row.update(e['patch'])
        row.update(seq=data['seq'],rev=row['rev']+1)
        reply=dict(ok=True,data=dict(seq=data['seq'],records={k:{i:row}},events=[]))
    r.fulfill(json=reply,headers={'Access-Control-Allow-Origin':'*'})
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    page=browser.new_page(viewport={'width':375,'height':760},is_mobile=True,has_touch=True,service_workers='block')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',service)
    page.set_default_timeout(4500)
    page.goto('https://app.test/')
    page.locator('.v7-person').first.click()
    run=page.evaluate
    ready='V7.isMember()&&!V7.busy&&!V7.syncing'
    page.wait_for_function(ready)
    queue="async()=> (await CAStore.get('private:state')).queue"
    def submit(k,note):
        run("([k,note])=>V7.submit([V7.edit(k,k==='todo'?'a':k,{note})])",[k,note])
    page.context.set_offline(True)
    page.wait_for_function('!navigator.onLine')
    submit('exp','reject')
    submit('food','reject')
    submit('todo','ok')
    submit('hotel','first')
    submit('hotel','next')
    run('V7.openSettings()')
    assert page.locator('.pending-row').nth(3).locator('[data-settings-key^="discard-"]').count()==0
    run("id=>V7.pendingAction(id,'discard')",run(queue)[3]['opId'])
    assert len(run(queue))==5
    page.once('dialog',lambda d:d.accept())
    page.locator('.pending-row').nth(4).locator('[data-settings-key^="discard-"]').click()
    page.wait_for_function(ready)
    assert len(run(queue))==4
    page.context.set_offline(False)
    page.locator('.pending-row').filter(has_text='備註需修正').nth(1).wait_for()
    page.wait_for_function(ready)
    assert [a['edits'][0]['kind'] for a in sent]==['exp','food','todo','hotel']
    assert all(op.get('failure') for op in run(queue))
    assert '備註需修正' in page.inner_text('#v7-settings-body')
    page.locator('.pending-row').nth(1).get_by_text('重試',exact=True).click()
    page.wait_for_function(ready)
    assert len(sent)==5 and sent[-1]['opId']==sent[1]['opId']
    page.locator('.pending-row').first.get_by_text('編輯',exact=True).click()
    assert page.input_value('#vf-note')=='reject'
    page.fill('#vf-note','已修正')
    page.click('#v7-editor-save')
    page.wait_for_function("!V7.syncing&&!V7.busy&&!document.querySelector('#v7-editor.open')&&rec('exp','exp').note==='已修正'")
    assert len(sent)==6 and sent[-1]['opId']!=sent[0]['opId']
    assert records['exp']['exp']['note']=='已修正'
    run('V7.openSettings()')
    page.once('dialog',lambda d:d.accept())
    page.locator('.pending-row').first.get_by_text('撤銷',exact=True).click()
    page.wait_for_function(ready)
    assert not run(queue)
    run('V7.closeSettings()')
    page.context.set_offline(True)
    page.wait_for_function('!navigator.onLine')
    submit('exp','first')
    submit('food','second')
    submit('hotel','third')
    run('V7.openSettings()')
    page.once('dialog',lambda d:d.accept())
    page.locator('.pending-row').nth(1).get_by_text('撤銷',exact=True).click()
    page.wait_for_function(ready)
    assert [op['edits'][0]['kind'] for op in run(queue)]==['exp','hotel']
    assert not errors,errors
    print('Independent sends, targeted retry, repair, dependencies and middle removal passed')
    browser.close()
