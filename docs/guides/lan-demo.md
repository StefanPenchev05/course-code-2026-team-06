# Share the Docker demo over your local Wi-Fi

The default Docker demo binds to loopback and accepts plain HTTP only for
loopback origins. Keep those protections; do not expose the demo by changing
its port binding to `0.0.0.0` alone. This optional setup uses HTTPS and keeps
the app and Keycloak on one origin.

Use only the synthetic demo accounts and data. This is a local development
setup, not a production deployment.

## 1. Create a local certificate

On the Mac that runs Docker Desktop, install `mkcert` if necessary, then create
a trusted local CA and a certificate for the stable demo hostname:

```sh
brew install mkcert
mkcert -install
mkdir -p certs
mkcert -cert-file certs/tutti-demo.pem \
  -key-file certs/tutti-demo-key.pem tutti-demo.test
cp "$(mkcert -CAROOT)/rootCA.pem" certs/tutti-demo-rootCA.pem
```

`mkcert -install` trusts the CA on the Mac. The three files in `certs/` are
ignored by Git. Never share `rootCA-key.pem`; it can sign certificates for
every hostname. The public `rootCA.pem` may be installed on the friend's PC.

## 2. Point both computers at the Mac

Find the Mac's current Wi-Fi IPv4 address:

```sh
ipconfig getifaddr en0
```

Create `.env.lan` at the repository root with the returned address:

```dotenv
TUTTI_LAN_IP=172.20.10.3
TUTTI_LAN_ORIGIN=https://tutti-demo.test:5175
```

Replace `172.20.10.3` with the address printed on your Mac.

Add a hosts-file entry on **both** computers, replacing the example address
with that same current Mac address:

- Mac: `/etc/hosts`
- Windows: `C:\Windows\System32\drivers\etc\hosts` (edit as Administrator)

```text
172.20.10.3 tutti-demo.test
```

On the Windows PC, install `certs/tutti-demo-rootCA.pem` into the **Current
User → Trusted Root Certification Authorities** certificate store. For Chrome
or Edge, this command can be run from Command Prompt:

```cmd
certutil -user -addstore Root C:\path\to\tutti-demo-rootCA.pem
```

Only transfer the public CA certificate, not the certificate private key or
the CA private key.

## 3. Start the HTTPS LAN demo

From the repository root:

```sh
docker compose --env-file .env.lan -p tutti-docker-dev \
  -f compose.yaml -f compose.override.yaml -f compose.lan.yaml \
  up -d --build
```

Open `https://tutti-demo.test:5175/login` on either computer. If the friend
cannot connect, check that both devices are on the same non-guest Wi-Fi and
that macOS Firewall permits Docker Desktop connections on port 5175.

The app's callback and Keycloak endpoints are updated by the initializer for
the HTTPS origin. If the Mac's Wi-Fi address changes, update `.env.lan` and
both hosts files, then run the same Compose command again.

The LAN mode binds the app port only to the configured Wi-Fi address. It does
not publish PostgreSQL, Redis, the API, Keycloak, or Mailpit separately.
