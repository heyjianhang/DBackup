import json
import os
import socket
import subprocess
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from unittest.mock import patch

from ops import cli, engine, instance, wizard
from ops.commands import preflight, snapshot


class CommandTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve() / "instances"
        env = patch.dict(os.environ, DBACKUP_HOME=str(self.root))
        env.start()
        self.addCleanup(env.stop)
        self.cfg = wizard.plan(cli.parse(["setup", "office", "--engine", "docker", "--yes"]))
        if self._testMethodName != "test_conflicting_port":
            # Never depend on whether a real service already occupies the example port.
            sockets = patch("ops.commands.socket.socket")
            sockets.start()
            self.addCleanup(sockets.stop)

    def invoke(self, *argv, ok=True):
        out = StringIO()
        old = os.umask(0o077)
        try:
            with redirect_stdout(out):
                result = cli.main(["--json", *argv])
        finally:
            os.umask(old)
        data = json.loads(out.getvalue())
        self.assertEqual(data["ok"], ok, data)
        self.assertEqual(result == 0, ok)
        return data

    def test_help_outside_repository(self):
        result = subprocess.check_output([instance.ROOT / "dbackup", "--help"], cwd=self.temp.name, text=True)
        for cmd in cli.COMMANDS:
            self.assertIn(cmd, result)

    def test_offline_doctor(self):
        with patch.dict(os.environ, PATH=""):
            result = self.invoke("doctor", ok=False)
        self.assertFalse(result["installed"])
        self.assertEqual(result["auth"], "not_required")
        self.assertEqual([s["engine"] for s in result["engines"]], list(instance.ENGINES))
        self.assertFalse(self.root.exists())

    def test_version_includes_the_matching_default_image(self):
        for flags in (["--version", "--json"], ["--json", "--version"]):
            output = subprocess.check_output([instance.ROOT / "dbackup", *flags], cwd=self.temp.name)
            data = json.loads(output)
            self.assertEqual(data["version"], instance.VERSION)
            self.assertEqual(data["default_image"], instance.LOCAL_IMAGE)
            self.assertTrue(data["ok"])
        self.assertFalse(self.root.exists())

    def test_bad_args_do_not_echo_secrets(self):
        result = self.invoke("request", "/api/health?token=hidden", ok=False)
        self.assertNotIn("hidden", str(result))
        self.assertEqual(result["error"]["code"], "USAGE")

    def test_only_health_is_accepted(self):
        self.assertEqual(cli.parse(["request", "/api/health"]).path, "/api/health")
        self.assertEqual(cli.parse(["request", "office", "/api/health"]).name, "office")
        self.invoke("request", "/api/jobs", ok=False)

    def test_no_write_on_preview(self):
        with patch.object(engine, "run", return_value="") as run:
            for kind in instance.ENGINES:
                data = self.invoke("setup", "demo", "--engine", kind, "--dry-run")
                self.assertEqual(data["instance"]["engine"], kind)
                self.assertEqual(data["instance"]["address"], "http://127.0.0.1:13001")
        self.assertFalse(self.root.exists())
        self.assertFalse(
            any(
                item in ("up", "pull", "build", "stop", "down") for c in run.call_args_list for item in c.args
            )
        )

    def test_install_and_config_reuse_the_secrets(self):
        with (
            patch.object(engine, "run", return_value=""),
            patch.object(engine, "start", return_value={}),
            patch("ops.commands.port_check"),
        ):
            setup = self.invoke("setup", "office", "--yes")
            key_file = self.cfg.folder / ".env"
            keys = instance.read_keys(self.cfg.folder)
            self.assertEqual(key_file.stat().st_mode & 0o777, 0o600)
            for value in keys.values():
                self.assertNotIn(value, str(setup))
                self.assertNotIn(value, (self.cfg.folder / "instance.json").read_text())
            self.invoke("setup", "office", "--yes", ok=False)
            self.invoke("config", "--port", "13555", "--dry-run")
            self.assertEqual(instance.load("office").port, 13001)
            self.invoke("config", "--port", "13555", "--yes")
            self.assertEqual(instance.load("office").port, 13555)
            self.invoke("up", "--yes")
            self.assertEqual(keys, instance.read_keys(self.cfg.folder))
            key_file.unlink()
            self.assertEqual(self.invoke("up", "--yes", ok=False)["error"]["code"], "MISSING_KEYS")
            self.assertFalse(key_file.exists())

    def test_insufficient_authorization_leaves_no_instance(self):
        with patch.object(engine, "run", return_value=""):
            self.assertEqual(self.invoke("setup", ok=False)["error"]["code"], "CONFIRM_REQUIRED")
        self.assertFalse(self.root.exists())

    def test_names_pagination_and_urls(self):
        self.cfg.save(fresh=True)
        second = wizard.plan(
            cli.parse(
                ["setup", "second", "--access", "proxy", "--url", "https://backup.example.com", "--yes"]
            )
        )
        second.save(fresh=True)
        self.assertEqual(self.invoke("envs", "--limit", "1")["next_offset"], 1)
        self.assertEqual(self.invoke("envs", "--offset", "1")["items"][0]["name"], "second")
        self.assertEqual(instance.resolve("https://backup.example.com/"), "second")
        self.assertEqual(instance.resolve("dbackup-office"), "office")
        self.invoke("doctor", ok=False)
        self.invoke("envs", "--limit", "9999", ok=False)
        self.invoke("setup", "../escape", "--dry-run", ok=False)

    def test_storage_and_network_validation(self):
        for flags in (
            ["--data-dir", "/"],
            ["--data-dir", "/test/one", "--tmp-dir", "/test/one/sub"],
            ["--port", "65536"],
            ["--timezone", "Bogus/Unknown"],
            ["--access", "proxy"],
            ["--access", "proxy", "--url", "https://admin:secret@example.com"],
            ["--access", "proxy", "--url", "https://backup.example.com/path"],
            ["--bind", "0.0.0.0"],
            ["--access", "https", "--bind", "0.0.0.0"],
            ["--data-volume", "../data"],
            ["--trusted-proxies", "private"],
        ):
            with self.subTest(flags=flags):
                self.invoke("setup", "--dry-run", *flags, ok=False)

    def test_proxy_and_named_volume(self):
        cfg = wizard.plan(
            cli.parse(
                [
                    "setup",
                    "--yes",
                    "--engine",
                    "podman",
                    "--access",
                    "proxy",
                    "--url",
                    "https://backup.example.com/",
                    "--data-volume",
                    "main-data",
                    "--trusted-proxies",
                    "10.0.0.1",
                ]
            )
        )
        env = engine.compose_env(cfg)
        self.assertEqual(env["DB_HTTP"], "true")
        self.assertEqual(env["DB_URL"], "https://backup.example.com")
        self.assertEqual(env["DB_BIND"], "127.0.0.1")
        self.assertEqual(env["DB_VOLUME"], "main-data")
        self.assertFalse(cfg.data_dir)
        self.assertFalse(cfg.backup_dir)
        https = wizard.plan(cli.parse(["config", "--access", "https", "--port", "8443", "--yes"]), cfg)
        self.assertEqual(https.address, "https://127.0.0.1:8443")
        self.assertEqual(engine.compose_env(https)["DB_HTTP"], "false")
        self.assertEqual(https.trusted_proxies, "none")

    def test_interactive_podman(self):
        args = cli.parse(["setup", "--dry-run"])
        args.interactive = True
        with (
            redirect_stdout(StringIO()),
            patch("builtins.input", side_effect=["2", "", "", "1", "", "2", "", "", "1"]),
        ):
            cfg = wizard.plan(args)
        self.assertEqual(cfg.engine, "podman")
        self.assertEqual(cfg.data_volume, "dbackup-main-data")
        self.assertFalse(cfg.backup_dir)

    def test_conflicting_port(self):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            self.cfg.port = sock.getsockname()[1]
            with self.assertRaises(instance.Error) as exc:
                preflight(self.cfg, None, dict(state="absent"), True)
            self.assertEqual(exc.exception.code, "PORT_UNAVAILABLE")

    def test_missing_existing_data_never_recreated(self):
        self.cfg.save(fresh=True)
        (self.cfg.folder / ".initialized").touch()
        with self.assertRaises(instance.Error) as exc:
            wizard.check_dirs(self.cfg, False, self.cfg)
        self.assertEqual(exc.exception.code, "MISSING_DATA")

    def test_conflicting_project_not_stopped(self):
        self.cfg.save(fresh=True)
        with patch.object(engine, "run", return_value="dbackup-office|somewhere-else|running|image|") as run:
            data = self.invoke("down", "--yes", ok=False)
            self.assertEqual(data["error"]["code"], "FOREIGN_PROJECT")
            self.assertEqual(run.call_count, 1)

    def test_health_rejects_non_database_response(self):
        with patch.object(engine, "run", return_value='{"status":"healthy"}'):
            with self.assertRaises(instance.Error):
                engine.health(self.cfg)

    def test_native_podman_compose_preview(self):
        for output in ("podman version 5.7.0\npodman-compose version 1.5.0", "podman-compose version 1.5.0"):

            def run(engine_name, *args, **kwargs):
                self.assertEqual(engine_name, "podman")
                if args[0] == "info":
                    return "5.7.0"
                if args == ("compose", "version"):
                    return output
                if args[:2] == ("compose", "ls"):
                    self.fail("Native podman-compose does not implement ls")
                return ""

            with self.subTest(output=output), patch.object(engine, "run", side_effect=run) as calls:
                result = self.invoke("setup", "office", "--engine", "podman", "--dry-run")
                self.assertEqual(result["runtime"]["compose"], "podman-compose version 1.5.0")
                self.assertTrue(any(c.args[-2:] == ("config", "--quiet") for c in calls.call_args_list))
                self.assertFalse(self.root.exists())

    def test_podman_with_docker_compose_requires_api(self):
        failure = instance.Error("COMPOSE_UNAVAILABLE", "podman.socket unavailable")
        with patch.object(
            engine, "run", side_effect=["5.7.0", "Docker Compose version v2.39.4", failure]
        ) as run:
            with self.assertRaises(instance.Error) as exc:
                engine.probe("podman")
        self.assertEqual(exc.exception.code, "COMPOSE_UNAVAILABLE")
        self.assertEqual(run.call_args.args, ("podman", "compose", "ls", "-q"))

    def test_podman_does_not_inherit_docker_context(self):
        with patch.dict(
            os.environ, DOCKER_HOST="tcp://example.com", DOCKER_CONTEXT="remote", COMPOSE_FILE="unexpected"
        ):
            with patch("subprocess.run", return_value=subprocess.CompletedProcess([], 0, b"", b"")) as invoke:
                engine.run("podman", "compose", "version")
                self.assertEqual(invoke.call_args.args[0], ["podman", "compose", "version"])
                for key in ["DOCKER_HOST", "DOCKER_CONTEXT", "COMPOSE_FILE"]:
                    self.assertNotIn(key, invoke.call_args.kwargs["env"])

    def test_logs_and_errors_are_redacted(self):
        self.cfg.save(fresh=True)
        secret = instance.read_keys(self.cfg.folder)["ENCRYPTION_KEY"]
        with patch.object(engine, "run", return_value="one\n" + secret + "\nAuthorization: Bearer leak"):
            lines = engine.logs(self.cfg, "10m", 2)
            self.assertNotIn(secret, str(lines))
            self.assertNotIn("leak", str(lines))
        with patch("subprocess.run", return_value=subprocess.CompletedProcess([], 1, b"", secret.encode())):
            result = self.invoke("ps", ok=False)
            self.assertNotIn(secret, str(result))

    def test_incomplete_snapshot_fails(self):
        self.cfg.save(fresh=True)
        with patch.object(engine, "run", return_value=""):
            with self.assertRaises(instance.Error) as exc:
                snapshot(self.cfg)
            self.assertEqual(exc.exception.code, "SNAPSHOT_FAILED")
