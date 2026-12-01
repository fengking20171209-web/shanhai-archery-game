#!/usr/bin/env python3
"""
《山海猎魂录》本地隔离式 H5 真代码预览服务器（绑定 127.0.0.1:18090）
- 直接透传根目录真实 game.js、data/DataBundle.js、core/*.js、assets/art/*.png、assets_main/sfx/*.wav
- 严格隔离在 tools/ 下，不污染微信小游戏主包
"""

import argparse
import datetime
import json
import mimetypes
import os
import posixpath
import socket
import sys
import threading
import time
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREVIEW_DIR = os.path.join(ROOT, "tools", "web_preview")
DEFAULT_QA_DIR = r"H:\Muse_Workspace\shanhai_qa"
MAX_TELEMETRY_BODY_BYTES = 2 * 1024 * 1024
_FILE_MEM_CACHE = {}
_FILE_MEM_CACHE_LOCK = threading.Lock()


def compute_source_watch_state():
    """扫描热刷新白名单源码文件 mtime（严格跳过 raw_*/_staging/node_modules/.git）"""
    watched_dirs = [
        os.path.join(ROOT, "core"),
        os.path.join(ROOT, "pkg_loot"),
        os.path.join(ROOT, "pkg_tavern"),
        os.path.join(ROOT, "tools", "web_preview"),
    ]
    watched_files = [
        os.path.join(ROOT, "game.js"),
        os.path.join(ROOT, "data", "DataBundle.js"),
    ]
    max_mtime = 0
    total_count = 0
    latest_rel = "game.js"
    for fp in watched_files:
        if os.path.isfile(fp):
            st = os.stat(fp)
            total_count += 1
            if st.st_mtime_ns > max_mtime:
                max_mtime = st.st_mtime_ns
                latest_rel = os.path.relpath(fp, ROOT).replace("\\", "/")
    for d in watched_dirs:
        if not os.path.isdir(d):
            continue
        for fn in os.listdir(d):
            if not fn.endswith((".js", ".html", ".css")):
                continue
            fp = os.path.join(d, fn)
            if not os.path.isfile(fp):
                continue
            st = os.stat(fp)
            total_count += 1
            if st.st_mtime_ns > max_mtime:
                max_mtime = st.st_mtime_ns
                latest_rel = os.path.relpath(fp, ROOT).replace("\\", "/")
    return {
        "fingerprint": f"{max_mtime}:{total_count}",
        "lastFile": latest_rel,
        "fileCount": total_count,
    }


def read_file_cached_by_mtime(file_path):
    st = os.stat(file_path)
    key = (st.st_mtime_ns, st.st_size)
    with _FILE_MEM_CACHE_LOCK:
        hit = _FILE_MEM_CACHE.get(file_path)
        if hit is not None and hit[0] == key:
            return hit[1]
    with open(file_path, "rb") as fh:
        data = fh.read()
    with _FILE_MEM_CACHE_LOCK:
        _FILE_MEM_CACHE[file_path] = (key, data)
    return data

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


def get_qa_dir():
    return os.environ.get("SHANHAI_QA_DIR") or DEFAULT_QA_DIR


def _md_text(v, fallback="—"):
    if v is None or v == "":
        return fallback
    if isinstance(v, (dict, list)):
        return json.dumps(v, ensure_ascii=False)
    return str(v)


def _md_list(v):
    if isinstance(v, list):
        return v
    if v is None:
        return []
    return [v]


