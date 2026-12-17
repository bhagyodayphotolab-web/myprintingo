# Deploying MYPRINTINGO from GitHub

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
