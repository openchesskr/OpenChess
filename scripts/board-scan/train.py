"""(v0.9.2) OpenChess 스킨 전용 칸 분류 모델(src/lib/boardScan/openchess.bin)을 학습한다. 방법은 README.md.
실행: python train.py <render.mjs 출력 폴더> <모르는 기물 PNG 폴더> <출력 .bin> <기물 글꼴 .ttf ...>"""
import sys; DATA,FOREIGN,OUT,*FONTS=sys.argv[1:]
import json,os,sys,time; os.environ['TF_CPP_MIN_LOG_LEVEL']='3'
import numpy as np, tensorflow as tf, io; from PIL import Image,ImageFilter
rng=np.random.default_rng(5); C="1KQRBNPkqrbnp"; t0=time.time()
def lum(im): a=np.asarray(im.convert('RGB'),'f4'); return a@np.array([.299,.587,.114],'f4')
def extract(g,x0,y0,x1,y1):  # tiles.js와 같은 표본 추출
    H,W=g.shape; i=np.arange(256)+.5; sy=y0+i*(y1-y0)/256-.5; sx=x0+i*(x1-x0)/256-.5
    fy=np.floor(sy).astype(int); fx=np.floor(sx).astype(int); wy=(sy-fy)[:,None]; wx=(sx-fx)[None]
    c=lambda v,m:np.clip(v,0,m-1); a=lambda dy,dx:g[c(fy+dy,H)][:,c(fx+dx,W)]
    return ((a(0,0)*(1-wx)+a(0,1)*wx)*(1-wy)+(a(1,0)*(1-wx)+a(1,1)*wx)*wy)/255
def tiles(o): return o.reshape(8,32,8,32).transpose(0,2,1,3).reshape(64,32,32)
def load(p,aug):
    X,Y,K=[],[],[]
    for f,lab,bs,ps in json.load(open(f'{DATA}/i{p}.json')):
        src=Image.open(DATA+'/'+f).convert('RGB'); w=src.size[0]
        for n in range(aug):
            im=Image.new('RGB',(w+40,w+40),tuple(int(v) for v in rng.integers(0,256,3))); im.paste(src,(20,20)); q=1
            if rng.random()<.5: q=rng.uniform(.6,1.4); im=im.resize((int((w+40)*q),)*2,Image.BICUBIC)
            if rng.random()<.5: b=io.BytesIO(); im.save(b,'JPEG',quality=int(rng.integers(40,95))); im=Image.open(b)
            if rng.random()<.15: im=im.filter(ImageFilter.GaussianBlur(rng.uniform(.3,.9)))
            z=w*q/8; j=lambda:rng.normal(0,.02)*z+rng.uniform(-1,1); a=20*q
            o=extract(lum(im),a+j(),a+j(),a+w*q+j(),a+w*q+j()); X.append(tiles(np.clip(o*rng.uniform(.75,1.05),0,1))); Y+=[C.index(k) for k in lab]; K+=[bs+'/'+ps]*64
    return np.concatenate(X)[...,None].astype('f4'),np.array(Y),K
