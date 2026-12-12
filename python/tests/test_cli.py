"""Tests for the KonttaBench Python wrapper. No network, no subprocess: runner and PATH are faked."""

import io
import runpy

import pytest

from konttabench import cli


def which_of(*present):
    return lambda name: f"/usr/bin/{name}" if name in present else None


class Recorder:
    def __init__(self, code=0):
        self.code = code
        self.calls = []

    def __call__(self, cmd):
        self.calls.append(cmd)
        return self.code


def run_main(argv, *, present=("npx",), environ=None, code=0):
    rec = Recorder(code)
    out, err = io.StringIO(), io.StringIO()
    rc = cli.main(argv, runner=rec, which=which_of(*present), environ=environ or {}, stdout=out, stderr=err)
    return rc, rec, out.getvalue(), err.getvalue()


def test_BuildCommand_Npx_PassesArgsThrough():
    cmd = cli.build_command("run", ["--suite", "smoke", "--repeat", "3"], "npx")
    assert cmd == ["npx", "--yes", "konttabench@1.0.0", "run", "--suite", "smoke", "--repeat", "3"]


def test_BuildCommand_Docker_MountsCwdAndUsesImage():
    cmd = cli.build_command("validate", ["--manifest", "m.json"], "docker", image="img:1", cwd="/data", user_flag=[])
    assert cmd == ["docker", "run", "--rm", "-v", "/data:/work", "-w", "/work", "img:1", "validate", "--manifest", "m.json"]


def test_BuildCommand_Docker_AddsUserFlagWhenGiven():
    cmd = cli.build_command("run", [], "docker", cwd="/d", user_flag=["--user", "501:20"])
    assert cmd[3:5] == ["--user", "501:20"]


def test_BuildCommand_UnknownSubcommand_Raises():
    with pytest.raises(ValueError):
        cli.build_command("score", [], "npx")


def test_ResolveBackend_AutoPrefersDocker():
    assert cli.resolve_backend("auto", which_of("npx", "docker")) == "docker"


def test_ResolveBackend_AutoFallsBackToNpx():
    assert cli.resolve_backend("auto", which_of("npx")) == "npx"


def test_ResolveBackend_NothingInstalled_Raises():
    with pytest.raises(cli.BackendUnavailable):
        cli.resolve_backend("auto", which_of())


def test_ResolveBackend_ExplicitMissing_Raises():
    with pytest.raises(cli.BackendUnavailable):
        cli.resolve_backend("docker", which_of("npx"))


@pytest.mark.parametrize("sub", cli.SUBCOMMANDS)
def test_Main_EachSubcommand_ForwardsAndReturnsExitCode(sub):
    rc, rec, _, _ = run_main([sub, "--manifest", "x.json"], code=1)
    assert rc == 1
    assert rec.calls == [["npx", "--yes", "konttabench@1.0.0", sub, "--manifest", "x.json"]]


def test_Main_OptionsAfterSubcommand_ArePassedThroughEvenIfTheyLookLikeOurs():
    rc, rec, _, _ = run_main(["run", "--dry-run", "--image", "x"])
    assert rc == 0
    assert rec.calls[0][-3:] == ["--dry-run", "--image", "x"]


def test_Main_DryRun_PrintsAndDoesNotRun():
    rc, rec, out, _ = run_main(["--dry-run", "run", "--suite", "smoke"])
    assert rc == 0
    assert rec.calls == []
    assert out.strip() == "npx --yes konttabench@1.0.0 run --suite smoke"


def test_Main_EnvironmentSelectsDockerAndImage():
    env = {"KONTTABENCH_BACKEND": "docker", "KONTTABENCH_IMAGE": "ghcr.io/x/kb:1"}
    rc, rec, _, _ = run_main(["validate"], environ=env, present=("docker",))
    assert rc == 0
    cmd = rec.calls[0]
    assert cmd[0] == "docker" and "ghcr.io/x/kb:1" in cmd and cmd[-1] == "validate"


def test_Main_FlagsWinOverEnvironment():
    env = {"KONTTABENCH_BACKEND": "docker", "KONTTABENCH_NPM_SPEC": "env-spec"}
    rc, rec, _, _ = run_main(["--backend", "npx", "--npm-spec", "konttabench@1.0.0", "run"], environ=env)
    assert rec.calls[0][:3] == ["npx", "--yes", "konttabench@1.0.0"]


def test_Main_NoBackend_ReturnsInfraCode():
    rc, rec, _, err = run_main(["run"], present=())
    assert rc == cli.EXIT_INFRA
    assert rec.calls == []
    assert "npx" in err and "docker" in err


