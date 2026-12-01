import json
import hmac
import os
import platform
import signal
import ssl
import subprocess
import sys
import threading
import time
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import disk_usage
from urllib.parse import parse_qs, quote, urlparse


SHARED_ROOT = Path(os.environ.get("LUX_SHARED_DIR", "/mnt/data/lux-share")).resolve()
ALLOWED_ORIGIN = os.environ.get("LUX_ALLOWED_ORIGIN", "https://lux.example.com")
MAX_BODY_BYTES = 16_384
MAX_FILE_BYTES = 512 * 1024
MAX_CONTROL_BODY_BYTES = MAX_FILE_BYTES * 3 + 4096
MAX_RESULTS = 200
MAX_SCANNED_FILES = 20_000
TEXT_EXTENSIONS = {
    ".cfg", ".conf", ".csv", ".css", ".html", ".ini", ".js", ".json",
    ".log", ".md", ".py", ".sh", ".toml", ".ts", ".txt", ".xml", ".yaml", ".yml",
}
BLOCKED_NAMES = {".env", "credentials", "id_rsa", "id_ed25519", "secrets"}
RATE_LIMIT = 60
RATE_WINDOW_SECONDS = 60
CONTROL_TOKEN = os.environ.get("LUX_CONTROL_TOKEN", "")
MAX_COMMAND_LENGTH = 8_000
MAX_TERMINAL_OUTPUT_CHARS = 24_000
TERMINAL_TIMEOUT_SECONDS = int(os.environ.get("LUX_TERMINAL_TIMEOUT", "120"))
TERMINAL_DEFAULT_CWD = os.environ.get("LUX_TERMINAL_CWD", "/")
DOCGEN_SCRIPT = Path(__file__).with_name("docgen.py")
DOCUMENT_TYPES = {"docx": ".docx", "xlsx": ".xlsx"}
MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024
request_times = defaultdict(deque)
request_times_lock = threading.Lock()


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False).encode("utf-8")


def relative_path(path):
    return path.relative_to(SHARED_ROOT).as_posix() or "."


def is_safe_name(name):
    lowered = name.lower()
    return not name.startswith(".") and lowered not in BLOCKED_NAMES and not any(
        lowered.endswith(suffix) for suffix in (".key", ".pem", ".p12", ".pfx")
    )


def resolve_shared_path(value, must_exist=True):
    if not isinstance(value, str) or "\x00" in value:
        raise ValueError("路径格式无效")
    candidate = Path(value)
    if candidate.is_absolute():
        raise ValueError("只允许使用共享目录中的相对路径")
    if any(part in (".", "..") or not is_safe_name(part) for part in candidate.parts):
        raise ValueError("路径包含不允许访问的目录或文件")
    resolved = (SHARED_ROOT / candidate).resolve(strict=must_exist)
    if not resolved.is_relative_to(SHARED_ROOT):
        raise ValueError("路径超出共享目录范围")
    current = SHARED_ROOT
    for part in candidate.parts:
        current = current / part
        if current.is_symlink():
            raise ValueError("不允许通过符号链接访问文件")
    if must_exist and not resolved.exists():
        raise ValueError("文件或目录不存在")
    return resolved


def iter_text_files(start_path):
    if start_path.is_file():
        if start_path.suffix.lower() in TEXT_EXTENSIONS and is_safe_name(start_path.name):
            yield start_path
        return
    scanned = 0
    for current, dirs, files in os.walk(start_path, followlinks=False):
        current_path = Path(current)
        dirs[:] = [
            name for name in dirs
            if is_safe_name(name) and not (current_path / name).is_symlink()
        ]
        for name in files:
            path = current_path / name
            if not is_safe_name(name) or path.is_symlink() or path.suffix.lower() not in TEXT_EXTENSIONS:
                continue
            scanned += 1
            if scanned > MAX_SCANNED_FILES:
                return
            yield path


