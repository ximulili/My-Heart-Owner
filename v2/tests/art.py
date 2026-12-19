"""Appearance acceptance, screenshot capture, and persistence tests in disposable Chromium contexts."""
import base64
import json
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright

out=Path('/workspace/Heart-V1-visuals')
out.mkdir(exist_ok=True)
url='http://localhost:4178/'
appearance=['Clear Glass · 清透','Daily · 日常','Cloud · 云端','Midnight · 午夜','他的审美','Corona · 日冕']
ids=['clear','daily','cloud','midnight','his','corona']
settings=json.loads(subprocess.check_output(['node','--experimental-strip-types','--input-type=module','-e',
    "import {defaults} from './src/model.ts';const s=defaults();s.me.name='Matilda';s.other.note='小白';s.auto=false;s.cards=[{id:'one',text:'今晚的风很轻。',groupId:'',disabled:false}];console.log(JSON.stringify(s));"]))
# Tiny opaque image for the upload test only. No wallpaper ships with the app.
pixel=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    tab=browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,device_scale_factor=2,locale='zh-CN')
    tab.set_default_timeout(7000)
    errors=[]
    tab.on('pageerror',lambda error:errors.append(str(error)))
    tab.goto(url)
    tab.locator('.send:enabled').wait_for()
    tab.evaluate("""s=>new Promise((ok,no)=>{
        const open=indexedDB.open('HeartV2');
        open.onerror=no;
        open.onsuccess=()=>{
            const db=open.result,tx=db.transaction(['config','messages'],'readwrite'),m=tx.objectStore('messages');
            tx.objectStore('config').put(s,'current');
            const now=Date.now()-30000;
            const samples=[
              {side:'other',text:'窗外的天慢慢亮起来了。'},
              {side:'me',text:'今天也记得留一点时间给自己。'},
              {side:'other',text:'好。等风停下来，我们去散步。',quote:{sender:'Matilda',text:'今天也记得留一点时间给自己。'}},
              {side:'other',text:'不赶时间。'},
              {side:'me',text:'Matilda拍了拍小白的肩膀。',system:true,actionId:'built0'},
              {side:'me',text:'那就沿着河边慢慢走。'},
              {side:'other',text:'好呀，我在桥那头等你。'}
            ];
            samples.forEach((v,i)=>m.add({ts:now+i*3000,media:'',read:true,ids:[],seq:i+1,...v}));
            tx.oncomplete=()=>{db.close();ok()};tx.onerror=no;
        };
    })""",settings)
    tab.reload()
    tab.get_by_text('好呀，我在桥那头等你。',exact=True).wait_for()
    def button(name):
        return tab.get_by_role('button',name=name,exact=True).filter(visible=True).last
    def open_art():
        button('设置').tap()
        tab.get_by_text('字体与外观',exact=True).tap()
    def close_art():
        button('完成').tap()
        button('返回').tap()
    def screenshot(name):
        tab.wait_for_timeout(170)
        tab.screenshot(path=out/(name+'.png'))
    for index,(name,key) in enumerate(zip(appearance,ids),1):
        open_art()
        button(name).tap()
        assert tab.locator('main').get_attribute('data-theme')==key
        close_art()
        screenshot(f'{index:02d}-{key}')
    open_art()
    button(appearance[0]).tap()
    screenshot('10-appearance')
    for style,desc in [('classic','single'),('capsule','capsule'),('stacked','stacked')]:
        tab.locator('label').filter(has_text='输入栏').locator('select').select_option(style)
        close_art()
        screenshot('07-'+desc if desc=='single' else '08-'+desc if desc=='capsule' else '09-'+desc)
        assert tab.locator('.send').is_visible()
        open_art()
    tab.get_by_text('壁纸',exact=True).tap()
    tab.locator('input[accept="image/*"]').set_input_files(dict(name='test.png',mimeType='image/png',buffer=pixel))
    tab.wait_for_function("document.querySelector('.art-preview .wall-image')?.complete")
    image=tab.locator('.art-preview .wall-image').get_attribute('src')
    button(appearance[3]).tap()
    assert tab.locator('.art-preview .wall-image').get_attribute('src')==image
    close_art()
    tab.reload()
    tab.wait_for_function("document.querySelector('.chat-wall img')?.complete")
    assert tab.locator('main').get_attribute('data-theme')=='midnight'
    assert tab.locator('.chat-wall img').get_attribute('src')==image
    open_art()
    tab.get_by_text('壁纸',exact=True).tap()
    tab.locator('label').filter(has_text='使用壁纸').locator('input').uncheck()
    assert tab.locator('main').get_attribute('data-theme')=='midnight'
    button(appearance[0]).tap()
    close_art()
    # Floating and stacked layouts remain inside the reduced viewport.
    for height in [400,844]:
        tab.set_viewport_size(dict(width=390,height=height))
        tab.locator('footer textarea').focus()
        box=tab.locator('footer').bounding_box()
        assert box['y']+box['height']<=height+1
    tab.locator('footer textarea').blur()
    button('小白头像').tap()
    tab.get_by_role('dialog',name='选择互动动作').wait_for()
    button('关闭互动面板').tap()
    button('太阳追加').tap()
    tab.get_by_text('今晚的风很轻。',exact=True).wait_for()
    button('电话').tap()
    button('微信语音').tap()
    tab.locator('.call').wait_for()
    screenshot('12-call')
    button('最小化').tap()
    tab.locator('.float-call').wait_for()
    button('挂断').tap()
    tab.locator('.float-call').wait_for(state='detached')
    button('设置').tap()
    tab.get_by_text('主动互动',exact=True).tap()
    button('立即触发测试').tap()
    tab.locator('.banners button').first.wait_for()
    screenshot('11-notification')
    # The full backup includes theme settings and local wallpaper bytes.
    button('完成').tap()
    tab.get_by_text('数据与备份',exact=True).tap()
    with tab.expect_download() as dl:
        button('完整备份').tap()
    saved=json.loads(dl.value.path().read_text())
    assert saved['state']['appearance']['selected']=='clear'
    wall=saved['state']['wallpaper']
    assert not wall['enabled'] and any(key==wall['id'] for key,_ in saved['media'])
    fresh=browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True)
    fresh.goto(url)
    fresh.get_by_role('button',name='设置',exact=True).tap()
    fresh.get_by_text('数据与备份',exact=True).tap()
    fresh.locator('input[type=file]').set_input_files(dict(name='appearance.json',mimeType='application/json',buffer=json.dumps(saved).encode()))
    with fresh.expect_navigation():
        fresh.get_by_text('确认导入',exact=True).tap()
    fresh.get_by_text('那就沿着河边慢慢走。',exact=True).wait_for()
    assert fresh.locator('main').get_attribute('data-theme')=='clear'
    fresh.get_by_role('button',name='设置',exact=True).tap()
    fresh.get_by_text('字体与外观',exact=True).tap()
    fresh.get_by_text('壁纸',exact=True).tap()
    fresh.locator('label').filter(has_text='使用壁纸').locator('input').check()
    fresh.locator('.art-preview .wall-image').wait_for()
    assert not errors,errors
    print('Six presets, live preview, independent wallpaper, refresh, keyboard viewport, avatar, manual card, call, notification PASS')
