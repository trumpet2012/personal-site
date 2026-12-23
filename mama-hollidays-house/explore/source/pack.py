import json,gzip,base64,numpy as np,sys,struct
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter as gf
import os;from pathlib import Path;R=os.environ.get('HOUSE') or str(Path(__file__).resolve().parents[2])+'/';import land
D=json.load(open(R+'data.json'));raw=gzip.decompress(base64.b64decode(json.load(open(R+'model.json'))['gzip_base64']));n=D['tris']
Q=np.frombuffer(raw[:n*18],'<u2').reshape(-1,3,3);CI=np.frombuffer(raw[n*18:],'u1');PAL=np.array(D['palette'],float)
E=D['eras'];B=D['bodies'];rng=np.random.default_rng(5);o=0
CL=dict(plain=0,wood=1,brick=2,tin=3,bark=4,soil=5,thatch=6,asphalt=7,shingle=8,litter=9,glass=10,screen=11,dirt=5);M2C={0:0,1:2,2:1,3:3,4:6,5:5,6:4,8:1,9:10,11:9,12:11,13:8}
TILE={0:60,1:92,2:58.4,3:120,8:64}
groups={};leaf={};ground=[]
def creased(P,cos=.72):
    N=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]);l=np.linalg.norm(N,axis=1);ok=l>1e-9;N=np.where(ok[:,None],N/np.maximum(l,1e-9)[:,None],[0,0,1])
    _,v=np.unique(np.round(P.reshape(-1,3),3),axis=0,return_inverse=True);v=v.ravel();f=np.repeat(np.arange(len(P)),3);od=np.argsort(v,kind='stable');vs=v[od];st=np.flatnonzero(np.r_[True,vs[1:]!=vs[:-1]]);ct=np.diff(np.r_[st,len(vs)])
    out=np.repeat(N,3,0)*l[f][:,None];g=np.repeat(np.arange(len(st)),ct);pos=np.arange(len(vs))-st[g];mx=min(24,ct.max())
    for k in range(1,mx):
        j=pos+k;h=j<ct[g];wrap=np.where(h,j,j-ct[g]);use=ct[g]>k;a=od[use];b=od[(st[g]+wrap)[use]];d=(N[f[a]]*N[f[b]]).sum(1)>cos;out[a]+=np.where(d[:,None],N[f[b]]*l[f[b]][:,None],0)
    q=np.linalg.norm(out,axis=1);return np.where(q[:,None]>1e-9,out/np.maximum(q,1e-9)[:,None],np.repeat(N,3,0)),N,v
def uv(P,N,cls,mat,name,v):
    ax=np.abs(N).argmax(1);F=len(P);a=np.zeros((F,3,2));r=np.full(F,.5)
    if cls in(0,1):
        c=np.stack([v.reshape(-1,3)[:,0]]*2);w=v.reshape(-1,3);k=v.max()+1;g=coo_matrix((np.ones(2*F),(np.r_[w[:,0],w[:,0]],np.r_[w[:,1],w[:,2]])),(k,k));_,lab=connected_components(g,False);lf=lab[w[:,0]];m=lab.max()+1
        lo=np.full((m,3),1e9);hi=-lo
        for j in range(3):np.minimum.at(lo,lf,P[:,j]);np.maximum.at(hi,lf,P[:,j])
        ext=hi-lo;long=ext.argmax(1)
        if mat==2:long=np.where(ext[:,0]>ext[:,1],0,1)
        rr=rng.random(m);r=rr[lf];L=long[lf];ot=rng.random((m,2))[lf]*(1 if mat!=2 else 0)
        for j in range(F and 3):
            for q in range(3):
                s=(ax==j)&(L==q)
                if not s.any():continue
                pl=[i for i in range(3) if i!=j];
                if q in pl:u0=q;v0=[i for i in pl if i!=q][0]
                else:u0,v0=pl
                a[s]=P[s][...,[u0,v0]]
        return a/TILE[cls]+ot[:,None],r
    if cls==2:
        for j,(p,q) in enumerate(((1,2),(0,2),(0,1))):s=ax==j;a[s]=P[s][...,[p,q]]
        return a/[TILE[2],24*2.32],r
    if cls in(3,8):
        z=np.abs(N[:,2]);fx=np.abs(N[:,0])>np.abs(N[:,1]);nz=np.maximum(z,.05)
        u=np.where(fx[:,None],P[...,1],P[...,0]);vs=np.where(fx[:,None],-np.sign(N[:,:1])*P[...,0]/nz[:,None],-np.sign(N[:,1:2])*P[...,1]/nz[:,None]);vs=np.where((z<.25)[:,None],P[...,2],vs);u=np.where((z<.25)[:,None],np.where((np.abs(N[:,0])>np.abs(N[:,1]))[:,None],P[...,1],P[...,0]),u)
        return np.stack([u,vs],-1)/(TILE[cls] if cls==3 else [TILE[8],12*4.9]),r
    return a,r