def run_tool(name, arguments):
    if name == "list_server_files":
        path = resolve_shared_path(arguments.get("path", ""))
        if not path.is_dir():
            raise ValueError("指定路径不是目录")
        entries = []
        for child in sorted(path.iterdir(), key=lambda item: (not item.is_dir(), item.name.lower())):
            if child.is_symlink() or not is_safe_name(child.name):
                continue
            entries.append({
                "path": relative_path(child),
                "type": "directory" if child.is_dir() else "file",
                **({"size": child.stat().st_size} if child.is_file() else {}),
            })
            if len(entries) >= MAX_RESULTS:
                break
        return {"path": relative_path(path), "entries": entries, "truncated": len(entries) == MAX_RESULTS}

    if name == "read_server_file":
        path = resolve_shared_path(arguments.get("path"))
        if not path.is_file() or path.suffix.lower() not in TEXT_EXTENSIONS:
            raise ValueError("只允许读取共享目录中的文本文件")
        size = path.stat().st_size
        if size > MAX_FILE_BYTES:
            raise ValueError("文件超过 128 KB 读取上限")
        return {
            "path": relative_path(path),
            "content": path.read_text(encoding="utf-8", errors="replace"),
            "truncated": False,
        }

    if name == "search_server_files":
        query = arguments.get("query")
        if not isinstance(query, str) or not query.strip():
            raise ValueError("请输入要搜索的文本")
        query = query.strip()[:200].casefold()
        start_path = resolve_shared_path(arguments.get("path", ""))
        if not start_path.is_dir():
            raise ValueError("搜索路径不是目录")
        results = []
        scanned = 0
        for path in iter_text_files(start_path):
            scanned += 1
            if path.stat().st_size > MAX_FILE_BYTES:
                continue
            content = path.read_text(encoding="utf-8", errors="replace")
            for line_number, line in enumerate(content.splitlines(), start=1):
                if query in line.casefold():
                    results.append({
                        "path": relative_path(path),
                        "line": line_number,
                        "text": line[:500],
                    })
                    if len(results) >= MAX_RESULTS:
                        return {"query": query, "results": results, "truncated": True}
        return {
            "query": query,
            "results": results,
            "truncated": scanned >= MAX_SCANNED_FILES,
        }

    raise ValueError("未启用此本地工具")


def get_server_status():
    memory = {}
    with open("/proc/meminfo", encoding="ascii") as meminfo:
        for line in meminfo:
            key, value = line.split(":", 1)
            if key in {"MemTotal", "MemAvailable"}:
                memory[key] = int(value.strip().split()[0]) * 1024
    with open("/proc/uptime", encoding="ascii") as uptime_file:
        uptime_seconds = int(float(uptime_file.read().split()[0]))
    disk = disk_usage(SHARED_ROOT)
    return {
        "hostname": platform.node(),
        "platform": platform.platform(),
        "uptime_seconds": uptime_seconds,
        "load_average": list(os.getloadavg()),
        "memory_bytes": {
            "total": memory["MemTotal"],
            "available": memory["MemAvailable"],
        },
        "shared_directory_disk_bytes": {
            "total": disk.total,
            "used": disk.used,
            "free": disk.free,
        },
    }


def write_server_file(arguments):
    if set(arguments) != {"path", "content"}:
        raise ValueError("写入文件需要且只允许 path 和 content 参数")
    content = arguments["content"]
    if not isinstance(content, str):
        raise ValueError("文件内容必须是文本")
    encoded = content.encode("utf-8")
    if len(encoded) > MAX_FILE_BYTES:
        raise ValueError("文件超过 128 KB 写入上限")
    path = resolve_shared_path(arguments["path"], must_exist=False)
    if path == SHARED_ROOT or path.suffix.lower() not in TEXT_EXTENSIONS:
        raise ValueError("只允许在共享目录中写入受支持的文本文件")
    if not path.parent.is_dir():
        raise ValueError("目标目录不存在")
    if path.exists() and not path.is_file():
        raise ValueError("目标路径不是普通文件")
    flags = os.O_WRONLY | os.O_CREAT | os.O_TRUNC | getattr(os, "O_NOFOLLOW", 0)
    descriptor = os.open(path, flags, 0o640)
    with os.fdopen(descriptor, "wb") as output:
        output.write(encoded)
        output.flush()
        os.fsync(output.fileno())
    return {
        "path": relative_path(path),
        "bytes_written": len(encoded),
    }