from PIL import ImageDraw,ImageFont
FT=[ImageFont.truetype(p,150) for p in (*FONTS,)]; SP=[Image.open(f'{FOREIGN}/{f}').convert('RGBA') for f in os.listdir(FOREIGN)]
def foreign(n):  # 모르는 기물: 글꼴 기물과 위키백과 기물을 여러 색 칸에 올린 것 -> '모르겠다'(고른 확률)
    X=[]
    for _ in range(n):
        v=lambda lo,hi:tuple(int(np.clip(a,0,255)) for a in rng.uniform(lo,hi)+rng.uniform(-30,30,3)); im=Image.new('RGB',(160,160),v(60,250)); w=rng.random()<.5; a=v(215,255) if w else v(10,95); b=v(0,70)
        if rng.random()<.55: s=SP[rng.integers(len(SP))]
        else:
            s=Image.new('RGBA',(160,160)); ft=FT[rng.integers(len(FT))]; g=ImageDraw.Draw(s); g.text((80,80),chr(0x265A+rng.integers(6)),font=ft,fill=a,anchor='mm',stroke_width=int(rng.integers(0,6)),stroke_fill=b)
            if rng.random()<.5: g.text((80,80),chr(0x2654+rng.integers(6)),font=ft,fill=b,anchor='mm')
        q=int(160*rng.uniform(.65,1.05)); s=s.resize((q,q)); d=rng.integers(-8,9,2) if rng.random()<.7 else rng.integers(-70,71,2); im.paste(s,((160-q)//2+int(d[0]),(160-q)//2+int(d[1])),s)
        X.append(np.asarray(im.convert('L').resize((32,32),Image.BILINEAR if rng.random()<.5 else Image.LANCZOS),'f4')/255)
    return np.stack(X)[...,None]
def offset(p):  # 반 칸쯤 어긋난 자리 -> '모르겠다'
    X=[]
    for f,*_ in json.load(open(f'{DATA}/i{p}.json')):
        g=lum(Image.open(DATA+'/'+f)); w=g.shape[0]; z=w/8; dx,dy=[rng.uniform(.25,.75)*z*rng.choice([-1,1]) if k else rng.uniform(-.05,.05)*z for k in ((1,0),(0,1),(1,1))[rng.integers(3)]]; t=tiles(extract(g,dx,dy,w+dx,w+dy)); t=t[t.std((1,2))>.12]; X.append(t[rng.permutation(len(t))[:24]])
    return np.concatenate(X)[...,None].astype('f4')
xs=[load(p,3) for p in (0,1,2)]; x=np.concatenate([a[0] for a in xs]); y=np.concatenate([a[1] for a in xs]); vx,vy,vk=load(3,1)
L=tf.keras.layers; Ls=[L.Input((32,32,1))]
for n in (24,48,48): Ls+=[L.Conv2D(n,3,padding='same'),L.BatchNormalization(),L.ReLU(),L.MaxPool2D()]
Ls+=[L.Permute((3,1,2)),L.Flatten(),L.Dropout(.3),L.Dense(128,'relu'),L.Dropout(.2),L.Dense(13)]
M=tf.keras.Sequential(Ls)
CE=tf.keras.losses.CategoricalCrossentropy(from_logits=True); one=np.eye(13,dtype='f4')[y]
def fit(x,Y,lr,E): M.compile(tf.keras.optimizers.Adam(tf.keras.optimizers.schedules.CosineDecay(lr,len(x)//128*E)),CE); M.fit(x,Y,batch_size=128,epochs=E,verbose=2)
fit(x,one,3e-3,7)   # 1단계: 우리 스킨만
fo=foreign(9000); of=np.concatenate([offset(p) for p in (0,1,2)]); un=np.full((len(fo)+len(of),13),1/13,'f4')
fit(np.concatenate([x,fo,of]),np.concatenate([one,un]),2e-3,6)   # 2단계: 모르는 기물과 어긋난 칸에는 확신하지 않게
q=tf.nn.softmax(M.predict(foreign(3000),verbose=0)).numpy().max(1); print('모르는 기물에 0.7 넘게 확신:',(q>.7).mean())
p=M.predict(vx,verbose=0).argmax(1); ok=p==vy; print('val tile',ok.mean(),'boards',ok.reshape(-1,64).all(1).mean(),len(vy)//64,round(time.time()-t0))
from collections import Counter; print(Counter((C[a],C[b]) for a,b in zip(vy,p) if a!=b).most_common(12)); print(Counter(k for k,o in zip(vk,ok) if not o).most_common(12))
o=[]; cv=[l for l in M.layers if isinstance(l,L.Conv2D)]; bn=[l for l in M.layers if isinstance(l,L.BatchNormalization)]
for c,b in zip(cv,bn):
    w,bi=c.get_weights(); g,be,mu,va=b.get_weights(); s=g/np.sqrt(va+b.epsilon); o+=[(w*s).transpose(3,2,0,1).ravel(),(bi-mu)*s+be]
for d in [l for l in M.layers if isinstance(l,L.Dense)]: w,bi=d.get_weights(); o+=[w.T.ravel(),bi]
b=np.concatenate(o).astype('<f2'); b.tofile(OUT); print(b.nbytes)
