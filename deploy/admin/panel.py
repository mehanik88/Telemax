"""Local-only administrator UI. Run on a trusted host via an SSH tunnel."""
import hmac
import html
import json
import os
import re
import secrets
import stat
import subprocess
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs

ROOT = Path(__file__).resolve().parents[2]
NAME = re.compile(r"[a-z][a-z0-9-]{0,30}")
TOKEN = re.compile(r"[0-9]{5,16}:[A-Za-z0-9_-]{20,100}")
OWNER = re.compile(r"[1-9][0-9]{0,15}")
GROUP = re.compile(r"-[1-9][0-9]{0,15}")
FIELDS = ("TELEGRAM_OWNER_ID", "TELEGRAM_BOT_TOKEN", "TARGET_TELEGRAM_GROUP", "MAX_SESSION_KEY", "MAX_READ_ONLY")
PORT = 8787
ORIGIN = f"http://127.0.0.1:{PORT}"

def validate(name, owner, token, group, mode):
    if not NAME.fullmatch(name) or not OWNER.fullmatch(owner) or not TOKEN.fullmatch(token) or not GROUP.fullmatch(group) or mode not in ("on", "off"):
        raise ValueError("Invalid configuration")
    if int(owner) > 9007199254740991 or abs(int(group)) > 9007199254740991:
        raise ValueError("Invalid identifier")

