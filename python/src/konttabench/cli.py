"""Forward ``konttabench run|validate|generate`` to the KonttaBench CLI.

Backends:
  docker  ``docker run --rm -v <cwd>:/work -w /work <image> <subcommand> <args...>``
  npx     ``npx --yes <npm spec> <subcommand> <args...>`` (needs Node.js >= 22.18)
  auto    docker if it is on PATH, otherwise npx (the default)

Pinning: the npm spec must name an exact version (``name@1.2.3``) and the Docker image an
explicit tag other than ``latest`` (or a digest). An unpinned spec or image is refused, so the
wrapper never runs whatever happens to be published under a name.

Configuration (flags win over environment variables):
  --backend / KONTTABENCH_BACKEND     auto | npx | docker
  --npm-spec / KONTTABENCH_NPM_SPEC   npm package to run, pinned (default: konttabench@<this version>)
  --image / KONTTABENCH_IMAGE         Docker image, pinned (default: konttabench:<this version>, built from
                                      docker/Dockerfile in the repository)

The wrapper's version is the npm package's version: konttabench 1.0.1 on PyPI runs konttabench@1.0.1 from npm
and the konttabench:1.0.1 image.

Exit codes follow the KonttaBench CLI: 0 ok, 1 invalid or blocked, 2 usage, 3 infrastructure
(here also: no backend available).
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
from typing import Callable, List, Mapping, Optional, Sequence

from ._version import __version__

SUBCOMMANDS = ("run", "validate", "generate")
BACKENDS = ("auto", "npx", "docker")
# Same version as this wrapper: one release number for the npm package, the image and the PyPI package.
DEFAULT_NPM_SPEC = f"konttabench@{__version__}"
DEFAULT_IMAGE = f"konttabench:{__version__}"
CONTAINER_WORKDIR = "/work"

EXIT_USAGE = 2
EXIT_INFRA = 3

Which = Callable[[str], Optional[str]]
Runner = Callable[[List[str]], int]


class BackendUnavailable(RuntimeError):
    """Raised when the requested backend's executable is not on PATH."""


def resolve_backend(requested: str, which: Which = shutil.which) -> str:
    """Return ``npx`` or ``docker`` for the requested backend, or raise BackendUnavailable."""
    if requested not in BACKENDS:
        raise ValueError(f"unknown backend {requested!r} (auto | npx | docker)")
    if requested == "auto":
        if which("docker"):
            return "docker"
        if which("npx"):
            return "npx"
        raise BackendUnavailable(
            "neither npx (Node.js >= 22.18) nor docker was found on PATH; install one of them"
        )
    if not which(requested):
        raise BackendUnavailable(f"{requested} was not found on PATH")
    return requested


_NPM_PINNED = re.compile(
    r"^(@[a-z0-9][a-z0-9._~-]*/)?[a-z0-9][a-z0-9._~-]*@\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$"
)


class UnpinnedError(ValueError):
    """Raised when the npm spec or the Docker image is not pinned to an exact version."""


def check_npm_spec(spec: str) -> None:
    """Refuse an npm spec that is not ``name@X.Y.Z`` (exact version, optional scope)."""
    if not _NPM_PINNED.match(spec):
        raise UnpinnedError(
            f"npm spec {spec!r} is not pinned to an exact version (expected e.g. konttabench@1.0.1)"
        )


def check_image(image: str) -> None:
    """Refuse a Docker image without an explicit tag, or tagged ``latest``. Digests are accepted."""
    if "@sha256:" in image:
        return
    last = image.rsplit("/", 1)[-1]
    if ":" not in last:
        raise UnpinnedError(f"Docker image {image!r} has no tag (expected e.g. konttabench:1.0.1)")
    if last.rsplit(":", 1)[1] in ("", "latest"):
        raise UnpinnedError(f"Docker image {image!r} uses 'latest'; pin a version tag or a digest")


