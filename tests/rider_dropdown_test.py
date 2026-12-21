import json, urllib.request, http.cookiejar
from playwright.sync_api import sync_playwright
B='http://localhost:3922'
cj=http.cookiejar.CookieJar(); op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def api(m,p,b=None):
    r=urllib.request.Request(B+'/admin/api'+p,data=json.dumps(b).encode() if b is not None else None,method=m,headers={'Content-Type':'application/json','X-MP-Admin':'1'}); return json.load(op.open(r))
api('POST','/login',{'username':'admin','password':'Admin1234'}); api('POST','/riders',{'name':'Raju Rider','mobile':'9825012345'})
o=[x for x in api('GET','/orders?status=confirmed&per=50')['rows'] if x['delivery']!='pickup'][0]
with sync_playwright() as p:
    b=p.chromium.launch(); a=b.new_page(viewport={'width':1366,'height':900})
    a.goto(B+'/admin'); a.wait_for_timeout(500); a.fill('[data-k="username"]','admin'); a.fill('[data-k="password"]','Admin1234'); a.click('#lgo'); a.wait_for_timeout(1200)
    a.goto(B+'/admin#/orders/'+o['id']); a.wait_for_timeout(2500)
    opts=a.locator('#ord option').all_inner_texts(); print('rider options:',opts)
    a.select_option('#ord',label=opts[1]); a.click('#ordGo'); a.wait_for_timeout(1500); print('toast:',a.inner_text('#toasts')[:150])
    print('branch options:',a.locator('#obr option').all_inner_texts()[:3]); b.close()
