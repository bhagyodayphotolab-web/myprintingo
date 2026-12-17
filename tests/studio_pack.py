# Build a ready marketing pack with the admin Posts & videos page: posts (JPG), captions, and videos.
from playwright.sync_api import sync_playwright
import base64, json, os
OUT='/home/claude/pack'; os.makedirs(OUT+'/posts',exist_ok=True); os.makedirs(OUT+'/videos',exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']);pg=b.new_page(viewport={'width':1400,'height':1000});errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:3922/admin');pg.wait_for_timeout(900)
    pg.fill('[data-k="username"]','admin');pg.fill('[data-k="password"]','Admin1234');pg.click('#lgo');pg.wait_for_timeout(1500)
    pg.goto('http://localhost:3922/admin#/marketing-studio');pg.wait_for_timeout(3000)
    jobs=[('spotlight',{'pid':'mug'}),('spotlight',{'pid':'mug-heart'}),('spotlight',{'pid':'frame'}),('spotlight',{'pid':'pillow-fur-heart'}),('spotlight',{'pid':'clock-family'}),('spotlight',{'pid':'ac-heartphoto'}),
          ('offer',{}),('category',{'cat':'Mugs & Bottles'}),('category',{'cat':'Pillows & Bedsheets'}),('category',{'cat':'Acrylic & Wooden Gifts'}),('passport',{}),('delivery',{}),('festival',{'fest':'uttarayan'}),('festival',{'fest':'valentine'}),('festival',{'fest':'birthday'})]
    caps=[]
    for size in ['post','story']:
        for i,(tpl,extra) in enumerate(jobs):
            r=pg.evaluate("""async ([tpl,extra,size])=>{const S=MPSTUDIO.S;Object.assign(S,{tpl,size,head:'',sub:'',theme:'navy'},extra);const c=document.createElement('canvas');await MPSTUDIO.render(c,1);return [c.toDataURL('image/jpeg',.92),MPSTUDIO.caption()]}""",[tpl,extra,size])
            name=f"{i+1:02d}-{tpl}{'-'+(extra.get('pid') or extra.get('cat') or extra.get('fest') or '').replace(' & ','-').replace(' ','-').lower() if extra else ''}-{size}.jpg"
            open(f'{OUT}/posts/{name}','wb').write(base64.b64decode(r[0].split(',')[1]))
            if size=='post': caps.append(f"=== {name.replace('-post.jpg','')} ===\n{r[1]}\n")
    open(OUT+'/captions.txt','w').write('\n'.join(caps))
    for size,tpl,extra in [('story','offer',{'pid':'mug'}),('post','category',{'cat':'Mugs & Bottles'})]:
        r=pg.evaluate("""async ([tpl,extra,size])=>{const S=MPSTUDIO.S;Object.assign(S,{tpl,size,head:'',sub:'',theme:'navy'},extra);const c=document.createElement('canvas');document.body.appendChild(c);const v=await MPSTUDIO.makeVideo(c);const buf=new Uint8Array(await v.blob.arrayBuffer());let s='';for(let i=0;i<buf.length;i+=32768)s+=String.fromCharCode.apply(null,buf.subarray(i,i+32768));c.remove();return [btoa(s),v.ext]}""",[tpl,extra,size])
        open(f'{OUT}/videos/myprinting-{tpl}-{size}.{r[1]}','wb').write(base64.b64decode(r[0]))
    print('errors',errs)
    b.close()