class Registry:
    def __init__(self, directory):
        self.directory = Path(directory).resolve()
        self.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        s = self.directory.stat()
        if s.st_uid != os.getuid() or s.st_mode & 0o077:
            raise RuntimeError("Registry must belong to administrator and have mode 0700")
    def path(self, name):
        if not NAME.fullmatch(name):
            raise ValueError("Invalid name")
        return self.directory / (name + ".env")
    def read(self, name):
        p = self.path(name)
        fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW)
        with os.fdopen(fd, "r") as f:
            s = os.fstat(f.fileno())
            if not stat.S_ISREG(s.st_mode) or s.st_uid != os.getuid() or s.st_mode & 0o077:
                raise ValueError("Unsafe registry file")
            rows = f.read(4096).splitlines()
        data = dict(row.split("=", 1) for row in rows)
        if set(data) != set(FIELDS):
            raise ValueError("Invalid registry file")
        validate(name, data[FIELDS[0]], data[FIELDS[1]], data[FIELDS[2]], data[FIELDS[4]])
        if not re.fullmatch(r"[a-f0-9]{64}", data[FIELDS[3]]):
            raise ValueError("Invalid session key")
        return data
    def names(self):
        return sorted(p.stem for p in self.directory.glob("*.env") if NAME.fullmatch(p.stem))
    def add(self, name, owner, token, group, mode):
        validate(name, owner, token, group, mode)
        for old in self.names():
            d = self.read(old)
            if token == d[FIELDS[1]] or group == d[FIELDS[2]]:
                raise ValueError("Bot or group already assigned")
        data = dict(zip(FIELDS, (owner, token, group, secrets.token_hex(32), mode)))
        fd = os.open(self.path(name), os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write("".join(k + "=" + v + "\n" for k,v in data.items()))
    def command(self, name, action):
        self.read(name)
        actions = {"start":["up","-d","--no-build"], "stop":["stop"], "restart":["restart"], "status":["ps","-a","--format","json"], "remove":["down"]}
        if action not in actions:
            raise ValueError("Unknown action")
        # No shell, no user-controlled flags, no inherited COMPOSE_* or tenant variables.
        env = {k:v for k,v in os.environ.items() if k in ("PATH","HOME","XDG_RUNTIME_DIR","DOCKER_HOST","DOCKER_CONTEXT")}
        if os.environ.get("TELEMAX_LOW_RESOURCE") == "1":
            env.update(TELEMAX_MEMORY_LIMIT="256m", TELEMAX_SWAP_LIMIT="256m", TELEMAX_CPU_LIMIT="0.35", TELEMAX_HISTORY_LIMIT="30")
            if action == "start":
                # Refuse a second active bridge on a small VPS, including manually started projects.
                active = subprocess.run(["docker","ps","--filter","label=com.docker.compose.service=bridge","--format","{{.Label \"com.docker.compose.project\"}}"], env=env, capture_output=True, text=True, timeout=15, check=True)
                if any(p and p != "telemax-"+name for p in active.stdout.splitlines()):
                    raise ValueError("Low-resource mode allows only one active bridge")
        result = subprocess.run(["docker","compose","-f",str(ROOT/"deploy/secure.compose.yml"),"--env-file",str(self.path(name)),"-p","telemax-"+name,*actions[action]], cwd=ROOT, env=env, capture_output=True, text=True, timeout=90, check=True)
        if action == "remove":
            # Keep config and key reserved with the volume: never reuse a tenant name.
            pass
        if action == "status":
            try:
                raw = result.stdout.strip()
                rows = json.loads(raw) if raw.startswith("[") else [json.loads(x) for x in raw.splitlines()]
                return ", ".join(str(x.get("State","unknown")) for x in rows) or "not started"
            except (ValueError, TypeError):
                return "unknown"
        return "ok"

def serve(registry, password):
    csrf = secrets.token_urlsafe(32)
    import base64
    expected = "Basic " + base64.b64encode(("admin:"+password).encode()).decode()
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass
        def respond(self, status, body, extra=None):
            data = body.encode()
            self.send_response(status)
            for k,v in {"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",**(extra or {})}.items():
                self.send_header(k,v)
            self.send_header("Content-Length",str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        def authorized(self):
            if self.headers.get("Host") != f"127.0.0.1:{PORT}":
                self.respond(403,"Forbidden")
                return False
            if not hmac.compare_digest(self.headers.get("Authorization","").encode(),expected.encode()):
                self.respond(401,"Authentication required",{"WWW-Authenticate":'Basic realm="Telemax Secure"'})
                return False
            return True
        def do_GET(self):
            if not self.authorized(): return
            if self.path != "/": return self.respond(404,"Not found")
            rows = []
            for name in registry.names():
                try: state = registry.command(name,"status")
                except Exception: state = "unavailable"
                buttons = "".join(f'<button name="action" value="{a}">{label}</button>' for a,label in (("start","Запуск"),("stop","Стоп"),("restart","Перезапуск"),("remove","Отключить")))
                rows.append(f'<form method="post"><strong>{html.escape(name)}</strong> — {html.escape(state)}<input type="hidden" name="csrf" value="{csrf}"><input type="hidden" name="name" value="{name}">{buttons}</form>')
            self.respond(200, f'''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Telemax Secure</title><style>body{{font:16px system-ui;max-width:760px;margin:32px auto;padding:16px;background:#f4f6fa;color:#172033}}form{{background:white;padding:16px;margin:12px 0;border-radius:12px}}input,select,button{{font:inherit;margin:5px;padding:8px;max-width:95%}}label{{display:block}}button{{cursor:pointer}}</style><h1>Telemax Secure</h1><p>Связки: {len(rows)}</p>{''.join(rows)}<h2>Добавить связку</h2><form method="post" autocomplete="off"><input type="hidden" name="csrf" value="{csrf}"><input type="hidden" name="action" value="add"><label>Имя <input name="name" required></label><label>Telegram ID владельца <input name="owner" required></label><label>Токен бота <input type="password" name="token" required></label><label>ID закрытой группы <input name="group" required></label><label>Режим <select name="mode"><option value="on">Только чтение</option><option value="off">Двусторонний</option></select></label><button>Добавить</button></form></html>''')
        def do_POST(self):
            if not self.authorized(): return
            if self.path != "/" or self.headers.get("Origin") != ORIGIN or self.headers.get_content_type() != "application/x-www-form-urlencoded":
                return self.respond(403,"Forbidden")
            try:
                n = int(self.headers.get("Content-Length","0"))
                if not 0 < n <= 8192: raise ValueError()
                data = parse_qs(self.rfile.read(n).decode(),strict_parsing=True,max_num_fields=10)
                if any(len(v)!=1 for v in data.values()): raise ValueError()
                d = {k:v[0] for k,v in data.items()}
                if not hmac.compare_digest(d.pop("csrf",""),csrf): return self.respond(403,"Forbidden")
                action = d["action"]
                if action == "add": registry.add(d["name"],d["owner"],d["token"],d["group"],d["mode"])
                elif action in ("start","stop","restart","remove"): registry.command(d["name"],action)
                else: raise ValueError()
            except Exception:
                return self.respond(400,'Операция не выполнена. Проверьте параметры или Docker. <a href="/">Назад</a>')
            self.respond(303,"",{"Location":"/"})
    class LocalServer(HTTPServer):
        def get_request(self):
            sock, addr = super().get_request()
            sock.settimeout(10)
            return sock, addr
    LocalServer(("127.0.0.1",PORT),Handler).serve_forever()

if __name__ == "__main__":
    os.umask(0o077)
    import getpass
    password = getpass.getpass("Administrator password (at least 20 characters): ")
    if len(password)<20: raise SystemExit("Password too short")
    serve(Registry(os.environ.get("TELEMAX_REGISTRY",str(Path.home()/".telemax-secure"))),password)
