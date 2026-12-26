"""Dynamic 20 km x 5 km corridor segment refinement workflow for Chill Window 2.0.

Orchestrates Swarm workers in strict priority order:
  1. P1: Chicago <-> New York (Lake Shore Limited / Empire open legs)
  2. P2: NEC & Maine (New York Penn -> Boston -> Portland -> Brunswick)
  3. P3: Europe (Zurich HB -> Sargans -> Innsbruck Hbf -> Salzburg Hbf)

Designed for Antigravity / Orca `run_workflow` primitives (`phase`, `parallel`,
`pipeline`, `agent`, `with_budget`, `log`, `tokens_used`, `BudgetExceeded`) while
remaining 100% valid Python 3 syntax (`python3 -m py_compile`) and supporting a
standalone CLI dry-run planner:

  # Standalone dry-run (shows deterministic non-colliding waves):
  python3 tools/station-refs/workflows/corridor_20x5_workflow.py --priority P1 --dry-run

  # Inside `run_workflow` (pass Args={"priority": "P1", "max_parallel_legs": 3}):
  exec(open("tools/station-refs/workflows/corridor_20x5_workflow.py").read())
  result = await run_corridor_20x5_workflow(args)
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

PRIORITY_ORDER = ("P1", "P2", "P3")
GPU_LOCK_PATH = "/tmp/chill-window-gpu.lock"

SEGMENT_RESULT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "required": [
        "segment_id",
        "status",
        "branch",
        "pr_url",
        "card_path",
        "lens_verdicts",
        "inspector_before",
        "inspector_after",
        "follow_ups",
    ],
    "properties": {
        "segment_id": {"type": "string"},
        "status": {"type": "string", "enum": ["ready", "needs-followup", "blocked"]},
        "branch": {"type": "string"},
        "pr_url": {"type": "string"},
        "card_path": {"type": "string"},
        "lens_verdicts": {
            "type": "object",
            "properties": {
                "station": {"type": "string"},
                "roads": {"type": "string"},
                "bridges_tunnels": {"type": "string"},
                "environment": {"type": "string"},
                "assets": {"type": "string"},
                "terrain": {"type": "string"},
            },
        },
        "inspector_before": {"type": "integer"},
        "inspector_after": {"type": "integer"},
        "thing_in_train_after": {"type": "integer"},
        "land_over_rail_after": {"type": "integer"},
        "follow_ups": {"type": "array", "items": {"type": "string"}},
    },
}

GPU_VERIFY_SCHEMA: dict[str, Any] = {
    "type": "object",
    "required": ["segment_id", "noon_pass", "low_sun_pass", "stability_pass", "findings"],
    "properties": {
        "segment_id": {"type": "string"},
        "noon_pass": {"type": "boolean"},
        "low_sun_pass": {"type": "boolean"},
        "stability_pass": {"type": "boolean"},
        "p95_ms": {"type": "number"},
        "findings": {"type": "array", "items": {"type": "string"}},
    },
}


def repo_root() -> Path:
    """Resolve repository root from this file's location, or from the working directory when the source runs through `exec`."""
    here = globals().get("__file__")
    if here and Path(here).name == "corridor_20x5_workflow.py":
        return Path(here).resolve().parents[3]
    proc = subprocess.run(["git", "rev-parse", "--show-toplevel"], check=True, capture_output=True, text=True)
    return Path(proc.stdout.strip())


def load_segment_plan(
    root: Path,
    priority: str = "all",
    line: str | None = None,
    step_km: float = 20,
    width_km: float = 5,
) -> dict[str, Any]:
    """Call `tools/station-refs/planSegments.mjs --format json` and parse its output."""
    cmd = [
        "node",
        str(root / "tools/station-refs/planSegments.mjs"),
        "--format",
        "json",
        "--priority",
        priority,
        "--step-km",
        str(step_km),
        "--width-km",
        str(width_km),
    ]
    if line:
        cmd.extend(["--line", line])
    proc = subprocess.run(cmd, cwd=root, check=True, capture_output=True, text=True)
    return json.loads(proc.stdout)


def run_static_segment_verify(root: Path, segment_id: str) -> dict[str, Any]:
    """Run non-GPU `verifySegment.mjs` for one segment and return structured JSON."""
    cmd = [
        "node",
        str(root / "tools/station-refs/verifySegment.mjs"),
        "--segment",
        segment_id,
        "--json",
    ]
    proc = subprocess.run(cmd, cwd=root, capture_output=True, text=True)
    if not proc.stdout.strip():
        raise RuntimeError(f"verifySegment.mjs produced no JSON for {segment_id}: {proc.stderr}")
    return json.loads(proc.stdout)


