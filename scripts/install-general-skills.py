"""Restore the reviewed user skills on a new machine without replacing existing files."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

home = Path.home()
agents = home / ".agents/skills"
codex = Path(os.environ.get("CODEX_HOME") or home / ".codex") / "skills"
sources = [
    ("vudovn/antigravity-kit", "549ba3dc2eb1d40fccb5b6d792eba4101c80cd69",
     ".agents/skills", agents,
     ("architecture", "database-design", "deployment-procedures", "frontend-design", "testing-patterns")),
    ("openai/skills", "49f948faa9258a0c61caceaf225e179651397431",
     "skills/.curated", codex, ("playwright", "security-best-practices", "gh-fix-ci")),
]

for repo, revision, folder, target, names in sources:
    missing = [n for n in names if not any(os.path.lexists(p / n) for p in (agents, codex))]
    if not missing:
        print(f"{repo} already present, skipping")
        continue
    with tempfile.TemporaryDirectory() as tmp:
        def git(*args):
            subprocess.run(["git", *args], cwd=tmp, check=True)

        git("init", "-q")
        git("fetch", "--depth=1", f"https://github.com/{repo}.git", revision)
        paths = [f"{folder}/{name}" for name in missing]
        if target == agents:
            paths.append("LICENSE")
        git("checkout", revision, "--", *paths)
        for name in missing:
            src = Path(tmp) / folder / name
            if not (src / "SKILL.md").is_file() or any(p.is_symlink() for p in src.rglob("*")):
                raise ValueError(name)
            if target == agents:
                shutil.copy2(Path(tmp) / "LICENSE", src)
            shutil.copytree(src, target / name)
            print("Installed", target / name)
