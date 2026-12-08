"""New generated cinematic key art plus layered camera and connected mesh motion.
Run: out/story-scenes/venv/bin/python scripts/campaign-opening-gifs/hearthvale/opening-04.py
Default: palette-compressed animated GIF and separate static WebP poster.
Use --preview for five review frames. No temporal video model is used.
"""
from __future__ import annotations
import argparse
from collections import Counter
import hashlib, json, math, os, platform, random
from pathlib import Path
import numpy as np
import PIL
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT=Path(__file__).resolve().parents[3]
HERE=Path(__file__).resolve().parent
ART=HERE/'art/cinematic/opening-04'
DEST=ROOT/'apps/web/public/story/hearthvale/v5'
REVIEW=ROOT/'out/story-scenes/cinematic/opening-04-gif-v5'
EVIDENCE=HERE/'evidence/opening-04.json'
SIZE=W,H=1920,1080
DELAYS=[30,30,40]*100
TAU=math.tau
R=Image.Resampling

def smooth(x):
    x=max(0.,min(1.,x)); return x*x*(3-2*x)

def camera(t):
    if t<5: return smooth(t/5)
    if t<7.5: return 1.
    return smooth((10-t)/2.5)

def rgba(name): return Image.open(ART/(name+'.webp')).convert('RGBA')

def extract(source, polygons):
    mask=Image.new('L',source.size); d=ImageDraw.Draw(mask)
    for p in polygons: d.polygon(p,fill=255)
    mask=mask.filter(ImageFilter.GaussianBlur(.55))
    out=source.copy(); out.putalpha(mask); box=mask.getbbox()
    return out.crop(box),box

def setup():
    # Hand-traced outlines from the NEW generated scene, never the old map.
    left=[(174,448),(188,409),(181,382),(190,351),(192,330),(211,300),(213,277),(239,268),(232,245),(257,252),(271,225),(294,219),(309,196),(337,179),(366,180),(390,194),(411,221),(433,228),(425,247),(417,272),(456,283),(486,282),(517,296),(540,331),(556,376),(560,442),(554,500),(536,542),(510,564),(510,592),(518,632),(499,659),(501,680),(529,706),(530,730),(502,738),(452,738),(419,723),(395,704),(389,671),(361,657),(346,701),(321,730),(284,750),(245,753),(224,742),(226,716),(234,683),(217,677),(209,653),(199,632),(189,618),(183,587),(191,565),(176,544),(176,519),(169,491),(174,468)]
    sword=[(246,468),(278,475),(301,507),(431,687),(419,699),(393,679),(263,532),(253,516),(231,510),(223,493)]
    right=[(1290,656),(1302,627),(1320,613),(1328,576),(1329,540),(1336,508),(1331,481),(1325,466),(1295,456),(1265,447),(1262,425),(1284,411),(1308,410),(1324,403),(1339,382),(1354,344),(1358,318),(1377,298),(1385,272),(1380,250),(1396,234),(1419,236),(1438,252),(1448,272),(1469,278),(1507,285),(1531,312),(1541,335),(1566,348),(1580,374),(1580,415),(1572,443),(1569,469),(1586,492),(1561,510),(1550,545),(1556,583),(1563,616),(1568,632),(1572,653),(1545,670),(1505,670),(1484,653),(1473,615),(1468,582),(1450,552),(1441,530),(1423,537),(1404,566),(1396,596),(1382,627),(1368,649),(1335,663),(1302,665)]
    spear=[(1078,369),(1180,374),(1263,407),(1289,421),(1636,524),(1643,534),(1631,538),(1283,437),(1255,425),(1169,407)]
    cart=[(559,336),(576,321),(610,312),(641,320),(676,320),(703,333),(723,365),(740,339),(761,326),(784,328),(795,350),(816,374),(835,400),(844,418),(833,437),(832,555),(812,580),(806,621),(782,646),(753,653),(729,643),(714,618),(699,596),(643,598),(641,623),(630,648),(604,650),(586,640),(569,613),(561,583),(556,543),(554,487),(555,433),(551,379)]
    beam=[(529,442),(600,446),(733,449),(852,448),(871,418),(915,419),(926,450),(1131,456),(1136,439),(1158,440),(1171,459),(1190,457),(1190,493),(1169,503),(1167,601),(1151,610),(1136,607),(1138,501),(1085,508),(1079,573),(1068,582),(1049,574),(1040,511),(1020,512),(1004,545),(983,546),(981,516),(925,516),(925,626),(907,635),(887,628),(882,517),(796,516),(795,538),(780,541),(775,516),(601,511),(592,568),(579,619),(563,608),(555,559),(548,511),(529,507)]
    items={}; plate=rgba('plate')
    for name,polys in [('left',[left,sword]),('right',[right,spear]),('cart',[cart]),('beam',[beam])]:
        layer,box=extract(plate,polys)
        items[name]=layer,box
    return items

