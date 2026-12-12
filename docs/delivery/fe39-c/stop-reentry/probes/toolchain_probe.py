"""Read-only toolchain and workspace probe; never imports application code."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys


def file_digest(path):
    target = Path(path).resolve()
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    return {"path": str(target), "bytes": target.stat().st_size, "sha256": digest}


def command_info(name):
    executable = shutil.which(name)
    if executable is None:
        return {"name": name, "found": False}
    result = subprocess.run([executable, "--version"], check=False, capture_output=True, text=True)
    return {
        "name": name,
        "found": result.returncode == 0,
        "path": str(Path(executable).resolve()),
        "versionExit": result.returncode,
        "version": (result.stdout or result.stderr).strip(),
        "executable": file_digest(executable),
    }


root = Path.cwd().resolve()
disk = shutil.disk_usage(root)
result = {
    "python": sys.version,
    "pythonExecutable": file_digest(sys.executable),
    "node": command_info("node"),
    "npm": command_info("npm"),
    "disk": {"path": str(root), "freeBytes": disk.free, "totalBytes": disk.total},
    "cpuAffinity": sorted(os.sched_getaffinity(0)),
    "lockInputs": [
        file_digest(root / "package-lock.json"),
        file_digest(root / "apps/web/package-lock.json"),
        file_digest(root / "apps/web/package.json"),
    ],
}
print(json.dumps(result, ensure_ascii=False, indent=2))
