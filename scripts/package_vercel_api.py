"""Stage an allowlisted public API release outside the repository."""

import argparse
from pathlib import Path
from shutil import copyfile

ROOT = Path(__file__).resolve().parents[1]
BACKEND_FILES = (
    "calculator_api.py",
    "calculator_schemas.py",
    "config.py",
    "errors.py",
    "gemini_chat.py",
    "ollama_runtime.py",
    "production.py",
    "slab_calculator.py",
)
TEMPLATE_FILES = ("app.py", ".python-version", "requirements.txt", "vercel.json")


def package(destination: Path) -> None:
    # Require a new directory so no secrets or older artifacts can be included.
    destination.mkdir(mode=0o700)
    for name in TEMPLATE_FILES:
        copyfile(ROOT / "deploy" / "vercel" / name, destination / name)
    for name in BACKEND_FILES:
        copyfile(ROOT / "backend" / name, destination / name)
    copyfile(ROOT / "backend" / "main.py", destination / "application.py")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, help="A new output directory")
    args = parser.parse_args()
    package(args.destination)
    print(args.destination.resolve())


if __name__ == "__main__":
    main()