def gauss(x,y,cx,cy,sx,sy): return math.exp(-.5*(((x-cx)/sx)**2+((y-cy)/sy)**2))

def deform(im,field,spacing=38):
    # Connected bilinear mesh. Source artwork supplies all visual detail.
    w,h=im.size; mesh=[]
    for y in range(0,h,spacing):
        y2=min(h,y+spacing)
        for x in range(0,w,spacing):
            x2=min(w,x+spacing); quad=[]
            for xx,yy in ((x,y),(x,y2),(x2,y2),(x2,y)):
                dx,dy=field(xx/w,yy/h); quad.extend((xx-dx,yy-dy))
            mesh.append(((x,y,x2,y2),tuple(quad)))
    return im.transform(im.size,Image.Transform.MESH,mesh,R.BICUBIC)

def baron_field(t,w,h):
    p=TAU*t/10; command=.5+.5*math.sin(p-.8); breath=math.sin(3*p)
    gust=math.sin(2*p+.4)+.4*math.sin(5*p)
    def f(x,y):
        anchor=max(0,min(1,(.94-y)/.25))
        dx=8*math.sin(p)*anchor+4*breath*gauss(x,y,.49,.42,.27,.18)
        dy=-3.6*breath*anchor
        bow=gauss(x,y,.19,.28,.22,.17)
        dx+=12*command*bow; dy-=38*command*bow
        coin=gauss(x,y,.79,.31,.13,.14)
        dx+=12*math.sin(p+.8)*coin; dy-=12*command*coin
        feather=gauss(x,y,.48,.065,.30,.07)
        dx+=17*gust*feather; dy+=7*math.sin(2*p+1)*feather
        coat=gauss(x,y,.80,.70,.20,.14)
        dx+=20*gust*coat; dy-=8*math.sin(2*p)*coat
        return dx*w/745,dy*h/895
    return f

def actor(t): return deform(BARON,baron_field(t,*BARON.size),30)

def guard_field(t,side,w,h):
    p=TAU*t/10
    def f(x,y):
        body=gauss(x,y,.5,.4,.34,.32)
        dx=2*math.sin(2*p+side)*body; dy=-2.7*math.sin(2*p+side)*body
        if side==0:
            shield=gauss(x,y,.79,.43,.26,.23); advance=smooth((math.sin(p-.7)+1)/2)
            dx+=19*advance*shield; dy-=6*advance*shield
        else:
            blade=gauss(x,y,.13,.43,.30,.12)
            dy+=29*math.sin(p-.9)*blade; dx-=9*math.sin(p-.9)*blade
            dx+=3*math.sin(4*p)*gauss(x,y,.60,.1,.2,.1)
        return dx*w/500,dy*h/650
    return f

def paste(scene,im,xy): scene.alpha_composite(im,(round(xy[0]),round(xy[1])))

