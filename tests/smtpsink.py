import asyncio, json, os, email
from aiosmtpd.controller import Controller
os.makedirs('/tmp/mails', exist_ok=True)
class H:
    async def handle_DATA(self, server, session, env):
        os.makedirs('/tmp/mails', exist_ok=True); n = len(os.listdir('/tmp/mails'))
        open(f'/tmp/mails/{n:03d}.eml', 'wb').write(env.content); return '250 OK'
c = Controller(H(), hostname='127.0.0.1', port=2525); c.start()
import time
while True: time.sleep(3600)
