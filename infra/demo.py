#!/usr/bin/env python3
"""Manage the isolated Tutti course demo using existing Compose and Go commands."""
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parent.parent
ENV_FILE = ROOT / ".env.demo"
PROJECT = "tutti-demo"
ISSUER = "http://localhost:8180/realms/tutti-demo"
MARKER = "org.tutti.disposable-demo"
ACCOUNTS = {
    "coordinator": ("Coordinator", "010"),
    "student": ("Student", "011"),
    "tutor": ("Tutor", "012"),
    "pending": ("Pending Student", "013"),
}
COMPOSE = [
    "docker", "compose", "--project-name", PROJECT, "--env-file", str(ENV_FILE),
    "-f", "compose.yaml", "-f", "compose.sso.yaml", "-f", "compose.demo.yaml",
    "--profile", "workers",
]


def read_environment(create=False):
    if create and not ENV_FILE.exists():
        values = {
            **{key: secrets.token_hex(24) for key in (
                "POSTGRES_PASSWORD", "KEYCLOAK_ADMIN_PASSWORD", "TUTTI_OIDC_CLIENT_SECRET", "DEMO_IDP_PASSWORD"
            )},
            "POSTGRES_DB": "tutti_demo", "POSTGRES_USER": "tutti", "POSTGRES_PORT": "55432",
            "REDIS_PORT": "56379", "REDIS_URL": "redis://127.0.0.1:56379/0",
            "KEYCLOAK_ADMIN_USERNAME": "tutti-demo-admin",
            "APP_ENV": "development", "DEVELOPMENT_PASSWORD_AUTH": "false", "OIDC_ENABLED": "true",
            "PUBLIC_ORIGIN": "http://localhost:5173", "HTTP_ADDR": "127.0.0.1:18080",
            "TUTTI_VITE_API_TARGET": "http://127.0.0.1:18080",
            "UNIVERSITY_EMAIL_DOMAINS": "example.test", "REALTIME_NAMESPACE": PROJECT,
            "OIDC_ISSUER_URL": ISSUER, "OIDC_CLIENT_ID": "tutti-backend",
            "OIDC_REDIRECT_URL": "http://localhost:5173/api/v1/auth/oidc/callback",
            "VITE_DEV_PASSWORD_LOGIN": "false", "VITE_SSO_DEMO": "true",
        }
        password = values["POSTGRES_PASSWORD"]
        values.update(
            DATABASE_URL=f"postgres://tutti:{password}@127.0.0.1:55432/tutti_demo?sslmode=disable",
            WORKER_DATABASE_URL=f"postgres://tutti:{password}@postgres:5432/tutti_demo?sslmode=disable",
            OIDC_CLIENT_SECRET=values["TUTTI_OIDC_CLIENT_SECRET"],
        )
        with os.fdopen(os.open(ENV_FILE, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as config:
            config.writelines(f"{key}='{value}'\n" for key, value in values.items())
    if not ENV_FILE.exists() or ENV_FILE.is_symlink():
        raise ValueError("Generate the disposable .env.demo with setup first.")
    values = {}
    for line in ENV_FILE.read_text().splitlines():
        match = re.fullmatch(r"([A-Z_]+)='([^']*)'", line)
        if not match:
            raise ValueError("Invalid .env.demo format.")
        key, value = match.groups()
        if key in values:
            raise ValueError("Duplicate .env.demo entry.")
        values[key] = value
    password = values["POSTGRES_PASSWORD"]
    for key in ("POSTGRES_PASSWORD", "KEYCLOAK_ADMIN_PASSWORD", "TUTTI_OIDC_CLIENT_SECRET", "DEMO_IDP_PASSWORD"):
        if not re.fullmatch(r"[a-f0-9]{48}", values[key]):
            raise ValueError("Use a generated demo credential.")
    expected = {
        "POSTGRES_DB": "tutti_demo", "POSTGRES_USER": "tutti", "POSTGRES_PORT": "55432",
        "REDIS_PORT": "56379", "APP_ENV": "development", "OIDC_ISSUER_URL": ISSUER,
        "DATABASE_URL": f"postgres://tutti:{password}@127.0.0.1:55432/tutti_demo?sslmode=disable",
        "WORKER_DATABASE_URL": f"postgres://tutti:{password}@postgres:5432/tutti_demo?sslmode=disable",
        "OIDC_CLIENT_SECRET": values["TUTTI_OIDC_CLIENT_SECRET"],
    }
    if any(values.get(key) != value for key, value in expected.items()):
        raise ValueError("The demo database and provider must use their generated local settings.")
    return os.environ | values


def run(args, environment, *, capture=False, input_data=None):
    result = subprocess.run(args, cwd=ROOT, env=environment, input=input_data, text=True,
                            stdout=subprocess.PIPE if capture else None,
                            stderr=subprocess.DEVNULL if capture else None, check=False)
    if result.returncode:
        raise RuntimeError(f"{args[0]} command failed (exit {result.returncode}).")
    return result.stdout


def verify_project(environment):
    volumes = run(["docker", "volume", "ls", "-q", "--filter", f"label=com.docker.compose.project={PROJECT}"],
                  environment, capture=True).split()
    for suffix in ("postgres_data", "keycloak_demo_data"):
        name = f"{PROJECT}_{suffix}"
        existing = run(["docker", "volume", "ls", "-q", "--filter", f"name=^{name}$"], environment, capture=True).split()
        if not existing:
            continue
        labels = json.loads(run(["docker", "volume", "inspect", name, "--format", "{{json .Labels}}"],
                                environment, capture=True)) or {}
        if name not in volumes or labels.get(MARKER) != "true" or labels.get("com.docker.compose.volume") != suffix:
            raise ValueError(f"Refusing an unmarked or foreign volume named {name}.")
        volumes.remove(name)
    if volumes:
        raise ValueError("Unexpected volumes belong to the demo project.")
    containers = run(COMPOSE + ["ps", "-a", "--format", "json"], environment, capture=True)
    for line in containers.splitlines():
        if json.loads(line)["Service"] not in {"postgres", "redis", "keycloak", "mailpit", "worker"}:
            raise ValueError("Unexpected container belongs to the demo project.")


def provider_request(path, *, token="", fields=None, data=None, method=None):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    payload = None
    if fields is not None:
        payload = urlencode(fields).encode()
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    if data is not None:
        payload = json.dumps(data).encode()
        headers["Content-Type"] = "application/json"
    with urlopen(Request(ISSUER.split("/realms/")[0] + path, data=payload, headers=headers, method=method), timeout=10) as response:
        if response.status == 201:
            return response.headers["Location"].rsplit("/", 1)[-1]
        if response.status == 204:
            return None
        return json.load(response)


def admin_token(environment):
    return provider_request("/realms/master/protocol/openid-connect/token", fields={
        "client_id": "admin-cli", "grant_type": "password",
        "username": environment["KEYCLOAK_ADMIN_USERNAME"], "password": environment["KEYCLOAK_ADMIN_PASSWORD"],
    })["access_token"]


def bind_demo_accounts(environment, accounts=None, existing=None):
    if accounts is None:
        accounts = [(f"tutti-demo-{role}", f"{role}@example.test", "Tutti Demo", last_name,
                     f"f6000000-0000-4000-8000-000000000{suffix}")
                    for role, (last_name, suffix) in ACCOUNTS.items()]
    token = admin_token(environment)
    users = "/admin/realms/tutti-demo/users"
    with tempfile.TemporaryDirectory(prefix="tutti-demo-") as directory:
        operator = str(Path(directory) / ("oidc-provision.exe" if os.name == "nt" else "oidc-provision"))
        run(["go", "-C", "backend", "build", "-o", operator, "./cmd/oidc-provision"], environment)
        for username, email, first_name, last_name, local_id in accounts:
            saved = provider_request(users + "?" + urlencode({"username": username, "exact": "true"}), token=token)
            if saved:
                if (len(saved) != 1 or saved[0]["username"] != username or saved[0]["email"] != email
                        or saved[0]["firstName"] != first_name or saved[0]["lastName"] != last_name
                        or not saved[0]["enabled"]):
                    raise ValueError("Conflicting local provider user. Resolve it in the disposable realm or reset the demo.")
                subject = saved[0]["id"]
            else:
                subject = provider_request(users, token=token, data={
                    "username": username, "email": email, "firstName": first_name, "lastName": last_name,
                    "enabled": True, "emailVerified": True,
                    "credentials": [{"type": "password", "value": environment["DEMO_IDP_PASSWORD"], "temporary": False}],
                })
            if existing and existing.get(local_id) == subject:
                continue
            record = json.dumps({"user_id": local_id, "subject": subject})
            run([operator, "--verified-record", "link"], environment, input_data=record)


def main(args):
    if args not in (["setup"], ["stop"], ["reset", "--confirm", PROJECT]):
        raise ValueError("Usage: python3 infra/demo.py setup | stop | reset --confirm tutti-demo")
    action = args[0]
    environment = read_environment(create=(action == "setup"))
    verify_project(environment)
    if action == "reset":
        run(COMPOSE + ["down", "--volumes"], environment)
    elif action == "stop":
        run(COMPOSE + ["down"], environment)
    else:
        run(COMPOSE + ["config", "--quiet"], environment)
        run(COMPOSE + ["up", "-d", "--wait", "--wait-timeout", "180", "postgres", "redis", "keycloak", "mailpit"], environment)
        # The connection string is generated for this disposable Compose project.
        run(["migrate", "-path", "backend/migrations", "-database", environment["DATABASE_URL"], "up"], environment, capture=True)
        run(["go", "-C", "backend", "run", "./cmd/seed-demo", "--local-demo", "--sso-only"], environment)
        bind_demo_accounts(environment)
        run(COMPOSE + ["up", "-d", "--build", "--wait", "worker"], environment)
        print("Demo ready. See docs/guides/local-demo.md to start the API and frontend.")


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except HTTPError as error:
        sys.exit(f"Local provider request failed (HTTP {error.code}).")
    except (OSError, RuntimeError, ValueError, KeyError) as error:
        sys.exit(str(error))
