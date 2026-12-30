/**
 * The sales office: an open corner room seen from above, with five people at white desks and
 * two big wall screens. The agent that is working moves and the camera glides to them, like a
 * video. It only shows what the screen's rules are doing; it does not send, call or save anything.
 * People: Microsoft Rocketbox (MIT, see public/models/office-team/LICENSE.md).
 */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { Environment, Html, Lightformer } from '@react-three/drei';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { woodFloorTexture } from '../materials/roomTextures';
import logoDark from '../../assets/brand/logo-dark.jpg';
import type { SalesAgentId } from '../../features/salesagents/salesAgents';
import { PersonRig, type BodyPose } from './rig';
import { drawDraftWall, drawIdle, drawSide, drawTeamWall, drawWork, makeScreen, wallArt, type ScreenContent } from './screens';

export type AgentStatus = 'Idle' | 'Working' | 'Done';
type Action = 'type' | 'phone' | 'write' | 'calculate' | 'read';
type Vec3 = [number, number, number];

interface Seat {
  id: SalesAgentId;
  name: string;
  file: string;
  clips: 'f' | 'm';
  at: Vec3;
  /** What the person does in each step. */
  acts: [Action, Action];
}
const deg = Math.PI / 180;
/** Five places like the five on a dice; everyone faces the back right wall. */
const D = 1.85;
const SEATS: Seat[] = [
  { id: 'lead', name: 'Lead Agent', file: 'lead', clips: 'f', at: [-D, 0, D + 0.55], acts: ['type', 'phone'] },
  { id: 'followup', name: 'Follow-up Agent', file: 'followup', clips: 'f', at: [-D, 0, -D + 0.55], acts: ['write', 'type'] },
  { id: 'quotation', name: 'Quotation Agent', file: 'quotation', clips: 'm', at: [0, 0, 0.55], acts: ['calculate', 'type'] },
  { id: 'visit', name: 'Visit Agent', file: 'visit', clips: 'm', at: [D, 0, -D + 0.55], acts: ['type', 'phone'] },
  { id: 'closing', name: 'Closing Agent', file: 'closing', clips: 'm', at: [D, 0, D + 0.55], acts: ['read', 'type'] },
];
/** Half the floor, and the height of the two walls. */
const HALF = 3.7;
const WALL_H = 3.3;

const TOP = 0.74;
/** The free side of every desk (-1 = the person's right), towards the camera; the monitors start on the other. */
const SIDE = -1;

/** Where the papers lie on the desk, on the free side. */
const paperX = (side: number) => side * 0.34;
const keysX = (side: number) => -side * 0.12;

function poseFor(act: Action, side: number, t: number): BodyPose {
  const wob = (f: number, a: number) => Math.sin(t * f) * a;
  switch (act) {
    case 'phone':
      return {
        L: { at: [0.062, 0.95, 0.35], fingers: [-0.35, 0.8, 0.35], palm: [-0.75, 0, -0.6], curl: 0.55 },
        R: { at: [-0.062, 0.95 + wob(7, 0.003), 0.35], fingers: [0.35, 0.8, 0.35], palm: [0.75, 0, -0.6], curl: 0.55 },
        look: [0, 1.05, 0.42],
      };
    case 'write': {
      const x = paperX(side);
      return {
        L: { at: [x + 0.15, TOP + 0.05, 0.42], fingers: [-0.45, -0.1, 1], palm: [0, -1, -0.1], curl: 0.12 },
        R: { at: [x - 0.09 + wob(1.3, 0.03), TOP + 0.055 + wob(11, 0.003), 0.41 + wob(9, 0.008)], fingers: [0.35, -0.2, 0.9], palm: [0.65, -0.75, 0], curl: 0.55 },
        look: [x, TOP, 0.5],
      };
    }
    case 'calculate':
      return {
        L: { at: [paperX(side) + 0.06, TOP + 0.05, 0.41], fingers: [-0.2, -0.1, 1], palm: [0, -1, -0.1], curl: 0.15 },
        R: { at: [side * 0.12 + wob(2.3, 0.02), TOP + 0.09 + wob(10, 0.014), 0.4 + wob(1.7, 0.02)], fingers: [0.15, -0.35, 1], palm: [0, -1, -0.3], curl: 0.3 },
        look: [side * 0.2, TOP, 0.52],
      };
    case 'read':
      return {
        L: { at: [0.125, 0.88 + wob(1.1, 0.005), 0.37], fingers: [-0.45, 0.65, 0.5], palm: [-0.7, 0.1, -0.6], curl: 0.5 },
        R: { at: [-0.125, 0.88 + wob(1.1, 0.005), 0.37], fingers: [0.45, 0.65, 0.5], palm: [0.7, 0.1, -0.6], curl: 0.5 },
        look: [wob(1.6, 0.06), 0.96, 0.45],
      };
    default:
      return {
        L: { at: [keysX(side) + 0.11 + wob(1.9, 0.012), TOP + 0.075, 0.4], fingers: [-0.15, -0.12, 1], palm: [0, -1, -0.1], curl: 0.28 },
        R: { at: [keysX(side) - 0.11 + wob(2.6, 0.012), TOP + 0.075, 0.4], fingers: [0.15, -0.12, 1], palm: [0, -1, -0.1], curl: 0.28 },
        look: [-side * 0.28, 1.03, 0.85],
      };
  }
}

