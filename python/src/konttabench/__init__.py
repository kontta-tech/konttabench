"""KonttaBench Python entry point.

This package does not reimplement the benchmark. It forwards ``run``, ``validate`` and
``generate`` to the KonttaBench command-line tool, through ``npx`` or a Docker image.
"""

from .cli import SUBCOMMANDS, UnpinnedError, build_command, check_image, check_npm_spec, main, resolve_backend

__all__ = [
    "SUBCOMMANDS",
    "UnpinnedError",
    "build_command",
    "check_image",
    "check_npm_spec",
    "main",
    "resolve_backend",
]
from ._version import __version__
