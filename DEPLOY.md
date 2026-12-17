# Deploying MYPRINTINGO from GitHub

## Option 1 (recommended): Voroa – https://app.getvoroa.com
One **Web Service** runs everything: website (frontend), admin panel, API (backend), card maker and rider app.
Voroa deploys by itself on every push to `main`, so the SSH workflow below is not needed (it stays skipped).

1. Voroa › New › **Web Service** › connect GitHub › repo `bhagyodayphotolab-web/myprintingo`, branch `main`.
2. Region **Mumbai**. Runtime **Node** (version comes from `.node-version` = 22).
3. Build command: `npm ci --omit=dev`  ·  Start command: `npm start`
4. Instance: a **paid** size (persistent disks need a paid web service). Keep it at **1 instance**.
5. **Persistent disk:** mount path `/data`, 1 GB to start (grow later). Without it, orders and customers are lost on every deploy.
   The app finds a disk at `/data` by itself and keeps the database in `/data/db`, admin pictures in `/data/db/site-uploads`
   and the price folder in `/data/price-update`. The admin bell warns when the data is not on its own disk.
6. **Environment variables** (Settings › Environment):

| Key | Value |
|---|---|
| `ADMIN_PASSWORD` | a strong password (first admin login) |
| `DATA_DIR` | `/data/db` (optional: used automatically when the disk is at /data) |

   Forgot the admin password? Add `ADMIN_RESET_PASSWORD` = a new password (8+ characters), redeploy/restart, sign in as `admin`, choose a new password, then delete `ADMIN_RESET_PASSWORD`.

   Do not set `PORT`: Voroa sets it and the app reads it.
7. Health check path (if asked): `/api/ping`. Auto-deploy: on.
8. Deploy. Open the `*.getvoroa` address Voroa gives, then `/admin` → user `admin` + your ADMIN_PASSWORD.
9. **Custom domain:** Settings › Custom domains › add `myprintingo.com` and `www.myprintingo.com`, add the DNS records it shows at your domain company. HTTPS is automatic.
10. Razorpay webhook URL: `https://myprintingo.com/api/pay/webhook`.

**Razorpay website pages** (Razorpay › Account & Settings › Business website details):

| Razorpay asks for | Link |
|---|---|
| About us | https://www.myprintingo.com/about-us |
| Contact us | https://www.myprintingo.com/contact-us |
| Pricing details | https://www.myprintingo.com/pricing |
| Terms and conditions | https://www.myprintingo.com/terms |
| Privacy policy | https://www.myprintingo.com/privacy |
| Cancellation / Refund policy | https://www.myprintingo.com/refund-policy |
| Shipping policy | https://www.myprintingo.com/shipping-policy |

Before submitting, fill Admin › Settings › Website & brand: owner (proprietor) name, grievance officer, address, email, GSTIN. The pages fill their [ ] gaps from there.

Notes: each deploy has a short gap (the old copy stops before the new one starts, because of the disk). Voroa backs the disk up daily for 7 days (restore by support ticket); also download a copy now and then.

## Option 2: your own VPS

Every push to `main` runs `.github/workflows/deploy.yml`: a quick syntax check, then SSH to the server and
`deploy/deploy.sh` (git pull, `npm ci` when packages changed, `pm2 reload`, health check on `/api/ping`).
Data and `settings.env` live outside git, so a deploy never touches orders, customers or passwords.

## 1. Server, one time (Ubuntu 24.04, 2 GB RAM)
```bash
apt update && apt upgrade -y && apt install -y git curl build-essential caddy
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt install -y nodejs
npm install -g pm2
mkdir -p /home/myprintingo/data /home/myprintingo/price-update
```

## 2. Let the server read the (private) repo: deploy key
```bash
ssh-keygen -t ed25519 -f ~/.ssh/myprintingo_deploy -N ""
cat ~/.ssh/myprintingo_deploy.pub
```
GitHub › repo › Settings › Deploy keys › Add key (paste it, read-only). Then:
```bash
cat >> ~/.ssh/config <<'CFG'
Host github-myprintingo
  HostName github.com
  IdentityFile ~/.ssh/myprintingo_deploy
CFG
git clone git@github-myprintingo:bhagyodayphotolab-web/myprintingo.git /home/myprintingo/app
cd /home/myprintingo/app && cp settings.env.example settings.env && nano settings.env
npm ci --omit=dev && pm2 start server.js --name myprintingo && pm2 save && pm2 startup
```

## 3. https (Caddy)
`/etc/caddy/Caddyfile`:
```
myprintingo.com, www.myprintingo.com {
    reverse_proxy localhost:3000
}
```
`systemctl reload caddy`. DNS: A records `@` and `www` → server IP.

## 4. Let GitHub log in to the server
On your computer (or the server): `ssh-keygen -t ed25519 -f gh_actions -N ""`.
Put `gh_actions.pub` in the server's `~/.ssh/authorized_keys`.
GitHub › repo › Settings › Secrets and variables › Actions › New repository secret:

| Secret | Value |
|---|---|
| `SERVER_HOST` | server IP or myprintingo.com |
| `SERVER_USER` | `root` (or your deploy user) |
| `SERVER_SSH_KEY` | contents of the private file `gh_actions` |
| `APP_DIR` | `/home/myprintingo/app` |

Optional: GitHub › Settings › Environments › `production` › Required reviewers, to approve each deploy.

## 5. Backups (data is not in git)
`crontab -e`:
```
30 2 * * * tar czf /root/backup-$(date +\%F).tgz -C /home/myprintingo data && find /root -name 'backup-*.tgz' -mtime +14 -delete
```

## Notes
- Never commit `settings.env`, keys or the `data` folder (`.gitignore` blocks them).
- Product photos are in `public/img/p` (in git). Photos uploaded in the admin panel go to `SITE_UPLOADS` (outside git).
- Price Excel: put `prices.xlsx` in `PRICE_DIR`; it goes live within a minute (see README).
- `tests/` are the developer test scripts (Node + Playwright); they are not used by the live site.