def build_non_colliding_waves(
    plan: dict[str, Any],
    max_parallel_legs: int = 4,
    max_segments_per_leg: int | None = None,
) -> list[dict[str, Any]]:
    """Group legs into non-colliding waves in strict P1 -> P2 -> P3 priority order.

    File-ownership invariant:
      - Different legs run concurrently (`parallel`) because their generated files
        (`tools/station-refs/lines/<line>.json`, `src/generated/lines/<line>/*`)
        are disjoint.
      - Segments within the same leg run sequentially (`pipeline`) because leg
        builders (`legroads.py`, `legtowns.py`, `legcrossings.py`, `legscape.py`)
        rebake the whole leg at once.
    """
    waves: list[dict[str, Any]] = []
    batch_size = max(1, int(max_parallel_legs))

    for prio in PRIORITY_ORDER:
        prio_legs = [leg for leg in plan["legs"] if leg["priority"] == prio]
        if not prio_legs:
            continue
        for i in range(0, len(prio_legs), batch_size):
            chunk = prio_legs[i : i + batch_size]
            wave_legs = []
            for leg in chunk:
                segs = leg["segments"]
                if max_segments_per_leg is not None:
                    segs = segs[: int(max_segments_per_leg)]
                wave_legs.append(
                    {
                        "line_id": leg["id"],
                        "from_station": leg["from"],
                        "to_station": leg["to"],
                        "priority": prio,
                        "segments": segs,
                    }
                )
            waves.append(
                {
                    "wave": len(waves) + 1,
                    "priority": prio,
                    "legs": wave_legs,
                }
            )
    return waves


def build_segment_refine_prompt(seg: dict[str, Any], baseline: dict[str, Any]) -> str:
    """Compose a self-contained 6-lens refinement prompt for one Swarm worker."""
    owned = ", ".join(seg["ownedStations"]) if seg["ownedStations"] else "none"
    arrival = seg["arrivalStation"] or "none"
    return "\n".join(
        [
            f"Refine corridor segment {seg['id']} ({seg['priorityLabel']}).",
            "Read `.agents/skills/corridor-segment-refine/SKILL.md` before making any edits.",
            f"Scope: line `{seg['lineId']}` ({seg['fromStation']} -> {seg['toStation']}), "
            f"{seg['startKm']}..{seg['endKm']} km (inspect {seg['inspectFromKm']}..{seg['inspectToKm']} km, "
            f"+/-{seg['lateralHalfKm']} km lateral).",
            f"Canonical station ownership: owned=[{owned}], arrival_seam_only=[{arrival}].",
            "Never edit stations owned by another segment, and never touch shared runtime builders in a segment PR.",
            f"Static pre-flight baseline (`verifySegment.mjs`): status={baseline['status']}, "
            f"defects={len(baseline['defects'])}, warnings={len(baseline['warnings'])}, "
            f"missing_data={len(baseline['missingData'])}.",
            "Execute all 6 lenses (1. Station/signage, 2. Roads + PR #585 outer-curb signals, "
            "3. Bridges/Tunnels + BRIDGE=128, 4. Environment + farBlocked + PR #607 shadows/pop-ins, "
            "5. Asset hygiene + PR #605 lazy line imports + caps, 6. Terrain calibration + check:heights).",
            f"Run `{seg['inspectorCmd']} --json /tmp/{seg['id']}-before.json` before edits and compare after.",
            f"Write the completed audit card to `{seg['cardPath']}` from `docs/landscape/segments/TEMPLATE.md`.",
            "Run `npm run check:heights`, `npm run check:budgets`, `npm run check:skills`, "
            "`npm run docs:check`, `npm run typecheck`, and `npm run test:areas`.",
            "Do NOT commit screenshots or `.verify/` outputs. Push your segment branch and open a ready PR.",
            "Return the structured JSON result via `finish`.",
        ]
    )