cutrec=lambda rec,m:{k:v[np.repeat(m,3)] if k=='N' else v[m] for k,v in rec.items()}
# Everything is cut into squares of land, so only what is in view gets drawn
CELL=1700
def cells(C):return np.floor((C[:,0]+700)/CELL).astype(int)*1000+np.floor((C[:,1]+800)/CELL).astype(int)
MOVE={'swing_seat':'swing','yard_windmill':'mill','front_door':'door','front_door_screen':'door','front_door_mesh':'door','y90_front_door':'door','y95_swing_seat':'swing95'}
SKIP={'crop_rows','cows_dark','cows_pale','y00_frame_dirt'}  # the page draws the bare yard of January 2000 itself
herd=[]
for i,b in enumerate(B):
    s=slice(o,o+b['n']);o+=b['n'];P=np.array(b['lo'])+Q[s]*np.array(b['sc']);col=PAL[CI[s]];mask=sum(1<<k for k,e in enumerate(E) if i not in e['off'])
    if b['mat']==7:leaf.setdefault(mask,[]).append((b['name'],P,col));continue
    if b['name'] in SKIP:
        # where each cow stands, from the plain cows in the model
        if b['name'].startswith('cows'):
            C=P.mean(1)[:,:2];g=cKDTree(C).query_pairs(34,output_type='ndarray');_,l=connected_components(coo_matrix((np.ones(len(g)),(g[:,0],g[:,1])),(len(C),len(C))),False)
            for k in range(l.max()+1):
                q=P[l==k].reshape(-1,3);m=q[:,:2].mean(0);w,v=np.linalg.eigh(np.cov((q[:,:2]-m).T));herd.append((*m,q[:,2].min(),np.arctan2(v[1,1],v[0,1]),b['name'][5:],col[l==k].mean(0)))
        continue
    if b['name']=='porch_screens':
        z0,z1=44,118;box=lambda a,c:[[[*a,z0],[*c,z0],[*c,z1]],[[*a,z0],[*c,z1],[*a,z1]]]
        P=np.array(box([1,-70.8],[209,-70.8])+box([244,-70.8],[455,-70.8])+box([1.2,-71],[1.2,-1])+box([454.8,-71],[454.8,-1]),float);col=np.tile([58,60,57],(len(P),1)).astype(float);cls=11
    else:cls=M2C[b['mat']]
    if b['name'] in('road','road_line'):cls=7
    if b['name'] in('oak_bricks','y00_frame_sand'):cls=0
    N3,N,v=creased(P);UV,r=uv(P,N,cls,b['mat'],b['name'],v)
    if cls in(5,6,9) or b['name'] in('road','road_line'):ground.append((b['name'],P,cls,mask))
    new=b['name'].startswith('y00')
    flag=(0 if new or b['name'].startswith(('y50','y95')) else 1)|(2 if b['name'] in('siding_front','front_door_casing','front_door_dark') else 0)
    kind='glass' if cls==10 else 'screen' if cls==11 else 'ground' if cls in(5,6,9,7) else 'solid';rec=dict(P=P,N=N3,c=col,r=r,uv=UV,cls=np.full(len(P),cls|(flag<<8)))
    mv=MOVE.get(b['name'],'')
    ce=cells(P.mean(1)) if not mv else np.zeros(len(P),int)
    for c in np.unique(ce):groups.setdefault((mask,int(c),kind,mv),[]).append(cutrec(rec,ce==c))
