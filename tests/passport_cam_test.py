"""Passport camera: face guide, light adjust, print sheet with the pack's copies, original kept.
Needs ffmpeg + Pillow (makes a fake camera video). Usage: python3 passport_cam_test.py"""
import re, subprocess
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
im = Image.new('RGB', (640, 480), (150, 150, 150)); d = ImageDraw.Draw(im); d.ellipse((250, 90, 390, 280), fill=(120, 90, 70)); d.rectangle((200, 300, 440, 480), fill=(40, 60, 120)); im.save('/tmp/face.png')
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-loop', '1', '-i', '/tmp/face.png', '-t', '2', '-pix_fmt', 'yuv420p', '/tmp/face.y4m'], check=True)
B = 'http://localhost:3922'; ok = bad = 0
def chk(n, c):
    global ok, bad
    print(('PASS ' if c else 'FAIL ') + n); ok += bool(c); bad += (not c)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=/tmp/face.y4m'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, permissions=['camera'], is_mobile=True, has_touch=True).new_page(); errs = []
    pg.on('pageerror', lambda x: errs.append(str(x))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pg.route(re.compile(r'https://(fonts|cdn|cdnjs|checkout).*'), lambda r: r.abort())
    pg.goto(B + '/#product-pp'); pg.wait_for_timeout(1500)
    pg.click('[data-pq="1"]'); pg.wait_for_timeout(300)  # 16 photos
    pg.click('#pCam'); pg.wait_for_timeout(2500)
    chk('camera opens with face guide', pg.locator('.pcm-ov ellipse').count() == 1 and pg.locator('video').count() == 1)
    chk('live tip shown', len(pg.text_content('.pcm-tip')) > 5)
    pg.click('[data-shot]'); pg.wait_for_timeout(1200)
    chk('review shows light adjusted / original', pg.locator('[data-show=orig]').count() == 1)
    pg.click('[data-ok]'); pg.wait_for_timeout(600)
    chk('sheet shows the pack (16)', '16 photos' in pg.text_content('.pcm-h'))
    pg.click('[data-use]'); pg.wait_for_timeout(2000)
    chk('photo added to the product', len(pg.locator('.flist li').all()) == 1 and 'Your photo' in pg.text_content('.ppst .pplive'))
    pg.click('#pAdd'); pg.wait_for_timeout(800)
    chk('cart note says original attached', 'original attached' in pg.evaluate("Object.keys(localStorage).filter(k=>/cart/i.test(k)).map(k=>localStorage.getItem(k)).join('')"))
    pg.goto(B + '/#product-pp'); pg.wait_for_timeout(1500)
    pg.click('#pCamUp'); pg.wait_for_timeout(400); pg.set_input_files('[data-f] >> nth=1', __import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), '..', 'public', 'img', 'portrait.jpg'))
    pg.wait_for_timeout(500); pg.wait_for_selector('[data-busy]', state='hidden', timeout=60000)
    chk('background buttons', pg.locator('[data-bg]').count() == 5 and pg.get_attribute('[data-bg=white]', 'aria-pressed') == 'true')
    px = pg.evaluate("(()=>{const c=document.querySelector('.pcm-pic canvas');const d=c.getContext('2d').getImageData(4,4,1,1).data;return [d[0],d[1],d[2]]})()")
    chk('corner is white after cut-out', min(px) >= 245)
    pg.click('[data-bg=blue]'); pg.wait_for_timeout(300)
    px = pg.evaluate("(()=>{const c=document.querySelector('.pcm-pic canvas');const d=c.getContext('2d').getImageData(4,4,1,1).data;return [d[0],d[1],d[2]]})()")
    chk('light blue background', px[2] > px[0] + 15)
    pg.click('[data-ok]'); pg.wait_for_timeout(400); pg.click('[data-use]'); pg.wait_for_timeout(1500); pg.click('#pAdd'); pg.wait_for_timeout(600)
    chk('order note names the background', 'background Light blue' in pg.evaluate("Object.keys(localStorage).filter(k=>/cart/i.test(k)).map(k=>localStorage.getItem(k)).join('')"))
    chk('no page errors', not [e for e in errs if 'ERR_FAILED' not in e])
    b.close()
print(f'PASS {ok}  FAIL {bad}')
