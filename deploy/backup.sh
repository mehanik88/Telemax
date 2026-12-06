#!/usr/bin/env bash
# Offline-consistent encrypted backup of one stopped tenant. No plaintext archive on disk.
set -euo pipefail
umask 077
[[ $# == 3 ]] || { echo "Usage: backup.sh tenant age-public-recipient output.age" >&2; exit 1; }
tenant=$1; recipient=$2; output=$3
[[ "$tenant" =~ ^[a-z][a-z0-9-]{0,30}$ && "$recipient" =~ ^age1[0-9a-z]+$ && ! -e "$output" && ! -L "$output" ]] || exit 1
registry=${TELEMAX_REGISTRY:-"$HOME/.telemax-secure"}
config="$registry/$tenant.env"
[[ -f "$config" && ! -L "$config" && "$(stat -c %a "$config")" == 600 ]] || exit 1
volume="telemax-${tenant}_state"
docker volume inspect "$volume" >/dev/null
[[ -z "$(docker ps -q --filter "volume=$volume")" ]] || { echo "Stop tenant first" >&2; exit 1; }
# The config is mounted read-only and the container has no network.
# Use the existing tested image, not an external backup image.
tmp=$(mktemp -- "${output}.XXXXXX")
trap 'rm -f -- "$tmp"' EXIT
docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges --user 0:0 -v "$volume:/backup/state:ro" --mount "type=bind,src=$(realpath "$config"),dst=/backup/tenant.env,readonly" --entrypoint tar telemax-secure:local -C /backup -cf - tenant.env state | age -r "$recipient" -o "$tmp"
ln -- "$tmp" "$output"
echo "Encrypted backup created"
