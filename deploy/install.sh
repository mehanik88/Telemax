#!/usr/bin/env bash
# Run from a reviewed release checkout; does not install Docker or fetch remote scripts.
set -euo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
if [[ "$(id -u)" == 0 ]]; then echo "Run as a dedicated non-root administrator with rootless Docker." >&2; exit 1; fi
for cmd in docker python3; do command -v "$cmd" >/dev/null || { echo "Missing: $cmd" >&2; exit 1; }; done
docker compose version
docker info --format '{{json .SecurityOptions}}' | grep -q 'name=rootless' || { echo "Rootless Docker required." >&2; exit 1; }
[[ "$(docker info --format '{{.CgroupVersion}}')" == 2 ]] || { echo "cgroup v2 required" >&2; exit 1; }
python3 -m unittest discover -s deploy/admin -p 'test_*.py'
if [[ "${1:-}" == "--image" ]]; then
  [[ $# == 2 && -f "$2" ]] || { echo "Usage: bash deploy/install.sh --image /path/to/verified-image.tar.gz" >&2; exit 1; }
  docker load -i "$2"
  docker image inspect telemax-secure:local >/dev/null
elif [[ $# == 0 ]]; then
  docker build --build-arg STICKERS=slim -t telemax-secure:local .
else
  echo "Unknown arguments" >&2; exit 1
fi
# Verify effective CPU/memory constraints with no network or real credentials.
docker run --rm --network none --memory 256m --memory-swap 256m --cpus 0.35 --entrypoint node telemax-secure:local -e 'const fs=require("fs"); const m=fs.readFileSync("/sys/fs/cgroup/memory.max","utf8").trim();const [q,p]=fs.readFileSync("/sys/fs/cgroup/cpu.max","utf8").trim().split(" ");if(m!=="268435456"||q==="max"||Number(q)/Number(p)>0.36)throw Error("cgroup limits not enforced");'
echo "Installation completed. Start the administrator panel:"
echo "python3 deploy/admin/panel.py"
echo "Use SSH port forwarding to access 127.0.0.1:8787."