def build_gpu_verify_prompt(seg: dict[str, Any], refine_res: dict[str, Any]) -> str:
    """Compose a serialized GPU-locked dual-light verification prompt."""
    m0 = int(seg["inspectFromKm"] * 1000)
    m1 = int(seg["inspectToKm"] * 1000)
    return "\n".join(
        [
            f"GPU dual-light verification for segment {seg['id']} on branch `{refine_res['branch']}`.",
            f"Start every WebGPU browser through `/usr/bin/lockf -k -t 900 {GPU_LOCK_PATH} <command>`. "
            "The lock file always exists: never test for it, and never delete it.",
            "Build `dist/` (`npm run build`), then capture noon (`--hour 13`) and low-sun (`--hour 17.8`) "
            f"views across {m0}..{m1} m into `/tmp/{seg['id']}-verify/` (never commit screenshots).",
            "For Boston-Brunswick branch legs, use `suspects.mjs --line <from> --at KM,0 --sheet /tmp/...`.",
            "Inspect zoomed-in close-ups for: signal poles in lanes, bridge/tunnel seams & sky leaks, "
            "floating shards/trees, noon vs low-sun shadows & night window spill, and mid-view pop-ins.",
            "Run `npm run verify:route-stability` if geometry or materials changed.",
            "Return structured pass/fail findings via `finish`.",
        ]
    )


