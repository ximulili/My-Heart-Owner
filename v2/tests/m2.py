"""Use fresh contexts and a real IndexedDB v1 database. Requires preview on 4178."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,os
url='http://localhost:4178/'
out=Path(os.getenv('HEART_SHOTS','/tmp/heart-m2'))
out.mkdir(parents=True,exist_ok=True)
errors=[]
def new():
 global p
 p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=2,locale='zh-CN')
 p.set_default_timeout(3500)
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(url)
 p.wait_for_selector('.send:enabled')
def l(css):return p.locator(css)
def click(text):
 p.get_by_text(text,exact=True).filter(visible=True).last.click()
def btn(text):
 p.get_by_role('button',name=text,exact=True).last.click()
def fill(text,value):p.get_by_placeholder(text,exact=True).fill(value)
def tool(title):
 btn('更多功能');click(title)
def settings(title):
 btn('设置');click(title)
def shot(title):
 p.evaluate('document.activeElement.blur()');p.wait_for_timeout(220)
 assert p.evaluate('document.documentElement.scrollWidth===390')
 p.screenshot(path=str(out/(title+'.png')))
def waitchat():
 p.wait_for_selector('.q-screen',state='detached')
 p.wait_for_timeout(130)
def bubbles(n):
 p.wait_for_function('document.querySelectorAll(".bubble").length==='+str(n))
def dump():
 settings('数据与备份')
 with p.expect_download() as dl: click('完整备份')
 return json.loads(dl.value.path().read_text())
def upload(data):
 settings('数据与备份')
 l('input[type=file]').set_input_files({'name':'test.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
 with p.expect_navigation():click('确认导入')
 p.wait_for_selector('.send:enabled')
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium')
 new()
 config=dump()['state']
 config.update({'wait':[0,0],'cards':[dict(id='a',text='晚安。',groupId='g',disabled=False),dict(id='b',text='你好。',groupId='',disabled=False)],'groups':[dict(id='g',name='晚安',color='#e599aa',disabled=False)],'extras':{'pokeActions':[dict(id='old',action='挥挥手',emoji='')]}})
 # Seed the original schema before the first application script runs.
 p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=2,locale='zh-CN')
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_default_timeout(4000)
 p.route('**/seed',lambda r:r.fulfill(content_type='text/html',body='seed'))
 p.goto(url+'seed')
 p.evaluate("""s=>new Promise((ok,no)=>{
 const req=indexedDB.open('HeartV2',1)
 req.onupgradeneeded=()=>{const d=req.result; d.createObjectStore('media');d.createObjectStore('config').put(s,'current');d.createObjectStore('messages',{keyPath:'seq'}).add({side:'other',seq:1,ts:Date.now(),text:'今天想做什么？',ids:[],media:'',read:true})}
 req.onsuccess=()=>{req.result.close();ok()}
 req.onerror=no
 })""",config)
 p.goto(url);bubbles(1)
 btn('更多功能');shot('panel')
 click('自定义提问')
 fill('写下你的问题…','周末一起去哪里？')
 fill('选项 1','去海边');fill('选项 2','逛书店')
 click('批量粘贴');fill('每行一个选项','看日落\n逛花市');click('加入选项')
 click('保存为常用模板');fill('模板名称','周末');click('保存')
 l('.q-screen select').last.select_option(label='多选')
 l('.q-screen input[type=number]').first.fill('2')
 shot('custom')
 l('.q-submit').evaluate('b=>{b.click();b.click()}')
 waitchat();bubbles(3)
 assert len(set(l('.bubble').last.text_content().split('\n')))==2
 tool('是非提问');fill('写下你的问题…','想一起散步吗？')
 l('[aria-label=权重]').nth(1).fill('0');shot('yesno')
 click('发送提问');waitchat();bubbles(5)
 assert l('.bubble').last.inner_text()=='是'
 tool('字卡提问');fill('写下你的问题…','睡前想说什么？')
 l('.q-screen select').select_option(label='指定分组')
 click('晚安');l('.q-screen input[type=number]').first.fill('2')
 click('逐张揭晓')
 l('[aria-label=最短等待]').fill('0.6');l('[aria-label=最长等待]').fill('0.6')
 click('发送提问');waitchat();bubbles(6)
 p.reload();bubbles(8)
 assert l('.bubble').all_inner_texts()[-2:]==['晚安。','晚安。']
 l('.q-open').last.click();click('追加一张');waitchat();bubbles(9)
 l('.q-open').last.click();click('重新抽取');waitchat();bubbles(12)
 print('upgrade, template, custom, yes/no, pending reveal, append, redraw OK')
 tool('反向提问');click('管理问题');click('新建问题')
 fill('写下问题','今天最开心的事是什么？')
 l('.q-screen select').select_option(label='多选')
 click('添加选项');click('添加选项')
 fill('选项 1','晴天');fill('选项 2','散步')
 click('回答后触发普通回复');click('保存')
 p.wait_for_selector('.q-screen select',state='detached')
 btn('返回');click('随机提问');waitchat();bubbles(13)
 p.wait_for_selector('.q-inline');shot('inline');p.reload();bubbles(13)
 l('.q-open').last.click();click('稍后回答')
 settings('问答记录');btn('待回答');l('.q-summary').first.click()
 click('晴天');click('散步');shot('reverse')
 click('发送回答');waitchat();bubbles(15)
 assert l('.bubble').nth(13).text_content()=='晴天\n散步'
 settings('问答记录')
 l('.q-summary').first.click();btn('收藏');fill('写下备注','留作纪念');click('保存备注')
 click('收藏');assert l('.q-summary').count()==1
 click('全部');shot('history')
 btn('返回');btn('返回')
 l('.identity-avatar').click();click('戳一戳');click('戳戳脸颊');waitchat()
 assert '戳了戳' in l('.q-system').last.inner_text()
 l('.identity-avatar').click();assert '→' not in l('.interaction-panel').inner_text();click('更多自定义动作');shot('actions');click('挥挥手');click('挥挥手');waitchat()
 assert '我挥挥手白厄。' in l('.q-system').last.inner_text()
 settings('快捷互动设置');click('抱抱');btn('返回')
 l('.identity-avatar').dblclick();p.wait_for_timeout(400)
 assert '抱了抱' in l('.q-system').last.inner_text()
 l('.identity-name').click();p.wait_for_selector('.portrait');btn('返回');btn('返回')
 print('reverse, notes, favorites, interactions and shortcuts OK')
 data=dump()
 assert len(data['entries'])==5 and data['state']['questions']['shortcut']=='built2'
 new();upload(data);bubbles(15)
 assert dump()==data
 assert not errors,errors
 print('M2 backup restored, PASS')
 # Extend the restored library, then test free text and skip in the chat composer.
 btn('返回');btn('返回')
 settings('反向提问库')
 l('.q-screen section button').first.click()
 click('启用');click('保存')
 click('批量导入');fill('每行一个问题','今天吃什么？\n喜欢什么颜色？')
 l('.q-screen input[list]').fill('生活');click('保存')
 fill('搜索问题','颜色')
 assert l('.q-screen section button').count()==1
 btn('返回');btn('返回')
 tool('反向提问');click('随机提问');p.wait_for_selector('.q-inline')
 fill('写下你的回答…','自由回答');click('发送回答');p.wait_for_selector('.q-inline',state='detached')
 assert l('.bubble').last.text_content()=='自由回答'
 tool('反向提问');click('随机提问');click('跳过')
 p.wait_for_selector('.q-inline',state='detached')
 assert l('.q-system').last.inner_text()=='已跳过问题'
 settings('互动管理');click('新建动作');fill('动作名称','打招呼')
 fill('互动文本','{发起人} 向 {接收人} 挥手')
 click('触发随机回复')
 l('.q-screen input[type=number]').first.fill('100')
 click('保存');click('打招呼');click('取消')
 btn('返回');btn('返回')
 count=l('.bubble').count()
 l('.identity-avatar').click();click('更多自定义动作');click('打招呼');click('打招呼');bubbles(count+1)
 assert l('.q-system').last.inner_text()=='我向白厄挥手。'
 settings('提问设置');click('新建答案组');fill('输入名称','测试组')
 fill('选项 1','A');fill('选项 2','B');click('恢复等概率');click('保存')
 click('测试组')
 p.on('dialog',lambda dialog:dialog.accept())
 click('删除答案组')
 p.wait_for_selector('.q-screen .q-delete',state='detached')
 assert not errors,errors
 print('batch, search, inline free answer, skip, action editor, triggered reply and answer groups OK')