def _user_flag() -> List[str]:
    getuid = getattr(os, "getuid", None)
    getgid = getattr(os, "getgid", None)
    if getuid is None or getgid is None:
        return []
    return ["--user", f"{getuid()}:{getgid()}"]


def build_command(
    subcommand: str,
    args: Sequence[str],
    backend: str,
    *,
    npm_spec: str = DEFAULT_NPM_SPEC,
    image: str = DEFAULT_IMAGE,
    cwd: Optional[str] = None,
    user_flag: Optional[List[str]] = None,
) -> List[str]:
    """Build the command line that runs the KonttaBench CLI with the given backend."""
    if subcommand not in SUBCOMMANDS:
        raise ValueError(f"unknown subcommand {subcommand!r} ({' | '.join(SUBCOMMANDS)})")
    if backend == "npx":
        check_npm_spec(npm_spec)
        return ["npx", "--yes", npm_spec, subcommand, *args]
    if backend == "docker":
        check_image(image)
        mount = cwd if cwd is not None else os.getcwd()
        user = _user_flag() if user_flag is None else user_flag
        return [
            "docker",
            "run",
            "--rm",
            *user,
            "-v",
            f"{mount}:{CONTAINER_WORKDIR}",
            "-w",
            CONTAINER_WORKDIR,
            image,
            subcommand,
            *args,
        ]
    raise ValueError(f"backend must be npx or docker, got {backend!r}")


def _parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="konttabench",
        description="Run the KonttaBench CLI (run, validate, generate) through npx or Docker. "
        "Options for the benchmark itself go after the subcommand and are passed through unchanged.",
    )
    p.add_argument("--backend", choices=BACKENDS, default=None, help="auto (default: docker, else npx), docker or npx")
    p.add_argument("--npm-spec", default=None, help=f"pinned npm package to run (default {DEFAULT_NPM_SPEC})")
    p.add_argument("--image", default=None, help=f"pinned Docker image (default {DEFAULT_IMAGE})")
    p.add_argument("--dry-run", action="store_true", help="print the command instead of running it")
    p.add_argument("subcommand", choices=SUBCOMMANDS)
    p.add_argument("args", nargs=argparse.REMAINDER, help="arguments passed to the KonttaBench CLI")
    return p


def _default_runner(cmd: List[str]) -> int:
    return subprocess.call(cmd)


def main(
    argv: Optional[Sequence[str]] = None,
    *,
    runner: Runner = _default_runner,
    which: Which = shutil.which,
    environ: Optional[Mapping[str, str]] = None,
    stdout=None,
    stderr=None,
) -> int:
    env = os.environ if environ is None else environ
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    argv = list(sys.argv[1:] if argv is None else argv)

    try:
        ns = _parser().parse_args(argv)
    except SystemExit as exc:  # argparse already printed the message
        return EXIT_USAGE if exc.code not in (0, None) else 0

    requested = ns.backend or env.get("KONTTABENCH_BACKEND", "auto")
    npm_spec = ns.npm_spec or env.get("KONTTABENCH_NPM_SPEC", DEFAULT_NPM_SPEC)
    image = ns.image or env.get("KONTTABENCH_IMAGE", DEFAULT_IMAGE)

    try:
        backend = resolve_backend(requested, which)
    except ValueError as exc:
        print(f"konttabench: {exc}", file=err)
        return EXIT_USAGE
    except BackendUnavailable as exc:
        print(f"konttabench: {exc}", file=err)
        return EXIT_INFRA

    try:
        cmd = build_command(ns.subcommand, ns.args, backend, npm_spec=npm_spec, image=image)
    except UnpinnedError as exc:
        print(f"konttabench: {exc}", file=err)
        return EXIT_USAGE
    if ns.dry_run:
        print(" ".join(cmd), file=out)
        return 0
    try:
        return runner(cmd)
    except FileNotFoundError as exc:
        print(f"konttabench: could not start {cmd[0]}: {exc}", file=err)
        return EXIT_INFRA
    except KeyboardInterrupt:
        return 130


if __name__ == "__main__":
    sys.exit(main())