const mat = (color: string, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const M = {
  desk: mat('#f3f2f4', 0.45),
  drawer: mat('#e6e5ea', 0.5),
  slit: mat('#2a2b30', 0.6),
  charcoal: mat('#2b2b2f', 0.55),
  black: mat('#141416', 0.4),
  leather: mat('#1b1b1e', 0.42),
  chrome: mat('#c9ccd2', 0.18, 0.9),
  metal: mat('#9a9da1', 0.3, 0.8),
  gold: mat('#c6a77b', 0.35, 0.7),
  leaf: mat('#3f7d4a', 0.55),
  leafDark: mat('#2c5f3b', 0.55),
  pot: mat('#efeef0', 0.5),
  potDark: mat('#3a3a40', 0.7),
  paper: mat('#ffffff', 0.9),
  key: mat('#e6e4df', 0.7),
  wall: mat('#bdbcc8', 0.95),
  cap: mat('#26262d', 0.8),
  ground: mat('#3b3d46', 0.95),
  walnut: mat('#4a2c20', 0.5),
  teal: mat('#11806f', 0.35),
  glow: new THREE.MeshBasicMaterial({ color: '#ffe9c4', toneMapped: false }),
};
const TONES = ['#8a623c', '#d9c7a7', '#5b6b5d', '#7a3f3a', '#2f4858', '#c9a08e', '#b7b2a8'].map((c) => mat(c, 0.6));

function Box({ s, p, m, r, shadow = true }: { s: Vec3; p: Vec3; m: THREE.Material; r?: Vec3; shadow?: boolean }) {
  return (
    <mesh position={p} rotation={r} material={m} castShadow={shadow} receiveShadow>
      <boxGeometry args={s} />
    </mesh>
  );
}
function Rod({ r, h, p, m, top }: { r: number; h: number; p: Vec3; m: THREE.Material; top?: number }) {
  return (
    <mesh position={p} material={m} castShadow receiveShadow>
      <cylinderGeometry args={[top ?? r, r, h, 20]} />
    </mesh>
  );
}
/** Long leaves that rise from the pot and bend outwards. */
function Plant({ p, k = 1, leaves = 14, wide = 1, dark = false }: { p: Vec3; k?: number; leaves?: number; wide?: number; dark?: boolean }) {
  const leaf = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.16 * wide, 0.8, 4, 12);
    const at = g.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const v = at.getY(i) / 0.8 + 0.5;
      const across = Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.08)) ** 0.7;
      const x = at.getX(i) * across;
      at.setXYZ(i, x, Math.sin(v * 1.35) * 0.62, (1 - Math.cos(v * 1.35)) * 0.62 + Math.abs(x) * 0.35);
    }
    g.computeVertexNormals();
    return g;
  }, [wide]);
  const green = useMemo(() => {
    const m = (dark ? M.leafDark : M.leaf).clone();
    m.side = THREE.DoubleSide;
    return m;
  }, [dark]);
  useEffect(() => () => { leaf.dispose(); green.dispose(); }, [leaf, green]);
  return (
    <group position={p} scale={k}>
      <Rod r={0.12} top={0.16} h={0.3} p={[0, 0.15, 0]} m={dark ? M.potDark : M.pot} />
      <Rod r={0.145} h={0.02} p={[0, 0.292, 0]} m={M.walnut} />
      {Array.from({ length: leaves }, (_, i) => (
        <mesh key={i} geometry={leaf} material={green} position={[0, 0.28, 0]} rotation={[(i % 3) * 0.22 - 0.15, i * 2.4, 0, 'YXZ']} scale={0.75 + (i % 4) * 0.12} castShadow receiveShadow />
      ))}
    </group>
  );
}

