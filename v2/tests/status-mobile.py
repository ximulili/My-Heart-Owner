"""Mobile acceptance with a disposable legacy IndexedDB and an automatic refresh."""
import json
import subprocess
from playwright.sync_api import sync_playwright

fixture=json.loads(subprocess.check_output(['node','--experimental-strip-types','--input-type=module','-e',"""
import {defaults} from './src/model.ts'; import {settings,ledger} from './src/pulse.ts';
const state=defaults(),p=settings(),c=ledger(),{library,...bar}=p.bar;
const w=(text,category)=>({text,category,icon:'',color:'#465876'});
p.bar={...bar,presence:'在线',randomPresence:true,words:[w('心情不错',0),w('下雪了',1),w('发现了一片云',3)],mine:[w('在路上',2)],seen:[],edited:true};
c.presence='在线';c.status=[w('发现了一片云',3)];state.other.note='小白';
console.log(JSON.stringify({state,p,c}));
"""]))
with sync_playwright() as w:
    browser=w.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=2,accept_downloads=True)
    page.set_default_timeout(7000)
    url='http://localhost:4182/'
    page.goto(url);page.locator('.send:enabled').wait_for()
    page.evaluate("""x=>new Promise((ok,no)=>{
      const r=indexedDB.open('HeartV2');r.onerror=no;r.onsuccess=()=>{
        const db=r.result,t=db.transaction(['config','rules','clock'],'readwrite');
        t.objectStore('config').put(x.state,'current');
        t.objectStore('rules').put(x.p,'current');
        t.objectStore('clock').put(x.c,'current');
        t.oncomplete=()=>{db.close();ok()};t.onerror=no;
      };
    })""",fixture)
    page.reload()
    def button(name):return page.get_by_role('button',name=name,exact=True).filter(visible=True).last
    def text(name):return page.get_by_text(name,exact=True).filter(visible=True).last
    def back():button('返回').tap()
    def open_settings():
        button('设置').tap();text('双方状态').tap()
    def status():return page.locator('.identity-status')
    def row(name):return page.locator('.pulse-settings label').filter(has_text=name)
    def done():button('完成').tap()
    status().get_by_text('在线',exact=True).wait_for()
    status().tap()
    page.locator('.heart-strip').get_by_text('发现了一片云',exact=True).wait_for()
    page.locator('.heart-strip').get_by_text('在路上',exact=True).wait_for()
    assert button('刷新状态').count()==0
    assert button('编辑我的状态').count()==1
    status().tap()
    open_settings();text('状态词库').tap()
    page.get_by_label('当前分类').select_option('日常')
    button('删除状态 在线').tap()
    page.get_by_placeholder('输入分类名称').fill('夜间')
    button('新建分类').tap()
    page.get_by_placeholder('输入分类名称').fill('自定义')
    button('重命名').tap()
    button('添加状态').tap()
    page.get_by_label('状态文字',exact=True).fill('听旧唱片')
    page.get_by_label('图标',exact=True).fill('♪')
    page.get_by_label('状态颜色',exact=True).fill('#365082')
    button('批量导入').tap()
    page.get_by_placeholder('每行一个状态').fill('观察星星\n🌙 晚安')
    button('导入到自定义').tap()
    page.get_by_role('checkbox',name='启用 观察星星',exact=True).uncheck()
    button('删除状态 🌙 晚安').tap()
    page.screenshot(path='/workspace/Heart-统一状态-词库.png')
    back();text('我的状态').tap()
    row('听旧唱片').locator('input').check()
    back()
    assert button('白厄的状态').count()==0
    row('顶部显示').locator('select').select_option('multiple')
    done();back()
    assert '发现了一片云' in status().inner_text()
    status().tap()
    page.screenshot(path='/workspace/Heart-统一状态-聊天.png')
    page.reload()
    status().get_by_text('发现了一片云',exact=True).wait_for()
    button('表情').tap()
    status().get_by_text('正在选择表情包…',exact=True).wait_for()
    button('表情').tap()
    status().get_by_text('发现了一片云',exact=True).wait_for()
    open_settings()
    row('自动刷新').locator('input').check()
    pair=row('刷新间隔').locator('input')
    pair.nth(0).fill('0.1');pair.nth(1).fill('0.1')
    row('从全部分类抽取').locator('input').uncheck()
    for name in ['心情','天气','正在做','个性签名','日常']:
        row(name).locator('input[type=checkbox]').uncheck()
    page.screenshot(path='/workspace/Heart-统一状态-设置.png')
    assert button('立即刷新').count()==0
    done();back()
    page.wait_for_function("document.querySelector('.identity-status')?.innerText.trim()==='♪听旧唱片'",timeout=14000)
    button('设置').tap();text('数据与备份').tap()
    with page.expect_download() as dl:button('完整备份').tap()
    backup=json.loads(dl.value.path().read_text())
    bar=backup['pulse']['plan']['bar']
    assert 'presence' not in bar and 'randomPresence' not in bar
    assert 'presence' not in backup['pulse']['clock']
    assert bar['library']['scope']==['自定义']
    assert all(v['text']!='在线' for v in bar['library']['items'])
    fresh=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    fresh.goto(url);fresh.get_by_role('button',name='设置',exact=True).tap()
    fresh.get_by_text('数据与备份',exact=True).tap()
    fresh.locator('input[type=file]').set_input_files({'name':'status.json','mimeType':'application/json','buffer':json.dumps(backup).encode()})
    with fresh.expect_navigation():fresh.get_by_text('确认导入',exact=True).tap()
    fresh.locator('.identity-status').get_by_text('♪听旧唱片',exact=True).wait_for()
    print('Legacy migration, editable library, personal selection and random-only partner status, scoped automatic refresh, temporary feedback, persistence and backup restore PASS')
