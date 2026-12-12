#!/usr/bin/env python3
import json
from pathlib import Path
import re
import sys


def safe_tail(path: str) -> list[str]:
    try:
        lines = Path(path).read_text(errors='replace').splitlines()[-30:]
    except OSError:
        return []
    result = []
    for line in lines:
        line = re.sub(r'(?i)(postgres(?:ql)?://)[^\s"\'<>]+', r'\1<redacted-db-url>', line)
        line = re.sub(r'(?i)(password|secret|token|cookie|authorization)(\s*[=:]\s*)[^\s,;]+', r'\1\2<redacted>', line)
        line = re.sub(r'(?i)(DATABASE_URL|SESSION_SECRET)=\S+', r'\1=<redacted>', line)
        line = re.sub(r'\b[0-9a-fA-F]{40,}\b', '<redacted-hex>', line)
        result.append(line[:500])
    return result


if len(sys.argv) != 8:
    raise SystemExit('Usage: startup-diagnostics.py service api-exit web-exit api-status web-status api-log web-log')
service, api_exit, web_exit, api_status, web_status, api_log, web_log = sys.argv[1:]
payload = {
    'service': service,
    'apiExitCode': None if api_exit == 'running' else int(api_exit),
    'webExitCode': None if web_exit == 'running' else int(web_exit),
    'apiProbeStatus': api_status,
    'webProbeStatus': web_status,
    'apiLogTail': safe_tail(api_log),
    'webLogTail': safe_tail(web_log),
}
print(json.dumps(payload, indent=2))
