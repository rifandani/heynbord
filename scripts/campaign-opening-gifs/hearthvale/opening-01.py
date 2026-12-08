#!/usr/bin/env python3
"""Render opening 01 from tracked imagegen key art with layered code motion."""
from __future__ import annotations
import argparse, hashlib, json, math, os, platform
from pathlib import Path
import numpy as np
import PIL
from PIL import Image, ImageDraw, ImageFilter
from gif_delivery import encode_gif

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
ART = HERE / "art/cinematic/opening-01"
PROMPTS = HERE / "prompts/cinematic"
OUT = ROOT / "apps/web/public/story/hearthvale/v5"
REVIEW = ROOT / "out/story-scenes/cinematic/opening-01-gif-v5"
EVIDENCE = HERE / "evidence/opening-01.json"
W,H = 1920,1080
DELAYS = [30,30,40]*100
TIMES = np.cumsum([0]+DELAYS[:-1])/1000
TAU = math.tau
R = Image.Resampling.BICUBIC

def keys(t, points):
    t %= 10
    for (a,va),(b,vb) in zip(points,points[1:]):
        if a <= t <= b:
            u=(t-a)/(b-a); u=u*u*(3-2*u)
            return va+(vb-va)*u
    return points[-1][1]

def action(t):
    return dict(axe=keys(t,[(0,0),(1.8,-7),(2.6,-13),(3.1,18),(3.5,88),
        (3.65,80),(4.1,62),(4.9,24),(5.8,0),(8.6,6),(10,0)]),
        shield=keys(t,[(0,0),(2,0),(3,6),(3.45,22),(3.5,17),(3.67,8),(4.1,15),(5.7,0),(10,0)]),
        orc_lean=keys(t,[(0,0),(2.6,4),(3.5,-16),(3.8,-9),(4.5,-4),(5.8,0),(10,0)]))

def camera(t):
    th=TAU*(t%10)/10; age=(t-3.5)%10
    hit=4*math.sin(age*68)*math.exp(-age*17) if age<.32 else 0
    return -53*math.cos(th)+hit,9*math.sin(th),1.046+.024*(1-math.cos(th))

def project(x,y,t,d=1):
    cx,cy,z=camera(t)
    return (x-W/2-cx*d)*z+W/2,(y-H/2-cy*d)*z+H/2

