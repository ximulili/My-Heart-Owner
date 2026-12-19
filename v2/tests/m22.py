"""M2.2 browser integration. Fresh profile, local preview, synthetic event clocks."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path(os.getenv('HEART_SHOTS','/tmp/heart-m22'))
out.mkdir(exist_ok=True,parents=True)
url='http://localhost:4178/'
errors=[]
def open_page(c):
 page=c.new_page()
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_default_timeout(4500)
 page.goto(url)
 page.wait_for_selector('.send:enabled')
 return page
def btn(t):p.get_by_role('button',name=t,exact=True).last.click()
def click(t):p.get_by_text(t,exact=True).filter(visible=True).last.click()
def fill(name,text):p.get_by_label(name,exact=True).fill(text)
def shot(title):
 p.evaluate('document.activeElement.blur()')
 p.wait_for_timeout(340)
 assert p.evaluate('document.documentElement.scrollWidth===390')
 p.screenshot(path=str(out/(title+'.png')))
def data(page,key):
 return page.evaluate("""key=>new Promise(ok=>{
 const r=indexedDB.open('HeartV2')
 r.onsuccess=()=>{const req=r.result.transaction(key).objectStore(key).getAll();req.onsuccess=()=>{ok(req.result);r.result.close()}}
 })""",key)
def dump():
 btn('设置');click('数据与备份')
 with p.expect_download() as d: click('完整备份')
 return json.loads(d.value.path().read_text())
def restore(x):
 btn('设置');click('数据与备份')
 p.locator('input[type=file]').set_input_files({'name':'test.json','mimeType':'application/json','buffer':json.dumps(x).encode()})
 with p.expect_navigation():click('确认导入')
 p.wait_for_selector('.send:enabled')
def back():btn('返回')
def expire():
 p.evaluate("""()=>new Promise(ok=>{let r=indexedDB.open('HeartV2');r.onsuccess=()=>{
 const t=r.result.transaction(['clock','rules'],'readwrite'), c=t.objectStore('clock'),a=t.objectStore('rules')
 const x=c.get('current'),y=a.get('current')
 x.onsuccess=()=>{let v=x.result;v.streak=0;v.lastKinds.fill(0);v.schedules[0].next=Date.now()-60000;v.schedules[0].id='offline1';c.put(v,'current')}
 y.onsuccess=()=>{let v=y.result;v.triggers[0].enabled=true;v.burst=[1,1];a.put(v,'current')}
 t.oncomplete=()=>{r.result.close();ok()}
 }})""")
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium')
 def context():return b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True,locale='zh-CN')
 c=context()
 p=open_page(c)
 restore({'_type':'heart-full','version':1,'meStatus':{'mood':'开心','weather':'晴','doing':'在路上'},'mottoPool':['追一场日落'],'statusPool':[{'id':'1','type':'weather','text':'小雨'}]})
 btn('双方状态栏')
 assert '在路上' in p.locator('.heart-strip').inner_text()
 btn('刷新状态')
 p.wait_for_function("document.querySelectorAll('.heart-strip span').length===7")
 first=data(p,'clock')[0]['currentStatus']
 p.reload();btn('双方状态栏')
 assert data(p,'clock')[0]['currentStatus']==first
 btn('设置');click('双方状态')
 click('默认展开');click('我的状态')
 p.locator('.pulse-settings label').filter(has_text='期待').locator('input').check()
 back();click('状态词库');click('批量导入')
 p.get_by_placeholder('每行一个状态').fill('惬意\n雀跃')
 click('导入到心情');shot('words');back();shot('status-settings');click('完成')
 click('站内通知');p.locator('.pulse-settings input[type=number]').fill('20')
 shot('notifications');click('完成')
 click('主动互动')
 shot('active')
 click('主动消息字卡');p.locator('.pulse-settings select').select_option(label='独立字卡库')
 p.locator('.pulse-settings textarea').fill('想和你一起走走。\n搭档，今天过得怎么样？\n想你了。')
 for field in ['最小值','最大值']:
  fill('每轮气泡数'+field,'3');fill('消息间隔（秒）'+field,'0')
 back();click('立即触发测试')
 p.wait_for_function("document.querySelectorAll('.banners button').length===3")
 assert p.locator('.unread').first.inner_text()=='3'
 assert not p.locator('.banner-name small').count()
 assert '文字字卡' not in p.locator('.banners').inner_text()
 assert p.locator('.sender-name').first.inner_text()=='白厄'
 shot('stack')
 p.locator('.banners button').first.click()
 p.wait_for_selector('.pulse-settings',state='detached')
 assert p.locator('.bubble').count()==3
 p.wait_for_timeout(200)
 assert data(p,'clock')[0]['unread']==0
 shot('chat')
 p.reload();p.wait_for_selector('.heart-strip')
 assert '期待' in p.locator('.heart-strip').inner_text()
 assert p.locator('.bubble').count()==3
 print('status import, editing, refresh persistence, banners, unread, click to chat OK')
 btn('设置');click('站内通知');click('隐藏消息内容');click('完成')
 click('主动互动');click('立即触发测试')
 p.wait_for_selector('.banners button')
 assert p.locator('.excerpt').first.inner_text()=='收到一条新消息'
 p.wait_for_timeout(340)
 box=p.locator('.banners button').last.bounding_box()
 p.mouse.move(100,box['y']+45);p.mouse.down();p.mouse.move(100,box['y']-20);p.mouse.up()
 p.wait_for_timeout(400)
 assert p.locator('.banners button').count()==2
 p.locator('.banners button').first.click()
 btn('设置');click('勿扰模式');click('立即开启')
 click('暂停全部主动事件');shot('quiet');click('完成');click('主动互动');click('立即触发测试')
 p.wait_for_selector('.pulse-settings .error')
 assert len(data(p,'messages'))==6
 click('完成');click('勿扰模式');click('立即开启');click('完成');back()
 print('privacy, swipe and DND OK')
 other=open_page(c)
 # Bring two tabs back at once with the same persisted, overdue event.
 for tab in (p,other):
  tab.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))")
 expire()
 for tab in (p,other):
  tab.evaluate("Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))")
 p.wait_for_timeout(350);print('synced',len(data(p,'messages')),p.locator('.bubble').count(),other.locator('.bubble').count(),errors)
 for tab in (p,other):tab.wait_for_function("document.querySelectorAll('.bubble').length===7")
 p.reload();other.reload();p.wait_for_selector('.bubble')
 assert len(data(p,'messages'))==7
 assert data(p,'messages')[-1]['eventId']=='offline1:0'
 print('simulated background & two tabs: exactly one overdue event OK')
 other.close()
 saved=dump()
 p=open_page(context());restore(saved)
 assert dump()==saved
 print('M2.2 backup OK')
 assert not errors,errors
 # Real timer, delayed bubbles across a reload and a locally generated WAV.
 import io,wave
 buf=io.BytesIO()
 with wave.open(buf,'wb') as a:
  a.setnchannels(1);a.setsampwidth(2);a.setframerate(8000);a.writeframes(bytes(1600))
 fixture=saved
 plan=fixture['pulse']['plan']
 clock=fixture['pulse']['clock']
 plan['triggers'][0].update(interval=[0.1,0.1],limit=1)
 plan['burst']=[2,2];plan['gap']=[3,3];plan['notify'].update(hidden=False,seconds=1)
 clock['schedules'][0].update(next=0,last=0,count=0)
 clock['streak']=0
 p=open_page(context());restore(fixture)
 btn('设置');click('站内通知')
 p.locator('.pulse-settings input[type=file]').set_input_files({'name':'test.wav','mimeType':'audio/wav','buffer':buf.getvalue()})
 p.get_by_text('test.wav').wait_for()
 click('试听');click('完成')
 p.wait_for_selector('.banners button',timeout=9000)
 p.wait_for_selector('.banners button',state='detached',timeout=2500)
 assert len(data(p,'clock')[0]['queue'])==1
 p.reload();p.wait_for_function("document.querySelectorAll('.bubble').length===9",timeout=5500)
 assert p.locator('.banners button').count()==0
 assert len(data(p,'clock')[0]['queue'])==0
 sound_save=dump()
 assert sound_save['pulse']['tone'].startswith('data:audio/wav;base64,')
 p=open_page(context());restore(sound_save)
 assert dump()==sound_save
 print('real timer, auto-dismiss, mid-round reload, chat suppression, WAV backup OK')
 assert not errors,errors
