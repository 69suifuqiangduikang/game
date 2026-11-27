"""Cut generated class portraits out of their background -> alpha cutout.

    python tools/cutout.py assets/portraits/warrior-horde-1.webp
        -> assets/portraits/warrior-horde-1-cut.png

Modes (CUT_MODE):
  flood    flat backdrop (black), default
  rows     smooth vertical gradient backdrop (beige / paper)
  inpaint  smooth but uneven backdrop, slower
  white    pure white backdrop, also unmixes the white fringe
CUT_TOL overrides the colour tolerance (default 26).
The script flood-fills from the image border only, so darks inside the
character (hair, cape, outlines) are never keyed out.

Two keying modes:
  flood   (default) flood fill background inward from the border through pixels
          close to the sampled border colour.  Perfect for flat black backgrounds.
  inpaint for smooth gradient backgrounds: estimate the backdrop by diffusing the
          known border region inwards, then key whatever matches the estimate.

Both keep interior darks (hair, capes, outlines) opaque, crop to the figure and
pad it with a little transparent margin.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

TOL = float(os.environ.get('CUT_TOL', '26'))
MODE = os.environ.get('CUT_MODE', 'flood')
FEATHER = 1.2
PAD = 8


def border_colour(arr):
    h, w, _ = arr.shape
    band = np.concatenate([
        arr[0:3].reshape(-1, 3), arr[h - 3:h].reshape(-1, 3),
        arr[:, 0:3].reshape(-1, 3), arr[:, w - 3:w].reshape(-1, 3),
    ])
    return np.median(band, axis=0)


def flood_from_border(similar):
    """Connected-to-border component of `similar`."""
    h, w = similar.shape
    filled = np.zeros((h, w), dtype=bool)
    border = np.zeros((h, w), dtype=bool)
    border[0, :] = border[h - 1, :] = True
    border[:, 0] = border[:, w - 1] = True
    filled |= border & similar
    while True:
        grow = filled.copy()
        grow[1:, :] |= filled[:-1, :]
        grow[:-1, :] |= filled[1:, :]
        grow[:, 1:] |= filled[:, :-1]
        grow[:, :-1] |= filled[:, 1:]
        grow &= similar
        if grow.sum() == filled.sum():
            return grow
        filled = grow


def estimate_backdrop(arr_f, known, iters=260):
    """Diffuse known background colours into the unknown region."""
    est = arr_f.copy()
    m = known.copy()
    for _ in range(iters):
        p = np.pad(est, ((1, 1), (1, 1), (0, 0)), mode='edge')
        avg = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) * 0.25
        est = np.where(m[..., None], est, avg)
    return est


def key(path):
    img = Image.open(path).convert('RGB')
    arr = np.asarray(img).astype(np.float32)
    h, w, _ = arr.shape
    rgb_src = None

    if MODE == 'white':
        # flat white backdrop: key bright, low-saturation pixels, then unmix the
        # white fringe out of the semi-transparent silhouette edge.
        lum = arr @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
        mx = arr.max(axis=2)
        mn = arr.min(axis=2)
        sat = (mx - mn) / np.maximum(mx, 1e-3)
        background = flood_from_border((lum > 224) & (sat < 0.16))
        alpha0 = np.where(background, 0.0, 1.0).astype(np.float32)
        m_img = Image.fromarray((alpha0 * 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(FEATHER))
        a = np.asarray(m_img).astype(np.float32) / 255.0
        unmix = (arr - (1.0 - a[..., None]) * 255.0) / np.maximum(a[..., None], 1e-3)
        arr_keyed = np.clip(unmix, 0, 255)
        info = 'white'
        rgb_src = arr_keyed
    elif MODE == 'rows':
        # backdrop is a smooth vertical gradient: model it per row from the edges
        edge = 10
        bg = np.zeros((h, 3), dtype=np.float32)
        have = np.zeros(h, dtype=bool)
        for y in range(h):
            samples = np.concatenate([arr[y, :edge], arr[y, w - edge:]])
            bg[y] = np.median(samples, axis=0)
            have[y] = True
        # fill any row whose model was contaminated
        while not have.all():
            for y in range(h):
                if have[y]:
                    continue
                up = next((k for k in range(y - 1, -1, -1) if have[k]), None)
                dn = next((k for k in range(y + 1, h) if have[k]), None)
                if up is None and dn is None:
                    continue
                if up is None:
                    bg[y] = bg[dn]
                elif dn is None:
                    bg[y] = bg[up]
                else:
                    t = (y - up) / (dn - up)
                    bg[y] = bg[up] * (1 - t) + bg[dn] * t
                have[y] = True
        d2 = np.sqrt(((arr - bg[:, None, :]) ** 2).sum(axis=2))
        background = flood_from_border(d2 < TOL)
        info = 'rows tol=%g' % TOL
    elif MODE == 'inpaint':
        bg = border_colour(arr.astype(np.int16))
        dist = np.sqrt(((arr - bg) ** 2).sum(axis=2))
        known = flood_from_border(dist < 60)
        est = estimate_backdrop(arr, known)
        d2 = np.sqrt(((arr - est) ** 2).sum(axis=2))
        background = flood_from_border(d2 < 18)
        info = 'inpaint'
    else:
        bg = border_colour(arr.astype(np.int16))
        dist = np.sqrt(((arr - bg) ** 2).sum(axis=2))
        background = flood_from_border(dist < TOL)
        info = 'flood tol=%g' % TOL

    alpha = np.where(background, 0, 255).astype(np.uint8)
    mask = Image.fromarray(alpha, 'L').filter(ImageFilter.GaussianBlur(FEATHER))
    rgb = Image.fromarray((rgb_src if rgb_src is not None else arr).astype(np.uint8), 'RGB')

    box = mask.point(lambda v: 255 if v > 24 else 0).getbbox()
    if box is None:
        raise SystemExit('empty cutout: ' + path)
    x0, y0, x1, y1 = box
    x0 = max(0, x0 - PAD); y0 = max(0, y0 - PAD)
    x1 = min(w, x1 + PAD); y1 = min(h, y1 + PAD)

    out = rgb.crop((x0, y0, x1, y1)).convert('RGBA')
    out.putalpha(mask.crop((x0, y0, x1, y1)))
    return out, info, bg, (x0, y0, x1, y1), (np.asarray(mask) > 24).mean()


if __name__ == '__main__':
    for src in sys.argv[1:]:
        dst = src.rsplit('.', 1)[0] + '-cut.png'
        out, info, bg, box, cov = key(src)
        out.save(dst)
        bgs = tuple(int(v) for v in np.asarray(bg).reshape(-1)[:3])
        print('%-46s %-14s bg=%s box=%s size=%sx%s coverage=%.2f' % (
            dst, info, bgs, box, out.width, out.height, cov))
