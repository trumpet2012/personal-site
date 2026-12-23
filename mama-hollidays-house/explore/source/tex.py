# Tileable surface textures. A = data (r: brightness, g: second color brightness, b: how much second color). N = normal xy + roughness.
import numpy as np,sys,os
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter as gf
from PIL import Image,ImageDraw,ImageFilter
from concurrent.futures import ProcessPoolExecutor
S=1024;O=sys.argv[1];os.makedirs(O,exist_ok=True)
Y,X=np.mgrid[0:S,0:S]/S
def fft(seed,beta=2.,lo=1,hi=400,ax=1.,ay=1.):
    r=np.random.default_rng(seed);fy=np.fft.fftfreq(S)*S;fx=np.fft.rfftfreq(S)*S;k=np.hypot(fx[None]*ax,fy[:,None]*ay);k[0,0]=1
    a=np.where((k>=lo)&(k<=hi),k**(-beta/2-.5),0)*(1/np.sqrt(ax*ay));n=np.fft.irfft2(a*np.exp(2j*np.pi*r.random(a.shape)),(S,S));n-=n.mean();return n/n.std()
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
cl=lambda x:np.clip(x,0,1)
def cells(seed,n,sx,sy,warp=None):
    r=np.random.default_rng(seed);p=r.random((n,2));q=np.concatenate([(p+[i,j]) for i in(-1,0,1) for j in(-1,0,1)]);ids=np.tile(np.arange(n),9)
    x,y=(X,Y) if warp is None else (X+warp[0],Y+warp[1]);t=cKDTree(q*[sx,sy]);d,i=t.query(np.stack([x*sx,y*sy],-1).reshape(-1,2),k=2,workers=2);return d[:,0].reshape(S,S),d[:,1].reshape(S,S),ids[i[:,0]].reshape(S,S)
def save(n,r,g,b,h,rough,k):
    # h in units of texels
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))/2*k;dy=(np.roll(h,-1,0)-np.roll(h,1,0))/2*k;l=np.sqrt(dx*dx+dy*dy+1)
    im=lambda *c:Image.fromarray((cl(np.stack([np.broadcast_to(x,(S,S)) for x in c],-1))*255+.5).astype('u1')[::-1])
    im(r/2,g/2,b).save(f'{O}/{n}_a.jpg',quality=88,subsampling=0);im(-dx/l*.5+.5,-dy/l*.5+.5,rough).save(f'{O}/{n}_n.jpg',quality=90,subsampling=0);return n
def wood():  # painted board, grain along u, flaking
    gr=fft(1,1.2,2,500,6,.35);fine=fft(2,.6,20,500,9,.5);mac=fft(3,2.2,1,20);p=fft(4,1.5,3,260,2.6,.8)*.75+gr*.45+mac*.55
    peel=sm(1.05,1.22,p);edge=sm(.93,1.05,p)-peel;crack=sm(1.7,2.3,fft(5,.7,8,500,14,.35))
    r=1+.035*mac+.02*gr+.05*edge-.30*crack*(1-peel);g=1+.17*gr+.10*fine-.35*sm(1.2,2.2,-gr)
    h=.9*(1-peel)+.16*gr+.07*fine-.8*crack+.35*edge;return save('wood',r,g,peel*.92,h,.52+.36*peel+.05*mac,1.3)
def brick():
    NX,NY=8,24;v=Y*NY;row=np.floor(v).astype(int);u=X*NX+.5*(row%2);c=np.floor(u).astype(int)%NX;R=np.random.default_rng(8);t=R.random((NY,NX));t2=R.random((NY,NX));off=R.normal(0,1,(NY,NX,2))
    w1=fft(9,1.6,4,200)*.010;fx=(u%1-.5)*7.3+off[row%NY,c,0]*.05+w1*7;fy=(v%1-.5)*2.32+off[row%NY,c,1]*.04+w1*7
    d=np.minimum(3.65-.20-np.abs(fx),1.16-.19-np.abs(fy));m=1-sm(-.03,.09,d);n=fft(10,1.1,6,500);pit=sm(1.5,2.4,fft(11,.6,30,400));big=fft(12,2,2,24)
    r=(.74+.44*t[row%NY,c]+.10*big+.09*n-.2*pit);dark=t2[row%NY,c]>.90;r=np.where(dark,r*.50,r)
    g=1+.10*n+.1*big;h=2.6*sm(0,.30,d)*(1-m)+.32*n*(1-m)+.35*n*m-.9*pit*(1-m);return save('brick',r,g,m,h,.86+.06*n,.9)
