// Physics world facade (Jolt). No DOM / three here: runs in Node.
//
// ── API for the other modules (G.world) ─────────────────────────────────────────────────────────────────
// addBox({pos,size,quat,mass=0,friction=.8,surface='concrete',mesh}) → handle {body,pos,quat,mesh,surface,remove()}   mass 0 = static
// raycast(o,d,max,{ignore:char, guns:false}) → null | {dist,point,normal,char,joint,region,side,surface,handle}
// removeHandle(h)
//
// GUNS / held things
//   const g = world.addGunBody({ char, halfExtents:[x,y,z] | hull:[[x,y,z],…] | boxes:[{pos,half}], mass, pos, quat, com:[x,y,z] })
//       body frame = your gun's own frame (muzzle +Z, Y up). `com` = centre of mass in that frame. g.pos/g.quat (Float32Array, updated after
//       every step), g.ppos/g.pquat (previous tick, for interpolation), g.vel/g.ang (world velocities), g.body, g.char (holder or null).
//       While g.char is set the gun does not collide with that human at all; it does collide with everything else.
//   const a = world.attachToHand(g, char, 'R', gripPos, gripQuat, {soft:false})
//       gripPos/gripQuat = pose of the GUN frame expressed in the HAND joint's frame:  gunQuat = handQuat*gripQuat, gunPos = handPos + handQuat·gripPos.
//       hard (default): fixed joint – use for the firing hand.  soft:true (or {soft:{freq,damp,force}}): spring joint, position only, limited
//       force (default 14 Hz, 1, 350 N) – use for the support hand, it cannot fight the firing hand and simply tears off if you detach.
//       The gun does NOT have to be placed first: the constraint pulls it in; still, for no pop call world.setPose(g,pos,quat) first.
//   world.setGrip(a, gripPos, gripQuat)     re-targets an attachment (soft: smooth; hard: recreated)
//   world.detach(a)                          removes that joint
//   world.release(g, vel?)                   all joints of g off, g.char=null after .35 s (so it doesn't explode out of the hand)
//   world.impulse(h, impulse[3], point[3])   e.g. recoil: applied to the gun body, travels through wrist/elbow/shoulder for real
//   world.angImpulse(h, imp[3]) · world.setPose(h,pos,quat) · world.setVel(h,v,w) · world.removeHandle(h)
// ────────────────────────────────────────────────────────────────────────────────────────────────────────
import initJolt from '../../../vendor/jolt.js';
import { G, emit } from '../core/ctx.js';
// HELD: a gun in a living man's hands touches nothing (see attachToHand). A man on his feet (src/dw/physics/ragdoll.js, reach) is LIVE,
// his arms REACH: the arms pass walls, door frames and other standing men by instead of hooking on them and wrenching him round; trunk
// and legs still meet the house and each other. Fallen and dead men are HUMAN again and meet everything.
export const LAYER = { STATIC: 0, HUMAN: 1, PROP: 2, GUN: 3, HELD: 4, REACH: 5, LIVE: 6 };
const APART = [
  [LAYER.STATIC, LAYER.REACH],
  [LAYER.REACH, LAYER.REACH],
  [LAYER.REACH, LAYER.LIVE],
];
const meet = (i, j) => !!j && i !== LAYER.HELD && j !== LAYER.HELD && !APART.some(([a, b]) => (a === i && b === j) || (a === j && b === i));
export const GUN_SUB = 18; // sub group of a held gun inside its holder's collision group
let W = null;
/** shared scratch: V[i]/Q[i] are Jolt objects, vp/qp their heap float index */
export async function createWorld() {
  if (W) return W;
  W = await new World().init();
  return W;
}

