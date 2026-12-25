# Sign in on the website the way a customer does now: mobile number, then the code, then (new number only) the name.
import re, time
LOG = '/tmp/mpt3/log.txt'
def code_login(pg, mob, name='Test Customer', log=LOG):
    pg.click('#openAcc'); pg.wait_for_timeout(300)
    if pg.locator('[data-am="otp"]').count(): pg.click('[data-am="otp"]'); pg.wait_for_timeout(200)
    pg.fill('#aMob', mob)
    for _ in range(3):
        pg.click('#aGo'); pg.wait_for_timeout(1200)
        if pg.locator('#aCode').count(): break
        m = re.search(r'wait (\d+) seconds', pg.text_content('#accIn') or '')
        pg.wait_for_timeout((int(m.group(1)) + 1) * 1000 if m else 1000)
    t = pg.text_content('#accIn') or ''
    m = re.search(r'Demo: your code is (\d{6})', t)
    code = m.group(1) if m else None
    for _ in range(20):
        if code: break
        try: code = (re.findall(r'OTP for ' + mob + r': (\d{6})', open(log).read()) or [None])[-1]
        except FileNotFoundError: pass
        if not code: time.sleep(.2)
    pg.fill('#aCode', code); pg.click('#aGo'); pg.wait_for_timeout(1200)
    if pg.locator('#aName').count():
        pg.fill('#aName', name)
        if pg.locator('#dobD').count(): pg.select_option('#dobD','12'); pg.select_option('#dobM','5'); pg.select_option('#dobY','1990')
        pg.click('#aGo'); pg.wait_for_timeout(1200)
    pg.keyboard.press('Escape')
