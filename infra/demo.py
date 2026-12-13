"""Shared helpers for the local demo launchers. This file is not run on its own.

infra/rebuild.py (local launcher) and infra/docker-init.py (Docker quick start) import it and set
PROJECT, ISSUER and COMPOSE for their own environment before calling these functions.
"""
import json
import os
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import urlencode
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parent.parent
PROJECT = None  # Compose project name, set by the launcher
ISSUER = None  # Keycloak realm URL, set by the launcher
COMPOSE = None  # docker compose command with the launcher's files, set by the launcher
MARKER = "org.tutti.disposable-demo"
ACCOUNTS = {
    "coordinator": ("Coordinator", "010"),
    "student": ("Student", "011"),
    "tutor": ("Tutor", "012"),
    "pending": ("Pending Student", "013"),
}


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