/** Black office chair with a high back, arm rests and a chrome base. */
function Chair() {
  return (
    <group>
      <mesh position={[0, 0.42, 0]} material={M.leather} castShadow receiveShadow><boxGeometry args={[0.5, 0.09, 0.5]} /></mesh>
      <group position={[0, 0.76, -0.28]} rotation={[-0.1, 0, 0]}>
        <Box s={[0.47, 0.62, 0.06]} p={[0, 0, 0]} m={M.leather} />
        {[-0.2, 0, 0.2].map((y) => <Box key={y} s={[0.42, 0.17, 0.02]} p={[0, y, -0.034]} m={M.charcoal} />)}
      </group>
      {[-1, 1].map((x) => (
        <group key={x}>
          <Box s={[0.05, 0.025, 0.26]} p={[x * 0.29, 0.63, -0.06]} m={M.leather} />
          <Box s={[0.022, 0.22, 0.022]} p={[x * 0.29, 0.52, -0.14]} m={M.chrome} />
          <Box s={[0.06, 0.02, 0.03]} p={[x * 0.265, 0.42, -0.14]} m={M.chrome} />
        </group>
      ))}
      <Rod r={0.028} h={0.3} p={[0, 0.24, 0]} m={M.chrome} />
      {[0, 1, 2, 3, 4].map((i) => (
        <group key={i} rotation={[0, (i * Math.PI * 2) / 5, 0]}>
          <Box s={[0.04, 0.028, 0.29]} p={[0, 0.075, 0.14]} m={M.chrome} />
          <Rod r={0.03} h={0.05} p={[0, 0.028, 0.28]} m={M.black} />
        </group>
      ))}
    </group>
  );
}

/** A drawer unit under the desk; the drawers open towards the person. */
function Drawers({ x }: { x: number }) {
  return (
    <group position={[x, 0, 0.64]}>
      <Box s={[0.44, 0.64, 0.64]} p={[0, 0.36, 0]} m={M.drawer} />
      {[0.15, 0.36, 0.57].map((y) => (
        <group key={y} position={[0, y, -0.324]}>
          <Box s={[0.42, 0.195, 0.012]} p={[0, 0, 0]} m={M.desk} />
          <Box s={[0.17, 0.016, 0.01]} p={[0, 0.045, -0.007]} m={M.slit} shadow={false} />
        </group>
      ))}
    </group>
  );
}