class World {
  async init() {
    const J = (this.Jolt = await initJolt());
    this.layers = LAYER;
    const s = new J.JoltSettings(),
      n = 7;
    s.mMaxWorkerThreads = 0;
    s.mMaxBodies = 4096;
    s.mMaxBodyPairs = 8192;
    s.mMaxContactConstraints = 4096;
    const lp = new J.ObjectLayerPairFilterTable(n),
      bp = new J.BroadPhaseLayerInterfaceTable(n, 2),
      l0 = new J.BroadPhaseLayer(0),
      l1 = new J.BroadPhaseLayer(1);
    for (let i = 0; i < n; i++) {
      bp.MapObjectToBroadPhaseLayer(i, i ? l1 : l0);
      for (let j = i; j < n; j++) if (meet(i, j)) lp.EnableCollision(i, j);
    }
    s.mObjectLayerPairFilter = lp;
    s.mBroadPhaseLayerInterface = bp;
    s.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bp, 2, lp, n);
    this.jolt = new J.JoltInterface(s);
    J.destroy(s);
    J.destroy(l0);
    J.destroy(l1);
    this.sys = this.jolt.GetPhysicsSystem();
    this.bi = this.sys.GetBodyInterface();
    this.nq = this.sys.GetNarrowPhaseQueryNoLock();
    const ps = this.sys.GetPhysicsSettings();
    ps.mPenetrationSlop = 0.005;
    ps.mSpeculativeContactDistance = 0.02;
    ps.mNumVelocitySteps = G.q?.substeps === 1 ? 8 : 5;
    ps.mNumPositionSteps = 2;
    ps.mTimeBeforeSleep = 0.8;
    ps.mPointVelocitySleepThreshold = 0.05;
    this.sys.SetPhysicsSettings(ps);
    this.V = [];
    this.vp = [];
    for (let i = 0; i < 6; i++) {
      this.V.push(new J.Vec3(0, 0, 0));
      this.vp.push(J.getPointer(this.V[i]) >> 2);
    }
    this.Q = new J.Quat(0, 0, 0, 1);
    this.qp = J.getPointer(this.Q) >> 2;
    this.R = new J.RVec3(0, 0, 0);
    this.recs = new Map();
    this.byId = new Map();
    this.dyn = [];
    this.guns = [];
    this.timers = [];
    this.groupId = 1;
    this.time = 0;
    this.substeps = G.q?.substeps === 1 ? 1 : 2; // low tier: one collision step with more iterations costs half and tracks as well, recoveries are a little less sure-footed