def delete_server_file(arguments):
    if set(arguments) != {"path"}:
        raise ValueError("删除文件需要且只允许 path 参数")
    path = resolve_shared_path(arguments["path"])
    if not path.is_file() or path.suffix.lower() not in TEXT_EXTENSIONS:
        raise ValueError("只允许删除共享目录中的受支持文本文件")
    path.unlink()
    return {"path": relative_path(path), "deleted": True}


def run_server_command(arguments):
    command = arguments.get("command")
    if not isinstance(command, str) or not command.strip():
        raise ValueError("命令不能为空")
    if len(command) > MAX_COMMAND_LENGTH:
        raise ValueError("命令长度超过限制")
    cwd = arguments.get("cwd") or TERMINAL_DEFAULT_CWD
    if not isinstance(cwd, str) or not os.path.isabs(cwd) or not os.path.isdir(cwd):
        raise ValueError("工作目录无效或不存在的绝对路径")
    started = time.monotonic()
    process = subprocess.Popen(
        ["/bin/bash", "-lc", command],
        cwd=cwd,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        start_new_session=True,
    )
    timed_out = False
    try:
        stdout, stderr = process.communicate(timeout=TERMINAL_TIMEOUT_SECONDS)
    except subprocess.TimeoutExpired:
        timed_out = True
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        stdout, stderr = process.communicate()
    return {
        "command": command,
        "cwd": cwd,
        "exit_code": process.returncode,
        "timed_out": timed_out,
        "duration_ms": int((time.monotonic() - started) * 1000),
        "stdout": stdout[:MAX_TERMINAL_OUTPUT_CHARS],
        "stderr": stderr[:MAX_TERMINAL_OUTPUT_CHARS],
        "stdout_truncated": len(stdout) > MAX_TERMINAL_OUTPUT_CHARS,
        "stderr_truncated": len(stderr) > MAX_TERMINAL_OUTPUT_CHARS,
    }


def create_document(arguments):
    if not isinstance(arguments, dict):
        raise ValueError("参数格式无效")
    kind = arguments.get("type")
    filename = arguments.get("filename")
    if kind not in DOCUMENT_TYPES:
        raise ValueError("只支持生成 docx 或 xlsx 文档")
    if not isinstance(filename, str) or not filename.strip():
        raise ValueError("缺少文件名")
    name = filename.strip()
    if "/" in name or "\\" in name or name.startswith("."):
        raise ValueError("文件名只能是共享目录中的文件名，不能包含路径")
    if Path(name).suffix.lower() != DOCUMENT_TYPES[kind]:
        raise ValueError(f"文件名应以 {DOCUMENT_TYPES[kind]} 结尾")
    allowed_keys = {"type", "filename", "title", "paragraphs", "tables", "sheets"}
    payload = {key: arguments[key] for key in allowed_keys if key in arguments}
    encoded = json.dumps(payload, ensure_ascii=False)
    if len(encoded.encode("utf-8")) > MAX_CONTROL_BODY_BYTES:
        raise ValueError("文档内容过大")
    if not DOCGEN_SCRIPT.is_file():
        raise ValueError("服务器缺少文档生成脚本")
    environment = {**os.environ, "LUX_SHARED_DIR": str(SHARED_ROOT)}
    try:
        process = subprocess.run(
            [sys.executable, str(DOCGEN_SCRIPT), encoded],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=60,
            env=environment,
        )
    except subprocess.TimeoutExpired:
        raise ValueError("生成文档超时")
    output = (process.stdout or "").strip().splitlines()
    parsed = None
    if output:
        try:
            parsed = json.loads(output[-1])
        except ValueError:
            parsed = None
    if process.returncode != 0:
        message = parsed.get("error") if isinstance(parsed, dict) else None
        raise ValueError(message or (process.stderr or "").strip()[:300] or "生成文档失败")
    if not isinstance(parsed, dict) or "path" not in parsed:
        raise ValueError("文档生成结果无效")
    return parsed