def build_telemetry_markdown(payload):
    out = [
        "# 山海猎魂录战绩快照（预览服导出）",
        "",
        f"- 导出时间：{_md_text(payload.get('exported_at'))}",
        f"- 来源：{_md_text(payload.get('source'), 'preview-server /api/dev/export_telemetry')}",
        f"- 局 ID：{_md_text((payload.get('match') or {}).get('id'))}",
        "",
    ]

    def add_section(title, lines):
        out.append(f"## {title}")
        out.append("")
        out.extend(lines if lines else ["- 无"])
        out.append("")

    m = payload.get("match") or {}
    add_section("局战绩", [
        f"- 关卡/猎场：{_md_text(m.get('stage'))}",
        f"- 得分：{_md_text(m.get('score'))}",
        f"- 命中 / 射出 / 命中率：{_md_text(m.get('hits'))} / {_md_text(m.get('shots'))} / {_md_text(m.get('accuracy'))}",
        f"- 用时：{_md_text(m.get('duration_ms'))} ms",
        f"- 结果：{_md_text(m.get('result'))}",
    ])

    c = payload.get("character") or {}
    add_section("角色", [
        f"- 名称：{_md_text(c.get('name'))}",
        f"- 等级：{_md_text(c.get('level'))}",
        f"- 境界：{_md_text(c.get('realm'))}",
        f"- 属性：{_md_text(c.get('attributes'))}",
        f"- 气血 / 内力：{_md_text(c.get('hp'))} / {_md_text(c.get('stamina'))}",
        f"- 猎金 / 玄铁 / 羽箭：{_md_text(c.get('gold'))} / {_md_text(c.get('essence'))} / {_md_text(c.get('arrows'))}",
    ])

    inv = payload.get("inventory") or {}
    inv_lines = []
    for it in _md_list(inv.get("items")):
        if isinstance(it, dict):
            lock_tag = " [锁]" if it.get("locked") else ""
            inv_lines.append(f"- {_md_text(it.get('name'))}{lock_tag} x {_md_text(it.get('count'), '1')}")
        else:
            inv_lines.append(f"- {_md_text(it)}")
    add_section("背包", inv_lines)

    ch = payload.get("chest") or {}
    ch_lines = [f"- 乾坤大箱格位：{_md_text(ch.get('used'), '0')} / {_md_text(ch.get('capacity'), '120')}"]
    for it in _md_list(ch.get("items")):
        if isinstance(it, dict):
            lock_tag = " [锁]" if it.get("locked") else ""
            tab_tag = f"[{it.get('tab')}] " if it.get("tab") else ""
            ch_lines.append(f"- {tab_tag}{_md_text(it.get('name'))}{lock_tag} x {_md_text(it.get('count'), '1')}")
        else:
            ch_lines.append(f"- {_md_text(it)}")
    add_section("大箱子", ch_lines)

    perf = payload.get("performance") or {}
    add_section("帧率", [
        f"- 平均 FPS：{_md_text(perf.get('fps_avg'))}",
        f"- 最低 FPS：{_md_text(perf.get('fps_min'))}",
        f"- 采样帧数：{_md_text(perf.get('samples'))}",
    ])

    errs = _md_list(payload.get("errors"))
    err_lines = []
    for e in errs[-20:]:
        if isinstance(e, dict):
            ts = f"（{e['time']}）" if e.get("time") else ""
            err_lines.append(f"- {_md_text(e.get('message'))}{ts}")
        else:
            err_lines.append(f"- {_md_text(e)}")
    add_section("报错日志", err_lines)

    metrics_obj = payload.get("metrics") or {}
    ms = payload.get("martialSkills") or {}
    cp = payload.get("campfirePatrol") or {}
    add_section("武艺心法与养肝系统", [
        f"- 已点亮武艺心法：{_md_text(ms.get('learned'))}",
        f"- 装配槽位（箭技 / 大招）：{_md_text(ms.get('activeSlots'))} / {_md_text(ms.get('ultSlot'))}",
        f"- 巡山托管状态：{_md_text(metrics_obj.get('autoPatrolEnabled'))}",
        f"- 凡品自动熔炉：{_md_text(metrics_obj.get('autoSmeltCommon'))}",
        f"- 篝火巡猎收益：累积 {_md_text(cp.get('minutes'), '0')} 分钟，待领猎金 {_md_text(cp.get('goldPending'), '0')}、玄铁 {_md_text(cp.get('essencePending'), '0')}",
        f"- 拦截弹幕数 / 破招数 / 妙手连珠数：{_md_text(metrics_obj.get('projectilesIntercepted'), '0')} / {_md_text(metrics_obj.get('breaksCount'), '0')} / {_md_text(metrics_obj.get('perfectReloads'), '0')}",
        f"- 受击来源明细：{_md_text(metrics_obj.get('damageSources'))}",
    ])

    add_section("关键指标", [f"- {k}：{_md_text(metrics_obj[k])}" for k in metrics_obj])
    return "\n".join(out)