def test_Main_BadBackendInEnvironment_ReturnsUsage():
    rc, _, _, err = run_main(["run"], environ={"KONTTABENCH_BACKEND": "podman"})
    assert rc == cli.EXIT_USAGE
    assert "unknown backend" in err


def test_Main_NoSubcommand_ReturnsUsage(capsys):
    rc, rec, _, _ = run_main([])
    assert rc == cli.EXIT_USAGE
    assert rec.calls == []


def test_Main_UnknownSubcommand_ReturnsUsage(capsys):
    rc, _, _, _ = run_main(["score"])
    assert rc == cli.EXIT_USAGE


def test_Main_ExecutableVanishes_ReturnsInfraCode():
    def boom(cmd):
        raise FileNotFoundError(cmd[0])

    err = io.StringIO()
    rc = cli.main(["run"], runner=boom, which=which_of("npx"), environ={}, stdout=io.StringIO(), stderr=err)
    assert rc == cli.EXIT_INFRA
    assert "could not start npx" in err.getvalue()


def test_ModuleEntryPoint_IsImportable(monkeypatch):
    called = {}
    monkeypatch.setattr(cli, "main", lambda: called.setdefault("ok", 0))
    with pytest.raises(SystemExit) as exc:
        runpy.run_module("konttabench", run_name="__main__")
    assert exc.value.code == 0


@pytest.mark.parametrize("spec", ["konttabench", "konttabench@latest", "konttabench@^1.0.0", "@kontta/bench", "@kontta/bench@1", "@kontta/bench@1.2"])
def test_CheckNpmSpec_Unpinned_Refused(spec):
    with pytest.raises(cli.UnpinnedError):
        cli.check_npm_spec(spec)


@pytest.mark.parametrize("spec", ["@kontta/bench@0.1.3", "konttabench@1.0.0", "konttabench@1.0.0-rc.1"])
def test_CheckNpmSpec_Pinned_Accepted(spec):
    cli.check_npm_spec(spec)


@pytest.mark.parametrize("image", ["konttabench", "konttabench:latest", "ghcr.io/org/konttabench", "localhost:5000/konttabench"])
def test_CheckImage_Unpinned_Refused(image):
    with pytest.raises(cli.UnpinnedError):
        cli.check_image(image)


@pytest.mark.parametrize("image", ["konttabench:0.1.3", "localhost:5000/konttabench:1.0.0", "konttabench@sha256:" + "a" * 64])
def test_CheckImage_Pinned_Accepted(image):
    cli.check_image(image)


def test_Main_UnpinnedNpxSpec_RefusedWithoutRunning():
    rc, rec, _, err = run_main(["--npm-spec", "konttabench", "run"])
    assert rc == cli.EXIT_USAGE
    assert rec.calls == []
    assert "not pinned" in err


def test_Main_UnpinnedSpecFromEnvironment_Refused():
    rc, rec, _, _ = run_main(["run"], environ={"KONTTABENCH_NPM_SPEC": "konttabench"})
    assert rc == cli.EXIT_USAGE and rec.calls == []


def test_Main_LatestImage_Refused():
    rc, rec, _, err = run_main(["--backend", "docker", "--image", "konttabench:latest", "run"], present=("docker",))
    assert rc == cli.EXIT_USAGE and rec.calls == []
    assert "latest" in err


def test_Main_DefaultDocker_UsesPinnedImage():
    rc, rec, _, _ = run_main(["run"], present=("docker", "npx"))
    assert rc == 0
    assert "konttabench:1.0.0" in rec.calls[0]


def test_Defaults_PinnedToWrapperVersion():
    from konttabench import __version__

    assert __version__ == "1.0.0"
    assert cli.DEFAULT_NPM_SPEC == "konttabench@1.0.0"
    assert cli.DEFAULT_IMAGE == "konttabench:1.0.0"
    cli.check_npm_spec(cli.DEFAULT_NPM_SPEC)
    cli.check_image(cli.DEFAULT_IMAGE)


def test_Defaults_MatchNpmPackageVersion():
    """In a repository checkout the wrapper and the npm package must carry the same version."""
    import json
    import pathlib

    pkg = pathlib.Path(__file__).resolve().parents[2] / "package.json"
    if not pkg.exists():
        pytest.skip("not in a repository checkout")
    data = json.loads(pkg.read_text(encoding="utf-8"))
    assert data["name"] == "konttabench"
    assert cli.DEFAULT_NPM_SPEC == f"{data['name']}@{data['version']}"
