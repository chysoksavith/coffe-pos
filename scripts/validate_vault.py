#!/usr/bin/env python3
"""
Vault Validator — Coffe POS Second Brain Health Check

Errors (exit 1):
  1. Empty (0-byte) files
  2. Broken [[WikiLinks]]
  3. Notes missing frontmatter / `type:` or using an unknown type
  4. Unfilled template placeholders ({{date}}, {{Name}}) outside Templates/
  5. Code paths in backticks (app/api/..., app/web/...) that no longer exist

Warnings (exit 0, or exit 1 with --strict):
  6. Stale notes: `last_verified` older than STALE_DAYS

Usage: python3 scripts/validate_vault.py [--strict]
"""

import re
import sys
from datetime import date, datetime
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
WORKSPACE_ROOT = SCRIPT_DIR.parent
VAULT_DIR = WORKSPACE_ROOT / "vault"
STALE_DAYS = 90

GREEN, YELLOW, RED, BLUE, BOLD, RESET = (
    "\033[92m",
    "\033[93m",
    "\033[91m",
    "\033[94m",
    "\033[1m",
    "\033[0m",
)

VALID_TYPES = {
    "domain",
    "model",
    "architecture",
    "decision",
    "feature",
    "template",
    "index",
    "conventions",
    "reference",
}

LINK_RE = re.compile(r"\[\[([^\]\|]+)(?:\|[^\]]+)?\]\]")
CODE_PATH_RE = re.compile(
    r"`(app/(?:api|web)/[A-Za-z0-9_/.\-]+\.(?:ts|js|mjs|vue|css|prisma|json))`"
)
PLACEHOLDER_RE = re.compile(r"\{\{\s*[A-Za-z_]+\s*\}\}")


class Report:
    def __init__(self):
        self.errors = 0
        self.warnings = 0

    def error(self, msg: str):
        print(f"  {RED}ERROR: {msg}{RESET}")
        self.errors += 1

    def warn(self, msg: str):
        print(f"  {YELLOW}WARN:  {msg}{RESET}")
        self.warnings += 1

    def section(self, title: str):
        print(f"\n{BOLD}{title}{RESET}")


def parse_frontmatter(content: str) -> dict | None:
    if not content.startswith("---\n"):
        return None
    end = content.find("\n---", 3)
    if end == -1:
        return None
    meta = {}
    for line in content[4:end].splitlines():
        if ":" in line and not line.lstrip().startswith("#"):
            key, val = line.split(":", 1)
            meta[key.strip()] = val.strip()
    return meta


def main() -> int:
    strict = "--strict" in sys.argv
    r = Report()

    print(f"\n{BOLD}{BLUE}===== Coffe POS Second Brain Health Validator ====={RESET}")
    print(f"Vault: {VAULT_DIR}")
    if not VAULT_DIR.exists():
        print(f"{RED}ERROR: Vault directory does not exist!{RESET}")
        return 1

    all_files = [
        p for p in VAULT_DIR.rglob("*") if p.is_file() and ".obsidian" not in p.parts
    ]
    notes = [p for p in all_files if p.suffix == ".md"]
    index: dict[str, Path] = {}
    for p in notes:
        index[p.stem.lower()] = p
        index[str(p.relative_to(VAULT_DIR))[:-3].lower()] = p

    today = date.today()

    r.section("1. Files, frontmatter & placeholders")
    for p in all_files:
        rel = p.relative_to(VAULT_DIR)
        if p.stat().st_size == 0:
            r.error(f"Empty file: {rel}")

    for p in notes:
        rel = p.relative_to(VAULT_DIR)
        content = p.read_text(encoding="utf-8", errors="ignore")
        is_template = rel.parts[0] == "Templates"

        meta = parse_frontmatter(content)
        if meta is None:
            r.error(f"Missing frontmatter: {rel}")
        else:
            note_type = meta.get("type", "").strip().strip("\"'")
            if not note_type:
                r.error(f"Missing `type:` in frontmatter: {rel}")
            elif note_type not in VALID_TYPES:
                r.error(f"Unknown `type: {note_type}` in {rel}")

            if not is_template:
                lv = meta.get("last_verified", "").strip().strip("\"'")
                if lv:
                    try:
                        verified_date = datetime.strptime(lv, "%Y-%m-%d").date()
                        age = (today - verified_date).days
                        if age > STALE_DAYS:
                            r.warn(f"Stale note ({age}d old): {rel}")
                    except ValueError:
                        r.warn(f"Invalid `last_verified` date `{lv}` in {rel}")

        if not is_template:
            for m in PLACEHOLDER_RE.finditer(content):
                r.error(f"Unfilled placeholder `{m.group(0)}` in {rel}")

    r.section("2. WikiLinks & code paths")
    for p in notes:
        rel = p.relative_to(VAULT_DIR)
        if rel.parts[0] == "Templates":
            continue
        content = p.read_text(encoding="utf-8", errors="ignore")
        for m in LINK_RE.finditer(content):
            target = m.group(1).split("#")[0].strip().lower()
            if target and target not in index:
                r.error(f"Broken [[{m.group(1)}]] in {rel}")
        for m in CODE_PATH_RE.finditer(content):
            code_rel = m.group(1)
            if not (WORKSPACE_ROOT / code_rel).exists():
                r.error(f"Missing code path `{code_rel}` referenced in {rel}")

    print(f"\n{BOLD}Summary:{RESET} {r.errors} error(s), {r.warnings} warning(s)")
    if r.errors > 0 or (strict and r.warnings > 0):
        return 1
    print(f"{GREEN}Vault OK{RESET}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
