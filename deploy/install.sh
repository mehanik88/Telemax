#!/usr/bin/env bash
# Run from a reviewed release checkout; does not install Docker or fetch remote scripts.
set -euo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
if [[ "$(id -u)" == 0 ]]; then echo "Run as a dedicated non-root administrator with rootless Docker." >&2; exit 1; fi
for cmd in docker python3; do command -v "$cmd" >/dev/null || { echo "Missing: $cmd" >&2; exit 1; }; done
docker compose version
docker info --format '{{json .SecurityOptions}}' | grep -q 'name=rootless' || { echo "Rootless Docker required." >&2; exit 1; }
python3 -m unittest discover -s deploy/admin -p 'test_*.py'
docker build --build-arg STICKERS=slim -t telemax-secure:local .
echo "Installation completed. Start the administrator panel:"
echo "python3 deploy/admin/panel.py"
echo "Use SSH port forwarding to access 127.0.0.1:8787."