def run_control_tool(name, arguments):
    if name == "get_server_status" and not arguments:
        return get_server_status()
    if name == "write_server_file":
        return write_server_file(arguments)
    if name == "delete_server_file":
        return delete_server_file(arguments)
    if name == "run_server_command":
        return run_server_command(arguments)
    if name == "create_document":
        return create_document(arguments)
    raise ValueError("未启用此服务器控制操作")


class BridgeHandler(BaseHTTPRequestHandler):
    server_version = "LuxLocalBridge/1.0"

    def log_message(self, format_string, *args):
        message = format_string % args
        print(f"{self.log_date_time_string()} {self.client_address[0]} {message}", flush=True)

    def send_json(self, status, value):
        payload = json_bytes(value)
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_cors_headers()
        self.end_headers()
        self.wfile.write(payload)

    def send_cors_headers(self):
        if self.headers.get("Origin") == ALLOWED_ORIGIN:
            self.send_header("Access-Control-Allow-Origin", ALLOWED_ORIGIN)
            self.send_header("Vary", "Origin")

    def verify_origin(self):
        if self.headers.get("Origin") != ALLOWED_ORIGIN:
            self.send_json(403, {"error": "请求来源不被允许"})
            return False
        return True

    def check_rate_limit(self):
        now = time.monotonic()
        with request_times_lock:
            requests = request_times[self.client_address[0]]
            while requests and now - requests[0] > RATE_WINDOW_SECONDS:
                requests.popleft()
            if len(requests) >= RATE_LIMIT:
                return False
            requests.append(now)
        return True

    def verify_control_token(self):
        authorization = self.headers.get("Authorization", "")
        token = authorization.removeprefix("Bearer ").strip()
        if not CONTROL_TOKEN:
            self.send_json(503, {"error": "服务器控制令牌尚未配置"})
            return False
        if not token or not hmac.compare_digest(token, CONTROL_TOKEN):
            self.send_json(401, {"error": "服务器控制令牌无效"})
            return False
        return True

    def do_OPTIONS(self):
        if not self.verify_origin():
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", ALLOWED_ORIGIN)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.send_header("Access-Control-Max-Age", "600")
        self.send_header("Vary", "Origin")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        request_path = urlparse(self.path).path
        if request_path == "/ca.crt":
            ca_cert = os.environ.get("LUX_TLS_CA_CERT")
            if not ca_cert:
                self.send_json(404, {"error": "未配置局域网证书"})
                return
            try:
                payload = Path(ca_cert).read_bytes()
            except OSError as error:
                print(f"Local CA certificate read failed: {error}", flush=True)
                self.send_json(500, {"error": "无法读取局域网证书"})
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/x-x509-ca-cert")
            self.send_header("Content-Length", str(len(payload)))
            self.send_header("Content-Disposition", 'attachment; filename="lux-local-ca.crt"')
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(payload)
            return
        if not self.verify_origin():
            return
        if request_path == "/download":
            if self.verify_control_token():
                self.send_shared_file()
            return
        if request_path != "/health":
            self.send_json(404, {"error": "未找到接口"})
            return
        tools = ["list_server_files", "search_server_files", "read_server_file"]
        if CONTROL_TOKEN:
            tools.extend([
                "get_server_status",
                "write_server_file",
                "delete_server_file",
                "run_server_command",
                "create_document",
                "download_server_file",
            ])
        self.send_json(200, {
            "ok": True,
            "tools": tools,
            "shared_directory_writable": os.access(SHARED_ROOT, os.W_OK),
        })

    def send_shared_file(self):
        query = parse_qs(urlparse(self.path).query)
        name = (query.get("path") or [""])[0]
        try:
            path = resolve_shared_path(name)
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
            return
        if not path.is_file():
            self.send_json(400, {"error": "只能下载共享目录中的文件"})
            return
        size = path.stat().st_size
        if size > MAX_DOWNLOAD_BYTES:
            self.send_json(413, {"error": "文件超过 50 MB 下载上限"})
            return
        encoded_name = quote(path.name)
        self.send_response(200)
        self.send_header("Content-Type", "application/octet-stream")
        self.send_header("Content-Length", str(size))
        self.send_header(
            "Content-Disposition",
            f'attachment; filename="{encoded_name}"; filename*=UTF-8\'\'{encoded_name}',
        )
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Expose-Headers", "Content-Disposition")
        self.send_cors_headers()
        self.end_headers()
        try:
            with path.open("rb") as source:
                while True:
                    chunk = source.read(65536)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
        except OSError as error:
            print(f"Shared file download failed: {error}", flush=True)

    def do_POST(self):
        if not self.verify_origin():
            return
        request_path = urlparse(self.path).path
        if request_path not in {"/tools", "/control"}:
            self.send_json(404, {"error": "未找到接口"})
            return
        if request_path == "/control" and not self.verify_control_token():
            return
        if not self.check_rate_limit():
            self.send_json(429, {"error": "本地工具调用过于频繁，请稍后重试"})
            return
        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.send_json(400, {"error": "请求长度无效"})
            return
        max_body_bytes = MAX_CONTROL_BODY_BYTES if request_path == "/control" else MAX_BODY_BYTES
        if content_length < 1 or content_length > max_body_bytes:
            self.send_json(413, {"error": "请求内容为空或超过限制"})
            return
        try:
            body = json.loads(self.rfile.read(content_length))
            if not isinstance(body, dict):
                raise ValueError("请求内容格式无效")
            name = body.get("name")
            arguments = body.get("arguments", {})
            if not isinstance(arguments, dict):
                raise ValueError("工具参数格式无效")
            if request_path == "/control":
                self.send_json(200, {"result": run_control_tool(name, arguments)})
                return
            result = run_tool(name, arguments)
            self.send_json(200, {"result": result})
        except (UnicodeDecodeError, json.JSONDecodeError):
            self.send_json(400, {"error": "请求 JSON 格式无效"})
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
        except OSError as error:
            if request_path == "/control":
                print(f"Local server control operation failed: {error}", flush=True)
                self.send_json(500, {"error": "执行服务器控制操作时发生错误"})
            else:
                print(f"Local tool file operation failed: {error}", flush=True)
                self.send_json(500, {"error": "读取共享文件时发生错误"})


