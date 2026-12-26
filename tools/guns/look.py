#!/usr/bin/env python3
"""Pictures and checks of a gun in the running game. Start `python3 -m http.server <port>` in the repo first.
  python3 tools/guns/look.py <family> shop  out.png [port]     every preset, right side, three quarters from front and back, left side
  python3 tools/guns/look.py <family> slot:<slot> out.png      every option of one slot on the default gun (slot ids: optic, muzzle, stock ...)
  python3 tools/guns/look.py <family> hand  out.png            first person: carried, aimed, shooting, then through a reload; tactical and empty
  python3 tools/guns/look.py <family> moves out.png            the action, first person, in every fire mode: the shot, the stroke or the bolt, then rounds going in one by one; also prints what moved
  python3 tools/guns/look.py <family> body  out.png            another soldier holding it: from the side, front, back, close to the hands
  python3 tools/guns/look.py <family> check                    every option of every slot, on every base, all finishes, random builds, both levels of detail
The canvas is software-rendered: a sheet takes half a minute to two minutes."""
import base64, io, json, sys
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
SHOP = """async([sp,yaw,pt])=>{const pr=G.arsenal.preview;pr.mount();pr.setView(G.w,G.h);await pr.setSpec(sp);pr.focusSlot(window.SL||null);pr.rotate(yaw,pt);const n=performance.now;let t=n.call(performance);performance.now=()=>(t+=50);for(let i=0;i<60;i++)pr.render();performance.now=n;pr.rotate(-yaw,-pt);return document.getElementById('view').toDataURL('image/png')}"""
START = """async()=>{G.menu.hide();await G.match.start({mode:'siege',startSide:'attack',spawn:0});G.match.time=.1;for(let i=0;i<30;i++)G.step(1/30);G.match.time=9999;G.input.update=()=>{};G.input.pressed=()=>false;for(const o of G.ops.list)if(!o.isPlayer){o.brain.frame=()=>{}}G.ops.list.filter(o=>o.team==='defend').forEach((o,i)=>o.pos.set(60+i*3,0,60))}"""
HAND = """async([sp,what,empty])=>{const P=G.player,g=G.gun;if(window.LAST!==JSON.stringify(sp)){await g.setLoadout(sp,null);window.LAST=JSON.stringify(sp)}G.input.toggles.ads=what==='ads'||what==='adsfire';G.input.held.fire=false;const st=n=>{for(let i=0;i<n;i++)G.step(1/60)};st(what[0]==='r'?1:110);
if(what==='fire'||what==='adsfire'){G.input.held.fire=true;st(4);G.input.held.fire=false}
if(what.startsWith('r')){const f=+what.slice(1);if(f===0){st(60);const c=g.state?.()||null;P.op.human.hold.gun.ammo=empty?0:Math.max(1,(g.stats.mag/2)|0);P.op.human.hold.gun.reserve=200;if(!empty||!P.op.human.hold.rl)g.reload();window.RT=0}const D=(empty?g.stats.reloadEmpty:g.stats.reload)||2.2,want=f*D;while(window.RT<want){G.step(1/60);window.RT+=1/60}}
G.render();return document.getElementById('view').toDataURL('image/png')}"""
MOVES = """async([sp,mode,what,n])=>{const P=G.player,g=G.gun,h=()=>P.op.human.hold,st=k=>{for(let i=0;i<k;i++)G.step(1/60)};if(window.LAST!==JSON.stringify(sp)){await g.setLoadout(sp,null);window.LAST=JSON.stringify(sp);st(140)}
while(g.mode!==mode)g.cycleMode();G.input.held.fire=false;G.input.toggles.ads=false;h().stopReload();g.current.ammo=5;g.current.reserve=30;st(100);h().stopReload();
if(what==='shot'){const a=g.current.ammo=5;G.input.held.fire=true;let k=0;while(g.current.ammo===a&&k++<60)st(1);G.input.held.fire=false;st(n)}else{g.current.ammo=2;g.reload();let k=0;while(!h().rl&&k++<90)st(1);if(h().rl)st(Math.round(n*h().rl.dur*60))}
G.render();const m=h().m;return[document.getElementById('view').toDataURL('image/png'),`${mode} ${what} ${n}: ammo ${g.current.ammo} pump ${m.pump.toFixed(2)} bolt ${Math.max(m.slide,m.charge).toFixed(2)}`]}"""
CHECK = """async([f])=>{const A=G.arsenal,R=await import('/src/arsenal/rules.js'),{buildGun}=await import('/src/arsenal/build.js'),{FINISHES}=await import('/src/arsenal/data.js'),bad=[],F=A.families[f],n={};if(!F)return{bad:['family not in the shop']};let tested=0,most=0;
const go=async(sp,w)=>{try{const q=R.place(sp);if(q.free.length)bad.push(w+': no place for '+q.free);for(const l of[0,1]){const g=await buildGun(sp,{lod:l});const U=g.userData||g;const m=(U.mesh||g).geometry;if(l===0)most=Math.max(most,m.index.count/3);for(const v of m.attributes.position.array)if(!(Math.abs(v)<3)){bad.push(w+': bad vertex');break}if(l===0&&U.nodes&&U.nodes.length>=14)bad.push(w+': '+U.nodes.length+' bones, 14 is the limit')}const s=A.stats(sp);for(const k in s)if(typeof s[k]==='number'&&!Number.isFinite(s[k]))bad.push(w+': stat '+k);tested++}catch(e){bad.push(w+': '+(e.stack||e).slice(0,260))}};
for(const p of F.presets){await go(p.spec,'preset '+p.id)}
for(const s in F.slots){n[s]=F.slots[s].options.length;for(const o of F.slots[s].options){let ok=0;for(const b of F.bases){let sp=R.defaultSpec(f);sp.base=b.id;sp=A.validate?A.validate(sp):R.validate(sp);const r=A.apply(sp,s,o.id),q=r.spec||r;if(q.parts[s]===o.id){ok++;await go(q,s+' '+o.id+' on '+b.id)}}if(!ok)bad.push(s+' '+o.id+' cannot be mounted at all');if(!o.icon)bad.push(o.id+' has no icon')}}
for(const x of FINISHES)await go({...R.defaultSpec(f),finish:x.id},'finish '+x.id);for(let i=0;i<60;i++)await go(R.randomize(f),'random '+i);
const all=Object.keys(F.slots);return{bad:[...new Set(bad)],tested,most,slots:n,bases:F.bases.map(b=>b.id),provided:[...new Set(F.bases.flatMap(b=>b.provides))],stats:A.stats(R.defaultSpec(f))}}"""
def im(u): return Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB')
crop = lambda m: m.crop((int(m.width * .30), int(m.height * .22), int(m.width * .92), m.height))
def sheet(S, cols, w, out):
    h = round(w * S[0][1].height / S[0][1].width); o = Image.new('RGB', (w * cols, h * ((len(S) + cols - 1) // cols)))
    for i, (t, m) in enumerate(S): m = m.resize((w, h), Image.LANCZOS); ImageDraw.Draw(m).text((8, 6), t, fill='white', stroke_width=1, stroke_fill='black'); o.paste(m, (i % cols * w, i // cols * h))
    o.save(out); print('wrote', out, o.size)
def main():
    fam, what = sys.argv[1], sys.argv[2]; rest = sys.argv[3:]; out = rest[0] if rest and not rest[0].isdigit() else f'/tmp/{fam}_{what.replace(":", "_")}.png'; port = next((a for a in rest if a.isdigit()), '8123')
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS); g = b.new_page(viewport=dict(width=1100, height=520))
        g.on('pageerror', lambda e: print('ERR', (e.stack or str(e))[:500])); g.on('console', lambda m: print(m.type, m.text[:700]) if m.type in ('error', 'warning') and 'GPU stall' not in m.text else None)
        g.goto(f'http://localhost:{port}/?q=high&nosw&nostart&map=house'); g.wait_for_function('window.READY', timeout=120000)
        pre = g.evaluate("f=>G.arsenal.families[f]?.presets.map(p=>[p.id,p.spec])", fam); S = []
        if not pre: print('no such family in the shop:', fam); return
        if what == 'check': r = g.evaluate(CHECK, [fam]); print(json.dumps(r, indent=1)); print('OK' if not r['bad'] else f"{len(r['bad'])} PROBLEMS")
        elif what == 'shop':
            for n, sp in pre:
                for y, pt in ((-.001, 0), (.75, .16), (-.75, .16), (3.1416, 0)): S.append((n, im(g.evaluate(SHOP, [sp, y, pt]))))
            sheet(S, 4, 1000, out) if len(rest) > 1 and 'big' in rest else sheet(S, 2, 1000, out)
        elif what.startswith('slot:'):
            sl = what[5:]; g.evaluate("s=>window.SL=s", sl)
            for i, sp in g.evaluate("([f,s])=>{const A=G.arsenal,d=A.defaultSpec(f);return A.families[f].slots[s].options.map(o=>{const r=A.apply(d,s,o.id);return[o.id,r.spec||r]})}", [fam, sl]): S.append((i, im(g.evaluate(SHOP, [sp, .35, .05]))))
            sheet(S, 3, 660, out)
        elif what == 'hand':
            g.evaluate(START); sp = pre[0][1]
            for w in ('hip', 'fire', 'ads', 'adsfire'): S.append((w, crop(im(g.evaluate(HAND, [sp, w, False])))))
            for em in (False, True):
                for f in (0, .12, .25, .4, .55, .7, .82, .93): S.append((f"reload {'empty' if em else ''} {f}", crop(im(g.evaluate(HAND, [sp, f'r{f}', em])))))
                g.evaluate("()=>{for(let i=0;i<400;i++)G.step(1/60)}")
            sheet(S, 4, 560, out)
        elif what == 'moves':
            g.evaluate(START); sp = pre[0][1]
            for mode in g.evaluate("sp=>G.arsenal.stats(sp).modes", sp):
                for w, n in (('shot', 2), ('shot', 14), ('shot', 20), ('shot', 26), ('load', .5), ('load', .75), ('load', .88)): u, t = g.evaluate(MOVES, [sp, mode, w, n]); print(t); S.append((t, crop(im(u))))
            sheet(S, 4, 560, out)
        elif what == 'body':
            g.evaluate(START)
            u = g.evaluate("""async(sp)=>{const P=G.player,o=G.ops.list.find(o=>o.team==='attack'&&!o.isPlayer);G.ops.list.filter(q=>q!==o&&!q.isPlayer).forEach((q,i)=>q.pos.set(70+i*3,0,60));const y=P.yaw;o.pos.copy(P.pos);o.pos.x-=Math.sin(y)*3;o.pos.z-=Math.cos(y)*3;o.yaw=o.aimY=y;o.aimUp=1;o.ads=1;o.aimP=0;Object.assign(o,{spec:sp,stats:G.arsenal.stats(sp),ammo:20});await G.arsenal.buildGun(sp,{held:true});G.humans.equip(o,sp);
              const hold=()=>{o.aimUp=1;o.yaw=o.aimY=y;o.want.set(0,0,0)};for(let i=0;i<200;i++){hold();G.step(1/60);if(i%40===0)await new Promise(r=>setTimeout(r,80))}const C=G.camera,V=G.THREE.Vector3,out=[],e=o.eye.clone();e.y-=.18;const fw=new V(-Math.sin(y),0,-Math.cos(y)),rt=new V(Math.cos(y),0,-Math.sin(y));
              for(const [a,b,u,f] of [[.3,2.1,.1,.3],[.3,-2.1,.1,.3],[2.3,.5,.05,.2],[-1.6,.9,.5,.4],[.55,1.0,.05,.42],[.55,-1.0,.0,.42]]){hold();G.step(1/60);G.vmVisible=false;C.position.copy(e).addScaledVector(fw,a).addScaledVector(rt,b);C.position.y+=u;C.fov=42;C.updateProjectionMatrix();C.lookAt(e.clone().addScaledVector(fw,f));C.updateMatrixWorld(true);const w=G.ops.list.find(q=>q.isPlayer);G.humans.show?.(w,false);G.render();out.push(document.getElementById('view').toDataURL('image/png'))}return out}""", pre[0][1])
            sheet([(t, im(x)) for t, x in zip(('right', 'left', 'front', 'over the shoulder', 'right hand', 'left hand'), u)], 2, 900, out)
        b.close()
if __name__ == '__main__': main()