function Monitor({ x, turn, texture }: { x: number; turn: number; texture: THREE.Texture }) {
  return (
    <group position={[x, TOP + 0.02, 0.84]} rotation={[0, turn, 0]}>
      <Box s={[0.22, 0.012, 0.16]} p={[0, 0.006, 0]} m={M.charcoal} />
      <Box s={[0.035, 0.2, 0.02]} p={[0, 0.1, 0.03]} m={M.charcoal} />
      <Box s={[0.6, 0.38, 0.02]} p={[0, 0.32, 0]} m={M.black} />
      <mesh position={[0, 0.32, -0.0115]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.576, 0.36]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

interface PersonProps {
  seat: Seat;
  status: AgentStatus;
  step: number;
  content?: ScreenContent;
  company: string;
  label: boolean;
  stepMs: number;
}

function Desk({ seat, status, step, content, company, label, stepMs }: PersonProps) {
  const model = useLoader(GLTFLoader, `./models/office-team/${seat.file}.glb`).scene;
  const clips = useLoader(GLTFLoader, `./models/office-team/anim-${seat.clips}.glb`).animations;
  const group = useRef<THREE.Group>(null);
  const phone = useRef<THREE.Group>(null);
  const sheet = useRef<THREE.Group>(null);
  const pen = useRef<THREE.Mesh>(null);
  const rig = useRef<PersonRig | null>(null);
  const live = useRef({ w: 0, t: 0, since: 0, drawn: '', act: 'type' as Action, key: '' });
  const side = SIDE;
  const working = status === 'Working';
  const act = working ? (seat.acts[step] ?? 'type') : null;
  const monitor = useMemo(() => makeScreen(768, 480), []);
  const second = useMemo(() => makeScreen(576, 360), []);
  const mobile = useMemo(() => makeScreen(300, 600), []);
  useEffect(() => () => [monitor, second, mobile].forEach((x) => x.texture.dispose()), [monitor, second, mobile]);

  useEffect(() => {
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
    });
    rig.current = new PersonRig(model, clips.find((c) => c.name === 'idle') ?? clips[0], SEATS.indexOf(seat) * 2.7);
    return () => rig.current?.dispose();
  }, [model, clips, seat]);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g || !rig.current) return;
    const dt = Math.min(delta, 0.1);
    const s = live.current;
    s.t += dt;
    const key = `${status}:${step}`;
    if (key !== s.key) {
      s.key = key;
      s.since = s.t;
      s.drawn = '';
      // The camera cuts between steps, so the hands go straight to the new work.
      if (act && act !== s.act) s.w = Math.min(s.w, 0.35);
    }
    if (act) s.act = act;
    s.w = THREE.MathUtils.damp(s.w, act ? 1 : 0, act ? 7 : 3, dt);
    rig.current.update(dt, g, poseFor(s.act, side, s.t), s.w, s.act === 'type' || s.act === 'phone' || s.act === 'calculate' ? s.t : 0);

    // Mobile, papers and pen move from the desk into the hands, wherever this person's hands are.
    const [fl, fr, tip] = ['Bip01_L_Finger21', 'Bip01_R_Finger21', 'Bip01_R_Finger12'].map((n) => g.worldToLocal(model.getObjectByName(n)!.getWorldPosition(new THREE.Vector3())));
    const grip = fl.add(fr).multiplyScalar(0.5);
    const hold = (o: THREE.Object3D | null, on: boolean, desk: Vec3, deskR: Vec3, held: Vec3, heldR: Vec3) => {
      if (!o) return;
      const k = on ? s.w : 0;
      o.position.set(...desk).lerp(new THREE.Vector3(...held), k);
      o.quaternion.setFromEuler(new THREE.Euler(...deskR)).slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(...heldR)), k);
    };
    hold(phone.current, s.act === 'phone', [side * 0.53, TOP + 0.03, 0.42], [-Math.PI / 2, 0, Math.PI + 0.2 * side], [grip.x, grip.y + 0.035, grip.z - 0.012], [-0.42, Math.PI, 0]);
    hold(sheet.current, s.act === 'read', [paperX(side), TOP + 0.021, 0.49], [-Math.PI / 2, 0, Math.PI], [grip.x, grip.y + 0.06, grip.z - 0.005], [-0.5, Math.PI, 0]);
    if (pen.current) {
      const k = s.act === 'write' ? s.w : 0;
      pen.current.position.set(paperX(side), TOP + 0.028, 0.5).lerp(new THREE.Vector3(tip.x - 0.005, tip.y + 0.045, tip.z - 0.02), k);
      pen.current.rotation.set(THREE.MathUtils.lerp(Math.PI / 2, -0.45, k), 0, THREE.MathUtils.lerp(0.2, 0.35, k));
    }

    const p = Math.min(1, ((s.t - s.since) * 1000) / (stepMs * 0.85));
    const frame = working ? `${key}:${Math.floor(p * 26)}` : `${status}:${company}`;
    if (frame !== s.drawn) {
      s.drawn = frame;
      drawSide(second, seat.name, status, working ? p : status === 'Done' ? 1 : 0);
      for (const scr of [monitor, mobile]) {
        if (working && content) drawWork(scr, content, p);
        else drawIdle(scr, company, status === 'Done');
      }
    }
  });

  return (
    <group ref={group} position={seat.at} rotation={[0, Math.PI, 0]}>
      <Chair />
      <primitive object={model} scale={0.01} />
      {/* White desk with drawers on both sides, two monitors */}
      <Box s={[1.72, 0.04, 0.8]} p={[0, TOP, 0.64]} m={M.desk} />
      <Drawers x={-0.62} />
      <Drawers x={0.62} />
      <Box s={[0.82, 0.4, 0.02]} p={[0, 0.52, 0.93]} m={M.drawer} />
      <Monitor x={0.12} turn={0.1} texture={monitor.texture} />
      <Monitor x={-0.5} turn={-0.32} texture={second.texture} />
      <group position={[keysX(side), TOP + 0.025, 0.54]}>
        <Box s={[0.42, 0.014, 0.14]} p={[0, 0, 0]} m={M.charcoal} />
        {[0, 1, 2, 3].map((r) => (
          <Box key={r} s={[0.395, 0.008, 0.024]} p={[0, 0.009, -0.048 + r * 0.032]} m={M.key} shadow={false} />
        ))}
      </group>
      {/* Mobile */}
      <group ref={phone}>
        <Box s={[0.076, 0.156, 0.009]} p={[0, 0, 0]} m={M.black} />
        <mesh position={[0, 0, 0.0052]}>
          <planeGeometry args={[0.07, 0.147]} />
          <meshBasicMaterial map={mobile.texture} toneMapped={false} />
        </mesh>
      </group>
      {/* Papers, pen, calculator */}
      <group ref={sheet}>
        <Box s={[0.21, 0.297, 0.002]} p={[0, 0, 0]} m={M.paper} />
        {Array.from({ length: 8 }, (_, i) => (
          <mesh key={i} position={[i % 3 ? -0.01 : -0.03, 0.105 - i * 0.027, 0.0016]} material={M.metal}>
            <planeGeometry args={[i % 3 ? 0.15 : 0.11, 0.005]} />
          </mesh>
        ))}
      </group>
      <mesh ref={pen} material={M.black} castShadow>
        <cylinderGeometry args={[0.0045, 0.003, 0.145, 10]} />
      </mesh>
      {seat.id === 'quotation' && (
        <group position={[side * 0.16, TOP + 0.027, 0.53]}>
          <Box s={[0.1, 0.016, 0.15]} p={[0, 0, 0]} m={M.charcoal} />
          <Box s={[0.08, 0.004, 0.03]} p={[0, 0.01, 0.05]} m={M.leaf} />
          {Array.from({ length: 12 }, (_, i) => (
            <Box key={i} s={[0.02, 0.006, 0.016]} p={[-0.027 + (i % 3) * 0.027, 0.01, 0.02 - Math.floor(i / 3) * 0.024]} m={M.key} shadow={false} />
          ))}
        </group>
      )}
      {/* Mug, laminate samples, small plant */}
      <Rod r={0.034} top={0.038} h={0.09} p={[side * 0.7, TOP + 0.065, 0.55]} m={M.gold} />
      <Plant p={[0.7, TOP + 0.02, 0.84]} k={0.42} dark leaves={12} />
      {[0, 1, 2, 3].map((i) => (
        <Box key={i} s={[0.13, 0.01, 0.2]} p={[0.64, TOP + 0.026 + i * 0.011, 0.5]} r={[0, i * 0.16 - 0.24, 0]} m={TONES[(i + SEATS.indexOf(seat)) % TONES.length]} />
      ))}
      {label && (
        <Html position={[0, 1.72, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div style={{ whiteSpace: 'nowrap', font: '600 12px Inter, "Segoe UI", sans-serif', background: 'rgba(29,28,26,0.86)', color: '#fff', padding: '4px 9px', borderRadius: 8 }}>
            {seat.name}
            <span style={{ marginLeft: 7, color: status === 'Done' ? '#8fd6a6' : status === 'Working' ? '#f0bb63' : '#bdb6aa' }}>{status}</span>
          </div>
        </Html>
      )}
    </group>
  );
}

/** A big screen on the wall with a black frame and round corners. */
function WallScreen({ texture, w, h }: { texture: THREE.Texture; w: number; h: number }) {
  const [frame, face] = useMemo(() => {
    const plate = (pw: number, ph: number, r: number) => {
      const s = new THREE.Shape();
      const x = pw / 2;
      const y = ph / 2;
      s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
      return s;
    };
    const back = new THREE.ExtrudeGeometry(plate(w + 0.1, h + 0.1, 0.16), { depth: 0.06, bevelEnabled: false, curveSegments: 10 });
    const front = new THREE.ShapeGeometry(plate(w, h, 0.12), 10);
    const at = front.attributes.position;
    const uv = front.attributes.uv;
    for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / w + 0.5, at.getY(i) / h + 0.5);
    return [back, front];
  }, [w, h]);
  useEffect(() => () => { frame.dispose(); face.dispose(); }, [frame, face]);
  return (
    <group>
      <mesh geometry={frame} material={M.black} />
      <mesh geometry={face} position={[0, 0, 0.064]}><meshBasicMaterial map={texture} toneMapped={false} /></mesh>
    </group>
  );
}

