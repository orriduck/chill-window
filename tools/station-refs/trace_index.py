"""Exact nearest source sample, including a different arm of a curved trace.

A previous sample is a useful hint, but cannot bound the next search: two
nearby street points can have their closest rail samples on different arms.
"""
import numpy as np


class TraceIndex:
    def __init__(self, east, north):
        self.points = np.column_stack([east, north])
        self.blocks = [self.points[i:i + 64] for i in range(0, len(self.points), 64)]
        self.lower = np.array([p.min(0) for p in self.blocks])
        self.upper = np.array([p.max(0) for p in self.blocks])

    def nearest(self, point):
        bounds = (np.maximum(0, np.maximum(self.lower - point, point - self.upper)) ** 2).sum(1)
        first = int(bounds.argmin())
        squared = ((self.blocks[first] - point) ** 2).sum(1).min()
        candidates = np.flatnonzero(bounds <= squared)
        best, distance = 0, float("inf")
        for block in candidates:
            values = ((self.blocks[block] - point) ** 2).sum(1)
            i = int(values.argmin())
            if values[i] < distance:
                best, distance = int(block) * 64 + i, values[i]
        return best
