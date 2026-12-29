#!/usr/bin/env python3
"""measure.py picture.jpg [x0 y0 x1 y1]   is something bright enough to be seen, and does it differ from what is behind it?

The box is in pixels, or in parts of the picture (0..1). Without a box: the whole picture. Needs Pillow and numpy.
"""
import sys
import numpy as np
from PIL import Image

if len(sys.argv) not in (2, 6):
    sys.exit(__doc__)
A = np.asarray(Image.open(sys.argv[1]).convert('RGB'), float) @ [0.2126, 0.7152, 0.0722]
h, w = A.shape


def line(name, v):
    print(f'{name:8} mean {v.mean():6.1f}   median {np.median(v):6.1f}   p95 {np.percentile(v, 95):6.1f}   max {v.max():6.1f}')


line('picture', A)
if A.mean() > 235 or A.max() < 12:
    print('ALL WHITE OR ALL BLACK: find out why before taking another one')
if len(sys.argv) == 6:
    b = [float(a) for a in sys.argv[2:]]
    if max(b) <= 1:
        b = [b[0] * w, b[1] * h, b[2] * w, b[3] * h]
    x0, y0, x1, y1 = [int(round(v)) for v in b]
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(w, x1), min(h, y1)
    if x1 <= x0 or y1 <= y0:
        sys.exit('the box is empty: x0 y0 x1 y1, with x1 > x0 and y1 > y0')
    m = max(8, (x1 - x0) // 3, (y1 - y0) // 6)
    band = np.zeros_like(A, bool)
    band[max(0, y0 - m):y1 + m, max(0, x0 - m):x1 + m] = True
    band[y0:y1, x0:x1] = False
    box = A[y0:y1, x0:x1]
    line('box', box)
    p = np.percentile(box, 95)
    if band.any():
        line('around', A[band])
        print(f'median of box minus around: {np.median(box) - np.median(A[band]):+.1f}   (near 0 and nothing bright in it: it melts into what is behind it. Clearly below 0: a silhouette, which may be dark)')
    print('verdict: ' + ('can be seen' if p >= 60 else 'doubtful, look again' if p >= 45 else 'lost, unless it is a silhouette against something bright'))