def tin():  # sheet roof, seams and ribs are run up the slope (v)
    st=fft(20,1.3,1,300,.5,5);mac=fft(21,2.2,1,24);f=fft(22,1.0,10,480);sp=sm(1.6,2.3,fft(23,1.1,12,300))
    rust=sm(.95,1.75,mac*.62+st*.55+f*.22);r=1+.07*st+.06*mac+.02*f-.12*sp;g=1+.22*f+.22*st+.12*mac
    u=X*8;rib=np.exp(-((u%1-.5)/.045)**2)+.45*np.exp(-((u*2%1-.5)/.05)**2)*0;h=0*rib+.10*f*(rust*1.6+.12)+.5*mac
    return save('tin',r,g,np.maximum(rust*.75,sp*.35),h,.42+.40*rust+.05*st,1.)
def bark():  # furrowed oak bark, long plates up v, with pale lichen
    wx=fft(30,2.2,1,30)*.012;wy=fft(31,2.2,1,30)*.02;d1,d2,i=cells(32,560,3.1,1.,(wx,wy));e=(d2-d1);e=e/np.percentile(e,95)
    d3,d4,j=cells(33,2600,1.9,1.,(wx*.6,wy*.6));e2=(d4-d3);e2=e2/np.percentile(e2,95);n=fft(34,1.1,8,500,1.6,.8);mac=fft(35,2,1,18)
    fur=sm(.02,.42,e);h=6.5*fur**.8+1.9*sm(0,.5,e2)*fur+.75*n*fur;t=np.random.default_rng(36).random(560)[i]
    lich=sm(.75,1.5,fft(37,1.7,4,120)*.8+fft(38,1.2,20,400)*.5+.25*mac)*sm(.35,.8,fur)
    r=(.30+.62*fur+.22*(t-.5)*fur+.13*n*fur+.08*mac);return save('bark',r,1+.12*n,lich*.72,h,.93+0*n,1.05)
def soil(): # sandy drive: fine sand, small stones, damp patches
    a=fft(40,1.0,6,500);mac=fft(41,2,1,20);d,_,i=cells(42,2600,1,1);rad=np.random.default_rng(43).random(2600)**3*.0068+.0012;t=np.random.default_rng(44).random(2600)[i];st=1-sm(.75,1.05,d/rad[i])
    r=1+.09*a+.10*mac;r=r*(1-st)+st*(.62+.75*t);org=sm(1.2,2.,fft(45,1.2,14,400));h=.55*a+.7*mac+3.0*st*np.sqrt(cl(1-(d/rad[i]/1.05)**2));return save('soil',r,.8+.2*a,org*.55,h,.94+0*a,1.)
def thatch(): # short lawn seen from above: soil, dead thatch and green blades
    r0=np.random.default_rng(50);W=Image.new('RGB',(S*2,S*2),(70,70,20));d=ImageDraw.Draw(W);H=Image.new('L',(S*2,S*2),20);e=ImageDraw.Draw(H)
    for k in range(46000):
        x,y=r0.random(2)*S*2;a=r0.random()*6.283;l=r0.uniform(14,46);f=k/46000;dead=r0.random()<.5-.3*f;v=int((60+110*f)*(.75+.5*r0.random()));v=min(255,v);c=(v,min(255,int(v*.9)),235 if dead else 8);z=int(40+190*f*r0.uniform(.7,1))
        for ox in(-S*2,0,S*2):
            for oy in(-S*2,0,S*2):
                if -50<x+ox<S*2+50 and -50<y+oy<S*2+50:
                    p=[(x+ox,y+oy),(x+ox+np.cos(a)*l,y+oy+np.sin(a)*l)];d.line(p,fill=c,width=3);e.line(p,fill=z,width=3)
    A=np.asarray(W.resize((S,S),Image.LANCZOS)).astype(float)[::-1]/255;h=np.asarray(H.resize((S,S),Image.LANCZOS)).astype(float)[::-1]/255;return save('thatch',A[...,0]*2.0,A[...,1]*2.0,A[...,2],h*5,.9+0*h,.8)