    this._ray();
    this._contacts();
    this.ground = this.addBox({ pos: [0, -1, 0], size: [400, 2, 400], friction: 0.9, surface: 'concrete' });
    return this;
  }
  v3(x, y, z, i = 0) {
    const h = this.Jolt.HEAPF32,
      p = this.vp[i];
    h[p] = x;
    h[p + 1] = y;
    h[p + 2] = z;
    h[p + 3] = z;
    return this.V[i];
  }
  q4(x, y, z, w) {
    const h = this.Jolt.HEAPF32,
      p = this.qp;
    h[p] = x;
    h[p + 1] = y;
    h[p + 2] = z;
    h[p + 3] = w;
    return this.Q;
  }

  // ── bodies ──
  /** low level: shapeSettings (freed here) → registered body record. rec: {char,joint,region,side,surface,handle} */
  makeBody(shapeSettings, o) {
    const J = this.Jolt;
    shapeSettings.AddRef();
    const r = shapeSettings.Create();
    if (r.HasError()) throw new Error('shape: ' + r.GetError().c_str());
    const shape = r.Get();
    const p = o.pos || [0, 0, 0],
      q = o.quat || [0, 0, 0, 1];
    this.R.Set(p[0], p[1], p[2]);
    const cs = new J.BodyCreationSettings(
      shape,
      this.R,
      this.q4(q[0], q[1], q[2], q[3]),
      o.mass > 0 ? J.EMotionType_Dynamic : J.EMotionType_Static,
      o.layer,
    );
    cs.mFriction = o.friction ?? 0.8;
    cs.mRestitution = o.restitution ?? 0;
    if (o.mass > 0) {
      cs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia;
      cs.mMassPropertiesOverride.mMass = o.mass;
      cs.mInertiaMultiplier = o.inertia ?? 1;
      cs.mLinearDamping = o.linDamp ?? 0.02;
      cs.mAngularDamping = o.angDamp ?? 0.05;
      cs.mMaxLinearVelocity = o.maxVel ?? 60;
      cs.mMaxAngularVelocity = 40;
      if (o.ccd) cs.mMotionQuality = J.EMotionQuality_LinearCast;
    }
    const b = this.bi.CreateBody(cs);
    J.destroy(cs);
    shapeSettings.Release();
    const ptr = J.getPointer(b),
      id = b.GetID().GetIndexAndSequenceNumber();
    const c = shape.GetCenterOfMass();
    const rec = Object.assign(
      {
        body: b,
        id,
        ptr,
        B: ptr >> 2,
        M: o.mass > 0 ? J.HEAPU32[(ptr >> 2) + 17] >> 2 : 0,
        com: [c.GetX(), c.GetY(), c.GetZ()],
        mass: o.mass || 0,
        inv: o.mass > 0 ? 1 / o.mass : 0,
        touch: -9,
        touchAny: -9,
      },
      o.rec,
    );
    this.recs.set(ptr, rec);
    this.byId.set(id, rec);
    if (o.group) {
      const g = new J.CollisionGroup(o.group.filter, o.group.id, o.group.sub);
      this.bi.SetCollisionGroup(b.GetID(), g);
      J.destroy(g);
    }
    this.bi.AddBody(b.GetID(), J.EActivation_Activate);
    return rec;
  }
  freeBody(rec) {
    const id = rec.body.GetID();
    this.recs.delete(rec.ptr);
    this.byId.delete(rec.id);
    this.bi.RemoveBody(id);
    this.bi.DestroyBody(id);
  }
  addBox({ pos, size, quat = [0, 0, 0, 1], mass = 0, friction = 0.8, surface = 'concrete', mesh = null }) {
    const J = this.Jolt,
      r = Math.min(0.02, Math.min(size[0], size[1], size[2]) * 0.2),
      h = {
        kind: 'box',
        pos: Float32Array.from(pos),
        quat: Float32Array.from(quat),
        ppos: Float32Array.from(pos),
        pquat: Float32Array.from(quat),
        size: [...size],
        mesh,
        surface,
        mass,
      };
    const rec = this.makeBody(new J.BoxShapeSettings(this.v3(size[0] / 2, size[1] / 2, size[2] / 2), r), {
      pos,
      quat,
      mass,
      friction,
      layer: mass > 0 ? LAYER.PROP : LAYER.STATIC,
      rec: { handle: h, surface },
    });
    h.rec = rec;
    h.body = rec.body;
    h.remove = () => this.removeHandle(h);
    if (mass > 0) this.dyn.push(h);
    if (mesh) {
      mesh.position?.fromArray(h.pos);
      mesh.quaternion?.fromArray(h.quat);
    }
    return h;
  }
  removeHandle(h) {
    if (!h.rec) return;
    for (const a of h.joints ? [...h.joints] : []) this.detach(a);
    let i = this.dyn.indexOf(h);
    if (i >= 0) this.dyn.splice(i, 1);
    i = this.guns.indexOf(h);
    if (i >= 0) this.guns.splice(i, 1);
    this.freeBody(h.rec);
    h.rec = h.body = null;
  }

  // ── guns ──
  addGunBody({
    char = null,
    halfExtents,
    hull,
    boxes,
    mass = 3,
    pos = [0, 1, 0],
    quat = [0, 0, 0, 1],
    com = null,
    friction = 0.6,
    center = [0, 0, 0],
  }) {
    const J = this.Jolt;
    let ss;
    if (hull) {
      ss = new J.ConvexHullShapeSettings();
      for (const p of hull) ss.mPoints.push_back(this.v3(p[0], p[1], p[2]));
      ss.mMaxConvexRadius = 0.004;
    } else {
      const L = boxes || [{ pos: center, half: halfExtents }];
      const mk = b => new J.BoxShapeSettings(this.v3(...b.half), Math.min(0.004, Math.min(...b.half) * 0.3));
      if (L.length === 1) ss = new J.RotatedTranslatedShapeSettings(this.v3(...L[0].pos, 1), this.q4(0, 0, 0, 1), mk(L[0]));
      else {
        ss = new J.StaticCompoundShapeSettings();
        for (const b of L) ss.AddShape(this.v3(...b.pos, 1), this.q4(0, 0, 0, 1), mk(b), 0);
      }
    }
    if (com) {
      const tmp = ss.Create().Get().GetCenterOfMass();
      const o = [com[0] - tmp.GetX(), com[1] - tmp.GetY(), com[2] - tmp.GetZ()];
      ss = new J.OffsetCenterOfMassShapeSettings(this.v3(...o), ss);
    }
    const h = {
      kind: 'gun',
      pos: Float32Array.from(pos),
      quat: Float32Array.from(quat),
      ppos: Float32Array.from(pos),
      pquat: Float32Array.from(quat),
      vel: new Float32Array(3),
      ang: new Float32Array(3),
      char,
      joints: [],
      surface: 'metal',
      mass,
    };
    h.rec = this.makeBody(ss, {
      pos,
      quat,
      mass,
      friction,
      inertia: 1.6,
      angDamp: 0.3,
      layer: LAYER.GUN,
      ccd: true,
      group: char?.body?.group ? { filter: char.body.group.filter, id: char.body.group.id, sub: GUN_SUB } : null,
      rec: { handle: h, surface: 'metal', gun: true },
    });
    h.body = h.rec.body;
    this.guns.push(h);
    return h;
  }
  _setGroup(h, char) {
    const J = this.Jolt,
      g = char ? new J.CollisionGroup(char.body.group.filter, char.body.group.id, GUN_SUB) : new J.CollisionGroup();
    this.bi.SetCollisionGroup(h.body.GetID(), g);
    J.destroy(g);
  }
  attachToHand(gun, char, side, gripPos = [0, 0, 0], gripQuat = [0, 0, 0, 1], o = {}) {
    if (gun.char !== char) {
      gun.char = char;
      this._setGroup(gun, char);
    }
    gun.relAt = 0;
    // while it is held it is part of the man: a barrel caught on a door frame, a table or a teammate would wrench the arm and the whole
    // body with it through the stiff grip. The hold pulls it in at walls instead; it is a thing in the world again once let go (detach)
    if (!gun.joints.length) this.bi.SetObjectLayer(gun.body.GetID(), LAYER.HELD);
    const a = { gun, char, side, soft: o.soft || false, p: [...gripPos], q: [...gripQuat], c: null };
    gun.joints.push(a);
    this._makeGrip(a);
    return a;
  }
  _makeGrip(a) {
    const J = this.Jolt,
      hand = a.char.body.recs['hand' + a.side],
      gr = a.gun.rec,
      hc = hand.com,
      gc = gr.com,
      [qx, qy, qz, qw] = a.q;
    const ax = (x, y, z) => {
      const tx = 2 * (qy * z - qz * y),
        ty = 2 * (qz * x - qx * z),
        tz = 2 * (qx * y - qy * x);
      return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx];
    };
    let s;
    const p1 = [a.p[0] - hc[0], a.p[1] - hc[1], a.p[2] - hc[2]],
      p2 = [-gc[0], -gc[1], -gc[2]];
    if (!a.soft) {
      s = new J.FixedConstraintSettings();
      s.mSpace = J.EConstraintSpace_LocalToBodyCOM;
      s.mAutoDetectPoint = false;
      s.mPoint1 = this.v3(...p1);
      s.mPoint2 = this.v3(...p2, 1);
      s.mAxisX1 = this.v3(...ax(1, 0, 0), 2);
      s.mAxisY1 = this.v3(...ax(0, 1, 0), 3);
      s.mAxisX2 = this.v3(1, 0, 0, 4);
      s.mAxisY2 = this.v3(0, 1, 0, 5);
    } else {
      const O = typeof a.soft === 'object' ? a.soft : {};
      s = new J.SixDOFConstraintSettings();
      s.mSpace = J.EConstraintSpace_LocalToBodyCOM;
      // anchor at the hand itself: gun-space position of the hand = inverse grip
      const iq = [-qx, -qy, -qz],
        t = (x, y, z) => {
          const tx = 2 * (iq[1] * z - iq[2] * y),
            ty = 2 * (iq[2] * x - iq[0] * z),
            tz = 2 * (iq[0] * y - iq[1] * x);
          return [x + qw * tx + iq[1] * tz - iq[2] * ty, y + qw * ty + iq[2] * tx - iq[0] * tz, z + qw * tz + iq[0] * ty - iq[1] * tx];
        };
      const hg = t(-a.p[0], -a.p[1], -a.p[2]);
      s.mPosition1 = this.v3(-hc[0], -hc[1], -hc[2]);
      s.mPosition2 = this.v3(hg[0] - gc[0], hg[1] - gc[1], hg[2] - gc[2], 1);
      s.mAxisX1 = this.v3(...ax(1, 0, 0), 2);
      s.mAxisY1 = this.v3(...ax(0, 1, 0), 3);
      s.mAxisX2 = this.v3(1, 0, 0, 4);
      s.mAxisY2 = this.v3(0, 1, 0, 5);
      for (let i = 0; i < 6; i++) s.MakeFreeAxis(i);
      a.o = O;
    }
    const c0 = s.Create(hand.body, gr.body);
    a.c = J.castObject(c0, a.soft ? J.SixDOFConstraint : J.TwoBodyConstraint);
    a.c.AddRef();
    J.destroy(s);
    if (a.soft)
      for (let i = 0; i < 3; i++) {
        const m = a.c.GetMotorSettings(i);
        m.mSpringSettings.mFrequency = a.o.freq ?? 14;
        m.mSpringSettings.mDamping = a.o.damp ?? 1;
        m.mMinForceLimit = -(a.o.force ?? 350);
        m.mMaxForceLimit = a.o.force ?? 350;
        a.c.SetMotorState(i, J.EMotorState_Position);
      }
    this.sys.AddConstraint(a.c);
    this.bi.ActivateBody(gr.body.GetID());
  }
  setGrip(a, pos, quat) {
    a.p = [...pos];
    a.q = [...quat];
    if (a.c) {
      this.sys.RemoveConstraint(a.c);
      a.c.Release();
      a.c = null;
      this._makeGrip(a);
    }
  }
  detach(a) {
    if (!a || !a.c) return;
    this.sys.RemoveConstraint(a.c);
    a.c.Release();
    a.c = null;
    const L = a.gun.joints;
    L.splice(L.indexOf(a), 1);
    if (a.gun.body) {
      if (!L.length) this.bi.SetObjectLayer(a.gun.body.GetID(), LAYER.GUN);
      this.bi.ActivateBody(a.gun.body.GetID());
    }
  }
  release(gun, vel = null) {
    for (const a of [...gun.joints]) this.detach(a);
    if (vel) this.setVel(gun, vel);
    if (gun.char) gun.relAt = this.time + 0.35;
  }
  /** a character is going away: everything he holds must let go first (called by ragdoll dispose) */
  dropAll(char) {
    for (const g of this.guns)
      if (g.char === char) {
        for (const a of [...g.joints]) this.detach(a);
        g.char = null;
        this._setGroup(g, null);
      }
  }
  impulse(h, imp, point) {
    this.R.Set(point[0], point[1], point[2]);
    h.body.AddImpulse(this.v3(imp[0], imp[1], imp[2]), this.R);
    if (h.mass) this.bi.ActivateBody(h.body.GetID());
  }
  angImpulse(h, i) {
    h.body.AddAngularImpulse(this.v3(i[0], i[1], i[2]));
  }
  setVel(h, v, w) {
    h.body.SetLinearVelocity(this.v3(v[0], v[1], v[2]));
    if (w) h.body.SetAngularVelocity(this.v3(w[0], w[1], w[2]));
    this.bi.ActivateBody(h.body.GetID());
  }
  setPose(h, p, q) {
    this.R.Set(p[0], p[1], p[2]);
    this.bi.SetPositionAndRotation(h.body.GetID(), this.R, this.q4(q[0], q[1], q[2], q[3]), this.Jolt.EActivation_Activate);
    this._read(h);
    h.ppos.set(h.pos);
    h.pquat.set(h.quat);
  }
  _read(h) {
    const H = this.Jolt.HEAPF32,
      r = h.rec,
      B = r.B,
      c = r.com,
      q = h.quat;
    q[0] = H[B + 4];
    q[1] = H[B + 5];
    q[2] = H[B + 6];
    q[3] = H[B + 7];
    const x = c[0],
      y = c[1],
      z = c[2],
      tx = 2 * (q[1] * z - q[2] * y),
      ty = 2 * (q[2] * x - q[0] * z),
      tz = 2 * (q[0] * y - q[1] * x);
    h.pos[0] = H[B] - (x + q[3] * tx + q[1] * tz - q[2] * ty);
    h.pos[1] = H[B + 1] - (y + q[3] * ty + q[2] * tx - q[0] * tz);
    h.pos[2] = H[B + 2] - (z + q[3] * tz + q[0] * ty - q[1] * tx);
    if (h.vel) {
      const M = r.M;
      h.vel[0] = H[M];
      h.vel[1] = H[M + 1];
      h.vel[2] = H[M + 2];
      h.ang[0] = H[M + 4];
      h.ang[1] = H[M + 5];
      h.ang[2] = H[M + 6];
    }
  }

  /** 2 collision steps with few iterations, or 1 with more: half the price, a little less sure-footed */
  tune(sub) {
    if (this.substeps === sub) return;
    this.substeps = sub;
    const ps = this.sys.GetPhysicsSettings();
    ps.mNumVelocitySteps = sub === 1 ? 8 : 5;
    this.sys.SetPhysicsSettings(ps);
  }
  // ── stepping ──
  step(dt) {
    this.time += dt;
    this.stepId = (this.stepId || 0) + 1;
    this.thuds.length = 0;
    this.jolt.Step(dt, this.substeps);
    for (const h of this.dyn) {
      h.ppos.set(h.pos);
      h.pquat.set(h.quat);
      this._read(h);
    }
    for (const h of this.guns) {
      h.ppos.set(h.pos);
      h.pquat.set(h.quat);
      this._read(h);
      if (h.relAt && this.time > h.relAt) {
        h.relAt = 0;
        if (!h.joints.length) {
          h.char = null;
          this._setGroup(h, null);
        }
      }
    }
  }
  render(a) {
    const f = h => {
      const m = h.mesh;
      if (!m) return;
      const p = h.pos,
        o = h.ppos,
        q = h.quat,
        r = h.pquat;
      m.position.set(o[0] + (p[0] - o[0]) * a, o[1] + (p[1] - o[1]) * a, o[2] + (p[2] - o[2]) * a);
      const s = q[0] * r[0] + q[1] * r[1] + q[2] * r[2] + q[3] * r[3] < 0 ? -a : a,
        u = 1 - a;
      m.quaternion.set(r[0] * u + q[0] * s, r[1] * u + q[1] * s, r[2] * u + q[2] * s, r[3] * u + q[3] * s).normalize();
    };
    for (const h of this.dyn) f(h);
    for (const h of this.guns) f(h);
  }

  // ── contacts: rec.touch = stepId of the last contact with something that is not himself; hard hits are queued in this.thuds ──
  _contacts() {
    const J = this.Jolt,
      L = (this.listener = new J.ContactListenerJS()),
      recs = this.recs;
    this.thuds = [];
    const mark = (a, b, m, first) => {
      const A = recs.get(a),
        B = recs.get(b);
      if (!A || !B || (A.char && A.char === B.char)) return;
      const id = this.stepId;
      A.touch = B.touch = id;
      A.other = B;
      B.other = A;
      const H = J.HEAPF32,
        n = m >> 2;
      // manifold: base offset (4f) then normal (4f), 1 → 2. Which way is up tells who carries whom.
      const ny = H[n + 5];
      if (ny < -0.5) {
        A.ground = id;
      } else if (ny > 0.5) {
        B.ground = id;
      }
      if (first) {
        const vx = (A.M ? H[A.M] : 0) - (B.M ? H[B.M] : 0),
          vy = (A.M ? H[A.M + 1] : 0) - (B.M ? H[B.M + 1] : 0),
          vz = (A.M ? H[A.M + 2] : 0) - (B.M ? H[B.M + 2] : 0),
          v = vx * H[n + 4] + vy * ny + vz * H[n + 6];
        if (v > 1.1 && this.thuds.length < 24) this.thuds.push({ a: A, b: B, v });
      }
    };
    L.OnContactValidate = () => J.ValidateResult_AcceptAllContactsForThisBodyPair;
    L.OnContactAdded = (a, b, m) => mark(a, b, m, true);
    L.OnContactPersisted = (a, b, m) => mark(a, b, m, false);
    L.OnContactRemoved = () => {};
    this.sys.SetContactListener(L);
  }

  // ── rays ──
  _ray() {
    const J = this.Jolt;
    this.ray = new J.RRayCast(this.R, this.V[0]);
    this.rs = new J.RayCastSettings();
    this.rs.mTreatConvexAsSolid = false;
    this.col = new J.CastRayClosestHitCollisionCollector();
    this.bpf = new J.BroadPhaseLayerFilter();
    this.olf = new J.ObjectLayerFilter();
    this.sf = new J.ShapeFilter();
    this.bf = new J.BodyFilterJS();
    this.bf.ShouldCollide = p => {
      const r = this.byId.get(J.HEAPU32[p >> 2]),
        o = this.ropt;
      if (!r) return true;
      if (r.gun) return !!o.guns && r.handle.char !== o.ignore;
      if (r.char && (r.char === o.ignore || o.humans === false)) return false;
      return true;
    };
    this.bf.ShouldCollideLocked = () => true;
  }
  raycast(o, d, max = 100, opt = {}) {
    const l = Math.hypot(d[0], d[1], d[2]) || 1,
      H = this.Jolt.HEAPF32,
      dx = d[0] / l,
      dy = d[1] / l,
      dz = d[2] / l,
      c = this.col;
    this.ropt = opt;
    this.R.Set(o[0], o[1], o[2]);
    this.ray.mOrigin = this.R;
    this.ray.mDirection = this.v3(dx * max, dy * max, dz * max);
    c.Reset();
    this.nq.CastRay(this.ray, this.rs, c, this.bpf, this.olf, this.bf, this.sf);
    if (!c.HadHit()) return null;
    const h = c.mHit,
      dist = h.mFraction * max,
      point = [o[0] + dx * dist, o[1] + dy * dist, o[2] + dz * dist],
      r = this.byId.get(h.mBodyID.GetIndexAndSequenceNumber());
    if (!r) return null;
    this.R.Set(point[0], point[1], point[2]);
    const nn = r.body.GetWorldSpaceSurfaceNormal(h.mSubShapeID2, this.R),
      n = [nn.GetX(), nn.GetY(), nn.GetZ()];
    if (n[0] * dx + n[1] * dy + n[2] * dz > 0) {
      n[0] = -n[0];
      n[1] = -n[1];
      n[2] = -n[2];
    }
    let surface = r.surface;
    if (r.char && r.surfaceAt) {
      const B = r.B,
        qx = -H[B + 4],
        qy = -H[B + 5],
        qz = -H[B + 6],
        qw = H[B + 7];
      const f = (x, y, z) => {
        const tx = 2 * (qy * z - qz * y),
          ty = 2 * (qz * x - qx * z),
          tz = 2 * (qx * y - qy * x);
        return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx];
      };
      const lp = f(point[0] - H[B], point[1] - H[B + 1], point[2] - H[B + 2]);
      surface = r.surfaceAt(lp[0] + r.com[0], lp[1] + r.com[1], lp[2] + r.com[2], f(n[0], n[1], n[2]));
    }
    return {
      dist,
      point,
      normal: n,
      char: r.char || null,
      joint: r.joint || null,
      region: r.region || null,
      side: r.side || null,
      surface,
      handle: r.handle || null,
    };
  }
}