function Framed({ map }: { map: THREE.Texture }) {
  return (
    <group>
      <Box s={[0.98, 1.28, 0.05]} p={[0, 0, 0.025]} m={M.black} />
      <mesh position={[0, 0, 0.052]}><planeGeometry args={[0.92, 1.22]} /><meshStandardMaterial map={map} roughness={0.8} /></mesh>
    </group>
  );
}

function Lamp({ p }: { p: Vec3 }) {
  return (
    <group position={p}>
      <Rod r={0.007} h={3} p={[0, 1.6, 0]} m={M.black} />
      <Rod r={0.13} top={0.06} h={0.22} p={[0, 0, 0]} m={M.black} />
      <mesh position={[0, -0.09, 0]} material={M.glow}><sphereGeometry args={[0.075, 16, 12]} /></mesh>
      <pointLight position={[0, -0.3, 0]} color="#ffd9a3" intensity={5} distance={5} decay={2} />
    </group>
  );
}

/** Dark wood bench with a teal cushion, in front of the room. */
function Bench({ p, turn }: { p: Vec3; turn: number }) {
  return (
    <group position={p} rotation={[0, turn, 0]}>
      <Box s={[1.9, 0.34, 0.6]} p={[0, 0.17, 0]} m={M.walnut} />
      <Box s={[0.7, 0.3, 0.6]} p={[0.6, 0.48, 0]} m={M.walnut} />
      <Box s={[0.44, 0.4, 0.14]} p={[0.05, 0.54, -0.02]} r={[-0.25, 0.25, 0.1]} m={M.teal} />
    </group>
  );
}