def asphalt():
    d,_,i=cells(60,9000,1,1);t=np.random.default_rng(61).random(9000)[i];st=1-sm(.35,.75,d*95);n=fft(62,1,8,500);mac=fft(63,2,1,16);cr=sm(2.2,2.7,-np.abs(fft(64,2.2,2,60))*9+3)
    return save('asphalt',.78+.10*n+.09*mac+.55*st*(t-.25)-.35*cr,1+0*n,0*n,1.6*st+.35*n-2.*cr,.90-.1*st,1.)
def shingle(): # 3-tab laps: v up the slope, 10 courses, 6 tabs
    v=Y*12;row=np.floor(v).astype(int);R=np.random.default_rng(70);sh=R.random(12);u=X*8+sh[row%12]*3;c=np.floor(u).astype(int)%8;t=R.random((12,8));t2=R.random((12,8));q=np.floor(u*2.0+sh[row%12]).astype(int)%16;t3=R.random((12,16));n=fft(71,.5,40,512);mac=fft(72,2,1,16)
    f=v%1;gap=(1-sm(.0,.03,np.minimum(u%1,1-u%1)))*sm(.0,.05,f)*0+(1-sm(0,.035,np.minimum(u%1,1-u%1)));lap=1-sm(0,.10,f)
    r=(.72+.30*t[row%12,c]+.22*t3[row%12,q]+.13*n+.05*mac)*(1-.42*lap)*(1-.4*gap);h=3.2*(1-f)*(1-gap)+.5*n+1.2*t2[row%12,c];return save('shingle',r,1+0*n,0*n,h,.95+0*n,.9)
def plain():
    n=fft(80,1.2,4,400);mac=fft(81,2,1,20);chip=sm(2.0,2.4,fft(82,1.5,8,200));return save('plain',1+.03*n+.05*mac,1+.1*n,chip*.5,.12*n-.4*chip,.55+.05*mac+.2*chip,1.)
def litter(): # brown oak leaves on sand
    r0=np.random.default_rng(90);M=S*2;W=Image.new('RGB',(M,M),(105,90,0));d=ImageDraw.Draw(W);H=Image.new('L',(M,M),10);e=ImageDraw.Draw(H)
    for k in range(5200):
        x,y=r0.random(2)*M;a=r0.random()*6.283;l=r0.uniform(26,58);w=l*r0.uniform(.16,.26);v=int(r0.uniform(70,215));z=int(30+200*k/5200);ca,sa=np.cos(a),np.sin(a);sh=[(-1,0),(-.5,.45),(.2,.95),(.7,.8),(1,.0),(.7,-.8),(.2,-.95),(-.5,-.45)]
        for ox in(-M,0,M):
            for oy in(-M,0,M):
                if -70<x+ox<M+70 and -70<y+oy<M+70:
                    P=[(x+ox+ca*l*.5*p-sa*w*q,y+oy+sa*l*.5*p+ca*w*q) for p,q in sh];d.polygon(P,fill=(v,v,255));e.polygon(P,fill=z);d.line([P[0],P[4]],fill=(int(v*.6),int(v*.6),255),width=2)
    A=np.asarray(W.resize((S,S),Image.LANCZOS)).astype(float)[::-1]/255;h=gf(np.asarray(H.resize((S,S),Image.LANCZOS)).astype(float)[::-1]/255,.7,mode='wrap');return save('litter',A[...,0]*2,A[...,1]*2,A[...,2],h*4.5,.88+0*h,.8)
