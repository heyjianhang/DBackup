"""Status inspects only the selected instance and never uses administrator secrets."""

import json
import os
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO
from unittest.mock import patch

from ops import cli, engine, instance, wizard


class StatusTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        env = patch.dict(os.environ, DBACKUP_HOME=temporary.name)
        env.start()
        self.addCleanup(env.stop)
        self.cfg = wizard.plan(cli.parse(["setup", "office", "--engine", "docker", "--yes"]))
        self.state = "running"
        self.owner = str(self.cfg.folder)
        self.label = ""
        self.ports = "127.0.0.1:13001"
        self.body = '{"status":"healthy","database":"connected","password":"must-not-leak"}'
        run = patch.object(engine, "run", side_effect=self.query)
        self.calls = run.start()
        self.addCleanup(run.stop)

    def query(self, kind, *args, **kwargs):
        self.assertEqual(kind, self.cfg.engine)
        if args[0] == "ps":
            self.assertIn("label=com.docker.compose.project=dbackup-office", args)
            if not self.state:
                return ""
            return f"dbackup-office|{self.owner}|{self.state}|{self.cfg.image}|{self.label}|ports"
        if args == ("port", "dbackup-office", "3000/tcp"):
            return self.ports
        if args[:2] == ("exec", "dbackup-office"):
            if args[2] == "/usr/bin/curl":
                self.assertEqual(args[-1], "http://127.0.0.1:3000/api/health")
                return self.body
            if args[2] == "/bin/sh":
                self.assertIn("test -w", args[4])
                return ""
        self.fail(f"unexpected engine command {args}")

    def invoke(self, *args, code=0):
        output = StringIO()
        old = os.umask(0o077)
        try:
            with redirect_stdout(output):
                result = cli.main(list(args))
        finally:
            os.umask(old)
        self.assertEqual(result, code, output.getvalue())
        self.assertNotIn("must-not-leak", output.getvalue())
        if "--json" not in args:
            return output.getvalue()
        data = json.loads(output.getvalue())
        self.assertEqual(data["ok"], code == 0)
        return data

    def test_no_instance_is_not_a_host_probe(self):
        data = self.invoke("status", "--json", code=1)
        self.assertEqual(data["error"]["code"], "NOT_INSTALLED")
        self.calls.assert_not_called()

    def test_legacy_instance_does_not_need_keys_or_compose(self):
        self.cfg.save(fresh=True)
        (self.cfg.folder / ".env").unlink()
        result = self.invoke("--json", "status", "--require-ready")
        self.assertTrue(result["ready"])
        self.assertEqual(result["health"]["database"], "connected")
        self.assertEqual(result["auth"], "not_required")
        self.assertFalse((self.cfg.folder / ".env").exists())
        self.assertIn("已就绪", self.invoke("status", "office"))

    def test_saved_but_unapplied_changes(self):
        self.cfg.engine = "podman"
        self.label = engine.compose_env(self.cfg)["DB_CONFIG"]
        self.cfg.save(fresh=True)
        self.assertTrue(self.invoke("status", "dbackup-office", "--json")["ready"])
        self.cfg.timezone = "UTC"
        self.cfg.save()
        result = self.invoke("status", "--json", "--require-ready", code=1)
        self.assertEqual(result["error"]["code"], "NOT_READY")
        self.assertIn("CONFIG_PENDING", [item.get("code") for item in result["checks"]])

    def test_observation_and_strict_exit_differ_for_stopped_or_absent(self):
        self.cfg.save(fresh=True)
        for self.state in ("exited", ""):
            with self.subTest(state=self.state):
                result = self.invoke("status", "--json")
                self.assertFalse(result["ready"])
                self.assertEqual(result["container"]["state"], self.state or "absent")
                self.assertIn("未就绪", self.invoke("status", "--require-ready", code=1))
                self.invoke("--json", "status", "--require-ready", code=1)
        self.assertTrue(all(c.args[1] == "ps" for c in self.calls.call_args_list))

    def test_unhealthy_database_and_wrong_port(self):
        self.cfg.save(fresh=True)
        self.body = '{"status":"healthy","database":"disconnected"}'
        self.ports = "127.0.0.1:13002"
        result = self.invoke("status", "--json", "--require-ready", code=1)
        failed = {item["code"] for item in result["checks"] if not item["ok"]}
        self.assertEqual(failed, {"HEALTH_FAILED", "PORT_MISMATCH"})
        self.assertFalse(result["ready"])

    def test_foreign_owner_or_engine_failure_is_a_query_error(self):
        self.cfg.save(fresh=True)
        self.owner = "/another/instance"
        result = self.invoke("status", "--json", code=1)
        self.assertEqual(result["error"]["code"], "FOREIGN_PROJECT")
        self.calls.side_effect = instance.Error("ENGINE_UNAVAILABLE", "引擎不可用")
        result = self.invoke("status", "--json", code=1)
        self.assertEqual(result["error"]["code"], "ENGINE_UNAVAILABLE")

    def test_mount_permission_denied_is_not_ready_in_status_and_doctor(self):
        self.cfg.save(fresh=True)
        error = instance.Error("MOUNT_PERMISSIONS", "挂载不可写")
        with (
            patch.object(engine, "mounts", side_effect=error),
            patch.object(engine, "compose"),
            patch.object(engine, "probe", return_value={"engine": "docker"}),
        ):
            for cmd in ("status", "doctor"):
                data = self.invoke(cmd, "--json", code=int(cmd == "doctor"))
                self.assertFalse(data["ready"])
                self.assertTrue(any(c.get("code") == "MOUNT_PERMISSIONS" for c in data["checks"]))