def poly(size,points,blur=0):
    m=Image.new("L",size); ImageDraw.Draw(m).polygon(points,fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m

def extract(source,mask):
    im=source.copy()
    a=np.asarray(source.getchannel("A"),dtype=np.float32)*np.asarray(mask,dtype=np.float32)/255
    im.putalpha(Image.fromarray(np.uint8(a))); return im

def mesh(size,mapping,step=40):
    w,h=size; result=[]
    for y in range(0,h,step):
        for x in range(0,w,step):
            r,b=min(w,x+step),min(h,y+step)
            q=[]
            for xx,yy in [(x,y),(x,b),(r,b),(r,y)]: q.extend(mapping(xx,yy))
            result.append(((x,y,r,b),tuple(q)))
    return result

def prepare():
    REVIEW.mkdir(parents=True,exist_ok=True)
    for name in ["mill-plate","actor-sheet","foreground-shield","smoke-volume"]:
        p=ART/f"{name}.webp"; src=ART/f"{name}.png"
        if not p.exists() or src.stat().st_mtime>p.stat().st_mtime:
            Image.open(src).save(p,lossless=True,method=6)
    sheet=Image.open(ART/"actor-sheet.webp").convert("RGBA")
    human=sheet.crop((0,0,740,1024)); orc=sheet.crop((800,0,1536,1024))
    shield=poly(human.size,[(538,244),(587,251),(631,293),(665,365),(689,466),
        (682,552),(653,607),(613,635),(568,620),(536,562),(512,479),(506,383),(516,293)],.8)
    arm=poly(orc.size,[(0,0),(309,0),(310,171),(215,192),(177,265),
        (198,324),(169,352),(129,345),(102,310),(55,300),(0,323)],.7)
    for name,im,mask in [("human",human,shield),("orc",orc,arm)]:
        part="shield" if name=="human" else "axe-arm"
        im.save(ART/f"{name}.webp",lossless=True)
        extract(im,mask).save(ART/f"{name}-{part}.webp",lossless=True)
        extract(im,Image.fromarray(255-np.asarray(mask))).save(ART/f"{name}-body.webp",lossless=True)
        mask.save(ART/f"{name}-{part}-mask.png")

class Scene:
    def __init__(self):
        self.plate=Image.open(ART/"mill-plate.webp").convert("RGB").resize((W,H),Image.Resampling.LANCZOS)
        arr=np.asarray(self.plate,dtype=np.float32); yy,xx=np.mgrid[:H,:W]
        orange=np.clip((arr[...,0]-arr[...,1]*1.16-12)/75,0,1)
        hot=np.clip((arr[...,0]-160)/60,0,1)
        roof=np.exp(-((xx-722)/360)**4-((yy-185)/280)**4)
        windows=np.exp(-((xx-625)/55)**4-((yy-420)/75)**4)
        windows+=np.exp(-((xx-920)/55)**4-((yy-570)/75)**4)
        self.fire=Image.fromarray(np.uint8(np.clip(orange*hot*(roof+windows),0,1)*255)).filter(ImageFilter.GaussianBlur(2))
        self.fire_nodes=np.asarray(self.fire)
        self.parts={n:Image.open(ART/f"{n}.webp").convert("RGBA") for n in ["human-body","human-shield","orc-body","orc-axe-arm"]}
        self.fore=Image.open(ART/"foreground-shield.webp").convert("RGBA").resize((1080,608),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(2.2))
        self.smoke=Image.open(ART/"smoke-volume.webp").convert("RGBA").resize((900,507),Image.Resampling.LANCZOS)
        a=np.asarray(self.smoke.getchannel("A"),dtype=np.float32)/255
        self.smoke.putalpha(Image.fromarray(np.uint8(a**1.35*220)))
        rng=np.random.default_rng(847103)
        self.embers=[(float(rng.random()),float(rng.uniform(400,1020)),float(rng.uniform(120,370)),
            float(rng.uniform(100,280)),float(rng.uniform(1,2.8)),int(rng.choice([2,4]))) for _ in range(110)]
        self.sparks=[(float(rng.uniform(-250,210)),float(rng.uniform(-320,15)),float(rng.uniform(.24,.66))) for _ in range(18)]

    def plate_mesh(self,t,effects=True):
        th=TAU*(t%10)/10; truck,lift,z=camera(t)
        def mapping(x,y):
            depth=max(.18,.69*math.exp(-((x-460)/730)**4),.18+.92*max(0,(y-450)/630))
            sx=(x-W/2)/z+W/2+truck*depth
            sy=(y-H/2)/z+H/2+lift*depth
            if effects:
                ix,iy=min(W-1,max(0,round(sx))),min(H-1,max(0,round(sy)))
                f=float(self.fire_nodes[iy,ix])/255
                sx+=f*(7*math.sin(sy*.049+th*7)+3*math.sin(sy*.094+th*11))
                sy+=f*11*math.sin(sx*.035+sy*.026+th*5)
                soot=math.exp(-((sx-1000)/440)**4-((sy-60)/210)**4)
                sx+=soot*8*math.sin(sy*.028+th*2)
                sy+=soot*6*math.sin(sx*.017+sy*.023+th*3)
                river=max(0,min(1,(sy-795)/130))*math.exp(-((sx-570)/630)**4)
                sx+=river*6*math.sin(sy*.077+th*8)
                sy+=river*2*math.sin(sx*.027+th*10)
                flag=math.exp(-((sx-1390)/110)**4-((sy-438)/115)**4)
                sx+=flag*3.2*math.sin(sy*.054+th*5)
                line=math.exp(-((sx-1570)/285)**4-((sy-548)/40)**4)
                sy+=line*1.6*math.sin(sx*.1+th*4)
            return sx,sy
        return mesh((W,H),mapping,32)

    def environment(self,t,effects=True):
        warp=self.plate_mesh(t,effects)
        frame=self.plate.transform((W,H),Image.Transform.MESH,warp,R)
        if effects:
            mask=np.asarray(self.fire.transform((W,H),Image.Transform.MESH,warp,R),dtype=np.float32)[...,None]/255
            a=np.asarray(frame,dtype=np.float32)
            pulse=.10*math.sin(TAU*t*1.1)+.055*math.sin(TAU*t*1.7)
            frame=Image.fromarray(np.uint8(np.clip(a*(1+mask*pulse),0,255)))
        return frame.convert("RGBA"),warp

    def smoke_layers(self,frame,t):
        for i,offset in enumerate([0,.34,.69]):
            p=(t/10+offset)%1; opacity=.31*math.sin(math.pi*p)**1.7
            s=.82+.34*p; th=TAU*t/10
            im=self.smoke.resize((int(900*s),int(507*s)),R)
            flow=mesh(im.size,lambda x,y:(x+10*math.sin(y*.027+th*2+i),y+7*math.sin(x*.021+th*3+i)),48)
            im=im.transform(im.size,Image.Transform.MESH,flow,R)
            im.putalpha(im.getchannel("A").point(lambda a:round(a*opacity)))
            x,y=project(525+170*p,-215-185*p,t,.72)
            frame.alpha_composite(im,(round(x),round(y)))

    def actors(self,t,with_camera=True):
        state=action(t);th=TAU*t/10
        layer=Image.new("RGBA",(W,H));z=camera(t)[2] if with_camera else 1;s=.52*z
        for name,origin in [("human",(1100,460)),("orc",(1510,425))]:
            native=self.parts[f"{name}-body"];w,h=native.size
            lean=3*math.sin(th*2)+state["shield"]*.42 if name=="human" else state["orc_lean"]
            forward=state["shield"]/.52
            def body_map(x,y):
                upper=max(0,min(1,(900-y)/400))
                arm=max(0,min(1,(x-410)/100))*math.exp(-((y-410)/100)**4) if name=="human" else 0
                cloth=math.exp(-((y-730)/95)**4)*(1 if name=="human" else .7)
                return x-lean/.52*upper-forward*arm*.4-cloth*3*math.sin(th*4+y*.06),y+upper*2*math.sin(th*2)
            body=native.transform(native.size,Image.Transform.MESH,mesh(native.size,body_map,34),R)
            pos=project(*origin,t,1.25) if with_camera else origin
            scaled=body.resize((round(w*s),round(h*s)),Image.Resampling.LANCZOS)
            layer.alpha_composite(scaled,(round(pos[0]),round(pos[1])))
            if name=="human":
                shield=self.parts["human-shield"].rotate(-state["shield"]*.10,resample=R,center=(535,420))
                shield=shield.resize(scaled.size,Image.Resampling.LANCZOS)
                layer.alpha_composite(shield,(round(pos[0]+(lean+state["shield"]*.4)*z),round(pos[1]+2*math.sin(th*2))))
            else:
                # An overlapping patch of real elbow art closes the moving joint.
                source=Image.open(ART/"orc.webp").convert("RGBA")
                cap=extract(source,poly(source.size,[(132,295),(185,288),(225,317),(220,354),(180,369),(137,345)],2))
                cap=cap.resize(scaled.size,Image.Resampling.LANCZOS)
                layer.alpha_composite(cap,(round(pos[0]+lean*z),round(pos[1])))
                arm=Image.new("RGBA",(1136,1324));arm.alpha_composite(self.parts["orc-axe-arm"],(200,100))
                arm=arm.rotate(state["axe"],resample=R,center=(373,426))
                arm=arm.resize((round(1136*s),round(1324*s)),Image.Resampling.LANCZOS)
                layer.alpha_composite(arm,(round(pos[0]-200*s+lean*z),round(pos[1]-100*s)))
        return layer

    def particles(self,frame,t):
        light=Image.new("RGBA",(W,H));d=ImageDraw.Draw(light)
        for offset,x0,y0,travel,r,cycles in self.embers:
            p=(t*cycles/10+offset)%1
            a=round(225*math.sin(math.pi*p)**1.5*(1-.45*p))
            x,y=project(x0+100*p+22*math.sin(p*TAU+offset*TAU),y0-travel*p,t,1.15)
            d.line((x,y,x+r*.6,y-r*2),fill=(255,round(199-90*p),round(80-60*p),a),width=max(1,round(r)))
        age=(t-3.5)%10
        if age<.7:
            cx,cy=project(1450,617,t,1.25)
            for vx,vy,life in self.sparks:
                if age>life:continue
                x,y=cx+vx*age,cy+vy*age+280*age*age
                d.line((x,y,x-vx*.010,y-(vy+560*age)*.010),fill=(255,round(204-130*age/life),58,round(190*(1-age/life))),width=1)
            if age>.015:
                im=self.smoke.resize((round(110+age*150),round(63+age*85)),R)
                im.putalpha(im.getchannel("A").point(lambda a:round(a*.18*math.sin(math.pi*min(1,age/.7)))))
                frame.alpha_composite(im,(round(cx-35),round(cy-50-age*25)))
        frame.alpha_composite(light.filter(ImageFilter.GaussianBlur(2)));frame.alpha_composite(light)

    def render(self,t,effects=True,actors=True,foreground=True):
        t%=10;frame,_=self.environment(t,effects)
        if effects:self.smoke_layers(frame,t)
        if actors:
            shadow=Image.new("RGBA",(W,H));draw=ImageDraw.Draw(shadow)
            for x,y in [(1125,974),(1430,965),(1560,937),(1860,930)]:
                x,y=project(x,y,t,1.25)
                draw.ellipse((x-45,y-7,x+45,y+10),fill=(8,12,15,85))
            frame.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(8)))
            frame.alpha_composite(self.actors(t))
        if effects:self.particles(frame,t)
        if foreground:
            th=TAU*t/10
            frame.alpha_composite(self.fore,(round(-420+180*math.cos(th)),round(498+12*math.sin(th))))
        return frame.convert("RGB")