def leaves(): # 2x2 sprigs: two oak, one shrub, one needle/fern
    M=2048;W=Image.new('RGBA',(M,M),(0,0,0,0));r0=np.random.default_rng(100)
    def leaf(d,x,y,a,l,w,v,sh):
        ca,sa=np.cos(a),np.sin(a);P=[(x+ca*l*p-sa*w*q,y+sa*l*p+ca*w*q) for p,q in sh];b=int(118*v);d.polygon(P,fill=(b,b,b,255));Q=[(x+ca*l*p-sa*w*q,y+sa*l*p+ca*w*q) for p,q in sh if q>=0];d.polygon(Q,fill=(int(b*1.13),)*3+(255,));d.line([(x,y),(x+ca*l,y+sa*l)],fill=(int(b*1.35),)*3+(255,),width=3)
    oak=[(0,0),(.25,.28),(.5,.55),(.75,.95),(.92,.7),(1,0),(.92,-.7),(.75,-.95),(.5,-.55),(.25,-.28)];ov=[(0,0),(.2,.7),(.5,1),(.8,.65),(1,0),(.8,-.65),(.5,-1),(.2,-.7)]
    for t in range(4):
        T=Image.new('RGBA',(M//2,M//2),(0,0,0,0));d=ImageDraw.Draw(T);H=M//2
        def twig(x,y,a,n,L):
            for k in range(n):
                nx,ny=x+np.cos(a)*L,y+np.sin(a)*L;d.line([(x,y),(nx,ny)],fill=(74,62,50,255),width=6);x,y=nx,ny;a+=r0.normal(0,.12)
                if t<3:
                    for s in(-1,1):
                        if r0.random()<.93:
                            l=r0.uniform(78,122)*(1 if t<2 else .78);leaf(d,x,y,a+s*r0.uniform(.55,1.15),l,l*(.17 if t<2 else .26),r0.uniform(.72,1.18),oak if t<2 else ov)
                else:
                    for s in(-1,1):
                        l=150*(1-k/n)*1.0+34;leaf(d,x,y,a+s*1.15,l,8.5,r0.uniform(.8,1.15),ov)
            if t<3:leaf(d,x,y,a,130*(1 if t<2 else .62),24,1.1,oak if t<2 else ov)
        if t<3:
            for b in range(15):
                f=(b%5-2)/2;x0=H/2+f*H*.10;y0=H*(.95-.27*(b//5));a=-np.pi/2+f*(.95+.18*(b//5))+r0.normal(0,.10);twig(x0,y0,a,int(round((5.2-1.3*(b//5))*(1-.22*abs(f)))),H*.098)
        else:
            for b in range(5):twig(H/2,H*.96,-np.pi/2+(b-2)*.34,17,H*.050)
        W.paste(T,((t%2)*H,(t//2)*H))
    W=W.resize((S,S),Image.LANCZOS);a=np.asarray(W).astype(float);c=a[...,:3].copy();al=a[...,3:]/255
    k=al.copy();q=c*al
    for s in(2,6,18,50):
        qb=np.stack([gf(q[...,i],s) for i in range(3)],-1);kb=gf(k[...,0],s)[...,None];f=al<.5;c=np.where(f&(kb>1e-3),qb/np.maximum(kb,1e-3),c) if s==2 else np.where((al<.02)&(kb>1e-3)&(gf(k[...,0],2)[...,None]<1e-3),qb/np.maximum(kb,1e-3),c)
    Image.fromarray(np.concatenate([c,a[...,3:]],-1).clip(0,255).astype('u1')).save(f'{O}/leaves.webp',quality=88,exact=True);return 'leaves'
if __name__=='__main__':
    with ProcessPoolExecutor(5) as e:
        for f in [e.submit(g) for g in (wood,brick,tin,bark,soil,thatch,asphalt,shingle,plain,litter,leaves)]:print(f.result(),end=' ',flush=True)
    N='wood brick tin bark soil thatch asphalt shingle plain litter'.split();W=Image.new('RGB',(6*340,4*340))
    for i,n in enumerate(N):
        for j,s in enumerate('an'):W.paste(Image.open(f'{O}/{n}_{s}.jpg').resize((336,336)),((i%3*2+j)*340,i//3*340))
    L=Image.open(f'{O}/leaves.webp').resize((676,336));W.paste(L,(680,1020),L);W.save('texsheet.jpg',quality=88)