# the herd, and the trunks of the trees that stand near enough to see
def put_solid(P,cls,col,r=.5):
    N3,N,v=creased(P,.2);F=len(P);rec=dict(P=P,N=N3,c=np.broadcast_to(np.asarray(col,float),(F,3)).copy(),r=np.full(F,r),uv=P[...,[0,2]]/60,cls=np.full(F,cls));ce=cells(P.mean(1))
    for c in np.unique(ce):groups.setdefault((127,int(c),'solid',''),[]).append(cutrec(rec,ce==c))
print('cows',len(herd));shapes=[land.cow(p,k) for p,k in((0,1),(1,2),(1,3))]
for k,(x,y,z,a,kind,c) in enumerate(herd):
    a+=np.pi*(k%2)+.3*np.sin(k*5.);S=shapes[k%3]*(1+.10*np.sin(k*2.7));P=np.stack([S[...,0]*np.cos(a)-S[...,1]*np.sin(a)+x,S[...,0]*np.sin(a)+S[...,1]*np.cos(a)+y,S[...,2]+z-.3],-1)
    dark=np.array([30,26,25]) if k%3 else np.array([52,33,24]);put_solid(P,0,dark if kind=='dark' else [206,196,178],.5)
wood=land.trees();tr=np.random.default_rng(8)
for x,y,h,k in wood[wood[:,3]==1]:
    a=np.linspace(0,2*np.pi,8);w=h*.021;ring=lambda z,s,dx:np.stack([x+dx+np.cos(a)*w*s,y+np.sin(a)*w*s,np.full(8,z)],-1);d=tr.normal(0,h*.02);L=[ring(-24,1.5,0),ring(h*.1,1,0),ring(h*.8,.4,d)]
    put_solid(np.concatenate([np.stack([p[:-1],p[1:],q[1:]],1) for p,q in zip(L,L[1:])]+[np.stack([p[:-1],q[1:],q[:-1]],1) for p,q in zip(L,L[1:])]),4,[118,102,86])
blob=bytearray();meta=dict(groups=[],leaves=[])
def put(a):
    while len(blob)%4:blob.append(0)
    p=len(blob);blob.extend(a.tobytes());return p
tv=tt=0
for (mask,cell,kind,move),G in sorted(groups.items()):
    P=np.concatenate([g['P'] for g in G]).reshape(-1,3);lo=P.min(0);sc=(P.max(0)-lo)/65535;sc[sc==0]=1e-6;F=len(P)//3
    q=np.round((P-lo)/sc).astype('<u2');cl=np.repeat(np.concatenate([g['cls'] for g in G]),3).astype('<u2');nn=np.round(np.concatenate([g['N'] for g in G])*127).astype('i1');cc=np.repeat(np.concatenate([g['c'] for g in G]),3,0).astype('u1');rr=np.repeat((np.concatenate([g['r'] for g in G])*255).astype('u1'),3);uvs=np.clip(np.round(np.concatenate([g['uv'].reshape(-1,2) for g in G])*1024),-32768,32767).astype('<i2')
    rec=np.zeros(len(P),dtype=[('p','<u2',3),('k','<u2'),('n','i1',4),('c','u1',4),('t','<i2',2)]);rec['p']=q;rec['k']=cl;rec['n'][:,:3]=nn;rec['c'][:,:3]=cc;rec['c'][:,3]=rr;rec['t']=uvs
    u,ix=np.unique(rec,return_inverse=True);ix=ix.ravel().astype('<u4')
    # order the vertices as they are first used
    fi=np.full(len(u),len(ix));np.minimum.at(fi,ix,np.arange(len(ix)));od=np.argsort(fi);rk=np.empty(len(u),'<u4');rk[od]=np.arange(len(u));u=u[od];ix=rk[ix].astype('<u4')
    meta['groups'].append(dict(mask=mask,kind=kind,move=move,lo=lo.tolist(),sc=sc.tolist(),v=put(u),nv=len(u),i=put(ix),ni=len(ix)));tv+=len(u);tt+=F