interface RoomProps {
  company: string;
  owner: boolean;
  rows: { id: SalesAgentId; name: string; status: AgentStatus }[];
  line: string;
  content?: ScreenContent;
  stepMs: number;
}

function Room({ company, owner, rows, line, content, stepMs }: RoomProps) {
  const floor = useMemo(() => {
    const t = woodFloorTexture().clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(5, 5);
    t.needsUpdate = true;
    return t;
  }, []);
  const logo = useLoader(THREE.TextureLoader, logoDark);
  const [team, draft] = useMemo(() => [makeScreen(1800, 720), makeScreen(1800, 720)], []);
  const [artA, artB] = useMemo(() => [wallArt(1), wallArt(2)], []);
  const logoArt = useMemo(() => {
    const t = logo.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [logo]);
  const writing = useRef({ t: 0, shown: -1 });
  useEffect(() => { writing.current = { t: 0, shown: -1 }; }, [content, rows]);
  useEffect(() => drawTeamWall(team, company, rows, line), [team, company, rows, line]);
  useFrame((_, dt) => {
    const w = writing.current;
    w.t += Math.min(dt, 0.1);
    const p = content ? Math.min(1, (w.t * 1000) / (stepMs * 0.85)) : 1;
    const k = Math.floor(p * 26);
    if (k === w.shown) return;
    w.shown = k;
    drawDraftWall(draft, company, content, p, rows);
  });
  useEffect(() => () => [floor, artA, artB, logoArt, team.texture, draft.texture].forEach((t) => t.dispose()), [floor, artA, artB, logoArt, team, draft]);
  const size = HALF * 2;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.13, 0]} material={M.ground} receiveShadow><planeGeometry args={[60, 60]} /></mesh>
      <Box s={[size + 0.08, 0.1, size + 0.08]} p={[0, -0.06, 0]} m={M.cap} />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial map={floor} color="#a08262" roughness={0.38} />
      </mesh>
      {/* Two walls that meet in the back corner */}
      <Box s={[0.14, WALL_H, size + 0.14]} p={[-HALF - 0.07, WALL_H / 2, -0.07]} m={M.wall} />
      <Box s={[size, WALL_H, 0.14]} p={[0, WALL_H / 2, -HALF - 0.07]} m={M.wall} />
      <Box s={[0.2, 0.07, size + 0.2]} p={[-HALF - 0.07, WALL_H + 0.035, -0.07]} m={M.cap} />
      <Box s={[size + 0.06, 0.07, 0.2]} p={[0.03, WALL_H + 0.035, -HALF - 0.07]} m={M.cap} />
      <Box s={[0.02, 0.09, size]} p={[-HALF + 0.01, 0.045, 0]} m={M.cap} />
      <Box s={[size, 0.09, 0.02]} p={[0, 0.045, -HALF + 0.01]} m={M.cap} />
      {/* Left wall: the team. Right wall: the draft being written. */}
      <group position={[-HALF, 2.05, -0.95]} rotation-y={Math.PI / 2}><WallScreen texture={team.texture} w={5} h={2} /></group>
      <group position={[-0.95, 2.05, -HALF]}><WallScreen texture={draft.texture} w={5} h={2} /></group>
      <pointLight position={[-HALF + 1, 2.1, -0.9]} color="#dfe6ff" intensity={5} distance={5} />
      <pointLight position={[-0.9, 2.1, -HALF + 1]} color="#dfe6ff" intensity={5} distance={5} />
      <group position={[-HALF, 1.75, 2.75]} rotation-y={Math.PI / 2}><Framed map={artA} /></group>
      <group position={[2.75, 1.75, -HALF]}><Framed map={artB} /></group>
      {/* Plants and a low cupboard in the corner */}
      <Plant p={[-HALF + 0.5, 0, -HALF + 0.5]} k={1.75} leaves={16} wide={2} />
      <Plant p={[-HALF + 0.42, 0, 0.35]} k={1.25} leaves={18} />
      <Plant p={[HALF - 0.45, 0, -HALF + 0.42]} k={1.25} leaves={18} />
      <Plant p={[-HALF + 0.45, 0, HALF - 0.45]} k={1.2} leaves={14} wide={1.6} dark />
      <group position={[0, 0, -HALF + 0.26]}>
        <Box s={[1.5, 0.62, 0.42]} p={[0, 0.33, 0]} m={M.walnut} />
        {TONES.map((m, i) => <Box key={i} s={[0.055, 0.2 + (i % 3) * 0.03, 0.16]} p={[-0.6 + i * 0.065, 0.75, 0]} m={m} />)}
        {owner && (
          <mesh position={[0.35, 0.86, 0.05]} rotation-x={-0.12}><planeGeometry args={[0.5, 0.436]} /><meshStandardMaterial map={logoArt} roughness={0.6} /></mesh>
        )}
      </group>
      <Bench p={[-1.5, -0.13, HALF + 1.05]} turn={0} />
      <Bench p={[HALF + 1.05, -0.13, -1.5]} turn={Math.PI / 2} />
      <Lamp p={[-HALF + 0.45, 3.78, 1.1]} />
      <Lamp p={[1.1, 3.78, -HALF + 0.45]} />
      <Lamp p={[-HALF + 0.45, 3.78, 2.9]} />
      <Lamp p={[2.9, 3.78, -HALF + 0.45]} />
    </group>
  );
}

