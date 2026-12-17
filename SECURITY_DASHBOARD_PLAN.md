# Security Dashboard: Plan and Discussion Notes

Written 17 Dec 2026. This records the idea discussed, so work can start when asked.
Nothing in this plan has been built yet.

## The idea

A software tool to see and control server security in one place: Fail2ban jails, ClamAV,
nginx attack logs, firewall rules, and system health, across the servers we run.

## Name candidates (not checked for trademark or domain)

- **SentryBox**: fits the "-box" product family (healthbox, trackbox, washbox). Suggested pick.
- **Askari** (Swahili, "guard"): short, local feel, e.g. "Askari by Power Computers".
- Others: ShieldBox, WatchBox, GuardBox, Ngao ("shield"), Mlinzi ("protector"), Kinga ("protection"), JailWatch, ThreatDesk, SecuraOps.
- Before choosing: check `.co.tz` / `.com` availability and existing products with the name.

## What it can integrate with

| Tool | How | What it shows or does |
|---|---|---|
| Fail2ban | `fail2ban-client status`, `status <jail>`, `set <jail> banip/unbanip <ip>`; `/var/log/fail2ban.log` | Jails, banned IPs, ban history, manual ban/unban |
| ClamAV | `clamdscan` or the `clamd` socket (`PING`, `VERSION`, `INSTREAM`); freshclam logs | Scan files, signature version, infection history |
| nginx | Parse access/error logs; `nginx -t`, `nginx -T` | Top IPs, 401/429 spikes, attack timelines |
| UFW / nftables | `ufw status`, `ufw deny from <ip>` | Firewall rules, blocking |
| SSH / system | `journalctl`, `last`, `lastb`, `systemctl status` | Failed logins, service health |
| Updates | `apt list --upgradable` | Pending security updates |

## Recommended architecture

Never let the web app run root commands directly. Two parts:

1. **Agent on each server**, running as a restricted service user.
   - Exposes only a fixed allow-list of actions: `getJails`, `banIp(jail, ip)`, `unbanIp`, `scanFile`, `getStatus`.
   - No free-form shell commands. Validate every IP (`net.isIP`) and every jail name (allow-list) to prevent command injection.
   - Narrow `sudoers` entries (e.g. only `fail2ban-client set * banip *`) or group access to the fail2ban socket.
2. **Dashboard** (React + Node, same stack as Middleware-TPFCS).
   - Login with roles and OTP, like the Middleware login.
   - Mutual TLS or signed API keys between dashboard and agents.
   - Audit log of every ban, unban and scan.
   - Alerts by SMS or email: many bans, ClamAV detection, service down.

## Feature ideas

- Live view of all jails with ban counts and banned IPs
- One-click ban/unban, plus an ignore list so admins cannot ban themselves
- Attack timeline from nginx logs (e.g. the OTP brute-force burst of 17 Dec 2026)
- GeoIP and reputation lookup for banned IPs
- Multi-server view (middleware, healthbox, and the others)
- Scheduled ClamAV scan of upload directories
- "Block this IP everywhere" across servers

## Cautions

- The tool becomes a high-value target (it can ban IPs and run scans everywhere). Protect it with 2FA, restrict by IP or VPN, keep it off the public internet if possible.
- No generic remote-command feature.
- Check existing options first: Wazuh, CrowdSec (a modern Fail2ban with a community blocklist and API), Cockpit, Grafana + Loki. Build our own only if integration with our apps and branding is the goal.

## Suggested first version

Read-only, one server: jails, banned IPs, nginx stats, ClamAV status. Add ban/unban only after the agent and audit log are solid.

Open questions for the start: which servers and tools the first version covers, internal use or to sell to clients, final name.

## Background: security work already done on `tpf-corp-sole` (17 Dec 2026)

- **nginx** (`/etc/nginx/nginx.conf`): hardened. TLS 1.2/1.3 only, `server_tokens off`, timeouts, rate-limit zones (`general_limit`, `auth_limit`, `api_limit`, `conn_limit`).
- **nginx site** `/etc/nginx/sites-enabled/middleware`: all five security headers repeated inline in `/assets/` and `= /index.html` (a location with its own `add_header` drops the inherited ones). Rate limit on `/api(/vN)/auth/(send-otp|verify-otp|login)`, scanner paths return 444, `deny 196.249.111.104`. Backup at `/root/middleware.bak`.
- **Fail2ban** installed. Jails: `sshd`, `nginx-botsearch`, `nginx-bad-request` (config in `/etc/fail2ban/jail.local`). Planned: `nginx-auth-abuse` jail and an `ignoreregex` for `/api/` 400s. `ignoreip` should include the admin IP and `10.1.126.0/23`.
- **UFW is inactive** (the deny rule for the attacker is saved but not enforced). Check `sudo ss -tlnp` before enabling it, and keep a second SSH session open.
- **Incident:** an automated OTP brute-force from `196.249.111.104` (5+ hours, bursts of 10 requests per second, probing `/api/v1` and `/api/v2` login). No successful login was seen in the nginx logs.
- **Node patch deployed** (Middleware-TPFCS backend and frontend): pre-auth token required for send-otp and verify-otp, 5 guesses per OTP, 60 s resend cooldown and 5 per hour, in-memory rate limits, `crypto.randomInt` for OTPs. Needs `npm run migrate` (adds `otp_verifications.attempts`).
- **Still open:** plain `POST /api/auth/login` returns a JWT without OTP; check SMS provider for OTPs sent during the attack; check Node logs for the `verify-otp` 500s at 16:32 and 16:39.

Related guide: `/Users/app/Documents/server-guides/06_fail2ban-documentation.md`
