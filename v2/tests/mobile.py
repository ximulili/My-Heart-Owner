"""Run against a production preview on localhost:4178, in fresh browser contexts."""
import json, math, os, pathlib, time
from playwright.sync_api import sync_playwright

out=pathlib.Path(os.getenv('HEART_SHOTS','/tmp/heart-shots'))
out.mkdir(exist_ok=True,parents=True)
url='http://localhost:4178/'
errors=[]
def new():
 p=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True,locale='zh-CN')
 p.set_default_timeout(6000)
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(url)
 p.get_by_text('添加字卡').wait_for()
 return p
def click(text):
 p.get_by_text(text,exact=True).first.click()
def icon(text):
 p.locator('[aria-label="'+text+'"]:visible').first.click()
def upload(x):
 icon('设置')
 click('数据与备份')
 p.locator('input[type=file]').set_input_files({'name':'sample.json','mimeType':'application/json','buffer':json.dumps(x).encode()})
 p.get_by_text('确认导入').wait_for()
 with p.expect_navigation():click('确认导入')
 p.wait_for_function("document.querySelector('.send:enabled')")
def shot(name):
 p.wait_for_timeout(180)
 p.screenshot(path=str(out/(name+'.png')))
def export():
 icon('设置');click('数据与备份')
 with p.expect_download() as d:click('完整备份')
 return json.loads(d.value.path().read_text())