print('solid',tt,'tris',tv,'verts',len(groups),'groups')
# leaves -> sprays. (share kept, size, sprig)
RULE={'oak_leaves_dark':(.50,11.5,0),'oak_leaves_light':(.52,11.5,1),'trees_leaves':(.62,1.,0),'bushes':(.60,8.0,2),'treeline':(.45,1.,2),'grass_tufts':(0,0,0),'y50_shrubs':(.9,9.5,2),'y50_vine':(1,8,2),'y00_shrubs':(.6,7.5,2),'y00_ferns':(.5,11,3),'y00_evergreen':(1,12,2)}
def add_leaves(mask,out,size=1):
    if not out:return
    A=np.concatenate([rec for _,rec in out]);ce=np.floor((A['p'][:,0]+700)/(CELL*size)).astype(int)*1000+np.floor((A['p'][:,1]+800)/(CELL*size)).astype(int)
    for c in np.unique(ce):
        a=A[ce==c];a=a[rng.permutation(len(a))];p=a['p'][:,:3];lo,hi=p.min(0),p.max(0);meta['leaves'].append(dict(mask=mask,far=size>1,at=put(a),n=len(a),mid=((lo+hi)/2).round(1).tolist(),rad=round(float(np.linalg.norm(hi-lo)/2+a['p'][:,3].max()),1)))
for mask,L in leaf.items():
    out=[]
    for name,P,col in L:
        k,size,var=RULE[name]
        if not k:continue
        C=P.mean(1);ed=np.linalg.norm(P[:,1]-P[:,0],axis=1);print(name,len(P),'edge',np.percentile(ed,[5,50,95]).round(1))
        cell=26 if 'oak' in name or 'tree' in name else 14;t=cKDTree(C);dd,nb=t.query(C,k=min(60,len(C)),workers=4);lm=C[nb].mean(1);nrm=C-lm;nrm/=np.maximum(np.linalg.norm(nrm,axis=1),1e-6)[:,None];big=C-C[t.query(C,k=min(900,len(C)),workers=4)[1][:,::15]].mean(1);big/=np.maximum(np.linalg.norm(big,axis=1),1e-6)[:,None]
        N=.45*nrm+.8*big+[0,0,.35];N/=np.linalg.norm(N,axis=1)[:,None];s=np.sort(rng.permutation(len(C))[:int(len(C)*k)])
        if name=='bushes':q=(C[s,1]<-60)&(C[s,0]<480);s=s[~q|(rng.random(len(s))<.36)]
        near=np.hypot(C[:,0]-228,C[:,1]+100);sz=np.full(len(C),size) if size>1 else np.clip(ed*1.5,13,55)
        rec=np.zeros(len(s),dtype=[('p','<f4',4),('n','i1',4),('c','u1',4)]);jit={'o':(24,9),'b':(9,5),'t':(26,13),'y':(4,2)}[name[0]] if name not in('y00_ferns','treeline') else (0,0);far_=rng.random(len(s))[:,None]**2;rec['p'][:,:3]=C[s]+rng.normal(0,1,(len(s),3))*(jit[1]*(1-far_)+jit[0]*far_)*[1,1,.6]+N[s]*(jit[0]*.35*far_);rec['p'][:,3]=sz[s]*rng.uniform(.8,1.25,len(s));rec['n'][:,:3]=np.round(N[s]*127);rec['n'][:,3]=rng.integers(-127,127,len(s));rec['c'][:,:3]=col[s]*([.60,.70,.74] if name=='bushes' else [1,1,1]);rec['c'][:,3]=var if var!=0 or 'oak' in name else rng.integers(0,2,len(s))
        if name[0] in 'ot':  # drop small tufts that hang in the air on their own
            from scipy.ndimage import label
            v=np.floor(rec['p'][:,:3]/21).astype(int);v-=v.min(0);g=np.zeros(v.max(0)+1,bool);g[tuple(v.T)]=1;lb,_=label(g,np.ones((3,3,3)));cc=lb[tuple(v.T)];ok=np.bincount(cc)[cc]>=90;print(name,'loose sprays dropped',int((~ok).sum()));rec=rec[ok]
        out.append((name,rec))
    add_leaves(mask,out)
