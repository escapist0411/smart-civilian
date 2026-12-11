#!/usr/bin/env python3
"""Check a running release without printing questions, answers, or source text."""

import argparse
import json
import math
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

CALCULATOR = {
    "span_m": 3, "width_mm": 1200, "depth_mm": 150, "cover_mm": 20,
    "main_diameter_mm": 10, "distribution_diameter_mm": 8, "concrete_grade": "M20",
    "steel_grade": "Fe415", "live_load_kn_m2": 3, "finish_load_kn_m2": 1,
}


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def open_url(url, *, payload=None, headers=None, method=None):
    headers = dict(headers or {})
    data = None
    if payload is not None:
        data = json.dumps(payload).encode()
        headers["Content-Type"] = "application/json"
    return urlopen(Request(url, data, headers, method=method), timeout=210)


def check_origin(origin, local):
    parts = urlsplit(origin)
    require(parts.scheme == "https" or (local and parts.scheme == "http"),
            "Production origins must use HTTPS")
    require(parts.hostname and not parts.username and not parts.password
            and parts.path in ("", "/") and not parts.query and not parts.fragment,
            "Provide a bare origin, without credentials or path")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("frontend")
    parser.add_argument("api")
    profile = parser.add_mutually_exclusive_group(required=True)
    profile.add_argument("--expect-count", type=int)
    profile.add_argument("--calculator-only", action="store_true")
    parser.add_argument("--question", default="What minimum reinforcement is required for mild-steel and high-strength deformed bars in slabs?")
    parser.add_argument("--allow-local", action="store_true")
    args = parser.parse_args()
    frontend, api = args.frontend.rstrip("/"), args.api.rstrip("/")
    for origin in (frontend, api):
        check_origin(origin, args.allow_local)

    with open_url(frontend + "/calculator") as response:
        require(response.status == 200 and b"RCC Slab Calculator" in response.read(), "Calculator page unavailable")
    with open_url(api + "/live") as response:
        require(json.load(response)["status"] == "ok", "API liveness failed")
    with open_url(api + "/health") as response:
        health = json.load(response)
        if args.calculator_only:
            require(health["status"] == "ok" and health["rag_enabled"] is False and not health["checks"],
                    "Unexpected research state for the calculator-only release")
        else:
            index = health["checks"].get("index", {})
            require(health["rag_enabled"] and index.get("count") == args.expect_count and index.get("dimension") == 384,
                    "Unexpected collection count, dimension, or chat status")
            require(health["checks"].get("ollama", {}).get("model") == "llama3:latest", "Unexpected model")

    cors = {"Origin": frontend, "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type"}
    with open_url(api + "/api/chat", headers=cors, method="OPTIONS") as response:
        require(response.headers.get("Access-Control-Allow-Origin") == frontend, "CORS preflight failed")
    try:
        with open_url(api + "/api/calculator/slab", payload={}):
            require(False, "Invalid calculator inputs were accepted")
    except HTTPError as error:
        require(error.code == 422, "Expected calculator validation status 422")
    with open_url(api + "/api/calculator/slab", payload=CALCULATOR) as response:
        result = json.load(response)
        require(math.isclose(result["results"]["moment"], 13.078125), "Calculator benchmark mismatch")
        require(any(c["status"] == "NOT_VERIFIED" for c in result["checks"]), "Engineering limits missing")
    if args.calculator_only:
        for path in ("/api/chat", "/api/chat/sync"):
            try:
                with open_url(api + path, payload={"message": "availability check"}):
                    require(False, "Public chat returned an unexpected success")
            except HTTPError as error:
                body = json.load(error)
                require(error.code == 503 and body["detail"]["code"] == "rag_disabled",
                        "Public chat did not report unavailability")
        print("PASS: frontend, API health, CORS, calculator, validation, and disabled chat.")
        return

    with open_url(api + "/api/chat/sync", payload={"message": args.question}) as response:
        answer = json.load(response)
        require(answer["answer_mode"] == "extractive" and answer["sources"] and "[S" in answer["answer"],
                "Synchronous chat did not return cited evidence")
    with open_url(api + "/api/chat", payload={"message": args.question, "stream": True},
                  headers={"Origin": frontend}) as response:
        require(response.headers.get("Access-Control-Allow-Origin") == frontend, "SSE CORS failed")
        require(response.headers.get_content_type() == "text/event-stream", "Expected SSE content type")
        tokens = []
        completed = []
        for line in response:
            if line.startswith(b"data: "):
                event = json.loads(line[6:])
                require("error" not in event, "SSE emitted an application error")
                if "token" in event:
                    tokens.append(event["token"])
                if event.get("done"):
                    completed.append(event)
        require(len(completed) == 1 and completed[0].get("success") and "[S" in "".join(tokens) and
                any(s.get("page") and s.get("source") for s in completed[0]["sources"]),
                "SSE lacked a single successful completion with sources")
    print("PASS: frontend, API health, collection, CORS, calculator, validation, JSON RAG, and SSE.")


if __name__ == "__main__":
    main()
