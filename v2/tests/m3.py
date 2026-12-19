"""Synthetic devices in isolated Chromium contexts only. Run after vite preview on 4178."""
from playwright.sync_api import sync_playwright
import os,json,io,wave,math,struct,pathlib
url='http://localhost:4178/'
out=pathlib.Path(os.getenv('HEART_SHOTS','/tmp/heart-m3'))
out.mkdir(parents=True,exist_ok=True)
errors=[]
def new(mode='allow'):
 global p
 c=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=2,locale='zh-CN',permissions=['camera','microphone'] if mode=='allow' else [])
 p=c.new_page()
 p.set_default_timeout(5000)
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("""window.tracks=[];window.requests=0
 const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
 navigator.mediaDevices.getUserMedia=async opts=>{
 requests++
 const mode='"""+mode+"""'
 if(mode!=='allow')throw new DOMException('device',mode==='missing'?'NotFoundError':'NotAllowedError')
 const stream=await original(opts)
 tracks.push(...stream.getTracks())
 return stream
 }""")
 p.goto(url);p.wait_for_selector('.send:enabled')
def l(s):return p.locator(s)
def click(t):p.get_by_text(t,exact=True).filter(visible=True).last.click()
def btn(t):p.get_by_role('button',name=t,exact=True).last.click()
def shot(t):
 p.evaluate('document.activeElement.blur()')
 p.wait_for_timeout(280)
 p.screenshot(path=str(out/(t+'.png')))
def wait(s):p.wait_for_selector(s)
def gone(s):p.wait_for_selector(s,state='detached')
def done():click('完成');gone('.phone-book .content section input[type=number]')
def phone():btn('电话');wait('.dial-grid')
def hold(cancel=False):
 pos=l('.hold').bounding_box()
 x,y=pos['x']+35,pos['y']+22
 p.mouse.move(x,y);p.mouse.down()
 if not cancel:wait('.wave')
 p.wait_for_timeout(700)
 if cancel:p.mouse.move(x,y-90)
 else:shot('record')
 p.mouse.up()
 p.wait_for_timeout(300)
def released():
 p.wait_for_function('tracks.every(t=>t.readyState==="ended")')
def audio(name):
 f=io.BytesIO()
 with wave.open(f,'wb') as wav:
  wav.setnchannels(1);wav.setsampwidth(2);wav.setframerate(16000)
  wav.writeframes(b''.join(struct.pack('<h',int(2000*math.sin(i/10))) for i in range(32000)))
 return dict(name=name+'.wav',mimeType='audio/wav',buffer=f.getvalue())
def export():
 btn('设置');click('数据与备份')
 with p.expect_download() as d:click('完整备份')
 return json.loads(d.value.path().read_text())
def import_data(data):
 btn('设置');click('数据与备份')
 l('input[type=file]').set_input_files(dict(name='test.json',mimeType='application/json',buffer=json.dumps(data).encode()))
 with p.expect_navigation():click('确认导入')
 wait('.send:enabled')
def end():
 click('挂断');gone('.call');released()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium',args=['--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required'])
 new()
 phone();shot('phone')
 click('声音收藏馆')
 l('.upload input').set_input_files([audio('晚安'),audio('早上好')])
 wait('.sound-row')
 l('.sound-name').first.click();click('主动消息')
 l('.phone-book input[list]').fill('日常')
 l('.phone-book textarea').fill('晚安。')
 click('保存')
 l('.sound-row button[aria-label=收藏素材]').first.click()
 l('.sound-row button[aria-label=播放素材]').first.click()
 wait('.sound-row .lucide-pause')
 shot('library')
 l('.sound-row button[aria-label=播放素材]').first.click()
 btn('返回');click('语音设置')
 click('松开后先试听')
 l('.phone-book input[type=number]').nth(1).fill('100')
 l('.phone-book input[type=number]').nth(2).fill('100')
 done();click('通话设置')
 for i,v in enumerate(['100','0.4','0.4']):l('.phone-book input[type=number]').nth(i).fill(v)
 done();btn('返回')
 assert p.evaluate('requests')==0
 btn('语音输入');hold(True);released()
 assert not l('.voice-bubble').count()
 hold();released();btn('试听语音');btn('发送语音')
 p.wait_for_function("document.querySelectorAll('.voice-bubble').length===2",timeout=6500)
 wait('[aria-label=未播放]');l('.voice-bubble').last.click()
 gone('[aria-label=未播放]');shot('voices')
 print('batch import, recording, slide cancel, preview, playback, unread OK')
 phone();click('微信语音')
 wait('.device-row');shot('wechat');end()
 phone();assert not p.get_by_text('iPhone 电话',exact=True).count();btn('返回')
 phone();click('视频通话')
 wait('.device-row')
 assert p.evaluate('tracks.filter(t=>t.kind==="video").length')==0
 btn('摄像头');btn('麦克风')
 wait('.pip video')
 p.wait_for_function('tracks.filter(t=>t.readyState==="live").length===2')
 btn('镜像');l('.pip').dblclick();wait('.wide video')
 btn('最小化');wait('.float-call')
 btn('设置');shot('mini')
 p.wait_for_timeout(1100)
 btn('返回通话');assert l('.call-id').inner_text().find('00:00')<0
 end();btn('返回')
 print('camera, microphone, mirror, swap, minimize, switch page, release OK')
 phone();click('主动来电');click('视频来电')
 l('.phone-book input[type=number]').last.fill('4')
 click('来电测试');wait('.call');shot('incoming')
 click('拒接');gone('.call')
 click('来电测试');click('接听');wait('.device-row')
 shot('video');end()
 l('.phone-book input[type=number]').last.fill('1')
 click('来电测试');wait('.call');gone('.call');done();btn('返回')
 wait('article.me');wait('article.other')
 assert '未接来电' in l('.feed').inner_text()
 l('.voice-bubble').last.click();wait('.call')
 click('取消');gone('.call')
 data=export()
 assert any(m.get('call',{}).get('result')=='已拒接' for m in data['messages'])
 assert len(data['archive']['files'])==3
 assert 'base64' not in json.dumps(data['messages'])
 new();import_data(data);wait('.voice-bubble')
 assert export()==data
 print('simulated incoming, reject, missed, callback, Blob backup round trip OK')
 for mode in ['deny','missing']:
  new(mode);import_data(data);phone();click('视频通话');wait('.device-row')
  btn('摄像头');wait('text=摄像头不可用，已切回头像')
  btn('麦克风');wait('text=麦克风不可用，可继续通话');end()
  assert p.evaluate('requests')==2
 print('denied permission and unavailable camera fallback OK')
 new('deny')
 btn('语音输入')
 l('.hold').hover()
 p.mouse.down()
 wait('text=/麦克风权限已被拒绝|浏览器或系统未授予麦克风权限/')
 p.mouse.up()
 assert p.evaluate('requests')==1
 print('chat recording permission denial diagnosis OK')

 assert not errors,errors
