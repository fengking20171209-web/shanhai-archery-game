#!/usr/bin/env python3
"""
《山海猎魂录》本地隔离式 H5 真代码预览服务器（绑定 127.0.0.1:18090）
- 直接透传根目录真实 game.js、data/DataBundle.js、core/*.js、assets/art/*.png、assets_main/sfx/*.wav
- 严格隔离在 tools/ 下，不污染微信小游戏主包
"""

import argparse
import json
import mimetypes
import os
import posixpath
import sys
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREVIEW_DIR = os.path.join(ROOT, "tools", "web_preview")

EXTRA_MIME_TYPES = {
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".png": "image/png",
    ".webp": "image/webp",
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".svg": "image/svg+xml",
}


def list_subpackages_manifest():
    game_json_path = os.path.join(ROOT, "game.json")
    subpkgs = []
    if os.path.isfile(game_json_path):
        with open(game_json_path, "r", encoding="utf-8") as fh:
            cfg = json.load(fh)
        for sp in cfg.get("subpackages", []):
            name = sp.get("name", "")
            root_rel = sp.get("root", "").strip("/")
            full_root = os.path.join(ROOT, root_rel.replace("/", os.sep))
            files = []
            total_bytes = 0
            if os.path.isdir(full_root):
                for r, _, fs in os.walk(full_root):
                    for fn in sorted(fs):
                        fp = os.path.join(r, fn)
                        rel = os.path.relpath(fp, ROOT).replace("\\", "/")
                        sz = os.path.getsize(fp)
                        total_bytes += sz
                        files.append({"path": rel, "bytes": sz})
            subpkgs.append({
                "name": name,
                "root": root_rel,
                "entry": f"/{root_rel}/game.js",
                "fileCount": len(files),
                "totalBytes": total_bytes,
                "files": files,
            })
    return subpkgs


def list_packaged_voices():
    found = []
    for base in ("assets_main/voices", "assets/voices"):
        full_dir = os.path.join(ROOT, base.replace("/", os.sep))
        if not os.path.isdir(full_dir):
            continue
        for fname in sorted(os.listdir(full_dir)):
            if fname.lower().endswith(".mp3"):
                found.append(f"{base}/{fname}")
    return found


def safe_resolve_path(base_dir, rel_url_path):
    cleaned = posixpath.normpath("/" + rel_url_path).lstrip("/")
    if not cleaned or cleaned.startswith(".."):
        return None
    full = os.path.realpath(os.path.join(base_dir, cleaned.replace("/", os.sep)))
    base_real = os.path.realpath(base_dir)
    if full != base_real and not full.startswith(base_real + os.sep):
        return None
    return full


def parse_byte_range(range_hdr, total_len):
    """Parse RFC 7233 single byte range.
    Returns:
      ("ignore", None, None)       -> not a bytes range or syntactically invalid; serve 200
      ("unsatisfiable", None, None)-> valid syntax but unsatisfiable; serve 416
      ("ok", start, end)           -> satisfiable inclusive [start, end]; serve 206
    """
    if not range_hdr or not range_hdr.startswith("bytes="):
        return ("ignore", None, None)
    spec = range_hdr[len("bytes="):].split(",")[0].strip()
    if "-" not in spec:
        return ("ignore", None, None)
    start_s, end_s = spec.split("-", 1)
    start_s = start_s.strip()
    end_s = end_s.strip()
    if not start_s and not end_s:
        return ("ignore", None, None)
    if start_s and not (start_s.isascii() and start_s.isdigit()):
        return ("ignore", None, None)
    if end_s and not (end_s.isascii() and end_s.isdigit()):
        return ("ignore", None, None)
    try:
        if not start_s:
            # Suffix range: bytes=-N
            suffix = int(end_s)
            if suffix <= 0 or total_len <= 0:
                return ("unsatisfiable", None, None)
            start = max(0, total_len - suffix)
            end = total_len - 1
            return ("ok", start, end)
        start = int(start_s)
        if not end_s:
            # Open-ended range: bytes=S-
            if total_len <= 0 or start >= total_len:
                return ("unsatisfiable", None, None)
            return ("ok", start, total_len - 1)
        end = int(end_s)
        if end < start or total_len <= 0 or start >= total_len:
            return ("unsatisfiable", None, None)
        return ("ok", start, min(end, total_len - 1))
    except ValueError:
        return ("ignore", None, None)


class PreviewHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        if os.environ.get("SHANHAI_PREVIEW_QUIET") == "1":
            return
        sys.stdout.write(f"[web-preview] {self.address_string()} - {fmt % args}\n")
        sys.stdout.flush()

    def send_json(self, payload, status=200, head_only=False):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        if not head_only:
            self.wfile.write(body)
        self.close_connection = True

    def send_file_response(self, file_path, head_only=False):
        if not file_path or not os.path.isfile(file_path):
            self.send_json({"error": "not_found", "path": self.path}, status=404, head_only=head_only)
            return
        ext = os.path.splitext(file_path)[1].lower()
        ctype = EXTRA_MIME_TYPES.get(ext) or mimetypes.guess_type(file_path)[0] or "application/octet-stream"
        try:
            with open(file_path, "rb") as fh:
                data = fh.read()
        except OSError:
            self.send_json({"error": "read_error"}, status=500, head_only=head_only)
            return
        total_len = len(data)
        range_hdr = self.headers.get("Range")
        if range_hdr and range_hdr.startswith("bytes="):
            status_kind, start, end = parse_byte_range(range_hdr, total_len)
            if status_kind == "unsatisfiable":
                self.send_response(416)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes */{total_len}")
                self.send_header("Content-Length", "0")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Connection", "close")
                self.end_headers()
                self.close_connection = True
                return
            if status_kind == "ok":
                chunk = data[start:end + 1]
                self.send_response(206)
                self.send_header("Content-Type", ctype)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes {start}-{end}/{total_len}")
                self.send_header("Content-Length", str(len(chunk)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("Connection", "close")
                self.end_headers()
                if not head_only:
                    try:
                        self.wfile.write(chunk)
                    except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                        pass
                self.close_connection = True
                return
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        if not head_only:
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass
        self.close_connection = True

    def resolve_request_file(self, url_path):
        parsed = urllib.parse.urlsplit(url_path)
        clean_path = urllib.parse.unquote(parsed.path)

        if clean_path in ("/", "/index.html"):
            return os.path.join(PREVIEW_DIR, "index.html")
        if clean_path.startswith("/preview/"):
            rel = clean_path[len("/preview/"):]
            return safe_resolve_path(PREVIEW_DIR, rel)
        return safe_resolve_path(ROOT, clean_path.lstrip("/"))

    def do_HEAD(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path == "/api/health":
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", "0")
            self.send_header("Connection", "close")
            self.end_headers()
            self.close_connection = True
            return
        target = self.resolve_request_file(self.path)
        self.send_file_response(target, head_only=True)

    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path == "/api/health":
            self.send_json({
                "ok": True,
                "project": "shanhai-archery-miniapp",
                "host": self.server.server_address[0],
                "port": self.server.server_address[1],
                "root": ROOT,
            })
            return
        if parsed.path == "/api/voices_manifest":
            self.send_json({"voices": list_packaged_voices()})
            return
        if parsed.path == "/api/subpackages_manifest":
            self.send_json({"subpackages": list_subpackages_manifest()})
            return
        target = self.resolve_request_file(self.path)
        self.send_file_response(target, head_only=False)


def main():
    parser = argparse.ArgumentParser(description="《山海猎魂录》本地 H5 真代码预览台")
    parser.add_argument("--host", default="127.0.0.1", help="监听地址，默认 127.0.0.1")
    parser.add_argument("--port", type=int, default=18090, help="监听端口，默认 18090")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), PreviewHandler)
    url = f"http://{args.host}:{args.port}/"
    print(f"[web-preview] Serving ShanHai Mini Game real entry at {url}", flush=True)
    print(f"[web-preview] Repo root: {ROOT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[web-preview] Stopped.", flush=True)
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