def place_layer(scene,name,t,c,depth):
    im,box=LAYERS[name]; scale=1.155*(1+.018*c)
    im=im.resize((round(im.width*scale),round(im.height*scale)),R.LANCZOS)
    if name in ('left','right'): im=deform(im,guard_field(t,int(name=='right'),*im.size))
    if name=='beam': im=im.rotate(-2*(1-c),R.BICUBIC,center=(im.width*.93,im.height*.10))
    paste(scene,im,(box[0]*scale-18+depth*(1-c),box[1]*scale-10-3*c))

def flash(t): return math.exp(-((t-3.03)/.075)**2)+.4*math.exp(-((t-3.23)/.10)**2)

def render(t,weather=True,foreground=True):
    t%=10; p=TAU*t/10; c=camera(t); lightning=flash(t)
    s=1.024+.019*c; bg=CLEAN.resize((round(W*s),round(H*s)),R.LANCZOS)
    x=round((bg.width-W)/2+12*(1-c)); y=round((bg.height-H)/2+3*math.sin(p))
    scene=bg.crop((x,y,x+W,y+H)).convert('RGBA')
    flicker=.55+.25*math.sin(7*p)+.20*math.sin(11*p+.3)
    light=Image.new('RGBA',SIZE,(247,144,49,0)); light.putalpha(TORCH.point(lambda v:round(v*flicker)))
    scene=Image.alpha_composite(scene,light)
    if weather:
        fog=Image.new('RGBA',SIZE,(144,171,192,0))
        fog.putalpha(ImageChops.offset(FOG,round(60*math.sin(p)),round(7*math.cos(p))))
        scene=Image.alpha_composite(scene,fog)
    for name,depth in [('cart',18),('right',34),('left',52),('beam',72)]: place_layer(scene,name,t,c,depth)
    ax=825+82*(1-c); ay=110-3*c
    shadow=Image.new('RGBA',SIZE); sd=ImageDraw.Draw(shadow)
    sd.ellipse((ax+90,969,ax+580,1030),fill=(8,12,17,130))
    sd.ellipse((ax+85,ay+854,ax+280,ay+879),fill=(3,8,12,200))
    sd.ellipse((ax+385,ay+876,ax+545,ay+902),fill=(3,8,12,200))
    scene=Image.alpha_composite(scene,shadow.filter(ImageFilter.GaussianBlur(9)))
    b=actor(t)
    if lightning>.002:
        blend=Image.new('RGBA',b.size,(168,198,231,0))
        blend.putalpha(b.getchannel('A').point(lambda v:round(v*lightning*.15)))
        b=Image.alpha_composite(b,blend)
    paste(scene,b,(ax,ay))
    cg=Image.new('RGBA',SIZE); dd=ImageDraw.Draw(cg)
    coinx=ax+573+8*math.sin(p+.8); coiny=ay+221-8*(.5+.5*math.sin(p-.8))
    gl=max(0,math.cos(3*p+.7))**16
    if gl>.02: dd.line((coinx-5,coiny,coinx+5,coiny),fill=(255,232,172,round(210*gl)),width=2)
    scene=Image.alpha_composite(scene,cg)
    if lightning>.001:
        cold=Image.new('RGBA',SIZE,(151,184,221,0)); cold.putalpha(SKY.point(lambda v:round(v*lightning)))
        scene=Image.alpha_composite(scene,cold)
    if weather:
        rain=Image.new('RGBA',SIZE); d=ImageDraw.Draw(rain)
        for x0,y0,cycles,length,alpha,width in RAIN:
            yy=(y0+cycles*1400*t/10)%1400-170; xx=x0-yy*.23
            fade=max(0,min(1,(yy+130)/90,(1190-yy)/80))
            d.line((xx,yy,xx-6*length/24,yy+length),fill=(177,204,228,round(alpha*fade)),width=width)
        for xx,yy,start in SPLASHES:
            phase=(t*.8+start)%1; a=round(78*math.sin(math.pi*phase)**2); rr=2+9*phase
            d.ellipse((xx-rr,yy-rr*.22,xx+rr,yy+rr*.22),outline=(176,198,213,a),width=1)
        scene=Image.alpha_composite(scene,rain)
    if foreground:
        gs=1.38-.23*c; gate=GATE.resize((round(GATE.width*gs),round(GATE.height*gs)),R.LANCZOS)
        gate=deform(gate,lambda x,y:(7*math.sin(2*p+y*6)*gauss(x,y,.21,.45,.07,.23),0),75)
        paste(scene,gate,(560-1580*c,-210+390*c))
    if lightning>.015: scene=ImageChops.offset(scene,round(2*lightning*math.sin(150*t)),round(1.5*lightning*math.cos(130*t)))
    return scene.convert('RGB')