def seed(n):
 p.evaluate("""async n=>{
 const db=await new Promise(ok=>{const req=indexedDB.open('HeartV2');req.onsuccess=()=>ok(req.result)})
 const tx=db.transaction(['messages','config','media'],'readwrite')
 const cfg=tx.objectStore('config'),req=cfg.get('current')
 req.onsuccess=()=>{
 const s=req.result
 s.wait=s.gap=[0,0]
 const texts=['今天过得怎么样？','我在听呢，搭档。','晚风很舒服。','想和你一起去看日落。','给你一个拥抱。','那就明天见，晚安。','我也想你。']
 if(n===10000){
 s.cards=Array.from({length:n},(_,i)=>({...s.cards[0],id:String(i),text:'字卡'+i}))
 tx.objectStore('media').put('data:audio/wav;base64,UklGRg==','voice')
 }
 cfg.put(s,'current')
 const store=tx.objectStore('messages')
 const dialogue=['搭档，今天过得怎么样？','刚到家，今天有点累。','辛苦了，给你一个拥抱。','收到啦！','要不要一起出去走走？','好呀，想去看日落。','那就一起去吧。']
 for(let i=1;i<=n;i++){
 const m={seq:i,ts:Date.now()-(n-i)*45000,side:i%2?'other':'me',ids:[],text:dialogue[(i-1)%7],read:true,media:''}
 if(i%17===0)m.media=s.stickers.me[0]
 if(i%37===0)m.voice='voice'
 store.add(m)
 }
 }
 await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onerror=no})
}""",n)
 p.reload()
 p.wait_for_selector('article')
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium')
 print(b.version)
 p=new()
 pic=p.evaluate("document.createElement('canvas').toDataURL()")
 names=['日常','晚安','想念','约定']
 texts=['今天过得怎么样？','我在听呢，搭档。','晚风很舒服。','想和你一起去看日落。','给你一个拥抱。','那就明天见，晚安。','我也想你。']
 legacy=dict(_type='heart-full',version=1,groups=[dict(id=str(i),name=name,disabled=False,color=color) for i,(name,color) in enumerate(zip(names,['#e599aa','#b7abd7','#edb968','#95c6b5']))],cards=[dict(id=str(i),text=text,groupId=str([0,0,1,3,2,1,2][i]),disabled=i==4) for i,text in enumerate(texts)],stickersMine=[dict(id='one',data=pic)],stickersOther=[dict(id='one',data=pic)],pokeActions=[dict(id='a',action='轻拍',emoji='☀️')],meStatus=dict(mood='',weather='',doing=''),emojiCustom=[],mottoPool=['晚安'],statusPool=[dict(id='s',type='weather',text='晴')])
 upload(legacy);upload(legacy)
 seed(7);assert len(set(p.locator('.bubble').all_text_contents()))==7;shot('chat')
 icon('设置');shot('settings')
 p.get_by_text('字卡库').click();shot('library')
 p.reload();p.wait_for_selector('article')
 x=export()
 assert len(x['state']['cards'])==7 and len(x['media'])==2
 p=new();upload(x);p.wait_for_selector('article')
 assert export()==x
 print('backup OK')
 p=new()
 full=dict(legacy,
  cards=[dict(id=str(i),text='样本'+str(i),groupId=str(i%19),disabled=i<2) for i in range(1016)],
  groups=[dict(id=str(i),name='分组'+str(i),color='#e599aa',disabled=False) for i in range(20)],
  stickersMine=[dict(id=str(i),data=pic) for i in range(5)],
  stickersOther=[dict(id=str(i),data=pic) for i in range(52)],
  statusPool=[dict(id=str(i),type='mood',text='晴') for i in range(23)],
  pokeActions=[dict(id=str(i),action='轻拍') for i in range(17)],mottoPool=['一','二','三'])
 upload(full);upload(full)
 result=export()
 for key in ['cards','groups']:assert result['state'][key]==full[key]
 for key in ['pokeActions','statusPool','meStatus','mottoPool','emojiCustom']:assert result['state']['extras'][key]==full[key]
 assert len(result['media'])==57
 assert len(result['state']['stickers']['me'])==5
 print('1016 cards + 20 groups + 57 stickers OK')
 p=new();upload(legacy);seed(10000)
 p.wait_for_timeout(200)
 assert p.locator('article').count()==50
 assert p.locator('article').last.locator('.bubble').inner_text()==['搭档，今天过得怎么样？','刚到家，今天有点累。','辛苦了，给你一个拥抱。','收到啦！','要不要一起出去走走？','好呀，想去看日落。','那就一起去吧。'][9999%7]
 pos=p.evaluate("""()=>{window.anchor=document.querySelector('article');document.querySelector('.feed').scrollTop=10;return anchor.getBoundingClientRect().top}""")
 p.wait_for_function("document.querySelectorAll('article').length===100")
 delta=p.evaluate("anchor.getBoundingClientRect().top")-pos
 print('pagination delta',delta)
 assert abs(delta)<2
 p.locator('footer textarea').fill('草稿')
 p.locator('footer textarea').dispatch_event('keydown',{'key':'Enter','isComposing':True})
 assert p.locator('article').count()==100
 p.reload();p.wait_for_selector('article')
 assert p.locator('footer textarea').input_value()=='草稿'
 p.set_viewport_size({'width':390,'height':430})
 p.wait_for_timeout(200)
 assert p.locator('footer').bounding_box()['y']+p.locator('footer').bounding_box()['height']<=431
 times=p.evaluate("""async()=>{
 const times=[],input=document.querySelector('footer textarea')
 for(let i=0;i<30;i++){
 input.value='send-'+i;input.dispatchEvent(new Event('input'))
 await Promise.resolve()
 const t=performance.now()
 document.querySelector('.send').click()
 await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))
 if([...document.querySelectorAll('.me .bubble')].at(-1).textContent!=='send-'+i)throw Error('missing '+i+document.querySelector('article:last-child').innerText)
 times.push(performance.now()-t)
 }
 document.querySelector('.sun').click()
 return times
}""")
 p.wait_for_function("document.querySelectorAll('article').length===111")
 print('P95',sorted(times)[28],'ms, n=',len(times))
 p.wait_for_timeout(200)
 p.reload();p.wait_for_selector('article')
 assert p.locator('article').count()==50
 records=p.evaluate("""async()=>{const db=await new Promise(ok=>{const req=indexedDB.open('HeartV2');req.onsuccess=()=>ok(req.result)});return await new Promise(ok=>{const req=db.transaction('messages').objectStore('messages').getAll(IDBKeyRange.lowerBound(10001));req.onsuccess=()=>ok(req.result)})}""")
 assert len(records)==61 and [m['text'] for m in records if m['side']=='me']==['send-'+str(i) for i in range(30)]
 assert not errors,errors
 print('PASS')
 # Profile edits, local font, card batch, manual / automatic order and media.
 p=new()
 click('添加字卡')
 icon('新建分组')
 p.get_by_placeholder('分组名称').fill('问候')
 click('保存')
 click('问候')
 click('添加')
 p.locator('dialog textarea').fill(' 晚安 \n早上好')
 click('保存')
 p.locator('.card').nth(1).locator('input').click()
 icon('返回')
 p.get_by_text('随机回复').click()
 p.locator('select').first.select_option(label='组合')
 p.locator('select').nth(1).select_option(label='无')
 for i,n in enumerate([0,0,0,0,0,1,1,2,2]):
  p.locator('input[type=number]').nth(i).fill(str(n))
 click('完成')
 p.locator('.settings section button').first.click()
 p.locator('.content section input').nth(2).fill('小白')
 p.locator('input[type=file]').set_input_files({'name':'avatar.png','mimeType':'image/png','buffer':(out/'chat.png').read_bytes()})
 click('使用头像');click('完成')
 click('字体与外观');click('字体')
 p.locator('input[accept*=woff]').set_input_files('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
 p.get_by_text('DejaVuSans.ttf').wait_for()
 click('完成')
 click('表情包')
 p.locator('input[type=file]').set_input_files({'name':'sticker.png','mimeType':'image/png','buffer':(out/'chat.png').read_bytes()})
 p.wait_for_selector('.stickers img')
 click('完成')
 icon('返回')
 p.reload()
 p.wait_for_selector('.identity img')
 assert '小白' in p.locator('.identity').inner_text()
 p.wait_for_function("Array.from(document.fonts).some(f=>f.family==='HeartLocal'&&f.status==='loaded')")
 icon('太阳追加')
 p.wait_for_selector('.bubble')
 assert p.locator('.bubble').first.text_content()==' 晚安 '
 p.locator('footer textarea').fill('输入')
 icon('发送')
 p.wait_for_function("document.querySelectorAll('.bubble').length===3")
 assert p.locator('.bubble').last.text_content()==' 晚安  晚安 '
 icon('表情')
 p.locator('.stickers img').first.click()
 p.wait_for_selector('article img.sticker')
 p.wait_for_function("document.querySelectorAll('.bubble').length===4")
 x=export()
 p=new();upload(x)
 p.wait_for_selector('article img.sticker')
 assert p.locator('article img.sticker').evaluate('img=>img.naturalWidth')==780
 assert export()==x
 assert not errors,errors
 print('profile, avatar, font, sticker, combinations and round trip OK')
