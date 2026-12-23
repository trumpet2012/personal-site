"""The design -> model.json (triangles) and data.json (parts, colors, stages, photos and cameras).

    python build.py <folder>

The folder is where both files go. Needs numpy. Does not need the 3D Builds program."""
import base64,gzip,json,re,sys
from pathlib import Path
import numpy as np
from shapes import ASM,BODIES,DESIGN,PROJECT,SHAPES,is_mesh,out_of_date,source
OUT=Path(sys.argv[1]);UNIT=1.15  # one model unit is 1.15 inches
NOT_DRAWN=('earth_base','y00_dark_bricks')  # the block under the land, and the dark bricks, because the page draws its own brick pattern
LEAF={'y50_vine','y50_shrubs','oak_leaves_dark','oak_leaves_light','trees_leaves','treeline','bushes','grass_tufts','y00_shrubs','y00_ferns','y00_evergreen'}
# Surfaces the page can draw: 0 plain, 1 brick, 2 boards, 3 tin, 4 grass, 5 dirt, 6 bark, 7 leaves, 8 bare wood, 9 glass, 11 fallen leaves, 12 see-through insect screen, 13 shingles.
# The old farm's parts get theirs from the first pattern that fits their title. The brick house's parts are listed by name, and the rest of them are plain.
SURFACE=[(0,r'^whitewash'),(11,r'fallen leaves'),(6,r'bark furrows|oak trunk'),(7,r'leaves|bushes|treeline|trees behind|trees and scrub|tufts|shrubs|^vine on'),(1,r'brick|chimney top'),(9,r'glass|pale blinds'),(6,r'tree trunks|brush pile'),(3,r'white sheets|awning(?!.*posts)|roof|rust(?!y wire)|tin\b|tank(?! stand)|bin\b'),(8,r'shelter posts|trellis|poles'),(2,r'wall|gable|corner boards|skirting|boards over|shed\b'),(4,r'grass|pasture|field|crop'),(5,r'dirt|drive|road|bank|rows|earth'),(8,r'post|beam|step|rail|table|fence(?! wire)|barn|floor|pen\b')]
Y00_SURFACE={'y00_roofs':13,'y00_brick_walls':1,'y00_brick_gable':1,'y00_sills':1,'y00_oak_ring':1,'y00_window_glass':9,'y00_door_glass':9,'y00_shed_east_roof':3,'y00_drive':5,'y00_shrubs':7,'y00_ferns':7,'y00_evergreen':7,'y00_porch_screens':12,
    'y00_frame_studs':8,'y00_frame_sheets':8,'y00_frame_under':8,'y00_frame_boards':8,'y00_frame_trusses':8,'y00_frame_sand':5,'y00_frame_dirt':5}
# The brick house has its own axes. Where their origin sits on the farm, and how far they turn
Y00_PLACE=[-198.21791521101528,86.71774207664754,38.23896333326248,-0.02097791664308654]
# Lapped boards: height of the first groove and the space between grooves, to color the grooves darker
LAPS=dict(siding_west=(30,4.4),siding_east=(35.5,4.4),siding_wing=(33.5,4.4),siding_return=(31,4.4),siding_north=(33,4.4),siding_backporch=(33,4.4),siding_backroom=(33,5.45),siding_shed=(33,4.4),siding_front=(44,4.4))
def surface(name,title):
    if name.startswith('y00_'):return Y00_SURFACE.get(name,0)
    return next((k for k,words in SURFACE if re.search(words,title.lower())),0)
def read_stl(b):
    n=int(np.frombuffer(b,'<u4',1,80)[0]);return np.frombuffer(b,[('normal','<3f4'),('at','<9f4'),('attr','<u2')],n,84)['at'].reshape(-1,3,3).astype(float)
