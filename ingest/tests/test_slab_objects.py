import gzip
import struct
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts" / "jharkhand"))
import slab_objects as s  # noqa: E402


def test_a_square_file_holds_heights_outlines_and_tree_cells():
    trees = np.zeros((s.TREE_ROWS, s.TREE_COLS), dtype="uint8")
    trees[0, 1] = 7
    ring = [(86.4301, 23.7902), (86.4303, 23.7902), (86.4303, 23.7904)]
    raw = gzip.decompress(s.encode_square(8643, 2379, [(3.25, ring), (0.0, ring)], trees))
    magic, n = struct.unpack_from("<4sI", raw)
    assert (magic, n) == (b"SQ01", 2)
    assert np.frombuffer(raw, "<u2", 2, 8).tolist() == [32, 0]
    assert np.frombuffer(raw, "u1", 2, 12).tolist() == [3, 3]
    steps = np.frombuffer(raw, "<i2", 12, 14).reshape(6, 2)
    points = (np.cumsum(steps, axis=0) + [86_430_000, 23_790_000]) / 1e6
    assert np.allclose(points, ring + ring)
    cells = np.frombuffer(raw, "u1", offset=14 + 24)
    assert cells.size == s.TREE_ROWS * s.TREE_COLS and cells[1] == 7


def test_tree_cells_need_enough_canopy_and_never_go_through_a_roof():
    canopy = np.zeros((s.PIXELS, 3 * s.PIXELS))
    built = np.zeros_like(canopy, dtype=bool)
    canopy[:, : s.PIXELS] = 8            # all canopy
    canopy[0, s.PIXELS] = 9              # one pixel in nine: too little
    canopy[:, 2 * s.PIXELS :] = 12       # canopy, but under a roof
    built[:, 2 * s.PIXELS :] = True
    assert s.tree_cells(canopy, built).tolist() == [[8, 0, 0]]
