import http.client
import json
import os
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch


shared_dir = tempfile.TemporaryDirectory()
os.environ["LUX_SHARED_DIR"] = shared_dir.name
sys.path.insert(0, str(Path(__file__).parent))

import server


class LocalBridgeToolTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(shared_dir.name)
        (self.root / "notes").mkdir(exist_ok=True)
        (self.root / "notes" / "idea.txt").write_text("洛曦工具桥只读测试\n第二行", encoding="utf-8")
        (self.root / ".env").write_text("SHOULD_NOT_APPEAR=secret", encoding="utf-8")
        (self.root / "binary.bin").write_bytes(b"\x00\x01")

    def test_list_only_returns_shared_text_files_and_directories(self):
        result = server.run_tool("list_server_files", {})
        paths = {entry["path"] for entry in result["entries"]}
        self.assertIn("notes", paths)
        self.assertNotIn(".env", paths)
        self.assertNotIn("binary.bin", paths)

    def test_read_text_file_from_shared_directory(self):
        result = server.run_tool("read_server_file", {"path": "notes/idea.txt"})
        self.assertEqual(result["content"], "洛曦工具桥只读测试\n第二行")

    def test_write_text_file_inside_shared_directory(self):
        result = server.write_server_file({
            "path": "notes/new.txt",
            "content": "由洛曦写入",
        })
        self.assertEqual(result["path"], "notes/new.txt")
        self.assertEqual((self.root / "notes" / "new.txt").read_text(encoding="utf-8"), "由洛曦写入")

    def test_write_can_update_existing_text_file(self):
        result = server.write_server_file({
            "path": "notes/idea.txt",
            "content": "更新后的内容",
        })
        self.assertEqual(result["bytes_written"], len("更新后的内容".encode("utf-8")))
        self.assertEqual((self.root / "notes" / "idea.txt").read_text(encoding="utf-8"), "更新后的内容")

    def test_write_rejects_traversal_and_unsupported_files(self):
        with self.assertRaises(ValueError):
            server.write_server_file({"path": "../outside.txt", "content": "no"})
        with self.assertRaises(ValueError):
            server.write_server_file({"path": "notes/payload.bin", "content": "no"})

    def test_write_enforces_size_limit(self):
        with self.assertRaises(ValueError):
            server.write_server_file({"path": "notes/large.txt", "content": "x" * (server.MAX_FILE_BYTES + 1)})

    def test_delete_text_file_inside_shared_directory(self):
        result = server.delete_server_file({"path": "notes/idea.txt"})
        self.assertTrue(result["deleted"])
        self.assertFalse((self.root / "notes" / "idea.txt").exists())

    def test_delete_rejects_directories_and_traversal(self):
        with self.assertRaises(ValueError):
            server.delete_server_file({"path": "notes"})
        with self.assertRaises(ValueError):
            server.delete_server_file({"path": "../outside.txt"})

    def test_search_returns_matching_line(self):
        result = server.run_tool("search_server_files", {"query": "只读测试"})
        self.assertEqual(result["results"][0]["path"], "notes/idea.txt")
        self.assertEqual(result["results"][0]["line"], 1)

    def test_path_traversal_is_rejected(self):
        with self.assertRaises(ValueError):
            server.run_tool("read_server_file", {"path": "../etc/passwd"})

    def test_unknown_tool_is_rejected(self):
        with self.assertRaises(ValueError):
            server.run_tool("run_shell", {"command": "id"})

    def test_control_status_requires_token_and_rejects_commands(self):
        http_server = server.ThreadingHTTPServer(("127.0.0.1", 0), server.BridgeHandler)
        thread = threading.Thread(target=http_server.serve_forever)
        thread.start()
        try:
            with patch.object(server, "CONTROL_TOKEN", "test-control-token"), \
                    patch.object(server, "get_server_status", return_value={"uptime_seconds": 42}):
                connection = http.client.HTTPConnection(*http_server.server_address)
                connection.request(
                    "POST",
                    "/control",
                    body='{"name":"get_server_status","arguments":{}}',
                    headers={"Origin": server.ALLOWED_ORIGIN, "Content-Type": "application/json"},
                )
                response = connection.getresponse()
                self.assertEqual(response.status, 401)
                response.read()
                connection.close()

                connection = http.client.HTTPConnection(*http_server.server_address)
                connection.request(
                    "POST",
                    "/control",
                    body='{"name":"get_server_status","arguments":{}}',
                    headers={
                        "Origin": server.ALLOWED_ORIGIN,
                        "Content-Type": "application/json",
                        "Authorization": "Bearer test-control-token",
                    },
                )
                response = connection.getresponse()
                self.assertEqual(response.status, 200)
                self.assertEqual(json.loads(response.read()), {"result": {"uptime_seconds": 42}})
                connection.close()

                connection = http.client.HTTPConnection(*http_server.server_address)
                connection.request(
                    "POST",
                    "/control",
                    body='{"name":"write_server_file","arguments":{"path":"notes/result.txt","content":"approved"}}',
                    headers={
                        "Origin": server.ALLOWED_ORIGIN,
                        "Content-Type": "application/json",
                        "Authorization": "Bearer test-control-token",
                    },
                )
                response = connection.getresponse()
                self.assertEqual(response.status, 200)
                self.assertEqual(json.loads(response.read()), {
                    "result": {"path": "notes/result.txt", "bytes_written": len("approved")},
                })
                connection.close()

                large_content = "写" * 6_000
                connection = http.client.HTTPConnection(*http_server.server_address)
                connection.request(
                    "POST",
                    "/control",
                    body=json.dumps({
                        "name": "write_server_file",
                        "arguments": {"path": "notes/large.txt", "content": large_content},
                    }),
                    headers={
                        "Origin": server.ALLOWED_ORIGIN,
                        "Content-Type": "application/json",
                        "Authorization": "Bearer test-control-token",
                    },
                )
                response = connection.getresponse()
                self.assertEqual(response.status, 200)
                self.assertEqual((self.root / "notes" / "large.txt").read_text(encoding="utf-8"), large_content)
                connection.close()

                connection = http.client.HTTPConnection(*http_server.server_address)
                connection.request(
                    "POST",
                    "/control",
                    body='{"name":"run_shell","arguments":{"command":"id"}}',
                    headers={
                        "Origin": server.ALLOWED_ORIGIN,
                        "Content-Type": "application/json",
                        "Authorization": "Bearer test-control-token",
                    },
                )
                response = connection.getresponse()
                self.assertEqual(response.status, 400)
                self.assertIn("未启用", response.read().decode("utf-8"))
                connection.close()
        finally:
            http_server.shutdown()
            thread.join()
            http_server.server_close()

    def test_ca_certificate_is_downloadable_without_relaxing_health_origin_check(self):
        ca_cert = self.root / "ca.crt"
        ca_cert.write_bytes(b"public test certificate")
        http_server = server.ThreadingHTTPServer(("127.0.0.1", 0), server.BridgeHandler)
        thread = threading.Thread(target=http_server.serve_forever)
        thread.start()
        try:
            with patch.dict(os.environ, {"LUX_TLS_CA_CERT": str(ca_cert)}):
                connection = http.client.HTTPConnection(*http_server.server_address)
                connection.request("GET", "/ca.crt")
                response = connection.getresponse()
                self.assertEqual(response.status, 200)
                self.assertEqual(response.read(), b"public test certificate")
                connection.close()

            connection = http.client.HTTPConnection(*http_server.server_address)
            connection.request("GET", "/health")
            response = connection.getresponse()
            self.assertEqual(response.status, 403)
            connection.close()

            with patch.object(server, "CONTROL_TOKEN", "test-control-token"):
                connection = http.client.HTTPConnection(*http_server.server_address)
                connection.request("GET", "/health", headers={"Origin": server.ALLOWED_ORIGIN})
                response = connection.getresponse()
                health = json.loads(response.read())
                self.assertEqual(response.status, 200)
                self.assertIn("write_server_file", health["tools"])
                self.assertIn("delete_server_file", health["tools"])
                self.assertIn("shared_directory_writable", health)
                connection.close()
        finally:
            http_server.shutdown()
            thread.join()
            http_server.server_close()


if __name__ == "__main__":
    unittest.main()