def crowns(T,per,rel):
    # a crown is a few round lumps of sprays. Low and inner ones are darker, because little sky reaches them
    rec=[]
    for x,y,h,k in T:
        pine=tr.random()<.42;n=per if k!=-1 else max(5,per//2);w=h*(.17 if pine else .30)*tr.uniform(.85,1.2);m=tr.integers(4,7);cz=np.linspace(.34 if not pine else .40,.86,m)*h;ca=tr.uniform(0,6.28,m);cr=w*np.sin(np.linspace(.9,2.7,m))*.55;j=tr.integers(0,m,n);u=tr.normal(size=(n,3));u/=np.linalg.norm(u,axis=1)[:,None];rr=w*.62*np.cbrt(tr.uniform(.35,1,n))
        p=np.stack([x+np.cos(ca[j])*cr[j]+u[:,0]*rr,y+np.sin(ca[j])*cr[j]+u[:,1]*rr,-24+cz[j]+u[:,2]*rr*.8],1);nn=u*.8+(p-[x,y,h*.55])/h+[0,0,.35];nn/=np.linalg.norm(nn,axis=1)[:,None]
        shade=(.50+.62*((p[:,2]+24)/h).clip(0,1))*tr.uniform(.82,1.12);base=(np.array([66,84,54]) if pine else np.array([[78,102,48],[88,108,52],[70,94,46]][tr.integers(3)]))*(1 if k==1 else .84)
        a=np.zeros(n,dtype=[('p','<f4',4),('n','i1',4),('c','u1',4)]);a['p'][:,:3]=p;a['p'][:,3]=h*rel*tr.uniform(.8,1.25,n);a['n'][:,:3]=np.round(nn*127);a['n'][:,3]=tr.integers(-127,127,n);a['c'][:,:3]=(base*shade[:,None]).clip(0,255);a['c'][:,3]=3 if pine else tr.integers(0,2);rec.append(a)
    return np.concatenate(rec)
add_leaves(127,[('woods',crowns(wood[wood[:,3]==1],150,.10))]);add_leaves(127,[('far',crowns(wood[wood[:,3]<1],15,.36))],4)
print('trees',len(wood),'sprays',sum(l['n'] for l in meta['leaves']))
# ground map: height, lawn, litter for the land round the house; one for every distinct set of years
SZ=2048;LO=np.array([-3850.,-3500.]);SP=7000.;K=SZ/SP
def rast(keep):
    H=np.full((SZ,SZ),-1e9);C=np.full((SZ,SZ),6)
    for name,P,cls,mask in ground:
        if not keep(mask):continue
        p=(P[...,:2]-LO)*K-.5;a=(p.min(1)>SZ).any(1)|(p.max(1)<0).any(1)
        for t,q in zip(P[~a],p[~a]):
            x0,y0=np.maximum(np.floor(q.min(0)).astype(int),0);x1,y1=np.minimum(np.ceil(q.max(0)).astype(int),SZ-1)
            if x1<x0 or y1<y0:continue
            xx,yy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));e1=q[1]-q[0];e2=q[2]-q[0];d=e1[0]*e2[1]-e1[1]*e2[0]
            if abs(d)<1e-9:continue
            u=((xx-q[0,0])*e2[1]-(yy-q[0,1])*e2[0])/d;v=((yy-q[0,1])*e1[0]-(xx-q[0,0])*e1[1])/d;ins=(u>=-.002)&(v>=-.002)&(u+v<=1.002);z=t[0,2]+u*(t[1,2]-t[0,2])+v*(t[2,2]-t[0,2]);h=H[y0:y1+1,x0:x1+1];c=C[y0:y1+1,x0:x1+1];w=ins&(z>h);h[w]=z[w];c[w]=7 if name.startswith('road') else cls if name!='grass_dry' else 60
    return H,C