/** The whole room from above; the camera glides down to the working person and back. */
function Camera({ working, step, still }: { working: SalesAgentId | null; step: number; still: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  // Angle round the room, height angle, distance and the point looked at.
  const now = useRef<{ turn: number; up: number; far: number; at: THREE.Vector3 } | null>(null);
  const clock = useRef(0);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    clock.current += dt;
    const seat = still || !working ? undefined : SEATS.find((x) => x.id === working);
    const aspect = size.width / size.height;
    const sway = still ? 0 : Math.sin(clock.current * 0.25) * 0.8;
    const want = seat
      ? { turn: (step ? 36 : 62) + sway, up: step ? 27 : 24, far: aspect < 1.2 ? 8.6 : 7.4, at: new THREE.Vector3(seat.at[0] - 0.05, 0.98, seat.at[2] - 0.5) }
      : { turn: 45 + sway, up: 33, far: Math.max(22.9, 29 / Math.max(aspect, 0.6)), at: new THREE.Vector3(-0.2, 0.8, -0.2) };
    const c = (now.current ??= { ...want });
    const ease = still ? 1 : 1 - Math.exp(-dt * 2.6);
    c.turn += (want.turn - c.turn) * ease;
    c.up += (want.up - c.up) * ease;
    c.far += (want.far - c.far) * ease;
    c.at.lerp(want.at, ease);
    const flat = Math.cos(c.up * deg) * c.far;
    camera.position.set(c.at.x + Math.sin(c.turn * deg) * flat, c.at.y + Math.sin(c.up * deg) * c.far, c.at.z + Math.cos(c.turn * deg) * flat);
    camera.lookAt(c.at);
  });
  return null;
}

