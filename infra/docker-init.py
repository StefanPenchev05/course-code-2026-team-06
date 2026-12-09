import os
import json
from hashlib import md5
from uuid import UUID
from urllib.parse import urlencode

import demo


env = os.environ.copy()

demo.ISSUER = env["OIDC_ISSUER_URL"]

database_url = env["DATABASE_URL"]

# 1. Apply database migrations.

demo.run([
    "migrate",
    "-path", "backend/migrations",
    "-database", database_url,
    "up"
], env)

# 2. Create the original demo accounts.

demo.run([
    "go",
    "-C", "backend",
    "run", "./cmd/seed-demo",
    "--local-demo",
    "--sso-only"
], env)

# 3. Initialize the larger marketplace dataset.

seed_env = env | {
    "PGAPPNAME": "tutti-rebuild-seed"
}

demo.run([
    "psql",
    database_url,
    "-X",
    "-v", "ON_ERROR_STOP=1",
    "-f", "infra/marketplace.sql"
], seed_env)

# 4. Read existing OIDC bindings.

query = """
SELECT coalesce(
    json_object_agg(user_id, subject),
    '{}'
)
FROM oidc_identities
WHERE issuer = :'issuer';
"""

existing = json.loads(demo.run([
    "psql",
    database_url,
    "-XAt",
    "-v", "ON_ERROR_STOP=1",
    "-v", "issuer=" + demo.ISSUER,
], env, capture=True, input_data=query))

# Realm imports skip existing clients. Configure the exact logout destination
# for both fresh projects and retained demo volumes.
admin = demo.admin_token(env)
clients_path = "/admin/realms/tutti-demo/clients"
clients = demo.provider_request(clients_path + "?" + urlencode({"clientId": env["OIDC_CLIENT_ID"]}), token=admin)
if len(clients) != 1 or clients[0]["clientId"] != env["OIDC_CLIENT_ID"]:
    raise ValueError("Expected the configured Docker demo client.")
client_path = clients_path + "/" + clients[0]["id"]
client = demo.provider_request(client_path, token=admin)
attributes = client["attributes"]
logout_destination = env["PUBLIC_ORIGIN"] + "/login"
if attributes.get("post.logout.redirect.uris") != logout_destination:
    attributes["post.logout.redirect.uris"] = logout_destination
    demo.provider_request(client_path, token=admin, method="PUT", data={"attributes": attributes})

# 5. Provision the original Keycloak accounts.

demo.bind_demo_accounts(
    env,
    existing=existing
)

# 6. Provision additional marketplace accounts.

roles = [
    ("arts", "faculty1", "coord", 1),
    ("science", "faculty2", "coord", 2),
    ("applicant", "peer30", "person", 30),
    ("discipline", "peer37", "person", 37),
    ("suspended", "peer38", "person", 38),
]

accounts = []

for label, email, kind, number in roles:
    local_id = UUID(
        hex=md5(
            f"rebuild:{kind}:{number}".encode(),
            usedforsecurity=False
        ).hexdigest()
    )

    accounts.append((
        f"tutti-demo-{label}",
        email + "@example.test",
        "Tutti Demo",
        label.title(),
        str(local_id)
    ))

# 7. Provision transcript demonstration accounts.

transcript_accounts = [
    ("match", 101),
    ("mismatch", 110),
    ("missing", 119),
    ("scan", 128),
    ("upload", 137),
    ("second", 146),
    ("check-match", 65),
    ("check-mismatch", 74),
    ("check-scan", 83),
]

for label, number in transcript_accounts:
    local_id = UUID(
        hex=md5(
            f"rebuild:person:{number}".encode(),
            usedforsecurity=False
        ).hexdigest()
    )

    accounts.append((
        f"tutti-demo-c3-{label}",
        f"peer{number}@example.test",
        "Tutti Demo",
        label.title(),
        str(local_id)
    ))

demo.bind_demo_accounts(
    env,
    accounts,
    existing=existing
)

print("Tutti development initialization completed.")