base,cb=rast(lambda m:m==127);y0,cy=rast(lambda m:m&64);miss=base<-1e8;print('no ground',miss.mean())
if miss.any():
    from scipy.ndimage import distance_transform_edt as edt
    ii=edt(miss,return_distances=False,return_indices=True);base=base[tuple(ii)];y0=np.where(y0<-1e8,base,y0)
H=np.round((base+30)/60*65535).clip(0,65535).astype('<u2');soft=lambda m,s:gf(m.astype(float),s*1.0)
crop,red,dry,lot=land.near_masks(1024,LO,SP);half=lambda a:a.reshape(1024,2,1024,2).mean((1,3));past=land.poly(land.PAST,LO,SP,1024)*1.*~land.poly([(-760,-950),(1500,-950),(1500,650),(-330,760),(-760,420)],LO,SP,1024)
# the far dirt patches were drawn with straight edges. Real wear is ragged
yy,xx=np.meshgrid(np.arange(SZ),np.arange(SZ),indexing='ij');away=np.clip((np.hypot(xx/K+LO[0]-228,yy/K+LO[1])-1300)/500,0,1)*34*K;w1,w2=land.fbm(SZ,40,31)-.5,land.fbm(SZ,40,47)-.5
from scipy.ndimage import map_coordinates
ragged=lambda a,s=0:gf(map_coordinates(a.astype(float),[yy+w1*away*2.4,xx+w2*away*2.4],order=1,mode='nearest'),s) if s else a
grass=((cb==6)|(cb==60)|(cb==-1));T=[half(ragged(grass,1.4)),half(soft(cb==60,4)),half(ragged(cb==9,1.8)),half(soft((cy==5)&(cb!=5),1.5))]
T[1]=np.clip(np.maximum(T[1],gf(past,8)*(.45+.55*dry)),0,1)
# the lawn round the new house was still mostly bare in the 2000 photos
Y1,X1=np.meshgrid(LO[1]+(np.arange(1024)+.5)/1024*SP,LO[0]+(np.arange(1024)+.5)/1024*SP,indexing='ij');bare=gf(((X1>-330)&(X1<1150)&(Y1>-430)&(Y1<760))*(1-.75*((Y1>-235)&(Y1<-20)&(X1>-150))),9)
U=[gf(crop,1.2),gf(red,1.2),bare,gf(lot,1.5)]
farc,_,_=land.far_map()
meta['ground']=dict(size=SZ,mask=1024,lo=LO.tolist(),span=SP,h=put(H),m=put((np.stack(T,-1)*255).round().astype('u1')),x=put((np.stack(U,-1)*255).round().astype('u1')),zlo=-30,zspan=60,far=dict(size=land.FN,lo=land.FLO.tolist(),span=land.FSP,c=put(np.dstack([farc,np.full(farc.shape[:2],255,'u1')]))))
meta['bytes']=len(blob);head=json.dumps(meta,separators=(',',':')).encode();head+=b' '*(-len(head)%4)
z=gzip.compress(struct.pack('<I',len(head))+head+bytes(blob),1 if os.environ.get('FAST') else 9);open(sys.argv[1],'wb').write(z);print('raw %.1f MB, packed %.1f MB'%(len(blob)/1e6,len(z)/1e6))
Image=__import__('PIL.Image',fromlist=['x']);Image.fromarray((np.stack(T,-1)[::-1,:,:3]*255).astype('u1')).save('gmap.png')