def write_atomic_utf8(file_path, content):
    tmp = f"{file_path}.tmp-{os.getpid()}-{threading.get_ident()}"
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(content)
    os.replace(tmp, file_path)


class PreviewHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def setup(self):
        super().setup()
        try:
            self.connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            self.connection.settimeout(5.0)
        except OSError:
            pass

    def address_string(self):
        return self.client_address[0]

    def log_message(self, fmt, *args):
        if os.environ.get("SHANHAI_PREVIEW_QUIET") == "1":
            return
        sys.stdout.write(f"[web-preview] {self.address_string()} - {fmt % args}\n")
        sys.stdout.flush()

    def _send_connection_header(self):
        conn_hdr = (self.headers.get("Connection") or "").lower()
        if "close" in conn_hdr or self.request_version == "HTTP/1.0":
            self.close_connection = True
            self.send_header("Connection", "close")
        else:
            self.close_connection = False
            self.send_header("Connection", "keep-alive")

    def send_json(self, payload, status=200, head_only=False):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._send_connection_header()
        self.end_headers()
        if not head_only:
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                self.close_connection = True

    def send_file_response(self, file_path, head_only=False):
        if not file_path or not os.path.isfile(file_path):
            self.send_json({"error": "not_found", "path": self.path}, status=404, head_only=head_only)
            return
        ext = os.path.splitext(file_path)[1].lower()
        ctype = EXTRA_MIME_TYPES.get(ext) or mimetypes.guess_type(file_path)[0] or "application/octet-stream"
        try:
            data = read_file_cached_by_mtime(file_path)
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
                self._send_connection_header()
                self.end_headers()
                return
            if status_kind == "ok":
                chunk = data[start:end + 1]
                self.send_response(206)
                self.send_header("Content-Type", ctype)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes {start}-{end}/{total_len}")
                self.send_header("Content-Length", str(len(chunk)))
                self.send_header("Cache-Control", "no-store")
                self._send_connection_header()
                self.end_headers()
                if not head_only:
                    try:
                        self.wfile.write(chunk)
                    except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                        self.close_connection = True
                return
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self._send_connection_header()
        self.end_headers()
        if not head_only:
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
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
            self.send_header("Cache-Control", "no-store")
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
        if parsed.path == "/api/dev/watch_version":
            st = compute_source_watch_state()
            self.send_json({"ok": True, **st})
            return
        if parsed.path == "/api/dev/sse_watch":
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-cache, no-store")
            self.send_header("Connection", "keep-alive")
            self.end_headers()
            try:
                self.connection.settimeout(None)
            except OSError:
                pass
            prev = compute_source_watch_state()
            try:
                hello = json.dumps({"ok": True, **prev}, ensure_ascii=False)
                self.wfile.write(f"event: hello\ndata: {hello}\n\n".encode("utf-8"))
                self.wfile.flush()
                ticks = 0
                while True:
                    time.sleep(0.65)
                    ticks += 1
                    cur = compute_source_watch_state()
                    if cur["fingerprint"] != prev["fingerprint"]:
                        prev = cur
                        msg = json.dumps({"changedFile": cur["lastFile"], "fingerprint": cur["fingerprint"]}, ensure_ascii=False)
                        self.wfile.write(f"event: reload\ndata: {msg}\n\n".encode("utf-8"))
                        self.wfile.flush()
                    elif ticks % 15 == 0:
                        self.wfile.write(b": keepalive\n\n")
                        self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
                self.close_connection = True
            return
        if parsed.path == "/api/dev/export_telemetry":
            self.send_json({
                "ok": False,
                "error": "method_not_allowed",
                "hint": "POST JSON to /api/dev/export_telemetry",
            }, status=405)
            return
        target = self.resolve_request_file(self.path)
        self.send_file_response(target, head_only=False)

    def do_POST(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path != "/api/dev/export_telemetry":
            self.send_json({"ok": False, "error": "not_found", "path": parsed.path}, status=404)
            return
        try:
            content_len = int(self.headers.get("Content-Length") or "0")
        except ValueError:
            self.send_json({"ok": False, "error": "invalid_content_length"}, status=400)
            return
        if content_len > MAX_TELEMETRY_BODY_BYTES:
            self.send_json({
                "ok": False,
                "error": "payload_too_large",
                "max_bytes": MAX_TELEMETRY_BODY_BYTES,
            }, status=413)
            return
        raw = self.rfile.read(content_len) if content_len > 0 else b""
        if len(raw) > MAX_TELEMETRY_BODY_BYTES:
            self.send_json({
                "ok": False,
                "error": "payload_too_large",
                "max_bytes": MAX_TELEMETRY_BODY_BYTES,
            }, status=413)
            return
        try:
            payload = json.loads(raw.decode("utf-8"))
        except Exception as exc:
            self.send_json({"ok": False, "error": "invalid_json", "detail": str(exc)}, status=400)
            return
        if not isinstance(payload, dict):
            self.send_json({"ok": False, "error": "payload_must_be_object"}, status=400)
            return

        bj_tz = datetime.timezone(datetime.timedelta(hours=8))
        payload["exported_at"] = payload.get("exported_at") or datetime.datetime.now(bj_tz).isoformat()
        payload["source"] = payload.get("source") or "preview-server /api/dev/export_telemetry"

        qa_dir = get_qa_dir()
        try:
            os.makedirs(qa_dir, exist_ok=True)
            json_path = os.path.join(qa_dir, "latest_telemetry.json")
            md_path = os.path.join(qa_dir, "latest_telemetry.md")
            write_atomic_utf8(json_path, json.dumps(payload, ensure_ascii=False, indent=2))
            write_atomic_utf8(md_path, build_telemetry_markdown(payload))
            self.send_json({
                "ok": True,
                "json": json_path,
                "markdown": md_path,
                "received_at": payload["exported_at"],
            }, status=200)
        except Exception as exc:
            self.send_json({"ok": False, "error": "write_failed", "detail": str(exc)}, status=500)


class ThreadingHTTPServerV6(ThreadingHTTPServer):
    address_family = socket.AF_INET6


def main():
    parser = argparse.ArgumentParser(description="《山海猎魂录》本地 H5 真代码预览台")
    parser.add_argument("--host", default="127.0.0.1", help="监听地址，默认 127.0.0.1")
    parser.add_argument("--port", type=int, default=18090, help="监听端口，默认 18090")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), PreviewHandler)
    server.daemon_threads = True
    v6_server = None
    if args.host in ("127.0.0.1", "localhost"):
        try:
            v6_server = ThreadingHTTPServerV6(("::1", args.port), PreviewHandler)
            v6_server.daemon_threads = True
            threading.Thread(target=v6_server.serve_forever, daemon=True).start()
        except OSError:
            v6_server = None
    url = f"http://{args.host}:{args.port}/"
    print(f"[web-preview] Serving ShanHai Mini Game real entry at {url} (dual-stack localhost:{args.port})", flush=True)
    print(f"[web-preview] Repo root: {ROOT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[web-preview] Stopped.", flush=True)
    finally:
        if v6_server is not None:
            v6_server.server_close()
        server.server_close()


if __name__ == "__main__":
    main()