export interface OfficeSceneProps {
  status: Record<SalesAgentId, AgentStatus>;
  step: number;
  stepText: string;
  content?: ScreenContent;
  company: string;
  owner: boolean;
  stepMs: number;
  /** No camera moves, for people who asked their device for less motion. */
  still: boolean;
}

export function OfficeScene({ status, step, stepText, content, company, owner, stepMs, still }: OfficeSceneProps) {
  const working = SEATS.find((s) => status[s.id] === 'Working')?.id ?? null;
  // Name tags would cover each other on a phone; the cards below show the same.
  const wide = useThree((s) => s.size.width) > 600;
  const done = SEATS.every((s) => status[s.id] === 'Done');
  const rows = useMemo(() => SEATS.map((s) => ({ id: s.id, name: s.name, status: status[s.id] })), [status]);
  const line = working ? stepText : done ? '3 drafts ready' : 'Ready to start';
  return (
    <>
      <color attach="background" args={['#1b1d27']} />
      <Camera working={working} step={step} still={still} />
      <hemisphereLight args={['#f4f2ff', '#6d5a4c', 0.85]} />
      <directionalLight position={[1.5, 8, 5.5]} intensity={1.7} color="#fff1df" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-radius={6} shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={6} shadow-camera-bottom={-6} shadow-camera-far={20} />
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={0.9} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} color="#fff4e6" />
        <Lightformer intensity={0.8} position={[-6, 2, 0]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} color="#dfe6ff" />
        <Lightformer intensity={0.8} position={[0, 2, -6]} scale={[6, 3, 1]} color="#dfe6ff" />
      </Environment>
      <Room company={company} owner={owner} rows={rows} line={line} content={content} stepMs={stepMs} />
      {SEATS.map((s) => (
        <Desk key={s.id} seat={s} status={status[s.id]} step={step} content={working === s.id ? content : undefined} company={company} label={wide && (!working || still)} stepMs={stepMs} />
      ))}
    </>
  );
}
