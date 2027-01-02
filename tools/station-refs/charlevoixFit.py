# /// script
# dependencies = ["numpy", "scipy", "osqp==1.1.3"]
# ///
"""Fit a curved approach against its surveyed centreline while preserving the straight platform.

The bridge lead and the tight yard turnout are shorter than the game's minimum
radius permits. Fit the whole bend together, rather than steering toward one
point at a time. Only the departure table after the shared stub can move.
"""

import json
import numpy as np
import scipy.sparse as sp
import osqp
from scipy.spatial import cKDTree
import sys

out = json.load(sys.stdin)
line = np.array(out["line"])
delta = np.diff(line, axis=0)
length = np.linalg.norm(delta, axis=1)
unit = delta / length[:, None]
tree = cKDTree(line[:-1] + delta / 2)
# 8 m bins, starting just past the 490 m stub. The first unclamped bin
# spans 490..504. Curvature is in radians per km to condition the solve.
port = "straightBins" in out
tight_return = out.get("tightReturn", False)
first = out.get("straightBins", 62)
k = np.array(out["kappa"][first:], dtype=float) / 1000
n = len(k)
s = (np.arange(n) + first + 1) * 8
I = sp.eye(n, format="csc")
D = I - sp.diags(np.ones(n - 1), -1, shape=(n, n))
step = np.ones(n) * 8
if not port:
    step[0] = 14
heading = out.get("heading", np.pi)
origin = first * 8 * np.array([np.cos(heading), np.sin(heading)]) if port else np.array([-455.907, -4.20])


def path(k):
    # Integrate from the 34 m buffer, subtracting the 490 m return and
    # allowing 93 mm of longitudinal shortening in its 4.2 m crossover.
    h = heading + np.cumsum(step * k / 1000) - step * k / 2000
    pos = origin + np.cumsum(
        step[:, None] * np.stack([np.cos(h), np.sin(h)], axis=1), axis=0
    )
    idx = tree.query(pos, k=4)[1]
    r = pos[:, None, :] - line[idx]
    along = np.sum(r * unit[idx], axis=-1).clip(0, length[idx])
    e = r - along[:, :, None] * unit[idx]
    j = np.argmin(np.linalg.norm(e, axis=2), axis=1)
    diff = e[np.arange(n), j]
    u = unit[idx[np.arange(n), j]]
    return h, pos, u, diff


for it in range(19):
    h, pos, u, e = path(k)
    nx, ny = -u[:, 1], u[:, 0]
    err = nx * e[:, 0] + ny * e[:, 1]

    # The yard is constrained by the game crossover. Anchor the entrance to
    # the main line at 1 km, then let the last 400 m blend into the open line.
    w = np.where(s < 1000, 0.0002, np.where(s > 9600, 0.02, 1.0))
    if it > 3:
        w *= np.where((s >= 1000) & (s < 1020), 14 if tight_return else 8, 1)
    diag = sp.diags
    # Linearize the arc integration in x, y, heading and curvature. Bound
    # curvature and its slew, and penalize residual sideways displacement.
    A = sp.bmat(
        [
            [
                D,
                None,
                diag(step * np.sin(h) / 100),
                diag(-(step**2) * np.sin(h) / 2000),
            ],
            [None, D, diag(-step * np.cos(h) / 100), diag(step**2 * np.cos(h) / 2000)],
            [None, None, D, diag(-step / 10)],
            [None, None, None, I],
            [None, None, None, D],
        ],
        format="csc",
    )
    v = sp.hstack([diag(nx), diag(ny), sp.csc_matrix((n, n * 2))])
    P = v.T @ diag(w) @ v + sp.block_diag(
        [I * 0.001, I * 0.001, I * 0.004, I * 0.001 + D.T @ D * 0.45]
    )
    q = v.T @ (w * err) + np.r_[np.zeros(3 * n), (0.001 * I + 0.45 * D.T @ D) @ k]
    z = np.zeros(3 * n)
    lim = np.ones(n) * (0.48 if port else 0.568)
    bound = 4.92 if port else 5.24
    lim[0] = 0.19
    # The passenger return bends immediately beyond the crossover.
    # Leave rounding headroom below the 600 slew and 5263 curvature caps.
    if tight_return:
        lim[:] = 0.597
        lim[0] = 0.34
        bound = 5.26
    model = osqp.OSQP()
    model.setup(
        P=P.tocsc(),
        q=q,
        A=A,
        l=np.r_[z, -bound - k, -lim - D @ k],
        u=np.r_[z, bound - k, lim - D @ k],
        verbose=False,
        max_iter=4400,
        eps_abs=1e-5,
        eps_rel=1e-5,
    )
    r = model.solve()
    if r.info.status_val not in (1, 2, 7) or not np.isfinite(r.x).all():
        raise ValueError(r.info.status)
    k += r.x[-n:] * (0.75 if it < 7 else 0.35)
out["kappa"][first:] = np.diff(np.r_[0, np.rint(np.cumsum(k * 1000))]).astype(int).tolist()

# Round integrated heading, so individual 1e-6 / m errors cannot accumulate.
table = np.array(out["kappa"][first:])
if abs(table).max() > 5263 or abs(np.diff(table)).max() > 600:
    raise ValueError("Charlevoix fit exceeds the track envelope")
print(json.dumps(table.tolist()))
