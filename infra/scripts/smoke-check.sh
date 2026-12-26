#!/usr/bin/env bash
set -euo pipefail

# EduSphere post-deploy / local stack smoke check. Fails fast on unexpected HTTP status.

API_URL="${API_URL:-http://localhost:4000}"
PYTHON_URL="${PYTHON_URL:-http://localhost:8000}"

check_status() {
  local name="$1"
  local url="$2"
  local expected="$3"
  local code
  code="$(curl -sS -o /dev/null -w "%{http_code}" "$url")"
  if [[ "$code" != "$expected" ]]; then
    echo "[smoke-check] FAIL ${name}: ${url} returned HTTP ${code} (expected ${expected})" >&2
    exit 1
  fi
  echo "[smoke-check] OK   ${name}: ${url} (HTTP ${code})"
}

check_status "API /health" "${API_URL}/health" "200"
check_status "API /ready" "${API_URL}/ready" "200"
check_status "API /api/v1/metrics" "${API_URL}/api/v1/metrics" "200"
check_status "API /api/v1/courses" "${API_URL}/api/v1/courses" "200"
check_status "Python /health" "${PYTHON_URL}/health" "200"
check_status "Python /ready" "${PYTHON_URL}/ready" "200"

echo "[smoke-check] All endpoints healthy."
