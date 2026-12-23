"""The land past the yard, from the 1998 aerial photo: fields, woods and cows.
Inside the photo's edges the woods and fields are traced. Outside them they are a guess in the same style."""
import json,math,os,numpy as np
from pathlib import Path
from PIL import Image,ImageDraw
from scipy.ndimage import map_coordinates,gaussian_filter as gf
from scipy.spatial import cKDTree
R=os.environ.get('HOUSE') or str(Path(__file__).resolve().parents[2])+'/'
FLO=np.array([-20000.,-18000.]);FSP=48000.;FN=1024
def noise(n,cells,seed):
    r=np.random.default_rng(seed).random((cells+3,cells+3));g=(np.arange(n)+.5)/n*cells+1;Y,X=np.meshgrid(g,g,indexing='ij');return map_coordinates(r,[Y,X],order=3,mode='nearest')
def fbm(n,c,seed):return .5*noise(n,c,seed)+.28*noise(n,c*2,seed+1)+.15*noise(n,c*4,seed+2)+.07*noise(n,min(c*8,n//2),seed+3)
def poly(P,lo,span,n):
    im=Image.new('L',(n,n));ImageDraw.Draw(im).polygon([((x-lo[0])/span*n,(y-lo[1])/span*n) for x,y in P],fill=1);return np.asarray(im).astype(bool)
# traced on the flattened photo
BIG=[(4300,1200),(4600,6000),(5200,10500),(6200,12600),(8200,11700),(10700,11300),(10900,8600),(10300,6500),(10700,3200),(8500,900),(6500,-900),(4400,-900)]   # green field east of the woods
TAN=[(-7000,4600),(1200,4700),(1700,8200),(1500,10600),(200,13000),(-7000,13500)]                                  # pale field to the north
PAST=[(-7000,-900),(1300,-900),(1500,2600),(1200,4700),(-7000,4600)]                                               # cow pasture
STRIP=[(1200,2600),(4000,2600),(4600,6000),(5000,10500),(4300,13500),(2600,13500),(1800,9000)]                     # rough land with scattered trees
CROP=[(-15000,-1290),(9000,-1290),(9000,-3300),(-3500,-2830),(-15000,-2700)]
RED=[(-15000,-2700),(-3500,-2830),(9000,-3300),(9000,-7200),(-15000,-7000)]
FAR1=[(17500,11500),(24500,10600),(27500,14500),(28000,18500),(23500,18800),(21500,16500),(18000,14500)]           # clearings in the far woods
def far_map():
    n=FN;Y,X=np.meshgrid(FLO[1]+(np.arange(n)+.5)/n*FSP,FLO[0]+(np.arange(n)+.5)/n*FSP,indexing='ij');f=lambda P:poly(P,FLO,FSP,n)
    big,tan,past,strip,crop,red,far1=map(f,(BIG,TAN,PAST,STRIP,CROP,RED,FAR1));known=big|tan|past|strip|crop|red|far1
    ang=np.arctan2(Y,X-200);d=np.hypot(X-200,Y);g=fbm(n,9,5);h=fbm(n,22,9)
    # guess where the photo does not reach: open fields near the farm, woods past them with clearings
    lim=11500+7000*(g-.5)*2;wood=~known&((d>lim)|((X>10300)&(Y>-1500)&(d>9500))|((Y>12300)))&~((h>.62)&(d>15000));wood|=(Y<-7000)&(Y<-7600+3000*(g-.5))&(h<.66)
    wood&=~((Y>-1330)&(Y<-880))
    c=np.zeros((n,n,3))+[146,146,98]
    alt=np.where((g*3.7%1)[...,None]>.5,np.array([164,152,108]),np.array([128,142,86]))
    c[:]=alt
    for m,k in((big,[112,134,88]),(tan,[172,160,112]),(past,[160,147,104]),(strip,[158,140,108]),(crop,[92,108,58]),(red,[168,104,78]),(far1,[178,164,132]),(wood,[46,58,36])):c[m]=k
    c*=(.86+.28*fbm(n,60,3))[...,None];c=np.stack([gf(c[...,k],.8) for k in range(3)],-1)
    return c.clip(0,255).astype('u1'),wood,strip
# read off two photos and dropped onto the ground: the bare barnyard of 1976, and the swept yard outside the white stones in the 1950s.
# The swept yard's far side is out of the picture, so its south edge is a guess.
# So is the barnyard's south side, past the edge of the picture
LOT=[(-2319,515),(-2341,418),(-2368,302),(-2387,181),(-2430,-60),(-2350,-215),(-2060,-300),(-1705,-245),(-1570,-194),(-1577,21),(-1193,384),(-1425,425),(-1893,507),(-2192,533)]
SWEPT=[(-151,-359),(-56,-341),(112,-325),(194,-344),(440,-335),(470,-600),(300,-760),(-100,-760),(-300,-600)]
def trees():
    """x, y, height, and how fine: 1 seen from the yard, 0 far off"""
    c,wood,strip=far_map();rng=np.random.default_rng(4);px=FSP/FN;out=[]
    from scipy.ndimage import distance_transform_edt as edt
    depth=edt(wood)*px
    def scatter(m,step,keep):
        g=np.arange(0,FSP,step);X,Y=np.meshgrid(g,g);X=X+rng.uniform(-.45,.45,X.shape)*step;Y=Y+rng.uniform(-.45,.45,Y.shape)*step;i=np.clip((X/px).astype(int),0,FN-1);j=np.clip((Y/px).astype(int),0,FN-1);ok=m[j,i]&(rng.random(X.shape)<keep(X+FLO[0],Y+FLO[1],j,i));return X[ok]+FLO[0],Y[ok]+FLO[1]
    dist=lambda x,y:np.hypot(x-200,y)
    # the front edge of the woods is what you see from the farm. Behind it only the tops show, from the air
    x,y=scatter(wood&(depth<1100),250,lambda x,y,j,i:np.where(dist(x,y)<15500,.8,np.where(dist(x,y)<22000,.16,.06)));out.append(np.stack([x,y,rng.uniform(430,820,len(x)),np.zeros(len(x))],1))
    x,y=scatter(wood&(depth>=1100),620,lambda x,y,j,i:np.where((x>-3000)&(y>-2000)&(dist(x,y)<26000),.8,.12));out.append(np.stack([x,y,rng.uniform(620,900,len(x)),np.full(len(x),-1.)],1))
    s=fbm(FN,30,21);x,y=scatter(strip,330,lambda x,y,j,i:np.where(s[j,i]>.52,.62,.13)*np.where(y<5200,1.5,1));out.append(np.stack([x,y,rng.uniform(220,640,len(x)),np.ones(len(x))],1))
    # the woods beside and behind the house, thinned where the model already has trees
    g=np.arange(1500,4200,235.);X,Y=np.meshgrid(g,np.arange(-300,2700,235.));X=X+rng.uniform(-90,90,X.shape);Y=Y+rng.uniform(-90,90,Y.shape);ok=(X>1650+.18*np.abs(Y-1000))&(rng.random(X.shape)<.72);x,y=X[ok],Y[ok];out.append(np.stack([x,y,rng.uniform(330,680,len(x)),np.ones(len(x))],1))
    return np.concatenate(out)
def near_masks(n,lo,span):
    """crop, plowed soil, and how dry the pasture is, read from the photo's colors"""
    f=lambda P:poly(P,lo,span,n).astype(float);D=json.load(open(R+'data.json'));s=[s for s in D['shots'] if s['id']=='aerial620'][0];im=np.asarray(Image.open(R+s['img']).convert('RGB')).astype(float);k=im.shape[1]/s['w'];x,y,z,yaw,pit,rol,fl=s['cam']
    cp,sp,cy,sy=math.cos(pit),math.sin(pit),math.cos(yaw),math.sin(yaw);fw=np.array([-sy*cp,cy*cp,sp]);r=np.array([cy,sy,0]);u=np.array([sy*sp,-cy*sp,cp]);a,b=math.cos(rol),math.sin(rol);Rr=a*r+b*u;Up=-b*r+a*u
    X,Y=np.meshgrid(lo[0]+(np.arange(n)+.5)/n*span,lo[1]+(np.arange(n)+.5)/n*span);d=np.stack([X,Y,0*X],-1)-[x,y,z];w=d@fw;px=s['w']/2+fl*(d@Rr)/w;py=s['h']/2-fl*(d@Up)/w;ok=(w>0)&(px>4)&(px<s['w']-5)&(py>4)&(py<s['h']-5)
    c=np.stack([map_coordinates(im[...,q],[py*k,px*k],order=1,mode='nearest') for q in range(3)],-1);lum=c.mean(-1);good=ok&(lum>70)&(lum<215)&(Y>-900)&(X<1500)&(Y>-300)|(ok&(lum>70)&(lum<200)&(Y>-900)&(X<-1200))
    warm=((c[...,0]-c[...,1])/np.maximum(lum,1)).clip(-.2,.3);W=gf(good.astype(float),14*n/1024);v=gf(np.where(good,warm,0),14*n/1024)/np.maximum(W,1e-3);lohi=np.percentile(v[W>.3],[8,92]);dry=np.where(W>.05,((v-lohi[0])/(lohi[1]-lohi[0])).clip(0,1),.45);dry=gf(dry,6*n/1024)
    return f(CROP)*(Y<-1400),f(RED),dry,np.maximum(f(LOT),f(SWEPT))
def cow(pose,seed):
    """one cow facing +x, feet at z 0, about 82 long and 52 high. Built as a smooth blend of rounded rods, then meshed"""
    rng=np.random.default_rng(seed);g=2.9;graze=pose==1
    neck=[(26,0,40),(38,0,30 if graze else 47)];head=[(43,0,11),(50,0,3.5)] if graze else [(44,0,50),(54,0,44)]
    rods=[((-24,0,37),(20,0,36),13.5,13),((-20,0,33),(14,0,31),12,12.5),((-29,0,41),(-24,0,39),9,10),((18,0,38),neck[1],10,6.2),(neck[1],head[0],6.4,5.2),(head[0],head[1],5.2,3.4),((-34,0,43),(-37,0,17),1.7,2.1)]
    for sx in(-25,17):
        for sy in(-7,7):k=rng.uniform(-3,3);rods+=[((sx,sy,28),(sx+k*.4+(1.5 if sx<0 else 0),sy*.95,15),5.6 if sx<0 else 4.6,3.0),((sx+k*.4+(1.5 if sx<0 else 0),sy*.95,15),(sx+k,sy*.95,1.5),2.7,2.6)]
    for sy in(-1,1):rods.append(((head[0][0]-1,sy*4,head[0][2]+3),(head[0][0]-2,sy*9.5,head[0][2]+3.5),2.4,1.6))
    lo=np.array([-44,-20,-3.]);N=(np.array([106,40,64])/g).astype(int);P=np.stack(np.meshgrid(*[lo[i]+np.arange(N[i])*g for i in range(3)],indexing='ij'),-1);F=np.full(P.shape[:3],1e3)
    for a,b,ra,rb in rods:
        a,b=np.array(a,float),np.array(b,float);ab=b-a;t=((P-a)@ab/(ab@ab)).clip(0,1);d=np.linalg.norm(P-a-t[...,None]*ab,axis=-1)-(ra+(rb-ra)*t);k=3.;h=np.maximum(k-np.abs(F-d),0)/k;F=np.minimum(F,d)-h*h*k*.25
    return nets(F,lo,g)
def nets(F,lo,g):
    s=F<0;N=s.shape;cor=[(i,j,k) for i in(0,1) for j in(0,1) for k in(0,1)];S=lambda A,c:A[c[0]:N[0]-1+c[0],c[1]:N[1]-1+c[1],c[2]:N[2]-1+c[2]]
    q=np.zeros((N[0]-1,N[1]-1,N[2]-1,3));m=np.zeros(q.shape[:3])
    for a in cor:
        for ax in range(3):
            if a[ax]:continue
            b=list(a);b[ax]=1;fa,fb=S(F,a),S(F,b);x=(fa<0)!=(fb<0);t=np.where(x,fa/np.where(x,fa-fb,1),0);p=np.array(a,float)+0*q;p[...,ax]+=t;q+=p*x[...,None];m+=x
    act=m>0;idx=-np.ones(act.shape,int);idx[act]=np.arange(act.sum());ii=np.argwhere(act);V=lo+(ii+q[act]/m[act][:,None])*g;T=[]
    for ax in range(3):
        o=[i for i in range(3) if i!=ax];A=np.moveaxis(s,ax,0);e=np.argwhere(A[:-1]!=A[1:]);e=e[(e[:,1]>0)&(e[:,2]>0)&(e[:,1]<A.shape[1]-1)&(e[:,2]<A.shape[2]-1)];I=np.moveaxis(idx,ax,0);c=[I[e[:,0],e[:,1]-du,e[:,2]-dv] for du,dv in((1,1),(0,1),(0,0),(1,0))];flip=A[e[:,0],e[:,1],e[:,2]]^(ax==1);c=np.stack(c,1);c=np.where(flip[:,None],c,c[:,::-1]);T+=[c[:,[0,1,2]],c[:,[0,2,3]]]
    return V[np.concatenate(T)]
if __name__=='__main__':
    c,w,s=far_map();t=trees();print('trees',len(t),[int((t[:,3]==k).sum()) for k in(-1,0,1)])
    im=Image.fromarray(c);d=ImageDraw.Draw(im)
    for x,y,h,k in t:a=(x-FLO[0])/FSP*FN;b=(y-FLO[1])/FSP*FN;d.point((a,b),fill=(255,60,60) if k==1 else (30,240,120) if k==0 else (20,30,20))
    im.transpose(1).save('farmap.png');a=near_masks(1024,(-3850.,-3500.),7000.);Image.fromarray((np.stack(a,-1)[::-1]*255).astype('u1')).save('near.png')
    for p in(0,1):
        P=cow(p,1);print('cow',len(P),P.reshape(-1,3).min(0).round(),P.reshape(-1,3).max(0).round());n=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]);print('outward',((P.mean(1)-[-3,0,36])*n).sum(1).mean()>0)