def triangles(body,part):
    """in model units, where the assembly puts them"""
    if is_mesh(part):t=read_stl(base64.b64decode((PROJECT/f'{part}.stl.txt').read_text()))/UNIT  # inches
    else:t=read_stl((SHAPES/f'{body}.stl').read_bytes())/25.4/UNIT  # mm
    # the windows and the east chimney are drawn round their own origin, and their seat says where they go
    seat=re.search(r'frame %s_seat = place\(origin: \[(.*?)\], z: \[(.*?)\], x: \[(.*?)\]'%re.sub('_(glass|bars)$|_cap(?=_east$)','',body),ASM)
    if seat:
        o,z,x=(np.array([float(v.split('*')[0]) for v in g.split(',')]) for g in seat.groups());y=np.cross(z,x)
        if body.startswith('chimney'):return t+o  # already turned: the program mirrored it
        t=t[...,:1]*x+t[...,1:2]*y+t[...,2:]*z+o
    if body.startswith('y00_') and body!='y00_evergreen':
        px,py,pz,a=Y00_PLACE;c,s=np.cos(a),np.sin(a);t=np.stack([px+c*t[...,0]-s*t[...,1],py+s*t[...,0]+c*t[...,1],pz+t[...,2]],-1)
        if surface(body,'')==12:  # one face of each sheet, the one toward the yard, so that light passes the screen once
            n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);t=t[n[:,1]-n[:,0]>.9*np.linalg.norm(n,axis=1)]
    return t
part_of=dict(BODIES)
def own_color(body):
    h=re.search(r'color "#(\w+)"',source(part_of[body])).group(1);return np.array([int(h[i:i+2],16) for i in (0,2,4)],float)
def colors(body,t):
    c=np.tile(own_color(body),(len(t),1))
    if body in LAPS:
        z0,step=LAPS[body];h=(t[...,2]-z0)/step;k=np.ceil(h.max(1)-.01);c[(h.min(1)>k-.75/step-.01)&(h.max(1)<k+.01)&(k>0)]=[0x8b,0x91,0x94]
    # worn and worked ground: closer to the ground round it than the part's own color
    if body=='dirt_dark':c=c*.4+own_color('dirt')*.6
    if body=='field':c=c*.4+own_color('grass')*.6
    if body.startswith('y00_') and surface(body,'')==1:c[:]=[140,94,80]  # brick as sampled from the photos, before the page's sunlight
    return np.clip(np.round(c),0,255).astype(int)
stale=out_of_date()
if stale:sys.exit('These parts changed after their triangles were saved. Run shapes.py first (see ../README.md): '+', '.join(b for b,_ in stale))
palette={};bodies=[];corners=[];color_of=[]
for name,part in sorted((bp for bp in BODIES if not bp[0].startswith(NOT_DRAWN)),key=lambda bp:(bp[0] in LEAF,surface(bp[0],'')==12)):  # leaves last, and the see-through screens after the solid parts
    T=triangles(name,part);t=T.reshape(-1,3);lo=t.min(0);sc=np.maximum((t.max(0)-lo)/65535,1e-9);corners.append(np.round((t-lo)/sc).astype('<u2'))
    u,which=np.unique(colors(name,T),axis=0,return_inverse=True);color_of.append(np.array([palette.setdefault(tuple(map(int,x)),len(palette)) for x in u])[which.ravel()].astype('u1'))
    title=re.search(r'part "([^"]+)"',source(part)).group(1)
    if (surface(name,title)==7)!=(name in LEAF):sys.exit(f'{name}: the title "{title}" must name leaves, bushes or shrubs only if the part is in LEAF')  # pack.py draws those as leaf sprays
    bodies.append(dict(name=name,title=title,mat=surface(name,title),n=len(T),lo=lo.tolist(),sc=sc.tolist(),leaf=int(name in LEAF)))
assert len(palette)<256
page=json.loads((DESIGN/'page.json').read_text());names=[b['name'] for b in bodies];eras=[]
for e in page['eras']:
    show,hide=e.pop('show'),e.pop('hide');unknown=set(show+hide)-set(part_of)
    if unknown:sys.exit(f"page.json, stage {e['id']}: no such part: {', '.join(sorted(unknown))}")
    # a part named for a stage shows only where it is listed. Any other part shows unless it is hidden
    on=lambda n:(n in show or not re.match(r'y(50|76|90|95|00)_',n)) and n not in hide
    eras.append({**e,'off':[i for i,n in enumerate(names) if not on(n)]})
raw=np.vstack(corners).tobytes()+np.concatenate(color_of).tobytes();tris=sum(b['n'] for b in bodies)
(OUT/'model.json').write_text(json.dumps({'gzip_base64':base64.b64encode(gzip.compress(raw,9,mtime=0)).decode()}))
(OUT/'data.json').write_text(json.dumps(dict(eras=eras,tris=tris,palette=[list(k) for k in palette],bodies=bodies,shots=page['shots'],more=page['more'])))
print(tris,'triangles',len(bodies),'parts',len(palette),'colors')
