#!/usr/bin/env python3
"""Hearthvale 03: generated cinematic key art with layered, deterministic motion.

Run from the repository root. Source art is tracked beside this script.
Only Pillow, NumPy and Python are used. No video model or old map crop is used.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import platform
import statistics
import sys

import numpy as np
import PIL
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageStat, features

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
ART = HERE / "art/cinematic/opening-03"
REVIEW = ROOT / "out/story-scenes/cinematic/opening-03-gif-v5"
DEST = ROOT / "apps/web/public/story/hearthvale/v5"
EVIDENCE = HERE / "evidence/opening-03.json"
W, H = 1920, 1080
DELAYS = [30, 30, 40] * 100
TAU = 2 * math.pi
F = W / 1672
RESAMPLE = Image.Resampling.BICUBIC


def scaled_box(box):
    return tuple(round(x * F) for x in box)


def smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def alpha_paste(base, image, xy):
    base.paste(image, tuple(round(v) for v in xy), image)


def polygon_mask(points, blur=1):
    im = Image.new("L", (W, H))
    ImageDraw.Draw(im).polygon([(x * F, y * F) for x, y in points], fill=255)
    return im.filter(ImageFilter.GaussianBlur(blur))


def prepare():
    """Read only generated art. Derive transparent texture parts reproducibly."""
    global BASE, FORE, CLOUD, CARTS, BIRDS, WHEEL, WHEEL_MASK, WATER_MASK
    global STONE, STONE_MASK, WHEEL_POS, FORE_PARTS
    REVIEW.mkdir(parents=True, exist_ok=True)
    DEST.mkdir(parents=True, exist_ok=True)
    BASE = Image.open(ART / "main-source.png").convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
    FORE = Image.open(ART / "foreground-source.png").convert("RGBA")
    cloud_source = Image.open(ART / "cloud-source.png").convert("RGBA")
    # One continuous art surface avoids a join while the bank crosses the lens.
    CLOUD = cloud_source.resize((2300, 2400), Image.Resampling.LANCZOS)
    CLOUD.putalpha(CLOUD.getchannel("A").point(lambda a: min(255, round(a * 255 / 240))))
    atlas = Image.open(ART / "cart-matte-source.png").convert("RGBA")
    CARTS = []
    for i in range(4):
        cell = atlas.crop(((i % 2) * 768, (i // 2) * 512, (i % 2 + 1) * 768, (i // 2 + 1) * 512))
        # The four source poses share one frame. Remove only the alpha-zero margins.
        cell = cell.crop((18, 70, 738, 454))
        CARTS.append(cell)
    birds = Image.open(ART / "bird-poses-source.png").convert("RGBA")
    BIRDS = []
    for i in range(3):
        cell = birds.crop((round(i * birds.width / 3), 0, round((i + 1) * birds.width / 3), birds.height))
        BIRDS.append(cell)
    # Separate real generated near art, with independently phased wind and parallax.
    FORE_PARTS = [
        (FORE.crop((0, 220, 490, 941)).resize((435, 605), RESAMPLE), (-110, 690), 0.0),
        (FORE.crop((1030, 420, 1672, 941)).resize((590, 460), RESAMPLE), (1490, 770), 1.9),
        (FORE.crop((1300, 0, 1672, 420)).resize((290, 328), RESAMPLE), (1695, -70), 3.2),
    ]
    # Separate generated opaque wood face covers the original spokes. It contains
    # no stone or scene backdrop. Its real silhouette includes working paddles.
    WHEEL_POS = scaled_box((331, 412, 606, 693))
    WHEEL = Image.open(ART / "wheel-source.png").convert("RGBA").resize((320, 320), Image.Resampling.LANCZOS)
    WHEEL_MASK = WHEEL.getchannel("A")
    STONE = BASE.copy()
    STONE_MASK = polygon_mask([(436, 578), (487, 578), (512, 669), (500, 684), (413, 683), (415, 645)], .65)
    # A closed river corridor, then blue/wet color selection removes bank leakage.
    river = polygon_mask([
        (844, 393), (868, 426), (935, 458), (968, 509), (954, 558),
        (930, 611), (900, 649), (837, 680), (706, 716), (536, 742),
        (408, 775), (293, 824), (176, 865), (0, 925), (0, 773),
        (122, 729), (235, 695), (332, 674), (470, 677), (600, 652),
        (723, 628), (803, 599), (841, 572), (852, 526), (856, 507),
        (817, 481), (808, 450), (825, 425)
    ], 1.2)
    a = np.asarray(BASE).astype(np.int16)
    blue = ((a[:, :, 2] > a[:, :, 0] * 1.04) & (a[:, :, 1] > a[:, :, 0] * .98))
    # White foam belongs to the same water corridor.
    foam = (np.min(a, axis=2) > 167) & (a[:, :, 2] > a[:, :, 0] * .95)
    wet = Image.fromarray(np.uint8(blue | foam) * 255).filter(ImageFilter.MaxFilter(5))
    WATER_MASK = ImageChops.multiply(river, wet).filter(ImageFilter.GaussianBlur(.7))
    # Keep derived inputs in memory. Source art and the v4 delivery stay intact.


def camera_values(t):
    # Forward approach while visible; reset only inside the fully opaque cloud.
    if t < 8:
        p = smooth(t / 8)
    elif t < 9.75:
        p = 1.0
    else:
        p = 1 - smooth((t - 9.75) / .25)
    return p, 1.035 + .105 * p, -28 * p + 15 * math.sin(math.pi * p), -43 * p


def depth(y):
    return .18 + .82 * smooth((y / H - .10) / .82)


def camera_point(x, y, t):
    p, scale, px, py = camera_values(t)
    d = depth(y)
    s = 1 + (scale - 1) * d
    return (x - W / 2) * s + W / 2 + px * d, (y - H * .37) * s + H * .37 + py * d


def camera_image(scene, t):
    """Smooth depth mesh: far sky, hills and near mill have different travel."""
    p, scale, px, py = camera_values(t)
    mesh = []
    def inv(x, y):
        sy = y
        for _ in range(4):
            d = depth(sy)
            s = 1 + (scale - 1) * d
            sy = (y - H * .37 - py * d) / s + H * .37
        sx = (x - W / 2 - px * d) / s + W / 2
        return sx, sy
    for y in range(0, H, 60):
        for x in range(0, W, 120):
            r, b = min(x + 120, W), min(y + 60, H)
            mesh.append(((x, y, r, b), (*inv(x, y), *inv(x, b), *inv(r, b), *inv(r, y))))
    return scene.transform((W, H), Image.Transform.MESH, mesh, RESAMPLE)


def wheel_layer(t):
    wheel = WHEEL.rotate(-36 * t, RESAMPLE)
    return wheel.resize((WHEEL_POS[2] - WHEEL_POS[0], WHEEL_POS[3] - WHEEL_POS[1]), RESAMPLE)


def cart_state(t):
    # Forward only, along the near road. The cloud hides its offscreen reset.
    p = min(1, t / 9.55)
    x = (991 + 405 * p) * F
    y = (748 - 136 * p - 12 * math.sin(math.pi * p)) * F
    return x, y, 245 - 42 * p


def cart_sprite(t, width=245):
    # Four distinct generated gait poses, five changes per second: a measured walk.
    pose = CARTS[int(t * 5) % 4].copy()
    # Rotate the actual textured near wheel, keeping the axle at the same point.
    # Frame-local near wheel is approximately x=46..172,y=207..357.
    wb = (45, 207, 173, 358)
    tex = CARTS[0].crop(wb).resize((150, 150), RESAMPLE)
    mask = Image.new("L", (150, 150))
    ImageDraw.Draw(mask).ellipse((4, 4, 145, 145), fill=255)
    turned = tex.rotate(-t * 205, RESAMPLE)
    turned.putalpha(mask.filter(ImageFilter.GaussianBlur(.6)))
    turned = turned.resize((128, 151), RESAMPLE)
    alpha_paste(pose, turned, (45, 207))
    return pose.resize((round(width), round(width * pose.height / pose.width)), Image.Resampling.LANCZOS)


def atmosphere(scene, t):
    # Slow broad cloud shadow: fixed soft shape with continuous displacement.
    shade = Image.new("RGBA", (W, H))
    dr = ImageDraw.Draw(shade)
    sx = -260 + 67 * t
    dr.ellipse((sx, 180, sx + 670, 375), fill=(34, 57, 75, 20))
    dr.ellipse((1000 + 35 * t, 105, 1470 + 35 * t, 270), fill=(31, 56, 81, 12))
    shade = shade.filter(ImageFilter.GaussianBlur(72))
    scene.paste(Image.alpha_composite(scene.convert("RGBA"), shade).convert("RGB"))
    # Generated cloud texture becomes coherent, rising translucent chimney smoke.
    mist = CLOUD.crop((250, 400, 1000, 850)).resize((150, 95), RESAMPLE)
    for i in range(7):
        q = (t / 4 + i / 7) % 1
        size = .36 + .62 * q
        puff = mist.resize((round(150 * size), round(95 * size)), RESAMPLE)
        puff.putalpha(puff.getchannel("A").point(lambda a: round(a * .075 * math.sin(math.pi * q))))
        alpha_paste(scene, puff, ((290 + 16 * q + 11 * math.sin(q * 3)) * F - puff.width / 2, (231 - 90 * q) * F - puff.height / 2))
    # A shallow translucent river mist band drifts independently of the camera.
    river_mist = CLOUD.crop((300, 550, 1300, 900)).resize((530, 80), RESAMPLE)
    river_mist.putalpha(river_mist.getchannel("A").point(lambda a: round(a * .045)))
    alpha_paste(scene, river_mist, (765 + 10 * math.sin(TAU * t / 10), 380))


def water(scene, t):
    # Advect the photographed water texture with continuous traveling wave phase.
    mesh = []
    for y in range(0, H, 24):
        b = min(H, y + 24)
        dx = 3.7 * math.sin(y * .07 - t * TAU * 1.4)
        dy = 2.1 * math.sin(y * .035 - t * TAU)
        mesh.append(((0, y, W, b), (-dx, y-dy, -dx, b-dy, W-dx, b-dy, W-dx, y-dy)))
    flow = BASE.transform((W, H), Image.Transform.MESH, mesh, RESAMPLE)
    scene.paste(flow, (0, 0), WATER_MASK)
    foam = Image.new("RGBA", (W, H))
    dr = ImageDraw.Draw(foam)
    paths = [
        ((907, 500), (888, 584), 18),
        ((851, 615), (701, 673), 23),
        ((645, 691), (408, 736), 27),
        ((282, 762), (49, 851), 31),
    ]
    for j, (a, b, length) in enumerate(paths):
        for i in range(9):
            q = (t * .25 + i / 9 + j * .17) % 1
            x = (a[0] * (1-q) + b[0] * q) * F
            y = (a[1] * (1-q) + b[1] * q) * F
            opacity = round(90 * math.sin(math.pi * q))
            dr.line((x - length/2, y, x + length/2, y-2), fill=(237, 250, 251, opacity), width=1)
    foam.putalpha(ImageChops.multiply(foam.getchannel("A"), WATER_MASK))
    scene.paste(foam, (0, 0), foam)


def birds(scene, t):
    # One-way traversal. All five are under the cloud when positions reset.
    for i in range(5):
        p = min(1, t / 9.6)
        x = (610 + 690 * p - i * 30) * F
        y = (287 - 25 * math.sin(math.pi * p) + i * 8) * F
        width = 27 - i * 3
        pose = [0, 1, 2, 1][int(t * (8 + i * .2) + i * .7) % 4]
        bird = BIRDS[pose]
        bird = bird.resize((width, round(width * bird.height / bird.width)), Image.Resampling.LANCZOS)
        alpha_paste(scene, bird, (x, y - bird.height / 2))


def foreground(frame, t):
    p = camera_values(t)[0]
    for i, (part, xy, phase) in enumerate(FORE_PARTS):
        # Root remains fixed while leaf/wheat tips bend. Separate patch phase.
        amp = 8 if i < 2 else 5
        mesh = []
        for y in range(0, part.height, 24):
            b = min(part.height, y + 24)
            root = part.height if i < 2 else 0
            def wind(yy):
                leverage = abs(root - yy) / part.height
                return amp * leverage ** 1.5 * math.sin(TAU * t / 2.5 + phase + yy * .003)
            mesh.append(((0, y, part.width, b), (-wind(y), y, -wind(b), b, part.width-wind(b), b, part.width-wind(y), y)))
        bent = part.transform(part.size, Image.Transform.MESH, mesh, RESAMPLE)
        alpha_paste(frame, bent, (xy[0] - 65 * p + 12 * math.sin(math.pi * p), xy[1] + 24 * p))


def cloud_values(t):
    distance = min(t, 10-t)
    y = H + 200 - 2600 * math.exp(-.5 * (distance / .9) ** 2)
    x = -190 + 38 * math.sin(TAU * t / 10)
    return x, y


def render(t, *, camera=True, subjects=True, veil=True):
    t %= 10
    scene = BASE.copy()
    if subjects:
        water(scene, t)
        alpha_paste(scene, wheel_layer(t), WHEEL_POS[:2])
        scene.paste(STONE, (0, 0), STONE_MASK)
        atmosphere(scene, t)
        x, y, width = cart_state(t)
        cart = cart_sprite(t, width)
        shadow = Image.new("RGBA", (350, 60))
        ImageDraw.Draw(shadow).ellipse((10, 20, width + 35, 43), fill=(40, 35, 22, 75))
        shadow = shadow.filter(ImageFilter.GaussianBlur(7))
        alpha_paste(scene, shadow, (x-12, y-32))
        alpha_paste(scene, cart, (x, y-cart.height))
        birds(scene, t)
    frame = camera_image(scene, t) if camera else scene
    foreground(frame, t)
    if veil:
        alpha_paste(frame, CLOUD, cloud_values(t))
    return frame


def difference(a, b):
    delta = ImageChops.difference(a.convert("RGB"), b.convert("RGB"))
    largest = ImageChops.lighter(ImageChops.lighter(*delta.split()[:2]), delta.split()[2])
    hist = largest.histogram()
    return {"mean_absolute_rgb": round(sum(ImageStat.Stat(delta).mean)/3, 6),
            "changed_pixels": a.width*a.height-hist[0],
            "maximum_channel_delta": max(i for i, n in enumerate(hist) if n)}


def preview():
    for i in [0, 75, 150, 225, 299]:
        t = sum(DELAYS[:i]) / 1000
        render(t).save(REVIEW / f"preview-{i:03d}.png")
    sheet = Image.new("RGB", (1440, 810))
    for j, i in enumerate([0, 75, 150, 225, 299]):
        sheet.paste(Image.open(REVIEW / f"preview-{i:03d}.png").resize((480, 270)), ((j % 3)*480, (j//3)*270))
    render(5.1).resize((480, 270)).save(REVIEW / "poster-preview.png")
    sheet.paste(Image.open(REVIEW / "poster-preview.png"), (960, 270))
    sheet.save(REVIEW / "preview-contact.png")
    # Camera-free subject strip proves pose, wheel and current changes separately.
    strip = Image.new("RGB", (1440, 540))
    for i, t in enumerate([3.0, 3.2, 3.4, 3.6, 3.8, 4.0]):
        im = render(t, camera=False, veil=False).crop(scaled_box((900, 555, 1390, 802)))
        strip.paste(im.resize((480, 270)), ((i % 3)*480, (i//3)*270))
    strip.save(REVIEW / "cart-motion-strip.png")
    wheelstrip = Image.new("RGB", (1440, 360))
    for i, t in enumerate([1, 3, 5, 7]):
        im = render(t, camera=False, veil=False).crop(scaled_box((312, 402, 606, 696)))
        wheelstrip.paste(im.resize((360, 360)), (i*360, 0))
    wheelstrip.save(REVIEW / "wheel-motion-strip.png")
    print("Preview and subject strips written.", flush=True)


def encode():
    from gif_delivery import encode_gif

    metrics = encode_gif(render, DEST / "opening-03.gif", delays=DELAYS, size=(W, H))
    (REVIEW / "gif-encoding.json").write_text(json.dumps(metrics, indent=2) + "\n")
    # Build the static poster from its own RGB render, without GIF quantization.
    poster = DEST / ".opening-03.poster.staged.webp"
    render(5.1).save(poster, "WEBP", quality=96, method=6)
    poster.replace(DEST / "opening-03.poster.webp")


def sha(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def verify():
    animation = DEST / "opening-03.gif"
    poster = DEST / "opening-03.poster.webp"
    im = Image.open(animation)
    assert im.format == "GIF"
    loop = im.info.get("loop")
    assert im.size == (W, H)
    assert im.n_frames == 300, im.n_frames
    first = previous = last = None
    durations, hashes, diffs = [], [], []
    selected = {}
    sequence = {}
    quality_samples = {}
    palette_samples = {}
    for i in range(im.n_frames):
        im.seek(i)
        current = im.convert("RGB")
        assert current.size == (W, H), (i, current.size)
        durations.append(im.info["duration"])
        hashes.append(hashlib.sha256(current.tobytes()).hexdigest())
        if first is None:
            first = current.copy()
        else:
            diffs.append(difference(previous, current))
        if i in [0, 75, 150, 225, 299]:
            current.save(REVIEW / f"frame-{i:03d}.png")
            selected[i] = current.resize((640, 360))
            reference = render(sum(DELAYS[:i])/1000)
            quality_samples[i] = difference(reference, current)
            error = np.asarray(reference, dtype=np.float32) - np.asarray(current, dtype=np.float32)
            mse = float(np.mean(error * error))
            quality_samples[i]["rmse_rgb"] = round(math.sqrt(mse), 6)
            quality_samples[i]["psnr_db"] = round(10 * math.log10(255**2 / mse), 6) if mse else None
            palette_samples[i] = len(current.getcolors(W * H))
        if i in [90, 96, 102, 108, 114, 120]:
            sequence[i] = current.crop(scaled_box((980, 540, 1460, 810))).resize((480, 270))
        previous = last = current
    assert durations == DELAYS
    assert sum(durations) == 10000
    assert loop == 0
    assert len(set(hashes)) == 300
    assert Image.open(poster).n_frames == 1
    assert Image.open(poster).size == (W, H)
    boundary = difference(last, first)
    endpoint = difference(render(0), render(10))
    assert endpoint["changed_pixels"] == 0
    contact = Image.new("RGB", (1920, 720))
    for j, (index, frame) in enumerate(selected.items()):
        contact.paste(frame, ((j % 3)*640, (j//3)*360))
    contact.paste(Image.open(poster).resize((640, 360)), (1280, 360))
    contact.save(REVIEW / "decoded-contact.png")
    seam = Image.new("RGB", (1280, 360))
    seam.paste(last.resize((640, 360)), (0, 0))
    seam.paste(first.resize((640, 360)), (640, 0))
    seam.save(REVIEW / "last-first.png")
    # Full-size decoded and original samples let review detect palette bands.
    quality = Image.new("RGB", (W * 2, H))
    quality.paste(render(5.0), (0, 0))
    quality.paste(Image.open(REVIEW / "frame-150.png"), (W, 0))
    quality.save(REVIEW / "rgb-gif-quality.png")
    motion = Image.new("RGB", (1440, 540))
    for j, frame in enumerate(sequence.values()):
        motion.paste(frame, ((j % 3)*480, (j//3)*270))
    motion.save(REVIEW / "decoded-cart-sequence.png")
    subject_a = render(3.01, camera=False, veil=False)
    subject_b = render(3.21, camera=False, veil=False)
    cart_box = scaled_box((1030, 580, 1320, 740))
    wheel_box = scaled_box((341, 427, 574, 680))
    source_paths = sorted(ART.glob("*"))
    prompt_paths = [HERE / "prompts/cinematic/opening-03.txt", *sorted((HERE / "prompts/cinematic").glob("opening-03-art*.txt"))]
    encoding_metrics_path = REVIEW / "gif-encoding.json"
    encoding_metrics = json.loads(encoding_metrics_path.read_text()) if encoding_metrics_path.exists() else None
    if encoding_metrics:
        assert encoding_metrics["independent_decode"]["sha256"] == sha(animation)
    visual_review_path = REVIEW / "visual-review.json"
    visual_review = json.loads(visual_review_path.read_text()) if visual_review_path.exists() else None
    if visual_review and visual_review.get("animation_sha256") != sha(animation):
        visual_review = None
    evidence = {
        "step": "opening-03", "method": "Built-in imagegen key art plus layered Python/Pillow motion. No temporal video model.",
        "format": "GIF",
        "delivery_request": "GIF v5 replaces the former WebP delivery instruction. Exact original prompts below stay unchanged for source provenance.",
        "dimensions": [W, H], "poster_dimensions": list(Image.open(poster).size),
        "decoded_frames": im.n_frames, "unique_decoded_frames": len(set(hashes)),
        "delay_pattern": [30, 30, 40], "pattern_verified_for_all_frames": durations == DELAYS,
        "delays_ms": durations, "total_ms": sum(durations), "average_fps": 30,
        "loop": loop, "loop_meaning": "infinite", "presentation_sampling": "Cumulative time before each frame; not frame index / 30.",
        "animation_path": str(animation.relative_to(ROOT)), "poster_path": str(poster.relative_to(ROOT)),
        "animation_bytes": animation.stat().st_size, "poster_bytes": poster.stat().st_size,
        "animation_sha256": sha(animation), "poster_sha256": sha(poster),
        "poster_encoding": {"format": "static WebP", "quality": 96, "method": 6,
                            "source": "Independent original RGB render at 5.1 seconds; no GIF-derived poster."},
        "source_art": [{"path": str(p.relative_to(ROOT)), "bytes": p.stat().st_size, "sha256": sha(p),
                        "dimensions": list(Image.open(p).size)} for p in source_paths if p.is_file()],
        "exact_prompts": [{"path": str(p.relative_to(ROOT)), "sha256": sha(p), "text": p.read_text()} for p in prompt_paths],
        "reference_only": ["apps/web/public/battle/hearthvale-region.webp", "apps/web/public/dungeons/stop-3.webp", "apps/web/public/creature/orc/tusk-brute.webp"],
        "renderer": {"path": str(Path(__file__).relative_to(ROOT)), "sha256": sha(Path(__file__)),
                     "python": sys.version, "pillow": PIL.__version__, "numpy": np.__version__,
                     "static_poster_webp_codec": features.version("webp"), "platform": platform.platform(), "new_dependencies": []},
        "camera": {"design": "Measured 0-8 second descending approach and lateral arc. Depth mesh gives sky 0.18 travel, hills intermediate travel, near mill full travel. Hold 8-9.75; reset behind opaque generated cloud at 9.75-10.",
                   "scale_range": [1.035, 1.14], "pan_end_px": [-28, -43],
                   "mill_hub_screen_at_1_and_7": [camera_point(471*F, 554*F, t) for t in [1, 7]]},
        "depth_layers": ["generated distant sky/hills via low-travel mesh", "generated village/mill/river via near mesh",
                         "moving cart and attached shadow", "river/chimney mist", "three independent generated wheat/oak foreground parts",
                         "generated close cloud bank with independent travel"],
        "action": {"cart": "Four generated horse walk poses at five changes/s. Cart advances only forward along the drawn road; actual textured wheel turns 205 degrees/s. Contact shadow travels with cart.",
                   "cart_start_end_unprojected_xy_width": [cart_state(t) for t in [1.5, 7.5]],
                   "waterwheel": "Separately generated solid-planked oak wheel turns one revolution/10 s. Real alpha silhouette includes paddles. Stationary stone bearing is restored above it.",
                   "river": "Water-only mask, traveling texture waves, foam streaks advect downstream. No land glitter.",
                   "wind": "Independent wheat and leaf patch deformation anchored at roots.",
                   "birds": "Five generated feathered birds, staggered wing pose changes and different sizes, forward crossing.",
                   "atmosphere": "Rising textured chimney puffs, river mist, broad softly drifting cloud shadows and close cloud veil."},
        "subject_checks_without_camera": {
            "cart_region_3_01_to_3_21": difference(subject_a.crop(cart_box), subject_b.crop(cart_box)),
            "waterwheel_region_3_01_to_3_21": difference(subject_a.crop(wheel_box), subject_b.crop(wheel_box)),
            "horse_pose_local_0_to_1": difference(CARTS[0], CARTS[1]),
            "note": "Camera and cloud veil disabled for the region checks. Horse pose check is in actor-local coordinates, independent of travel."
        },
        "loop_seam": {"last_to_first_decoded": boundary, "continuous_t0_t10": endpoint,
                      "neighbour_median_mean_absolute_rgb": statistics.median(d["mean_absolute_rgb"] for d in diffs),
                      "neighbour_max_mean_absolute_rgb": max(d["mean_absolute_rgb"] for d in diffs),
                      "seam_inside_neighbour_range": boundary["mean_absolute_rgb"] <= max(d["mean_absolute_rgb"] for d in diffs),
                      "design": "Opaque close cloud hides camera/cart/bird reset; the cloud itself follows a closed smooth path."},
        "encoding": {"format": "GIF", "color": "Original RGB renders quantized to the shared encoder's stable trained palette.",
                     "source": "Original render(t) RGB; no animated WebP transcode.",
                     "helper": "scripts/campaign-opening-gifs/hearthvale/gif_delivery.py",
                     "lossy_palette_quantization": True, "compression": "GIF LZW; exact encoding metrics below.",
                     "streaming": "Shared bounded-memory encoder; no retained set of RGB frames.",
                     "metrics": encoding_metrics},
        "compression": {"raw_rgb_bytes": W * H * 3 * len(DELAYS),
                        "raw_palette_index_bytes": W * H * len(DELAYS),
                        "gif_bytes": animation.stat().st_size,
                        "gif_to_raw_rgb_ratio": round(animation.stat().st_size / (W * H * 3 * len(DELAYS)), 6),
                        "raw_rgb_reduction_percent": round(100 * (1 - animation.stat().st_size / (W * H * 3 * len(DELAYS))), 4),
                        "gif_to_raw_palette_index_ratio": round(animation.stat().st_size / (W * H * len(DELAYS)), 6),
                        "raw_palette_index_reduction_percent": round(100 * (1 - animation.stat().st_size / (W * H * len(DELAYS))), 4),
                        "note": "RGB reduction includes lossy palette quantization. Palette-index comparison measures LZW and frame rectangle savings against full-frame 8-bit indices, excluding container headers. No comparison to lossy v4 WebP."},
        "palette_quality": {"decoded_rgb_color_counts": palette_samples,
                            "sample_frames": [0, 75, 150, 225, 299],
                            "reference": "Original RGB render at each cumulative presentation time.",
                            "limitation": "GIF permits at most 256 palette colors per frame. Smooth cloud and mist gradients and fine wheat may show bands or dither texture."},
        "compression_quality_sample_rgb_differences": quality_samples,
        "review": {"decoded_frames": [0, 75, 150, 225, 299],
                   "directory": str(REVIEW.relative_to(ROOT)),
                   "sheets": ["decoded-contact.png", "last-first.png", "cart-motion-strip.png", "wheel-motion-strip.png", "decoded-cart-sequence.png", "rgb-gif-quality.png"],
                   "visual_inspection": visual_review,
                   "poster_time_seconds": 5.1},
        "limits": [
            "Source main art is 1672x941; final output is a high-quality upscale to 1920x1080.",
            "This is 2.5D generated key art, not full 3D footage. The depth mesh has no newly revealed hidden building surfaces.",
            "Four horse poses provide readable walk motion but do not equal continuous skeletal animation.",
            "Wheel rotation uses a generated painted texture; its painted shading rotates with the material. The stone bearing stays fixed.",
            "Small painted field workers remain static; horse, wheels, water, birds and near plants provide the physical action.",
            "The loop uses a close cloud passage; it briefly hides the village at the boundary.",
            "GIF palette quantization reduces color to at most 256 colors per frame. Cloud and mist gradients can show bands; dither can add texture to wheat and water."
        ],
        "reproduce": "rtk proxy out/story-scenes/venv/bin/python scripts/campaign-opening-gifs/hearthvale/opening-03.py",
    }
    EVIDENCE.write_text(json.dumps(evidence, indent=2)+"\n")
    print(json.dumps({k:evidence[k] for k in ["dimensions", "decoded_frames", "unique_decoded_frames", "total_ms", "animation_bytes", "poster_bytes", "loop_seam", "subject_checks_without_camera", "encoding"]}, indent=2), flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", action="store_true")
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args()
    prepare()
    if args.preview:
        preview()
        return
    if not args.verify_only:
        preview()
        encode()
    verify()


if __name__ == "__main__":
    main()
