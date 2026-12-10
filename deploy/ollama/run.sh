#!/bin/sh
set -eu
: "${OLLAMA_EXPECTED_DIGEST:?Supply the exact approved local model digest}"
ollama serve &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
trap 'exit 0' INT TERM
while ! ollama list >/dev/null 2>&1; do
  kill -0 "$server" 2>/dev/null || exit 1
  sleep 1
done
if ! ollama show llama3:latest >/dev/null 2>&1; then
  ollama pull llama3:latest
fi
# CLI displays a short ID; FastAPI readiness checks the full digest before release.
if ! ollama list | awk -v digest="$OLLAMA_EXPECTED_DIGEST" '$1 == "llama3:latest" && length($2) >= 12 && index(digest, $2) == 1 { found = 1 } END { exit !found }'; then
  printf '%s\n' 'Installed llama3:latest does not match the approved model digest.' >&2
  exit 1
fi
wait "$server"
