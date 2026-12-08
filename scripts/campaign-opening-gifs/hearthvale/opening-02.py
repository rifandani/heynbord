"""The Accord: imagegen key art, depth camera, and local physical motion.

Run from the repository root with out/story-scenes/venv/bin/python.
Encoding and verification use bounded memory, never 300 RGB frames.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import platform
import random
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps
from PIL import __version__ as PIL_VERSION

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
ART = HERE / 'art/cinematic/opening-02'
PROMPTS = HERE / 'prompts/cinematic'
OUT = ROOT / 'apps/web/public/story/hearthvale/v5'
REVIEW = ROOT / 'out/story-scenes/cinematic-gif/opening-02'
EVIDENCE = HERE / 'evidence/opening-02.json'
SIZE = W, H = 1920, 1080
DELAYS = [30, 30, 40] * 100
TAU = math.tau
RESAMPLE = Image.Resampling.BICUBIC


def sha(path):
    digest = hashlib.sha256()
    with Path(path).open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def save_lossless(image, name):
    image.save(ART / name, lossless=True, method=6)


def prepare():
    """Persist all derived build inputs while keeping source PNGs intact."""
    ART.mkdir(parents=True, exist_ok=True)
    base = ImageOps.fit(Image.open(ART / 'accord-environment.png').convert('RGB'), SIZE,
                        method=Image.Resampling.LANCZOS)
    save_lossless(base, 'environment-hd.webp')
    actors = Image.open(ART / 'lanekeepers.png').convert('RGBA')
    for i, (left, right) in enumerate(((0, 558), (560, 1140), (1170, 1774))):
        actor = actors.crop((left, 0, right, actors.height))
        actor = actor.crop(actor.getchannel('A').getbbox())
        actor = ImageOps.expand(actor, border=20, fill=(0, 0, 0, 0))
        save_lossless(actor, f'lanekeeper-{i + 1}.webp')
    # Twelve matching sectors allow a slow 30-degree turn with an exact seam.
    ring = Image.open(ART / 'suspended-ring.png').convert('RGBA')
    side = min(ring.size)
    ring = ImageOps.fit(ring, (side, side))
    a = np.asarray(ring)
    yy, xx = np.indices((side, side), dtype=np.float32)
    cx = cy = (side - 1) / 2
    radius = np.hypot(xx - cx, yy - cy)
    theta = (np.arctan2(yy - cy, xx - cx) + math.pi / 12) % (math.pi / 6) - math.pi / 12
    sx = np.clip(np.rint(cx + radius * np.cos(theta)).astype(int), 0, side - 1)
    sy = np.clip(np.rint(cy + radius * np.sin(theta)).astype(int), 0, side - 1)
    symmetric = ImageOps.expand(Image.fromarray(a[sy, sx]), 12, fill=(0, 0, 0, 0))
    save_lossless(symmetric, 'ring-cycle.webp')
    # Small fragments retain generated stone texture, not drawn replacement art.
    for i, box in enumerate(((270, 620, 345, 670), (1540, 590, 1600, 630), (430, 600, 474, 643))):
        fragment = base.crop(box).convert('RGBA')
        fw, fh = fragment.size
        mask = Image.new('L', fragment.size)
        ImageDraw.Draw(mask).polygon([(3, fh*.35), (fw*.3, 2), (fw*.83, 3),
                                      (fw-2, fh*.45), (fw*.68, fh-2), (fw*.15, fh*.8)], fill=255)
        fragment.putalpha(mask.filter(ImageFilter.GaussianBlur(.55)))
        save_lossless(fragment, f'stone-fragment-{i + 1}.webp')
    # Deterministic multi-scale ash density: an effect texture, not scene art.
    rng = np.random.default_rng(2042)
    density = np.zeros((256, 512), dtype=np.float32)
    for width, height, weight in ((16, 8, .46), (40, 20, .3), (100, 50, .17), (256, 128, .07)):
        noise = Image.fromarray(rng.integers(0, 256, (height, width), dtype=np.uint8))
        density += np.asarray(noise.resize((512, 256), RESAMPLE), dtype=np.float32) * weight
    ny, nx = np.mgrid[-1:1:256j, -1:1:512j]
    alpha = np.clip((density-63)*1.25*np.maximum(0, 1-nx*nx-ny*ny)**1.8, 0, 130).astype(np.uint8)
    cloud = Image.new('RGBA', (512, 256), (145, 144, 137, 0))
    cloud.putalpha(Image.fromarray(alpha))
    save_lossless(cloud, 'ash-density.webp')


def homography(src, dst):
    rows, rhs = [], []
    for (x, y), (u, v) in zip(src, dst):
        rows += [[x,y,1,0,0,0,-u*x,-u*y], [0,0,0,x,y,1,-v*x,-v*y]]
        rhs += [u, v]
    return np.append(np.linalg.solve(rows, rhs), 1).reshape(3, 3)


def project(t, x, y):
    """Project source ground coordinates through a closed virtual camera orbit."""
    p = TAU*(t % 10)/10
    focal = 1200
    depth = focal*600/max(12, y-290)
    wx = (x-1005)*depth/focal
    camera_x = 118*math.sin(p)
    camera_z = 100+205*math.cos(p)
    camera_height = 565-95*math.cos(p)
    yaw = math.atan2(-camera_x, 3100-camera_z)
    dx, dz = wx-camera_x, depth-camera_z
    rx = math.cos(yaw)*dx-math.sin(yaw)*dz
    rz = math.sin(yaw)*dx+math.cos(yaw)*dz
    return 1005+focal*rx/rz, 288+12*math.cos(p)+focal*camera_height/rz


class Renderer:
    def __init__(self):
        self.base = Image.open(ART/'environment-hd.webp').convert('RGB')
        self.ground = self.base.convert('RGBA')
        alpha = np.clip((np.arange(H, dtype=float)-314)/65, 0, 1)
        self.ground.putalpha(Image.fromarray(np.repeat((alpha*255).astype('uint8')[:,None],W,1)))
        # Reflected source edges form overscan beyond the camera aperture.
        self.pad = 240
        extended = Image.new('RGBA', (W+480, H+240))
        extended.paste(self.ground, (240,0))
        extended.paste(ImageOps.mirror(self.ground.crop((0,0,240,H))), (0,0))
        extended.paste(ImageOps.mirror(self.ground.crop((W-240,0,W,H))), (W+240,0))
        extended.paste(ImageOps.flip(extended.crop((0,H-240,W+480,H))), (0,H))
        self.ground = extended
        self.ring = Image.open(ART/'ring-cycle.webp').convert('RGBA').resize((1100,1100),RESAMPLE)
        self.actors = [Image.open(ART/f'lanekeeper-{i+1}.webp').convert('RGBA') for i in range(3)]
        self.stones = [Image.open(ART/f'stone-fragment-{i+1}.webp').convert('RGBA') for i in range(3)]
        self.cloud = Image.open(ART/'ash-density.webp').convert('RGBA')
        foreground = Image.open(ART/'near-rubble.png').convert('RGBA')
        self.foreground = foreground.crop(foreground.getchannel('A').getbbox())
        rng = random.Random(22041)
        self.motes = [(rng.uniform(350,1650),rng.uniform(390,700),rng.random(),
                       rng.uniform(20,130),rng.uniform(.7,2.2),rng.random()*TAU) for _ in range(110)]
        self.chips = [(rng.uniform(0,TAU),rng.uniform(410,625),rng.uniform(12,50),i%3) for i in range(14)]

    def matrix(self,t):
        src = [(0,345),(W,345),(W,H),(0,H)]
        return homography(src,[project(t,*xy) for xy in src])

    def ground_layer(self,t):
        inv = np.linalg.inv(self.matrix(t))
        inv[0] += self.pad*inv[2]
        inv /= inv[2,2]
        return self.ground.transform(SIZE,Image.Transform.PERSPECTIVE,inv.flatten()[:8],RESAMPLE)

    def actor(self,i,t,motion=True):
        source = self.actors[i]
        h = (335,170,310)[i]
        w = round(source.width*h/source.height)
        source = source.resize((w,h),Image.Resampling.LANCZOS)
        if not motion: return source
        p = TAU*t/10
        # Local cloth mesh: feet and hood are pinned, robes and sleeves move.
        def sample(x,y):
            u,v = x/w,y/h
            hem = math.exp(-((v-.73)/.23)**2)
            sleeve = math.exp(-((v-.29)/.14)**2)*abs(u-.5)*2
            pinned = math.sin(math.pi*min(1,max(0,v)))
            dx = (7.2*hem*math.sin(2*p+v*5+i)+4*sleeve*math.sin(p+i*.8))*pinned
            dy = 3.8*sleeve*math.sin(p+i)+2*hem*math.sin(2*p+u*4+i)
            return x+dx,y+dy
        mesh=[]
        xs,ys=np.linspace(0,w,11).astype(int),np.linspace(0,h,19).astype(int)
        for y0,y1 in zip(ys,ys[1:]):
            for x0,x1 in zip(xs,xs[1:]):
                quad=sum((sample(x,y) for x,y in ((x0,y0),(x0,y1),(x1,y1),(x1,y0))),())
                mesh.append(((int(x0),int(y0),int(x1),int(y1)),quad))
        return source.transform(source.size,Image.Transform.MESH,mesh,RESAMPLE)

    def add_actor(self,scene,i,t,motion):
        anchor=((485,785),(1005,421),(1530,772))[i]
        x,y=project(t,*anchor)
        hscale=abs(project(t,anchor[0],anchor[1]+4)[1]-project(t,anchor[0],anchor[1]-4)[1])/8
        scale=max(.8,min(1.24,math.sqrt(hscale)))
        actor=self.actor(i,t,motion)
        actor=actor.resize((round(actor.width*scale),round(actor.height*scale)),RESAMPLE)
        shadow=Image.new('RGBA',SIZE)
        ImageDraw.Draw(shadow).ellipse((x-actor.width*.32,y-9,x+actor.width*.32,y+11),fill=(12,13,15,155))
        scene.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(8)))
        scene.alpha_composite(actor,(round(x-actor.width*.5),round(y-actor.height)))

    def add_ring(self,scene,t,motion):
        p=TAU*t/10
        ring=self.ring.rotate(-3*t if motion else 0,resample=RESAMPLE)
        cx,cy=project(t,1005,515)
        left,_=project(t,425,515)
        right,_=project(t,1585,515)
        width=round(right-left)
        height=round(width*(.23+.025*(1-math.cos(p))))
        lift=64+(7*math.sin(p) if motion else 0)
        ring=ring.resize((width,height),Image.Resampling.LANCZOS)
        scene.alpha_composite(ring,(round(cx-width/2),round(cy-height/2-lift)))

    def atmosphere(self,scene,t,near=False):
        p=TAU*t/10
        for i in range(5 if near else 6):
            phase=(t/10+i*.177)%1
            opacity=math.sin(math.pi*phase)**2
            width=(1150 if near else 900)+i*65
            height=(230 if near else 100)+i*17
            cloud=self.cloud.resize((width,height),RESAMPLE)
            intensity=(.35 if near else .43)*opacity
            cloud.putalpha(cloud.getchannel('A').point(lambda a:round(a*intensity)))
            x=round(-width+phase*(W+width))
            y=round((705 if near else 330)+(i%3)*55+13*math.sin(p+i))
            scene.alpha_composite(cloud,(x,y))

    def effects(self,scene,t):
        p=TAU*t/10
        light=Image.new('RGBA',SIZE)
        draw=ImageDraw.Draw(light)
        phase=(t/10+.035)%1
        sy=1320-1700*phase
        strength=math.sin(math.pi*phase)**.5
        for lane in (-1,0,1):
            pts=[]
            # Match the generated grooves over their chipped, stepped stone edges.
            path={-1:[(306,1005),(400,815),(465,670),(580,506),(634,438),(672,432),(780,310),(890,188),(1080,0)],
                   0:[(306,1005),(400,999),(460,995),(610,991),(675,994),(1080,984)],
                   1:[(306,1005),(400,1170),(480,1310),(576,1442),(628,1510),(675,1535),(800,1650),(940,1770),(1080,1900)]}[lane]
            for tail in range(0,28,3):
                yy=sy+tail
                xx=float(np.interp(yy,[a for a,b in path],[b for a,b in path]))
                pts.append(project(t,xx,yy))
            for j in range(len(pts)-1):
                alpha=round(230*(1-j/len(pts))**1.5*strength)
                x,y=pts[j]
                rr=1.6*(1-j/len(pts))+.4
                draw.ellipse((x-rr,y-rr,x+rr,y+rr),fill=(255,203,99,alpha))
            x,y=pts[0]
            draw.ellipse((x-3,y-2,x+3,y+2),fill=(255,245,201,round(245*strength)))
        age=(t-3.3)%10
        if age<2.3:
            r=80+age*410
            alpha=round(150*math.sin(math.pi*age/2.3)**1.2)
            points=[project(t,1005+r*math.cos(TAU*j/180),515+r*.27*math.sin(TAU*j/180)) for j in range(181)]
            dust_mask=Image.new('L',SIZE)
            ImageDraw.Draw(dust_mask).line(points,fill=alpha,width=32)
            dust_mask=dust_mask.filter(ImageFilter.GaussianBlur(14))
            density=self.cloud.getchannel('A').resize(SIZE,RESAMPLE).point(lambda a:min(255,a*4))
            dust_mask=ImageChops.multiply(dust_mask,density)
            dust_wave=Image.new('RGBA',SIZE,(181,157,118,0))
            dust_wave.putalpha(dust_mask)
            scene.alpha_composite(dust_wave)
        for x0,y0,off,rise,radius,angle in self.motes:
            phase=(t/10+off)%1
            fade=math.sin(math.pi*phase)**2
            x,y=project(t,x0+32*math.sin(TAU*phase+angle),y0-phase*rise)
            y-=phase*38
            rr=radius*(.75+phase*.4)
            draw.ellipse((x-rr,y-rr,x+rr,y+rr),fill=(246,199,115,round(180*fade)))
        scene.alpha_composite(light.filter(ImageFilter.GaussianBlur(7)))
        scene.alpha_composite(light)
        for i,(angle,radius,lift,index) in enumerate(self.chips):
            a=angle+p
            x,y=project(t,1005+radius*math.cos(a),515+.23*radius*math.sin(a))
            elevation=lift*(.8+.2*math.sin(2*p+i))
            shadow=Image.new('RGBA',(70,26))
            ImageDraw.Draw(shadow).ellipse((8,6,62,19),fill=(17,16,16,90))
            scene.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(4)),(round(x-35),round(y-13)))
            stone=self.stones[index].resize((25+i%4*6,16+i%3*4),RESAMPLE)
            stone=stone.rotate(360*t/10+i*31,resample=RESAMPLE,expand=True)
            scene.alpha_composite(stone,(round(x-stone.width/2),round(y-elevation)))

    def render(self,t,camera=True,subjects=True):
        t%=10
        ct=t if camera else 5.0
        p=TAU*ct/10
        sky=self.base.resize((2016,1134),Image.Resampling.LANCZOS)
        dx,dy=round(9*math.sin(p)),round(5*math.cos(p))
        scene=sky.crop((48+dx,27+dy,1968+dx,1107+dy)).convert('RGBA')
        scene.alpha_composite(self.ground_layer(ct))
        if subjects:self.atmosphere(scene,t)
        self.add_actor(scene,1,ct if not subjects else t,subjects)
        self.add_ring(scene,ct if not subjects else t,subjects)
        if subjects:self.effects(scene,t)
        self.add_actor(scene,0,ct if not subjects else t,subjects)
        self.add_actor(scene,2,ct if not subjects else t,subjects)
        if subjects:self.atmosphere(scene,t,near=True)
        # A separately generated near slab passes the aperture as the camera rises.
        width=round(650+320*math.cos(p))
        near=self.foreground.resize((width,round(width*self.foreground.height/self.foreground.width)),RESAMPLE)
        near=near.filter(ImageFilter.GaussianBlur(.55))
        scene.alpha_composite(near,(round(-220+115*math.sin(p)),round(1250-100*math.cos(p)-near.height)))
        warmth=max(0,math.cos(TAU*(t-4.6)/10))**2 if subjects else 0
        if warmth:
            glow=Image.new('RGBA',(760,220))
            ImageDraw.Draw(glow).ellipse((30,20,730,210),fill=(223,153,50,round(12*warmth)))
            scene.alpha_composite(glow.filter(ImageFilter.GaussianBlur(45)),(620,390))
        # Crane from the damaged near groove to the wide seal, while the physical
        # ground camera trucks around a closed arc. This is not one composite zoom.
        close=(1+math.cos(p))/2
        aperture_width=1572-572*close
        aperture_height=aperture_width*9/16
        center_x=960+45*close+20*math.sin(p)
        center_y=540+210*close
        crop=(round(center_x-aperture_width/2),round(center_y-aperture_height/2),
              round(center_x+aperture_width/2),round(center_y+aperture_height/2))
        return scene.crop(crop).resize(SIZE,Image.Resampling.LANCZOS).convert('RGB')


def metric(a,b):
    delta=np.abs(np.asarray(a,dtype=np.int16)-np.asarray(b,dtype=np.int16))
    return {'mean_absolute_rgb':round(float(delta.mean()),6),
            'changed_pixels':int(np.count_nonzero(np.any(delta,axis=2)))}


def gif_structure(path):
    """Read GIF control blocks with bounded memory, independent of decoding."""
    delays, palettes, rectangles, disposals = [], [], [], []
    loop = None
    with Path(path).open('rb') as stream:
        def read(size):
            data = stream.read(size)
            assert len(data) == size, 'Truncated GIF'
            return data

        def subblocks(keep=False):
            chunks = []
            while True:
                size = read(1)[0]
                if not size:
                    return b''.join(chunks)
                data = read(size)
                if keep:
                    chunks.append(data)

        assert read(6) == b'GIF89a'
        screen = read(7)
        assert (int.from_bytes(screen[:2], 'little'), int.from_bytes(screen[2:4], 'little')) == SIZE
        global_palette = read(3 * 2 ** ((screen[4] & 7) + 1)) if screen[4] & 128 else b''
        pending_delay = None
        pending_disposal = None
        while True:
            block = read(1)
            if block == b';':
                assert not stream.read(1), 'Data after GIF trailer'
                break
            if block == b'!':
                label = read(1)
                if label == b'\xf9':
                    assert read(1) == b'\x04'
                    control = read(4)
                    assert read(1) == b'\x00'
                    pending_delay = int.from_bytes(control[1:3], 'little') * 10
                    pending_disposal = (control[0] >> 2) & 7
                elif label == b'\xff':
                    application = read(read(1)[0])
                    payload = subblocks(keep=True)
                    if application == b'NETSCAPE2.0':
                        assert payload[0] == 1
                        loop = int.from_bytes(payload[1:3], 'little')
                else:
                    subblocks()
            elif block == b',':
                descriptor = read(9)
                rectangle = [int.from_bytes(descriptor[i:i+2], 'little') for i in range(0,8,2)]
                assert rectangle[0]+rectangle[2] <= W and rectangle[1]+rectangle[3] <= H
                palette = read(3 * 2 ** ((descriptor[8] & 7) + 1)) if descriptor[8] & 128 else global_palette
                assert palette
                palettes.append(hashlib.sha256(palette).hexdigest())
                rectangles.append(rectangle)
                delays.append(pending_delay)
                disposals.append(pending_disposal)
                pending_delay = pending_disposal = None
                read(1)  # LZW minimum code size.
                subblocks()
            else:
                raise AssertionError(f'Unexpected GIF block {block!r}')
    return {'frame_delays_ms': delays, 'loop': loop, 'image_descriptors': len(rectangles),
            'unique_palette_hashes': sorted(set(palettes)),
            'global_palette_entries': len(global_palette)//3,
            'frame_rectangle_counts': dict(Counter(str(r) for r in rectangles)),
            'disposal_counts': dict(Counter(disposals))}


def build(renderer):
    from gif_delivery import encode_gif

    OUT.mkdir(parents=True,exist_ok=True)
    REVIEW.mkdir(parents=True,exist_ok=True)
    staged=OUT/'opening-02.staged.gif'
    # The shared encoder trains one palette and streams original RGB renders.
    encoding=encode_gif(renderer.render,staged,delays=DELAYS,size=SIZE)
    (REVIEW/'encoding.json').write_text(json.dumps(encoding,indent=2)+'\n')
    renderer.render(4.8).save(OUT/'opening-02.poster.staged.webp',quality=96,method=6)
    validate(staged,renderer,publish=True,encoding=encoding)


def validate(path,renderer,publish=False,encoding=None):
    REVIEW.mkdir(parents=True,exist_ok=True)
    hashes,delays,neighbors=[],[],[]
    selected={}
    first=previous=None
    colors={}
    source_quality={}
    with Image.open(path) as clip:
        count,loop=clip.n_frames,clip.info.get('loop')
        assert clip.format=='GIF' and clip.is_animated
        for i in range(count):
            clip.seek(i)
            frame=clip.convert('RGB')
            assert frame.size==SIZE
            delays.append(clip.info['duration'])
            hashes.append(hashlib.sha256(frame.tobytes()).hexdigest())
            if first is None:first=frame.copy()
            if previous is not None:neighbors.append(metric(previous,frame))
            previous=frame
            if i in (0,1,75,99,100,101,150,225,298,299):
                frame.save(REVIEW/f'decoded-{i:03d}.png')
                selected[i]=frame.resize((640,360),Image.Resampling.LANCZOS)
                if i in (0,150):
                    pixels=np.asarray(frame)
                    colors[str(i)]=len(np.unique(pixels.reshape(-1,3),axis=0))
                if i in (0,75,150,225,299):
                    original=renderer.render(sum(delays[:-1])/1000)
                    original.save(REVIEW/f'render-{i:03d}.png')
                    source=np.asarray(original,dtype=np.float32)
                    error=source-np.asarray(frame,dtype=np.float32)
                    mse=float(np.mean(error**2))
                    source_quality[str(i)]={'psnr_db':round(10*math.log10(255**2/mse),4),
                                            'mean_absolute_rgb':round(float(np.abs(error).mean()),4),
                                            'p95_absolute_channel_error':float(np.percentile(np.abs(error),95)),
                                            'p99_absolute_channel_error':float(np.percentile(np.abs(error),99))}
    assert count==300 and len(set(hashes))==300
    assert delays==DELAYS and sum(delays)==10000 and loop==0
    structure=gif_structure(path)
    assert structure['frame_delays_ms']==DELAYS and structure['loop']==0
    assert structure['image_descriptors']==300
    assert len(structure['unique_palette_hashes'])==1, 'Palette must stay stable'
    seam=metric(previous,first)
    means=[d['mean_absolute_rgb'] for d in neighbors]
    seam['ratio_to_median_neighbor']=round(seam['mean_absolute_rgb']/float(np.median(means)),6)
    assert seam['mean_absolute_rgb']<max(means)*1.5
    assert renderer.render(0).tobytes()==renderer.render(10).tobytes()
    contact=Image.new('RGB',(1920,720))
    for j,i in enumerate((0,75,99,150,225,299)):contact.paste(selected[i],((j%3)*640,(j//3)*360))
    contact.save(REVIEW/'decoded-contact.jpg',quality=96)
    seam_strip=Image.new('RGB',(1920,360))
    for j,i in enumerate((298,299,0)):seam_strip.paste(selected[i],(640*j,0))
    seam_strip.save(REVIEW/'seam-strip.jpg',quality=96)
    Image.blend(Image.open(REVIEW/'decoded-075.png').convert('RGB'),Image.open(REVIEW/'decoded-150.png').convert('RGB'),.5).save(REVIEW/'onion-075-150.jpg',quality=94)
    cloth={str(i+1):metric(renderer.actor(i,0),renderer.actor(i,2.5)) for i in range(3)}
    original_project=globals()['project']
    globals()['project']=lambda t,x,y:original_project(5,x,y)
    try:
        action_a,action_b=renderer.render(0,camera=False),renderer.render(2.5,camera=False)
        action_metric=metric(action_a,action_b)
        action_a.save(REVIEW/'action-fixed-camera-a.jpg',quality=94)
        action_b.save(REVIEW/'action-fixed-camera-b.jpg',quality=94)
    finally:globals()['project']=original_project
    camera_metric=metric(renderer.ground_layer(0).convert('RGB'),renderer.ground_layer(5).convert('RGB'))
    poster_path=OUT/('opening-02.poster.staged.webp' if publish else 'opening-02.poster.webp')
    with Image.open(poster_path) as poster:assert poster.size==SIZE and not getattr(poster,'is_animated',False)
    if publish:
        os.replace(path,OUT/'opening-02.gif')
        os.replace(poster_path,OUT/'opening-02.poster.webp')
    clip_path=OUT/'opening-02.gif'
    if encoding is None and (REVIEW/'encoding.json').exists():
        encoding=json.loads((REVIEW/'encoding.json').read_text())
    sources={str(p.relative_to(ROOT)):{'sha256':sha(p),'bytes':p.stat().st_size} for p in sorted(ART.iterdir()) if p.is_file()}
    prompts={str(p.relative_to(ROOT)):{'sha256':sha(p),'exact_prompt':p.read_text()} for p in sorted(PROMPTS.glob('opening-02*.txt'))}
    alpha={}
    for name in ('lanekeepers.png','suspended-ring.png','near-rubble.png'):
        with Image.open(ART/name) as im:
            channel=np.asarray(im.getchannel('A'))
            alpha[name]={'minimum':int(channel.min()),'maximum':int(channel.max()),
                         'transparent_pixels':int(np.count_nonzero(channel==0))}
    report={
        'scene':'opening-02 — The Accord',
        'method':'Built-in imagegen key art; layered Python/Pillow motion. No video model.',
        'format':'Palette GIF animation plus a separate static WebP poster.',
        'dimensions':list(SIZE),'decoded_frames':count,'unique_decoded_frames':len(set(hashes)),
        'delay_pattern_ms':[30,30,40],'delay_distribution_ms':dict(Counter(delays)),'total_ms':sum(delays),
        'loop':loop,'infinite_loop':loop==0,'sample_times':'Cumulative presentation delays, starting at zero seconds.',
        'animation_path':str(clip_path.relative_to(ROOT)),'poster_path':str((OUT/'opening-02.poster.webp').relative_to(ROOT)),
        'animation_bytes':clip_path.stat().st_size,'poster_bytes':(OUT/'opening-02.poster.webp').stat().st_size,
        'animation_sha256':sha(clip_path),'poster_sha256':sha(OUT/'opening-02.poster.webp'),
        'source_artwork':sources,'source_alpha_checks':alpha,'prompts':prompts,
        'renderer':{'path':str(Path(__file__).relative_to(ROOT)),'sha256':sha(__file__),'python':platform.python_version(),
                    'pillow':PIL_VERSION,'numpy':np.__version__,'dependencies_added':False,
                    'memory':'Shared streaming GIF encoder and incremental decode; no 300-frame RGB list. Review keeps small contact thumbnails.'},
        'camera':{'design':'Starts on a damaged foreground groove. A closed crane, truck, yaw and dolly arc reveals the whole seal by five seconds, then arcs back. Ground uses a virtual-plane homography. Far valley has low parallax, while generated near rubble passes the aperture.',
                  'x_radius_world_units':118,'z_center_world_units':100,'z_radius_world_units':205,
                  'height_center_world_units':565,'height_radius_world_units':95,
                  'aperture_width_pixels_range':[1000,1572],'aperture_center_y_range':[540,750],
                  'camera_only_ground_0_to_5_seconds':camera_metric},
        'depth_layers':['far valley and sky','projected ground and carved seal','far Lanekeeper','suspended textured bronze ring',
                        'orbiting stone fragments and lane leaders','two near Lanekeepers','mid-distance ash',
                        'separately generated near rubble and damaged shield','near ash'],
        'subject_motion':{'design':'Three distinct actors have cloth mesh deformation and planted feet. The bronze ring turns three degrees per second and lifts. Three lane leaders reach the seal at about 3.3 seconds; a textured ash-pressure wave follows. Fourteen textured stone chips orbit and lift with contact shadows. Multi-depth ash drifts and gold dust rises.',
                          'local_actor_rgba_0_to_2_5_seconds':cloth,'fixed_camera_all_effects_0_to_2_5_seconds':action_metric},
        'encoding':{'source':'Original renderer RGB; no animated WebP transcode.',
                    'format':'GIF89a','lossless':False,'full_color':False,'palette_quantization':True,
                    'palette_limit_colors':256,'stable_palette':True,
                    'sample_unique_colors_full_resolution':colors,
                    'sample_rgb_render_to_decoded_quality':source_quality,
                    'gif_structure':structure,'shared_encoder_metrics':encoding,
                    'compression':{'method':'GIF LZW after stable palette quantization; see shared encoder metrics.',
                                   'original_rgb_bytes':W*H*3*len(DELAYS),
                                   'gif_to_original_rgb_ratio':round(clip_path.stat().st_size/(W*H*3*len(DELAYS)),6),
                                   'reduction_from_original_rgb_percent':round(100*(1-clip_path.stat().st_size/(W*H*3*len(DELAYS))),4)},
                    'delivery_override':'Exact saved prompts are unchanged. The later user instruction requires GIF instead of the WebP delivery stated in those prompts.'},
        'boundary_last_to_first':seam,
        'neighbor_comparison':{'min_mean_absolute_rgb':min(means),'median_mean_absolute_rgb':float(np.median(means)),'max_mean_absolute_rgb':max(means)},
        'analytic_0_to_10_equal':True,'sampled_decoded_frame_hashes':{str(i):hashes[i] for i in (0,75,150,225,299)},
        'review_artifacts':str(REVIEW.relative_to(ROOT)),
        'visual_review':{'status':'Numeric checks passed; GIF visual review pending.',
                         'decoded_frames_reviewed':[],
                         'other_reviews':[],
                         'assessment':'Pending decoded GIF inspection.'},
        'quality_limits':['Environment source is 1672x941. Output and close camera views are resampled to 1920x1080; native full-HD texture is not available.',
                          'One generated environment is split into far scenery and a projected ground plane. Full 3D disocclusion is not available.',
                          'Actors use cloth and sleeve deformation, not walking or combat skeletal animation.',
                          'The plate already shows three lit lanes. Traveling leaders and the pressure wave add the act of drawing, but grooves do not start fully dark.',
                          'The slow ring repeats one generated bronze sector for cyclic continuity.',
                          'GIF uses at most 256 palette colors. Quantization and dithering can add grain and reduce smooth gradients in ash, stone shadows, and gold light. LZW is lossless only after palette quantization.',
                          'The cold-to-warm transition is restrained because the source plate already has warm dawn and lit grooves.'],
        'unresolved_issues':[]}
    EVIDENCE.write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps({k:report[k] for k in ('decoded_frames','unique_decoded_frames','total_ms','animation_bytes','poster_bytes','boundary_last_to_first')},indent=2),flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--preview',action='store_true')
    parser.add_argument('--verify',action='store_true')
    args=parser.parse_args()
    if not (ART/'environment-hd.webp').exists():prepare()
    renderer=Renderer()
    if args.preview:
        REVIEW.mkdir(parents=True,exist_ok=True)
        sheet=Image.new('RGB',(1920,720))
        for i,t in enumerate((0,2.5,3.3,5,7.5,9.96)):
            frame=renderer.render(t)
            frame.save(REVIEW/f'preview-{i}.jpg',quality=95)
            sheet.paste(frame.resize((640,360),Image.Resampling.LANCZOS),((i%3)*640,(i//3)*360))
        sheet.save(REVIEW/'preview-contact.jpg',quality=96)
        print(REVIEW/'preview-contact.jpg')
    elif args.verify:validate(OUT/'opening-02.gif',renderer)
    else:build(renderer)
