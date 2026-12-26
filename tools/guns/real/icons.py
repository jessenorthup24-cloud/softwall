#!/usr/bin/env python3
"""The small pictures of a realistic gun in the shop, taken in the game itself.   python3 -m http.server 8123 &   python3 tools/guns/real/icons.py pistol [port]
Four times as fine as those of the old guns, at the same size on the page (w, h, r are in the old pixels of 2.1 mm)."""
import base64, io, json, os, sys
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../../assets/guns'); fam = sys.argv[1]; port = sys.argv[2] if len(sys.argv) > 2 else '8123'
PX, K = 480, 4   # old pixels to the metre, and how much finer
JS = """async([fam,PX,only,preset,white])=>{const T=await import('/vendor/three.js'),{U}=await import('/src/core/materials.js'),{buildGun}=await import('/src/arsenal/build.js'),A=G.arsenal,F=A.families[fam],R=G.renderer;
 const V=T.Vector3;let s;if(preset)s=F.presets.find(p=>p.id===preset).spec;else{s=structuredClone(F.presets[0].spec);for(const k in F.slots)if(F.slots[k].options.some(o=>o.id===only))s.parts[k]=only;s=A.validate(s)}
 const g=await buildGun(s,{fine:1}),u=g.userData,geo=u.mesh.geometry;if(u.bones.chamber)u.bones.chamber.visible=false;u.pose();
 if(!preset){const p=u.parts.find(p=>p.id===only),ix=geo.index.array,L=[];for(let i=0;i<ix.length;i+=3)if(ix[i]>=p.v0&&ix[i]<p.v0+p.n)L.push(ix[i],ix[i+1],ix[i+2]);u.mesh.geometry=geo.clone();u.mesh.geometry.setIndex(L)}
 const P=geo.attributes.position.array,I=u.mesh.geometry.index.array,lo=[9,9,9],hi=[-9,-9,-9];for(const i of I)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],P[i*3+j]);hi[j]=Math.max(hi[j],P[i*3+j])}
 const w=Math.ceil((hi[2]-lo[2])*PX/4+1)*4,h=Math.ceil((hi[1]-lo[1])*PX/4+1)*4,cam=new T.OrthographicCamera(-w/2,w/2,h/2,-h/2,.01,4),S=new T.Scene();S.add(g);cam.position.set(1,(lo[1]+hi[1])/2,(lo[2]+hi[2])/2);cam.lookAt(0,cam.position.y,cam.position.z);
 cam.left/=PX;cam.right/=PX;cam.top/=PX;cam.bottom/=PX;cam.updateProjectionMatrix();
 const keep={},my={uShadowOn:0,uFogDen:0,uExposure:1.5,uFlash:0,uTint:new V(1,1,1),uSunDir:new V(.55,.75,-.35).normalize(),uSunCol:new T.Color(3.2,3.1,3.0),uLightMin:new V(-2,-2,-2),uLightInv:new V(.25,.25,.25),uLightBias:0};for(const k in my){keep[k]=U[k].value;U[k].value=my[k]}
 const n=4,t=new T.Data3DTexture(new Uint8Array(n*n*n*4).map((_,i)=>i%4===3?255:88+22*((i>>4)%n)),n,n,n);t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;keep.uLightTex=U.uLightTex.value;U.uLightTex.value=t;const dy=U.uDynPos.value.map(v=>v.w);U.uDynPos.value.forEach(v=>v.w=0);
 const K=KK*3,rt=new T.WebGLRenderTarget(w*K,h*K),b=new Uint8Array(w*K*h*K*4);R.setRenderTarget(rt);const cc=new T.Color(),ca=R.getClearAlpha();R.getClearColor(cc);R.setClearColor(white?0xffffff:0,1);R.clear();R.render(S,cam);R.readRenderTargetPixels(rt,0,0,w*K,h*K,b);R.setRenderTarget(null);R.setClearColor(cc,ca);
 for(const k in keep)U[k].value=keep[k];U.uDynPos.value.forEach((v,i)=>v.w=dy[i]);rt.dispose();let q='';for(let i=0;i<b.length;i+=32768)q+=String.fromCharCode(...b.subarray(i,i+32768));return [w,h,btoa(q)]}""".replace('KK', str(K))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); g = b.new_page(viewport={'width': 320, 'height': 180}); g.on('pageerror', lambda e: print('ERR', e))
    g.goto(f'http://localhost:{port}/?q=med&nosw&nostart&map=house'); g.wait_for_function('window.READY', timeout=280000); g.evaluate('G.stop()')
    man = json.load(open(f'{OUT}/manifest.json')); F = man['families'][fam]; pics = []
    for id, pre in [(e['id'], None) for e in F['list']] + [(None, q['n']) for q in F['presets']]:
        I = []
        for white in (0, 1):
            w, h, d = g.evaluate(JS, [fam, PX, id, pre, white]); I.append(np.frombuffer(base64.b64decode(d), np.uint8).reshape(h * K * 3, w * K * 3, 4)[::-1, :, :3].astype(float))
        a = 1 - np.clip((I[1] - I[0]).mean(2) / 255, 0, 1); rgb = np.where(a[..., None] > .01, I[0] / np.maximum(a[..., None], .01), 0)  # seen over black and over white: how much of it covers
        f = lambda x: x.reshape(h * K, 3, w * K, 3, -1).mean((1, 3)); A = f(a[..., None]); C = f(rgb * a[..., None]) / np.maximum(A, 1e-3)
        pics.append((id or pre, w, h, Image.fromarray(np.dstack([np.clip(C, 0, 255), A * 255]).astype(np.uint8))))
    b.close()
W = 512; x = y = row = 1; r = {}; o = Image.new('RGBA', (W * K, 2000 * K))
for id, w, h, im in sorted(pics, key=lambda t: -t[2]):
    if x + w + 1 > W: x, y, row = 1, y + row + 1, 0
    o.paste(im, (x * K, y * K)); r[id] = [x, y, w, h]; x += w + 1; row = max(row, h)
H = y + row + 1; o.crop((0, 0, W * K, H * K)).save(f"{OUT}/{F['src']}_icons.webp", quality=88, method=6)
F['icons'] = dict(sheet=F['src'] + '_icons.webp', w=W, h=H, fine=1, r=r); json.dump(man, open(f'{OUT}/manifest.json', 'w'), separators=(',', ':')); print(H, r)