def evaluate_merge_gate(
    refine_results: list[dict[str, Any]],
    gpu_results: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """Evaluate hard merge bar across all completed segments."""
    merge_ready: list[dict[str, Any]] = []
    needs_attention: list[dict[str, Any]] = []

    for res in refine_results:
        seg_id = res["segment_id"]
        gpu = gpu_results.get(seg_id)
        blockers: list[str] = []
        if res["status"] != "ready":
            blockers.append(f"worker status={res['status']}")
        if res.get("thing_in_train_after", 0) > 0:
            blockers.append(f"thing-in-train={res['thing_in_train_after']}")
        if res.get("land_over_rail_after", 0) > 0:
            blockers.append(f"land-over-rail={res['land_over_rail_after']}")
        if not gpu:
            blockers.append("missing GPU verification")
        else:
            if not gpu["noon_pass"]:
                blockers.append("noon visual check failed")
            if not gpu["low_sun_pass"]:
                blockers.append("low-sun (--hour 17.8) visual check failed")
            if not gpu["stability_pass"]:
                blockers.append("route-stability check failed")

        entry = {"segment_id": seg_id, "branch": res["branch"], "pr_url": res["pr_url"], "blockers": blockers}
        if blockers:
            needs_attention.append(entry)
        else:
            merge_ready.append(entry)

    return {
        "merge_ready_count": len(merge_ready),
        "needs_attention_count": len(needs_attention),
        "merge_ready": merge_ready,
        "needs_attention": needs_attention,
    }


async def run_corridor_20x5_workflow(config: dict[str, Any] | None = None) -> dict[str, Any]:
    """Execute the staged 20 km x 5 km Swarm workflow using `run_workflow` primitives.

    Requires `phase`, `parallel`, `pipeline`, `agent`, `with_budget`, and `log`
    in the runtime globals (provided automatically by Antigravity `run_workflow`).
    """
    cfg = config or {}
    priority = str(cfg.get("priority", "all"))
    line = cfg.get("line")
    max_parallel_legs = int(cfg.get("max_parallel_legs", 4))
    max_segments_per_leg = cfg.get("max_segments_per_leg")
    dry_run = bool(cfg.get("dry_run", False))
    max_tokens = cfg.get("max_tokens")
    max_agents = cfg.get("max_agents")
    max_seconds = cfg.get("max_seconds")
    model = cfg.get("model", "inherit")

    g = globals()
    _phase = g["phase"]
    _parallel = g["parallel"]
    _pipeline = g["pipeline"]
    _agent = g["agent"]
    _with_budget = g["with_budget"]
    _log = g["log"]
    root = repo_root()

    _phase("1. Plan & Partition Non-Colliding Legs")
    plan = load_segment_plan(root, priority=priority, line=line)
    waves = build_non_colliding_waves(
        plan,
        max_parallel_legs=max_parallel_legs,
        max_segments_per_leg=max_segments_per_leg,
    )
    all_segments = [seg for w in waves for leg in w["legs"] for seg in leg["segments"]]
    _log(
        f"Planned {len(all_segments)} segments across {len(waves)} wave(s) "
        f"(priority={priority}, max_parallel_legs={max_parallel_legs})"
    )

    _phase("2. Pre-Flight Static Segment Verification")
    baselines = {seg["id"]: run_static_segment_verify(root, seg["id"]) for seg in all_segments}
    _log(
        "Pre-flight summary: "
        + ", ".join(f"{sid}:{b['status']}" for sid, b in list(baselines.items())[:12])
        + (" ..." if len(baselines) > 12 else "")
    )

    if dry_run:
        return {"dry_run": True, "totals": plan["totals"], "waves": waves, "baselines": baselines}

    async def execute_waves(_scope: Any = None) -> list[dict[str, Any]]:
        collected: list[dict[str, Any]] = []
        for wave in waves:
            _phase(f"3. Wave {wave['wave']} Refinement ({wave['priority']})")

            async def run_leg(leg_job: dict[str, Any]) -> list[dict[str, Any]]:
                return await _pipeline(
                    leg_job["segments"],
                    lambda seg: _agent(
                        build_segment_refine_prompt(seg, baselines[seg["id"]]),
                        schema=SEGMENT_RESULT_SCHEMA,
                        role=f"Refine {seg['id']}",
                        workspace="branch",
                        model=model,
                    ),
                )

            leg_batches = await _parallel(wave["legs"], run_leg)
            for batch in leg_batches:
                collected.extend(batch)
        return collected

    if any(v is not None for v in (max_tokens, max_agents, max_seconds)):
        refine_results = await _with_budget(
            execute_waves,
            max_tokens=max_tokens,
            max_agents=max_agents,
            max_seconds=max_seconds,
        )
    else:
        refine_results = await execute_waves()

    _phase("4. GPU-Locked Dual-Light Visual & Stability Verification")
    seg_by_id = {seg["id"]: seg for seg in all_segments}
    verifiable = [r for r in refine_results if r["status"] != "blocked"]
    gpu_list = await _pipeline(
        verifiable,
        lambda r: _agent(
            build_gpu_verify_prompt(seg_by_id[r["segment_id"]], r),
            schema=GPU_VERIFY_SCHEMA,
            role=f"GPU Verify {r['segment_id']}",
            workspace="inherit",
            model=model,
        ),
    )
    gpu_by_id = {item["segment_id"]: item for item in gpu_list}

    _phase("5. Merge Gate & Rollup")
    gate = evaluate_merge_gate(refine_results, gpu_by_id)
    _log(
        f"Merge gate complete: {gate['merge_ready_count']} ready, "
        f"{gate['needs_attention_count']} need attention"
    )
    return {
        "dry_run": False,
        "totals": plan["totals"],
        "refine_results": refine_results,
        "gpu_results": gpu_list,
        "merge_gate": gate,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Dry-run planner for the 20 km x 5 km corridor workflow.")
    parser.add_argument("--priority", default="all", choices=["all", "P1", "P2", "P3"])
    parser.add_argument("--line", default=None, help="Optional single line ID or from-station filter")
    parser.add_argument("--max-parallel-legs", type=int, default=4)
    parser.add_argument("--max-segments-per-leg", type=int, default=None)
    parser.add_argument("--verify-sample", action="store_true", help="Also run verifySegment.mjs on the first segment of each wave")
    parser.add_argument("--dry-run", action="store_true", help="Print wave schedule JSON and exit")
    ns = parser.parse_args(argv)

    root = repo_root()
    plan = load_segment_plan(root, priority=ns.priority, line=ns.line)
    waves = build_non_colliding_waves(
        plan,
        max_parallel_legs=ns.max_parallel_legs,
        max_segments_per_leg=ns.max_segments_per_leg,
    )
    output: dict[str, Any] = {
        "totals": plan["totals"],
        "summaryByPriority": plan["summaryByPriority"],
        "waveCount": len(waves),
        "waves": [
            {
                "wave": w["wave"],
                "priority": w["priority"],
                "legs": [
                    {
                        "line_id": leg["line_id"],
                        "segment_count": len(leg["segments"]),
                        "first": leg["segments"][0]["id"],
                        "last": leg["segments"][-1]["id"],
                    }
                    for leg in w["legs"]
                ],
            }
            for w in waves
        ],
    }
    if ns.verify_sample and waves:
        output["sampleVerification"] = {
            w["legs"][0]["segments"][0]["id"]: run_static_segment_verify(root, w["legs"][0]["segments"][0]["id"])["status"]
            for w in waves
        }
    print(json.dumps(output, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
