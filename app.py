"""Local QPort dashboard and OneBot v11 HTTP POST receiver."""
import hmac
import json
import os
import secrets
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from engine import Engine


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def log_message(self, *args):
        pass

    def respond(self, obj, code=200):
        html = isinstance(obj, bytes)
        data = obj if html else json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", ("text/html" if html else "application/json") + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/" and self.headers.get("Host") == self.server.address:
            return self.respond(Path(__file__).with_name("panel.html").read_bytes())
        self.respond({}, 404)

    def do_POST(self):
        s = self.server
        if self.headers.get("Host") != s.address:
            return self.respond({}, 403)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 65536:
                return self.respond({}, 413)
            raw = self.rfile.read(length)
            if self.path == "/onebot":
                signature = "sha1=" + hmac.digest(s.secret, raw, "sha1").hex()
                if not s.secret or not hmac.compare_digest(signature, self.headers.get("X-Signature", "")):
                    return self.respond({}, 403)
                return self.respond(s.live.event(json.loads(raw)))
            if (self.headers.get("Origin") != "http://" + s.address or
                    not hmac.compare_digest(self.headers.get("Authorization", ""), "Bearer " + s.token)):
                return self.respond({}, 403)
            data = json.loads(raw)
            if not isinstance(data, dict):
                raise ValueError()
            if self.path == "/toggle":
                s.live.toggle(data.get("cmd"), data.get("enabled"))
                s.demo.toggle(data["cmd"], data["enabled"])
            elif self.path == "/try":
                user = data.get("user")
                if user not in ("A", "B", "C"):
                    raise ValueError()
                return self.respond(dict(reply=s.demo.run(data.get("text"), user, "demo")))
            elif self.path != "/status":
                return self.respond({}, 404)
            status = s.live.status()
            status["errors"].update(s.demo.status()["errors"])
            self.respond(dict(status, connected=bool(s.secret)))
        except (ValueError, TypeError, RecursionError):
            self.respond({}, 400)


def serve(port, db, secret):
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.address = "127.0.0.1:" + str(server.server_port)
    server.token = secrets.token_urlsafe(32)
    server.secret = secret.encode()
    server.live = Engine(db)
    server.demo = Engine()
    server.demo.enabled.update(server.live.enabled)
    return server


if __name__ == "__main__":
    with serve(int(os.getenv("QPORT_PORT", "8765")), Path(__file__).with_name("qport.sqlite"),
               os.getenv("QPORT_SECRET", "")) as app:
        url = f"http://{app.address}/#{app.token}"
        print(f"QPort admin (private): {url}", flush=True)
        if not os.getenv("QPORT_NO_BROWSER"):
            webbrowser.open(url)
        try:
            app.serve_forever()
        except KeyboardInterrupt:
            pass
