"""A disposable instance only. Exercise SQLite backup and restore through the real queue."""

import json
import secrets
import subprocess
from http.cookiejar import CookieJar
from time import monotonic, sleep
from urllib.request import HTTPCookieProcessor, ProxyHandler, Request, build_opener


def exercise_restore(engine, name, port):
    # smoke.py generates the name and port after allocating a private instance directory.
    url = f"http://127.0.0.1:{port}"
    local = build_opener(ProxyHandler({}), HTTPCookieProcessor(CookieJar()))

    def api(endpoint, body=None):
        payload = None if body is None else json.dumps(body).encode()
        request = Request(
            url + "/api/" + endpoint,
            data=payload,
            headers={"Content-Type": "application/json", "Origin": url},
        )
        with local.open(request, timeout=20) as response:
            return json.load(response)

    def execute(endpoint, body):
        run_id = api(endpoint, body)["executionId"]
        deadline = monotonic() + 90
        while monotonic() < deadline:
            data = api("executions/" + run_id)["data"]
            if data["status"] == "Success":
                return data
            if data["status"] in ("Partial", "Cancelled", "Failed"):
                raise RuntimeError(f"{endpoint} 未成功，状态为 {data['status']}。")
            sleep(1)
        raise RuntimeError(f"{endpoint} 等待超时。")

    def sqlite(database, sql):
        return subprocess.check_output(
            [
                engine,
                "exec",
                "dbackup-" + name,
                "/bin/sh",
                "-ec",
                'exec gosu "$PUID:$PGID" sqlite3 "$1" "$2"',
                "test",
                database,
                sql,
            ],
            text=True,
        ).strip()

    # Only the test application gets an initial administrator. No OS accounts or real sources.
    api(
        "auth/sign-up/email",
        {"name": "Smoke", "email": "test@example.com", "password": secrets.token_urlsafe(30) + "aA1!"},
    )
    marker = secrets.token_hex(16)
    source = "/data/sample.db"
    sqlite(source, f"CREATE TABLE sample(value TEXT); INSERT INTO sample VALUES ('{marker}'), ('备份');")
    src = api(
        "adapters",
        {
            "name": "Sample",
            "type": "database",
            "adapterId": "sqlite",
            "config": {"mode": "local", "path": source},
        },
    )
    dest = api(
        "adapters",
        {
            "name": "Temporary",
            "type": "storage",
            "adapterId": "local-filesystem",
            "config": {"basePath": "/data/acceptance/backups"},
        },
    )
    job = api(
        "jobs",
        {
            "name": "Restore test",
            "enabled": False,
            "schedule": "0 3 * * *",
            "compression": "GZIP",
            "sourceId": src["id"],
            "databases": [],
            "destinations": [
                {
                    "configId": dest["id"],
                    "priority": 0,
                    "retention": json.dumps({"mode": "SIMPLE", "simple": {"keepCount": 2}}),
                }
            ],
        },
    )
    backup = execute(f"jobs/{job['id']}/run", {})
    if not backup["path"] or int(backup["size"]) <= 0:
        raise RuntimeError("测试任务未生成有效归档。")
    execute(
        f"storage/{dest['id']}/restore",
        {
            "file": backup["path"],
            "targetSourceId": src["id"],
            "databaseMapping": {"sample.db": "restored.db"},
        },
    )
    original = sqlite(source, ".dump")
    if marker not in original or sqlite("/data/restored.db", ".dump") != original:
        raise RuntimeError("恢复结果和测试数据库不一致。")
    print(engine, "已核对 SQLite 备份、异名恢复和数据库内容。")
