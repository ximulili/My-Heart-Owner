"""Exercise the avatar interactions using the standalone build and disposable IndexedDB."""
import json
import subprocess
from playwright.sync_api import sync_playwright

plan = json.loads(subprocess.check_output([
    'node', '--experimental-strip-types', '--input-type=module', '-e',
    "import {settings} from './src/pulse.ts';const p=settings();"
    "p.triggers[0].enabled=true;p.actions[0].enabled=false;p.actions[2].enabled=true;"
    "p.catchup=true;console.log(JSON.stringify(p));",
]))

with sync_playwright() as w:
    browser = w.chromium.launch(executable_path='/usr/bin/chromium')
    tab = browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,accept_downloads=True)
    tab.set_default_timeout(6000)
    tab.route('http://localhost:9910/',lambda r:r.fulfill(path='/workspace/Heart-M3.1.html',content_type='text/html'))
    tab.goto('http://localhost:9910/')
    def back():
        tab.get_by_role('button',name='返回',exact=True).filter(visible=True).last.tap()
    def save_profile(index,name):
        tab.locator('.portrait').wait_for()
        tab.locator('.content section input').nth(index).fill(name)
        tab.get_by_text('完成',exact=True).tap()
        back()
    tab.locator('.identity-name').tap()
    save_profile(2,'小白')
    tab.get_by_role('button',name='双方状态栏').tap()
    tab.get_by_role('button',name='我的头像').tap()
    save_profile(0,'Matilda')
    def open_panel(selector='.identity-avatar'):
        tab.locator(selector).tap()
        panel=tab.get_by_role('dialog',name='选择互动动作')
        panel.wait_for()
        return panel
    def act(first,second):
        panel=open_panel()
        panel.get_by_text(first,exact=True).tap()
        panel.get_by_text(second,exact=True).tap()
    panel=open_panel()
    assert panel.locator('nav').count()==0
    tab.screenshot(path='/workspace/Heart-互动面板.png')
    panel.get_by_text('拍一拍',exact=True).tap()
    panel.get_by_text('轻拍头顶',exact=True).wait_for()
    tab.screenshot(path='/workspace/Heart-互动方式.png')
    panel.get_by_text('轻拍头顶',exact=True).tap()
    pat='Matilda拍了拍小白的头顶。'
    tab.get_by_text(pat,exact=True).first.wait_for()
    assert tab.locator('.identity .motion-built0').count()==1
    tab.screenshot(path='/workspace/Heart-我拍一拍.png')
    tab.locator('.identity-avatar').dblclick()
    tab.wait_for_function("document.querySelectorAll('.interaction-message').length===2")
    tab.wait_for_timeout(340)
    assert tab.locator('.interaction-panel').count()==0
    tab.locator('footer textarea').fill('晚安')
    tab.get_by_role('button',name='发送').tap()
    tab.locator('article.me').wait_for()
    tab.locator('article.me').get_by_role('button',name='我的头像').tap()
    tab.locator('.portrait').wait_for()
    back();back()
    # Seed one existing bot message and an overdue M2.2 trigger in the disposable DB.
    tab.evaluate("""plan => new Promise((resolve,reject)=>{
      const r=indexedDB.open('HeartV2Preview31');
      r.onsuccess=()=>{
        const db=r.result,tx=db.transaction(['rules','clock','messages'],'readwrite');
        tx.objectStore('rules').put(plan,'current');
        const clock=tx.objectStore('clock');
        const req=clock.get('current');
        req.onsuccess=()=>{const c=req.result;c.streak=0;
          c.schedules[0].next=Date.now()-500;c.schedules[0].id='avatar-test';
          clock.put(c,'current');
        };
        tx.objectStore('messages').put({seq:200,side:'other',text:'晚安',media:'',ts:Date.now(),read:true,ids:[]});
        tx.oncomplete=()=>{db.close();resolve()};tx.onerror=reject;
      };r.onerror=reject;
    })""",plan)
    tab.reload()
    tab.get_by_text('小白轻轻戳了戳Matilda的脸颊。',exact=True).wait_for()
    assert tab.locator('[data-interaction-avatar=me].motion-built1').count()>0
    tab.screenshot(path='/workspace/Heart-小白戳一戳.png')
    panel=open_panel('article.other button[aria-label=小白头像]')
    panel.get_by_text('拍一拍',exact=True).wait_for()
    panel.get_by_role('button',name='关闭互动面板').tap()
    act('戳一戳','戳戳额头')
    tab.get_by_text('Matilda轻轻戳了戳小白的额头。',exact=True).wait_for()
    act('牵手','牵牵手')
    tab.get_by_text('Matilda牵起了小白的手。',exact=True).wait_for()
    assert tab.locator('.identity .motion-built5').count()==1
    tab.emulate_media(reduced_motion='reduce')
    act('抱抱','轻轻抱抱')
    tab.get_by_text('Matilda抱了抱小白。',exact=True).wait_for()
    assert tab.locator('.identity .avatar').evaluate('e=>getComputedStyle(e).animationName')=='none'
    tab.locator('.identity-name').tap()
    save_profile(2,'白厄')
    tab.reload()
    tab.get_by_text(pat,exact=True).first.wait_for()
    tab.get_by_role('button',name='设置',exact=True).tap()
    tab.get_by_text('数据与备份',exact=True).tap()
    with tab.expect_download() as download:
        tab.get_by_text('完整备份',exact=True).tap()
    data=json.loads(download.value.path().read_text())
    saved=next(m['interaction'] for m in data['messages'] if m['text']==pat)
    assert saved==dict(actionId='built0',actionType='拍一拍',method='轻拍头顶',
                       fromName='Matilda',toName='小白',text=pat,ts=saved['ts'],**{'from':'me','to':'other'})
    restored=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    restored.route('http://localhost:9910/',lambda r:r.fulfill(path='/workspace/Heart-M3.1.html',content_type='text/html'))
    restored.goto('http://localhost:9910/')
    restored.get_by_role('button',name='设置',exact=True).tap()
    restored.get_by_text('数据与备份',exact=True).tap()
    restored.locator('input[type=file]').set_input_files({'name':'heart.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
    with restored.expect_navigation():
        restored.get_by_text('确认导入',exact=True).tap()
    restored.get_by_text(pat,exact=True).first.wait_for()
    print('Avatar routes, shortcuts, both animation targets, scheduler, persistence and backup fields PASS')
