# konttabench (Python)

Python entry point for [KonttaBench](https://konttabench.org), the open benchmark that measures AI systems (a model plus its harness) on accounting and tax work.

This package does not reimplement the benchmark. It forwards three commands to the KonttaBench command-line tool, which runs either through `npx` (Node.js) or in a Docker image:

```bash
pip install konttabench

konttabench generate --split public --out public-set/
konttabench validate --manifest public-set/manifests/v1.0/public.json
konttabench run --suite smoke --model <provider/id> --key-file <file> --repeat 5 --budget-eur 5 --out results/
```

Everything after the subcommand is passed to the KonttaBench CLI unchanged; see its own help for the options. `generate` is the company simulator's entry point: `--split public` regenerates the published set from its seeds.

## Backends

| Backend | What runs | Needs |
|---|---|---|
| `docker` | `docker run --rm -v $PWD:/work -w /work konttabench:1.1.0 <subcommand> ...` | Docker and the image (below) |
| `npx` | `npx --yes konttabench@1.1.0 <subcommand> ...` | Node.js 22.18 or later, and the package published on npm |
| `auto` (default) | `docker` if it is on PATH, otherwise `npx` | one of the above |

Choose with flags (before the subcommand) or environment variables; flags win:

| Flag | Variable | Default |
|---|---|---|
| `--backend` | `KONTTABENCH_BACKEND` | `auto` |
| `--npm-spec` | `KONTTABENCH_NPM_SPEC` | `konttabench@1.1.0` |
| `--image` | `KONTTABENCH_IMAGE` | `konttabench:1.1.0` |
| `--dry-run` | | print the command without running it |

**Pinning is enforced.** The npm spec must name an exact version (`name@1.2.3`), and the image must have an explicit tag other than `latest` (or a `@sha256:` digest). Anything else is refused with exit code 2 before any process starts, so the wrapper never runs whatever happens to be published under a name.

With Docker, the current directory is mounted at `/work` inside the container, so relative paths (manifests, key files, `--out`) must be inside it. Per-attempt traces stay inside the container and are discarded with it.

### Building the Docker image

From the repository root, tagging with the version in `package.json`:

```bash
docker build -f docker/Dockerfile -t konttabench:1.1.0 .
```

## Exit codes

The CLI's own codes are passed through: 0 ok, 1 invalid or blocked, 2 usage, 3 infrastructure error. The wrapper also returns 3 when neither `docker` nor `npx` is available, and 2 for its own usage errors, including an unpinned npm spec or image.

## Costs

You pay for your own inference: `run` calls the model endpoint you configure with your own key. Use `--budget-eur` to cap spending; the CLI refuses a paid run without a preregistration file unless you pass `--allow-unregistered`.

## Development

```bash
python -m venv .venv && . .venv/bin/activate
pip install -e '.[test]'
pytest
```

The tests use no network and start no process.

## Licence

Apache-2.0. KonttaBench is created and funded by Kontta (kontta.tech).
