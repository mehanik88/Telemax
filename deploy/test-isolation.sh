#!/usr/bin/env bash
# Synthetic two-tenant volume and network smoke test. No real accounts or API calls.
set -euo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
tmp=$(mktemp -d)
prefix="secure-smoke-$$"
a="$prefix-a"
b="$prefix-b"
compose() { local tenant="$1"; shift; docker compose -f deploy/secure.compose.yml --env-file "$tmp/$tenant.env" -p "$tenant" "$@"; }
cleanup() { compose "$a" down -v --remove-orphans >/dev/null 2>&1 || true; compose "$b" down -v --remove-orphans >/dev/null 2>&1 || true; rm -rf "$tmp"; }
trap cleanup EXIT
for tenant in "$a" "$b"; do
  printf 'TELEGRAM_OWNER_ID=123\nTELEGRAM_BOT_TOKEN=synthetic\nTARGET_TELEGRAM_GROUP=-100123\nMAX_SESSION_KEY=%064d\n' 0 > "$tmp/$tenant.env"
done
compose "$a" run --no-deps --entrypoint node bridge -e 'const fs=require("fs");if(process.getuid()!==1000)throw Error("unexpected uid");fs.writeFileSync("/app/.data/isolation-marker","tenant-a",{mode:0o600})'
compose "$b" run --no-deps --entrypoint node bridge -e 'const fs=require("fs");if(fs.existsSync("/app/.data/isolation-marker"))throw Error("cross-tenant volume");fs.writeFileSync("/app/.data/isolation-marker","tenant-b",{mode:0o600})'
compose "$a" run --no-deps --entrypoint node bridge -e 'if(require("fs").readFileSync("/app/.data/isolation-marker","utf8")!=="tenant-a")throw Error("cross-tenant mutation")'
# Verify root filesystem is read-only and neither project shares a network.
compose "$a" run --no-deps --entrypoint node bridge -e 'const fs=require("fs");try{fs.writeFileSync("/app/should-not-write","x");throw Error("root filesystem writable")}catch(e){if(!["EROFS","EACCES"].includes(e.code))throw e}'
for tenant in "$a" "$b"; do docker network inspect "${tenant}_default" >/dev/null; done
echo "Two-tenant volume isolation, separate network objects and UID check passed"