def comparison(a,b):
    arr=np.asarray(ImageChops.difference(a.convert('RGB'),b.convert('RGB')))
    return {'mean_absolute_channel_difference':round(float(arr.mean()),5),'changed_pixel_percent':round(float(np.any(arr,axis=2).mean()*100),4)}

def digest(path):
    h=hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda:f.read(1048576),b''): h.update(chunk)
    return h.hexdigest()

def palette_comparison(original,decoded):
    difference=np.asarray(original,dtype=np.float32)-np.asarray(decoded,dtype=np.float32)
    mse=float(np.mean(difference*difference))
    return {**comparison(original,decoded),
            'p95_absolute_channel_difference':round(float(np.percentile(np.abs(difference),95)),5),
            'psnr_db':round(10*math.log10(255**2/mse),5) if mse else None}

def main():
    parser=argparse.ArgumentParser(); parser.add_argument('--preview',action='store_true'); args=parser.parse_args()
    if args.preview:
        for n,t in enumerate((0,2.5,5,7.5,9.96)): render(t).save(REVIEW/f'preview-{n}.jpg',quality=95)
        return
    DEST.mkdir(parents=True,exist_ok=True)
    from gif_delivery import encode_gif
    path=DEST/'opening-04.gif'
    poster=DEST/'opening-04.poster.webp'; staged_poster=DEST/'opening-04.poster.staged.webp'
    render(5.1).save(staged_poster,lossless=True,method=6)
    elapsed=0; times=[]
    for duration in DELAYS:
        times.append(elapsed); elapsed+=duration
    scheduled_times=set(times); source_hashes={}
    def source(t):
        rgb=render(t); timestamp=round(t*1000)
        if timestamp in scheduled_times:
            source_hashes[timestamp]=hashlib.sha256(rgb.tobytes()).hexdigest()
        return rgb
    encoding=encode_gif(source,path,delays=DELAYS,size=SIZE)
    decoded=Image.open(path)
    assert decoded.format=='GIF' and decoded.size==SIZE and decoded.n_frames==300 and decoded.info['loop']==0
    delays=[]; hashes=set(); adjacent=[]; last=None; first=None; fidelity={}; quality={}
    sheet=Image.new('RGB',(1920,720)); draw=ImageDraw.Draw(sheet)
    contacts=(0,60,90,150,225,299)
    for n in range(300):
        decoded.seek(n); frame=decoded.convert('RGB'); delays.append(decoded.info['duration'])
        assert frame.size==SIZE
        hashes.add(hashlib.sha256(frame.tobytes()).hexdigest())
        if first is None: first=frame.copy()
        if last is not None: adjacent.append(comparison(last,frame)['mean_absolute_channel_difference'])
        last=frame.copy()
        if n in (0,75,150,225,299):
            frame.save(REVIEW/f'frame-{n:03}.png')
            original=render(times[n]/1000)
            fidelity[str(n)]=palette_comparison(original,frame)
            if n==150:
                crops={'skin':(1080,235,1240,380),'brass':(1080,490,1300,660),
                       'mist':(680,90,900,250),'rain_and_wood':(290,520,510,740)}
                quality={key:palette_comparison(original.crop(box),frame.crop(box)) for key,box in crops.items()}
                detail=Image.new('RGB',(880,440))
                for i,(key,box) in enumerate(crops.items()):
                    for row,im in enumerate((original,frame)):
                        detail.paste(im.crop(box).resize((220,220),R.LANCZOS),(i*220,row*220))
                detail.save(REVIEW/'palette-detail-original-top-decoded-bottom.png')
        if n in contacts:
            i=contacts.index(n); xy=((i%3)*640,(i//3)*360)
            sheet.paste(frame.resize((640,360),R.LANCZOS),xy)
            draw.text((xy[0]+10,xy[1]+10),f'{n}: {times[n]/1000:.2f}s',fill='white',stroke_width=2,stroke_fill='black')
        if n in (1,298): frame.resize((640,360),R.LANCZOS).save(REVIEW/f'seam-{n:03}.png')
        if 135<=n<=165 and n%5==0: frame.resize((640,360),R.LANCZOS).save(REVIEW/f'action-{n:03}.png')
    assert delays==DELAYS and sum(delays)==10000 and len(hashes)==300 and len(set(source_hashes.values()))==300
    assert ImageChops.difference(render(0),render(10)).getbbox() is None
    decoded.close()
    with Image.open(staged_poster) as im:
        assert im.size==SIZE and not im.is_animated
    os.replace(staged_poster,poster)
    sheet.save(REVIEW/'decoded-contact.jpg',quality=96)
    seam=Image.new('RGB',(2560,360))
    for i,im in enumerate((Image.open(REVIEW/'seam-298.png'),last,first,Image.open(REVIEW/'seam-001.png'))):
        seam.paste(im.resize((640,360),R.LANCZOS),(i*640,0))
    seam.save(REVIEW/'decoded-loop-seam-298-299-000-001.jpg',quality=97)
    strip=Image.new('RGB',(1920,360))
    for i,n in enumerate((135,150,165)): strip.paste(Image.open(REVIEW/f'action-{n:03}.png'),(i*640,0))
    strip.save(REVIEW/'action-strip.jpg',quality=97)
    motion={}
    for a,b in ((0,2.5),(2.5,5),(5,7.5)):
        aa,bb=actor(a),actor(b); metrics=comparison(aa,bb)
        for key,box in {'crossbow_arm':(0,120,300,450),'feather':(170,0,590,155),'coat_tail':(430,500,745,790)}.items():
            metrics[key]=comparison(aa.crop(box),bb.crop(box))
        motion[f'{a}-{b}s']=metrics
    guard_motion={}
    for side,name in enumerate(('left','right')):
        im=LAYERS[name][0]
        aa=deform(im,guard_field(0,side,*im.size)); bb=deform(im,guard_field(2.5,side,*im.size))
        guard_motion[name]=comparison(aa,bb)
    source_art=[]
    for p in sorted(ART.glob('*.webp')):
        im=Image.open(p)
        record={'path':str(p.relative_to(ROOT)),'sha256':digest(p),'dimensions':list(im.size),'mode':im.mode}
        if im.mode=='RGBA':
            alpha=np.asarray(im.getchannel('A'))
            record['alpha_extrema']=list(im.getchannel('A').getextrema())
            record['fully_transparent_percent']=round(float((alpha==0).mean()*100),3)
        source_art.append(record)
    prompt=HERE/'prompts/cinematic/opening-04.txt'
    evidence={
        'scene':'opening-04','format':'GIF',
        'method':'Built-in image generation of four new key-art assets; layered 2.5D camera and connected mesh actor/effect motion in Pillow. No temporal video model.',
        'dimensions':list(SIZE),'decoded_frames':300,'distinct_decoded_frames':len(hashes),'distinct_original_RGB_frames':len(set(source_hashes.values())),
        'delay_pattern_ms':[30,30,40],'delay_distribution':dict(Counter(delays)),'all_delays_match':True,'total_ms':sum(delays),'loop':0,
        'gif_path':str(path.relative_to(ROOT)),'poster_path':str(poster.relative_to(ROOT)),
        'gif_bytes':path.stat().st_size,'poster_bytes':poster.stat().st_size,'gif_sha256':digest(path),'poster_sha256':digest(poster),
        'poster_dimensions':list(SIZE),'poster_is_static':True,
        'sample_time':'Cumulative presentation delays.',
        'gif_validation':{'frames':len(delays),'dimensions_match_every_frame':True,'durations_match':True,'loop':0,'average_fps':30},
        'boundary_comparison':comparison(last,first),
        'adjacent_frame_difference':{'min':min(adjacent),'mean':float(np.mean(adjacent)),'max':max(adjacent),'p95':float(np.percentile(adjacent,95))},
        'continuous_endpoint_exact_match':True,
        'encoding':{'source':'Original RGB render at every cumulative frame time; no lossy animation transcode.',
                    'shared_encoder_metrics':encoding,
                    'palette_quantization':True,
                    'rgb_bytes_before_quantization':W*H*3*300,
                    'indexed_bytes_before_LZW':W*H*300,
                    'gif_to_raw_RGB_ratio':round(path.stat().st_size/(W*H*3*300),6),
                    'gif_to_raw_indexed_ratio':round(path.stat().st_size/(W*H*300),6),
                    'compression_reduction_percent':round(100*(1-path.stat().st_size/(W*H*3*300)),4),
                    'compression_scope':'The raw RGB comparison includes palette color loss. LZW is lossless after quantization. Broad motion can require full-frame rectangles.',
                    'sample_decoded_vs_original_RGB_difference':fidelity,
                    'frame_150_region_boxes':crops,
                    'frame_150_region_quality':quality},
        'source_art':source_art,
        'reference_art':[{'path':str(p.relative_to(ROOT)),'sha256':digest(p)} for p in [
            ROOT/'apps/web/public/battle/hearthvale-region.webp',
            ROOT/'apps/web/public/dungeons/stop-3.webp',
            ROOT/'apps/web/public/creature/orc/tusk-brute.webp']],
        'main_prompt':{'path':str(prompt.relative_to(ROOT)),'text':prompt.read_text(),'sha256':digest(prompt)},
        'delivery_override':'The source prompt is kept exactly. The current user request changes delivery to compressed GIF v5 from original RGB; the static WebP poster stays independent.',
        'exact_art_prompts':[{'path':str(p.relative_to(ROOT)),'text':p.read_text(),'sha256':digest(p)}
                            for p in sorted((HERE/'prompts/cinematic').glob('opening-04-art*.txt'))],
        'camera':{'type':'Low three-quarter 2.5D track and closed return arc',
                  'timing':'0-5s passes wet foreground post; holds 5-7.5s; returns 7.5-10s',
                  'background_zoom':[1.024,1.043],'baron_parallax_px':82,'foreground_travel_px':1580,'foreground_scale':[1.38,1.15],
                  'depth_layers':['hall/valley/road','mist','cart/driver','far spear guard','near shield guard','toll beam','Baron','near gate/banner','rain']},
        'subject_motion':{'baron':'Connected mesh with anchored feet: crossbow lift, hand gesture, breathing, weight shift, feather bending and coat gusts',
                          'guards':'Shield advance with shoulder deformation; spear-blade sweep with grip near anchor',
                          'gate':'2-degree hinge lowering; close gate corner occludes and reveals scene',
                          'weather':'Three rain depths, 80 expanding puddle ripples, drifting textured mist, local practical light',
                          'lightning':'Double local storm-light event at 3.03/3.23s, cold actor fill and 2px camera response',
                          'fixed_camera_actor_image_differences':motion,
                          'fixed_camera_guard_image_differences':guard_motion,
                          'nominal_deformation_amplitudes_px':{'crossbow_lift':38,'feather_gust':24,'coat_gust':28,'shield_advance':19,'spear_peak_to_peak':58},
                          'metric_scope':'Actor and guard differences compare isolated deformed art at a fixed camera; whole-frame metrics are not proof of actor movement.'},
        'renderer':{'python':platform.python_version(),'pillow':PIL.__version__,'numpy':np.__version__,
                    'code_sha256':digest(Path(__file__)),'memory':'Shared streaming GIF encoder; current/previous decoded RGB frames and small review images; no 300-frame RGB list','new_project_dependencies':[]},
        'review':{'decoded_frames':list(contacts),'contact_sheet':str((REVIEW/'decoded-contact.jpg').relative_to(ROOT)),
                  'short_sequence':str((REVIEW/'action-strip.jpg').relative_to(ROOT)),
                  'loop_seam':str((REVIEW/'decoded-loop-seam-298-299-000-001.jpg').relative_to(ROOT)),
                  'palette_detail':str((REVIEW/'palette-detail-original-top-decoded-bottom.png').relative_to(ROOT)),
                  'status':'Automated checks complete; final decoded visual inspection follows.'},
        'limits':['2.5D camera cannot reveal unseen sides or change the true 3D view of actors.',
                  'Actor uses connected local deformation of one pose, not a fully rigged 3D character.',
                  'Coin has hand articulation and glint, not a complete physical coin flip.',
                  'Source scene contains some baked rain streaks and a still torch flame under added moving weather and light.',
                  'Scene source is 1672x941; Baron is 1145x1374. Final 1920x1080 uses high-quality resampling.',
                  'GIF quantizes RGB to a trained palette with at most 256 colors; skin, brass, mist and rain can lose color detail or show dither texture. The independent poster is lossless WebP.',
                  'Floyd-Steinberg dithering adds visible fine grain and can cause temporal shimmer.']}
    EVIDENCE.write_text(json.dumps(evidence,indent=2)+'\n')
    print(json.dumps({k:evidence[k] for k in ('dimensions','decoded_frames','total_ms','gif_bytes','poster_bytes','boundary_comparison')},indent=2))

REVIEW.mkdir(parents=True,exist_ok=True)
LAYERS=setup(); CLEAN=rgba('clean').resize(SIZE,R.LANCZOS)
BARON=rgba('baron').resize((745,895),R.LANCZOS)
_gate=rgba('gate'); GATE=Image.new('RGBA',(_gate.width+1200,_gate.height)); GATE.paste(_gate,(0,0))
# Continue the clipped beam beyond the viewport, using its own generated timber.
for _x in range(_gate.width,GATE.width,300): GATE.alpha_composite(_gate.crop((_gate.width-300,0,_gate.width,_gate.height)),(_x,0))
TORCH=Image.new('L',SIZE); ImageDraw.Draw(TORCH).ellipse((40,20,540,700),fill=15); TORCH=TORCH.filter(ImageFilter.GaussianBlur(130))
SKY=Image.new('L',SIZE); ImageDraw.Draw(SKY).ellipse((790,-350,2030,590),fill=54); SKY=SKY.filter(ImageFilter.GaussianBlur(140))
rng=random.Random(4404); noise=Image.new('L',(160,90)); noise.putdata([rng.randrange(256) for _ in range(14400)])
noise=noise.resize(SIZE,R.BICUBIC).filter(ImageFilter.GaussianBlur(47)); v=np.asarray(noise).astype(np.float32); yy=np.arange(H)[:,None]
FOG=Image.fromarray((np.clip((v-85)*.28,0,18)*np.exp(-((yy-540)/250)**2)).astype(np.uint8))
RAIN=[(rng.randrange(-150,2350),rng.randrange(1400),rng.choice((3,4,5)),rng.choice((11,17,26,38)),rng.randrange(35,96),1 if i<290 else 2) for i in range(345)]
SPLASHES=[(rng.randrange(180,1870),rng.randrange(795,1060),rng.random()) for _ in range(80)]
if __name__=='__main__': main()