def create_server(bind_host, bind_port, tls_context=None):
    server = ThreadingHTTPServer((bind_host, bind_port), BridgeHandler)
    if tls_context:
        server.socket = tls_context.wrap_socket(server.socket, server_side=True)
    server.daemon_threads = True
    return server


def main():
    if not SHARED_ROOT.is_dir():
        raise SystemExit(f"Shared directory does not exist: {SHARED_ROOT}")
    tls_cert = os.environ.get("LUX_TLS_CERT")
    tls_key = os.environ.get("LUX_TLS_KEY")
    if not tls_cert or not tls_key:
        raise SystemExit("LUX_TLS_CERT and LUX_TLS_KEY must be configured for LAN access")

    tls_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls_context.minimum_version = ssl.TLSVersion.TLSv1_2
    tls_context.load_cert_chain(tls_cert, tls_key)

    tailscale_server = create_server(
        os.environ.get("LUX_BIND_HOST", "127.0.0.1"),
        int(os.environ.get("LUX_BIND_PORT", "8765")),
    )
    lan_server = create_server(
        os.environ.get("LUX_LAN_BIND_HOST", "192.168.1.10"),
        int(os.environ.get("LUX_LAN_BIND_PORT", "8766")),
        tls_context,
    )
    threading.Thread(target=tailscale_server.serve_forever, daemon=True).start()
    print(
        f"Local bridge listening on http://{tailscale_server.server_address[0]}:"
        f"{tailscale_server.server_address[1]} and "
        f"https://{lan_server.server_address[0]}:{lan_server.server_address[1]}; "
        f"shared files: {SHARED_ROOT}",
        flush=True,
    )
    lan_server.serve_forever()


if __name__ == "__main__":
    main()
