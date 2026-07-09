"""Generate a small local summary for the Yanwai demo.

This file exists for repository review and lightweight local checks.
It never reads or stores API keys, passwords, or private credentials.
"""

from pathlib import Path


ROOT = Path(__file__).resolve().parent


def count_files() -> dict[str, int]:
    extensions = [".html", ".css", ".mjs", ".js", ".py", ".md"]
    return {
        ext: sum(1 for path in ROOT.rglob(f"*{ext}") if "node_modules" not in path.parts)
        for ext in extensions
    }


def main() -> None:
    print("Yanwai / Unspoken Forms local project summary")
    for extension, total in count_files().items():
        print(f"{extension}: {total}")
    print("Sensitive credentials are expected to stay in local environment variables or .env files.")


if __name__ == "__main__":
    main()