def diff(a,b):
    d=np.abs(np.asarray(a).astype(np.int16)-np.asarray(b).astype(np.int16))
    return dict(mean_absolute_rgb=round(float(d.mean()),6),changed_pixels=int(np.any(d,axis=2).sum()),max_channel_difference=int(d.max()))

def hash_file(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for b in iter(lambda:f.read(1024*1024),b""):h.update(b)
    return h.hexdigest()

def dither_review(original,decoded,palette_values):
    palette=Image.new("P",(1,1));palette.putpalette(palette_values)
    plain=original.quantize(palette=palette,dither=Image.Dither.NONE).convert("RGB")
    sheet=Image.new("RGB",(1200,840));draw=ImageDraw.Draw(sheet)
    crops=[("Smoke / sky",(875,0,1275,250)),("Fire",(520,150,920,400)),
        ("Orc skin / steel",(1520,570,1920,820))]
    for row,(title,box) in enumerate(crops):
        for column,(label,image) in enumerate(zip(["Original RGB","No dither","Decoded Floyd-Steinberg"],[original,plain,decoded])):
            draw.text((column*400+8,row*280+6),title+" / "+label,fill="white")
            sheet.paste(image.crop(box),(column*400,row*280+30))
    sheet.save(REVIEW/"dither-comparison.png")

def verify(scene,path,write_evidence=True,encoding=None):
    im=Image.open(path)
    assert im.format=="GIF" and im.size==(W,H) and im.info.get("loop")==0 and im.n_frames==300
    palette_values=im.getpalette()
    frames={};hashes=[];delays=[];neighbor=[];first=prev=None;errors={};palette_colors={}
    selected=[0,1,75,90,99,105,111,123,150,225,298,299]
    for n in range(im.n_frames):
        im.seek(n);rgb=im.convert("RGB")
        assert rgb.size==(W,H)
        delays.append(im.info["duration"]);a=np.asarray(rgb)
        hashes.append(hashlib.sha256(a.tobytes()).hexdigest())
        if first is None:first=a.copy()
        if prev is not None:neighbor.append(diff(a,prev)["mean_absolute_rgb"])
        if n in selected:
            rgb.save(REVIEW/f"decoded-{n:03}.png")
            frames[n]=rgb.resize((960,540),Image.Resampling.LANCZOS)
            original=scene.render(float(TIMES[n]))
            errors[str(n)]=diff(original,rgb)
            if n==105:dither_review(original,rgb,palette_values)

            if n in [0,105]:
                palette_colors[str(n)]=int(len(np.unique(a.reshape(-1,3),axis=0)))
                assert 1<palette_colors[str(n)]<=256
        prev=a.copy()
    assert delays==DELAYS and sum(delays)==10000 and len(set(hashes))==300
    exact=diff(scene.render(0),scene.render(10));assert exact["changed_pixels"]==0
    seam=diff(prev,first);assert seam["mean_absolute_rgb"]<=max(neighbor)*1.7
    sheet=Image.new("RGB",(2880,1080))
    for n,k in enumerate([0,75,150,225,299,105]):sheet.paste(frames[k],((n%3)*960,(n//3)*540))
    sheet.save(REVIEW/"decoded-contact-sheet.webp",quality=94)
    strip=Image.new("RGB",(4800,540))
    for n,k in enumerate([90,99,105,111,123]):
        raw=Image.open(REVIEW/f"decoded-{k:03}.png")
        strip.paste(raw.crop((1080,390,1920,1020)).resize((960,540)),(960*n,0))
    strip.save(REVIEW/"decoded-clash-sequence.webp",quality=96)
    boundary=Image.new("RGB",(2880,540));boundary.paste(frames[299],(0,0));boundary.paste(frames[0],(960,0))
    onion=Image.blend(Image.open(REVIEW/"decoded-299.png"),Image.open(REVIEW/"decoded-000.png"),.5)
    boundary.paste(onion.resize((960,540)),(1920,0));boundary.save(REVIEW/"decoded-boundary-onion.webp",quality=94)
    print(json.dumps(dict(verified=str(path),frames=300,unique=len(set(hashes)),duration_ms=sum(delays),bytes=path.stat().st_size,seam=seam)),flush=True)
    im.close()
    if not write_evidence:return
    if encoding is None:
        prior=json.loads(EVIDENCE.read_text()) if EVIDENCE.exists() else {}
        if prior.get("animation",{}).get("sha256")==hash_file(path):
            encoding=prior.get("checks",{}).get("encoding")
    assert encoding is not None,"Encoding metrics must match this GIF"
    source={str(p.relative_to(ROOT)):dict(bytes=p.stat().st_size,sha256=hash_file(p)) for p in sorted(ART.iterdir()) if p.is_file()}
    prompts={str(p.relative_to(ROOT)):p.read_text() for p in sorted(PROMPTS.glob("opening-01*.txt"))}
    aa,ab=scene.actors(3.05,False),scene.actors(3.5,False)
    ba=Image.new("RGBA",(W,H),(20,25,30,255));bb=ba.copy()
    ba.alpha_composite(aa);bb.alpha_composite(ab)
    actor_diff=diff(ba.convert("RGB"),bb.convert("RGB"))
    mask=np.maximum(np.asarray(aa.getchannel("A")),np.asarray(ab.getchannel("A")))>15
    visible_changed=int((np.any(np.asarray(ba)!=np.asarray(bb),axis=2)&mask).sum())
    actor_diff.update(actor_union_pixels=int(mask.sum()),visible_actor_changed_pixels=visible_changed,
        changed_fraction_of_actor_union=visible_changed/int(mask.sum()),
        method="Camera disabled; opaque neutral background; visible fraction measured inside alpha>15 actor union.")
    ca,_=scene.environment(2.8,False);cb,_=scene.environment(3.5,False)
    poster=OUT/"opening-01.poster.webp"
    assert Image.open(poster).size==(W,H) and not getattr(Image.open(poster),"is_animated",False)
    record=dict(scene="opening-01: The burning age",version=5,format="animated-gif",
        method="Built-in imagegen key art, generated transparent actors/gear/smoke, layered Pillow code motion. Not generated video.",
        dimensions=[W,H],decoded_frames=300,unique_decoded_frames=len(set(hashes)),
        delay_pattern_ms=[30,30,40],delay_pattern_verified=True,all_delays_ms=delays,total_ms=sum(delays),loop=0,
        sample_time="Cumulative preceding presentation delays / 1000",
        animation=dict(path=str(path.relative_to(ROOT)),bytes=path.stat().st_size,sha256=hash_file(path)),
        poster=dict(path=str(poster.relative_to(ROOT)),bytes=poster.stat().st_size,sha256=hash_file(poster),time_seconds=3.5,dimensions=list(Image.open(poster).size),static=True),
        source_art=source,exact_prompts=prompts,
        delivery_override="Original detailed prompts are preserved as source history. The current delivery instruction replaces their WebP format/quality clause with GIF v5, 300 frames and unchanged timing.",
        renderer=dict(python=platform.python_version(),Pillow=PIL.__version__,numpy=np.__version__,
            script_sha256=hash_file(Path(__file__)),gif_delivery_sha256=hash_file(HERE/"gif_delivery.py"),
            memory_strategy=encoding["memory_strategy"],
            reproduce="rtk proxy out/story-scenes/venv/bin/python scripts/campaign-opening-gifs/hearthvale/opening-01.py"),
        camera=dict(path="Closed smooth elliptical truck and push: 106px truck span before depth, zoom 1.046 to 1.094, 18px lift span. Short damped impact response.",
            depths=dict(ridge=.18,mill=.69,near_river=1.1,fighters=1.25,near_shield_truck_span_pixels=360),
            samples=[dict(seconds=t,truck_lift_zoom=camera(t)) for t in [0,2,3.5,5,7.5,10]],
            camera_only_environment_difference_2_8_to_3_5=diff(ca.convert("RGB"),cb.convert("RGB"))),
        action=dict(design="Near-bank Human torso braces and shield advances; planted feet on wet stone. Orc elbow/axe arm rotates into shield at 3.5s, recoils and rearms. Real-art elbow cap closes moving joint. Cloth/torso deform locally. Bridge battle remains behind them.",
            state_samples=[dict(seconds=t,**action(t)) for t in [0,2.6,3.1,3.5,3.65,4.1,5.8,9.9]],
            camera_disabled_actor_difference_3_05_to_3_5=actor_diff,
            effects="Generated smoke curls, rises, expands and thins on one-way fade paths; damaged-roof flame texture deformation and flicker; upward cooling embers; river flow, torn pennant and background combat sway; ballistic local sparks/dust at 3.5s.",
            fire_damage="New plate: missing roof sections, exposed charred rafters, collapsed glowing tiles and fire inside cavity/windows."),
        checks=dict(dimensions=True,count=True,unique=True,every_delay=True,total=True,infinite_loop=True,
            decoded_gif_timing_verified=True,decoded_key_frames=selected,palette_unique_rgb=palette_colors,
            boundary_last_first=seam,render_0_vs_10=exact,original_rgb_vs_decoded_gif=errors,
            neighbor_mae=dict(min=min(neighbor),median=float(np.median(neighbor)),max=max(neighbor)),
            encoding=encoding),
        review=dict(decoded_contact_sheet=str((REVIEW/"decoded-contact-sheet.webp").relative_to(ROOT)),
            actor_sequence=str((REVIEW/"decoded-clash-sequence.webp").relative_to(ROOT)),
            boundary_onion=str((REVIEW/"decoded-boundary-onion.webp").relative_to(ROOT)),
            dither_comparison=str((REVIEW/"dither-comparison.png").relative_to(ROOT)),
            visually_inspected=[],assessment="Pending final visual inspection."),
        quality_limits=["Main plate is 1672x941 and is resampled with Lanczos to 1920x1080.",
            "Layered 2.5D animation with generated actor art and arm/body articulation; not full skeletal 3D or video-model motion.",
            "Roof damage is present in the art but does not progressively collapse. Background extras have small local motion.",
            "Fire texture deforms/flickers; it is not a combustion simulation. Smoke shapes recur with different phase, scale and distortion.",
            "GIF has 256 colors per scene. Dithered smoke, sky, fire and skin lose fine color detail and can show grain or temporal shimmer. Full scene motion, dimensions and timing are preserved."])
    EVIDENCE.write_text(json.dumps(record,indent=2)+"\n")

def build(scene):
    OUT.mkdir(parents=True,exist_ok=True)
    encoding=encode_gif(scene.render,OUT/"opening-01.gif",delays=DELAYS,size=(W,H))
    staged_poster=OUT/".opening-01.poster.staged.webp"
    # Poster remains an independent full-color still from the original renderer.
    scene.render(3.5).save(staged_poster,format="WEBP",quality=96,method=6)
    os.replace(staged_poster,OUT/"opening-01.poster.webp")
    verify(scene,OUT/"opening-01.gif",encoding=encoding)

def preview(scene):
    for t in [0,2.5,3.05,3.3,3.5,3.7,4.1,5,7.5,9.96]:scene.render(t).save(REVIEW/f"preview-{t:05.2f}.webp",quality=94)
    sheet=Image.new("RGB",(2880,1080))
    for n,t in enumerate([0,2.5,3.3,3.5,5,7.5]):sheet.paste(scene.render(t).resize((960,540)),((n%3)*960,(n//3)*540))
    sheet.save(REVIEW/"preview-contact.webp",quality=94);print("Preview saved",flush=True)

def main():
    p=argparse.ArgumentParser();p.add_argument("--preview",action="store_true");p.add_argument("--verify",action="store_true");args=p.parse_args()
    prepare();scene=Scene()
    if args.preview:preview(scene)
    elif args.verify:verify(scene,OUT/"opening-01.gif")
    else:build(scene)
if __name__=="__main__":main()
