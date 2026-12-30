/**
 * The sales office: five people at their desks with computers and mobiles. The agent that is
 * working moves and the camera goes to them, like a video. It only shows what the screen's
 * rules are doing; it does not send, call or save anything.
 * People: Microsoft Rocketbox (MIT, see public/models/office-team/LICENSE.md).
 */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Html, Lightformer } from '@react-three/drei';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { woodFloorTexture } from '../materials/roomTextures';
import logoDark from '../../assets/brand/logo-dark.jpg';
import type { SalesAgentId } from '../../features/salesagents/salesAgents';
import { PersonRig, type BodyPose } from './rig';
import { drawIdle, drawTv, drawWork, makeScreen, skyline, type ScreenContent } from './screens';

export type AgentStatus = 'Idle' | 'Working' | 'Done';
type Action = 'type' | 'phone' | 'write' | 'calculate' | 'read';
type Vec3 = [number, number, number];

interface Seat {
  id: SalesAgentId;
  name: string;
  file: string;
  clips: 'f' | 'm';
  at: Vec3;
  yaw: number;
  /** What the person does in each step, and whether the camera looks over the shoulder. */
  shots: { act: Action; over: boolean }[];
}
const deg = Math.PI / 180;
const SEATS: Seat[] = [
  { id: 'lead', name: 'Lead Agent', file: 'lead', clips: 'f', at: [-2.65, 0, 0.9], yaw: 32 * deg, shots: [{ act: 'type', over: false }, { act: 'phone', over: true }] },
  { id: 'followup', name: 'Follow-up Agent', file: 'followup', clips: 'f', at: [-1.35, 0, -1.55], yaw: 16 * deg, shots: [{ act: 'write', over: false }, { act: 'type', over: true }] },
  { id: 'quotation', name: 'Quotation Agent', file: 'quotation', clips: 'm', at: [0, 0, 0.55], yaw: -10 * deg, shots: [{ act: 'calculate', over: false }, { act: 'type', over: true }] },
  { id: 'visit', name: 'Visit Agent', file: 'visit', clips: 'm', at: [1.35, 0, -1.55], yaw: -16 * deg, shots: [{ act: 'type', over: true }, { act: 'phone', over: false }] },
  { id: 'closing', name: 'Closing Agent', file: 'closing', clips: 'm', at: [2.65, 0, 0.9], yaw: -32 * deg, shots: [{ act: 'read', over: false }, { act: 'type', over: true }] },
];

const TOP = 0.74;
/** Which side of the desk (+1 = the person's left) the camera stands on; the monitor is on the other. */
const camSide = (s: Seat) => (s.yaw > 0 ? -1 : 1);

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
  oak: mat('#c49a6c', 0.5),
  white: mat('#f4f1ea', 0.6),
  charcoal: mat('#2b2a28', 0.55),
  black: mat('#161616', 0.4),
  metal: mat('#9a9da1', 0.3, 0.8),
  gold: mat('#c6a77b', 0.35, 0.7),
  fabric: mat('#4b5058', 0.95),
  leaf: mat('#4f7a4a', 0.8),
  pot: mat('#e9e2d6', 0.7),
  paper: mat('#ffffff', 0.9),
  key: mat('#e6e4df', 0.7),
  slat: mat('#8a623c', 0.6),
  wall: mat('#ece4d6', 0.95),
  glow: new THREE.MeshBasicMaterial({ color: '#fff6e4' }),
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
function Plant({ p, k = 1 }: { p: Vec3; k?: number }) {
  return (
    <group position={p} scale={k}>
      <Rod r={0.13} top={0.17} h={0.32} p={[0, 0.16, 0]} m={M.pot} />
      {Array.from({ length: 16 }, (_, i) => {
        const a = i * 2.4;
        const tilt = 0.25 + (i % 4) * 0.2;
        return (
          <group key={i} position={[0, 0.3, 0]} rotation={[0, a, tilt]}>
            <mesh position={[0, 0.34, 0]} scale={[0.09, 0.36, 0.02]} material={M.leaf} castShadow>
              <sphereGeometry args={[1, 10, 8]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Chair() {
  return (
    <group>
      <Box s={[0.5, 0.08, 0.48]} p={[0, 0.42, 0]} m={M.fabric} />
      <Box s={[0.46, 0.55, 0.06]} p={[0, 0.78, -0.27]} r={[-0.1, 0, 0]} m={M.fabric} />
      <Rod r={0.03} h={0.3} p={[0, 0.24, 0]} m={M.metal} />
      {[0, 1, 2, 3, 4].map((i) => (
        <group key={i} rotation={[0, (i * Math.PI * 2) / 5, 0]}>
          <Box s={[0.04, 0.03, 0.28]} p={[0, 0.07, 0.14]} m={M.metal} />
          <Rod r={0.03} h={0.05} p={[0, 0.025, 0.27]} m={M.black} />
        </group>
      ))}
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
  const side = camSide(seat);
  const working = status === 'Working';
  const act = working ? (seat.shots[step]?.act ?? 'type') : null;
  const monitor = useMemo(() => makeScreen(768, 480), []);
  const mobile = useMemo(() => makeScreen(300, 600), []);
  useEffect(() => () => { monitor.texture.dispose(); mobile.texture.dispose(); }, [monitor, mobile]);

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
      for (const scr of [monitor, mobile]) {
        if (working && content) drawWork(scr, content, p);
        else drawIdle(scr, company, status === 'Done');
      }
    }
  });

  return (
    <group ref={group} position={seat.at} rotation={[0, seat.yaw, 0]}>
      <Chair />
      <primitive object={model} scale={0.01} />
      {/* Table */}
      <Box s={[1.5, 0.035, 0.72]} p={[0, TOP, 0.62]} m={M.oak} />
      <Box s={[0.04, 0.72, 0.66]} p={[-0.7, 0.36, 0.62]} m={M.white} />
      <Box s={[0.04, 0.72, 0.66]} p={[0.7, 0.36, 0.62]} m={M.white} />
      <Box s={[1.36, 0.42, 0.02]} p={[0, 0.5, 0.9]} m={M.white} />
      {/* Computer */}
      <group position={[-side * 0.36, TOP + 0.018, 0.82]} rotation={[0, -side * 0.42, 0]}>
        <Box s={[0.24, 0.012, 0.17]} p={[0, 0.006, 0]} m={M.metal} />
        <Box s={[0.04, 0.2, 0.02]} p={[0, 0.1, 0.03]} m={M.metal} />
        <Box s={[0.62, 0.39, 0.02]} p={[0, 0.32, 0]} m={M.black} />
        <mesh position={[0, 0.32, -0.0115]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.592, 0.37]} />
          <meshBasicMaterial map={monitor.texture} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.32, 0.0115]} material={M.gold}>
          <circleGeometry args={[0.022, 6]} />
        </mesh>
      </group>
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
      <Rod r={0.036} top={0.04} h={0.09} p={[side * 0.63, TOP + 0.062, 0.62]} m={M.gold} />
      {[0, 1, 2, 3].map((i) => (
        <Box key={i} s={[0.13, 0.01, 0.2]} p={[side * 0.56, TOP + 0.024 + i * 0.011, 0.84]} r={[0, i * 0.22 - 0.3, 0]} m={TONES[(i + SEATS.indexOf(seat)) % TONES.length]} />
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

function Room({ company, owner, rows, line }: { company: string; owner: boolean; rows: { name: string; status: string }[]; line: string }) {
  const floor = useMemo(() => {
    const t = woodFloorTexture().clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(9, 8);
    t.needsUpdate = true;
    return t;
  }, []);
  const view = useMemo(skyline, []);
  const logo = useLoader(THREE.TextureLoader, logoDark);
  const tv = useMemo(() => makeScreen(720, 400), []);
  useEffect(() => { logo.colorSpace = THREE.SRGBColorSpace; logo.needsUpdate = true; }, [logo]);
  useEffect(() => drawTv(tv, company, rows, line), [tv, company, rows, line]);
  useEffect(() => () => { floor.dispose(); view.dispose(); tv.texture.dispose(); }, [floor, view, tv]);
  const Z = -3.3;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 1.5]} receiveShadow>
        <planeGeometry args={[11, 10]} />
        <meshStandardMaterial map={floor} roughness={0.55} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.004, -0.1]} receiveShadow>
        <planeGeometry args={[7.6, 4.6]} />
        <meshStandardMaterial color="#b9b1a4" roughness={1} />
      </mesh>
      <Box s={[11, 3.2, 0.1]} p={[0, 1.6, Z - 0.05]} m={M.wall} shadow={false} />
      <Box s={[0.1, 3.2, 10]} p={[-5.5, 1.6, 1.5]} m={M.wall} shadow={false} />
      <Box s={[0.1, 3.2, 10]} p={[5.5, 1.6, 1.5]} m={M.wall} shadow={false} />
      <Box s={[11, 0.06, 10]} p={[0, 3.2, 1.5]} m={M.white} shadow={false} />
      {/* Window */}
      <group position={[-3.4, 1.65, Z + 0.02]}>
        <mesh><planeGeometry args={[3.1, 1.9]} /><meshBasicMaterial map={view} toneMapped={false} /></mesh>
        {[-1.55, -0.52, 0.52, 1.55].map((x) => <Box key={x} s={[0.05, 1.95, 0.06]} p={[x, 0, 0.02]} m={M.charcoal} shadow={false} />)}
        {[-0.97, 0.97].map((y) => <Box key={y} s={[3.15, 0.05, 0.06]} p={[0, y, 0.02]} m={M.charcoal} shadow={false} />)}
      </group>
      {/* Wood slats behind the logo */}
      {Array.from({ length: 26 }, (_, i) => <Box key={i} s={[0.05, 3.1, 0.05]} p={[-1.25 + i * 0.1, 1.55, Z + 0.03]} m={M.slat} shadow={false} />)}
      {owner && (
        <mesh position={[0, 2.12, Z + 0.09]}>
          <planeGeometry args={[1.5, 1.31]} />
          <meshStandardMaterial map={logo} roughness={0.7} />
        </mesh>
      )}
      {/* TV */}
      <group position={[2.8, 2.2, Z + 0.06]}>
        <Box s={[1.98, 1.13, 0.05]} p={[0, 0, 0]} m={M.black} />
        <mesh position={[0, 0, 0.027]}><planeGeometry args={[1.9, 1.055]} /><meshBasicMaterial map={tv.texture} toneMapped={false} /></mesh>
      </group>
      {/* Material samples */}
      <group position={[4.65, 0, Z + 0.22]}>
        {[0.3, 0.85, 1.4, 1.95, 2.5].map((y) => <Box key={y} s={[1.3, 0.04, 0.34]} p={[0, y, 0]} m={M.oak} />)}
        {[-0.64, 0.64].map((x) => <Box key={x} s={[0.04, 2.55, 0.34]} p={[x, 1.27, 0]} m={M.oak} />)}
        {Array.from({ length: 28 }, (_, i) => <Box key={i} s={[0.1, 0.3 + (i % 3) * 0.05, 0.22]} p={[-0.5 + (i % 7) * 0.155, 0.48 + Math.floor(i / 7) * 0.55, 0]} m={TONES[(i * 3) % 7]} />)}
      </group>
      <Plant p={[-5, 0, -2.7]} k={1.9} />
      <Plant p={[5, 0, 1.4]} k={1.6} />
      <Plant p={[-5, 0, 1.6]} k={1.5} />
      {/* Front wall and door: seen only from inside, so the wide view can look in from outside */}
      <group position={[0, 0, 6.5]} rotation-y={Math.PI}>
        <mesh position={[0, 1.6, 0]} material={M.wall}><planeGeometry args={[11, 3.2]} /></mesh>
        <mesh position={[0, 1.15, 0.01]} material={M.slat}><planeGeometry args={[1.9, 2.3]} /></mesh>
        <mesh position={[0, 1.15, 0.02]} material={M.oak}><planeGeometry args={[1.7, 2.2]} /></mesh>
        {[-3.4, 3.4].map((x, i) => (
          <group key={x} position={[x, 1.65, 0.01]}>
            <mesh material={M.charcoal}><planeGeometry args={[2.2, 1.3]} /></mesh>
            <mesh position={[0, 0, 0.01]} material={M.white}><planeGeometry args={[2.1, 1.2]} /></mesh>
            <mesh position={[-0.35, 0.05, 0.02]} material={TONES[i + 2]}><planeGeometry args={[0.8, 0.8]} /></mesh>
            <mesh position={[0.4, -0.15, 0.03]} material={TONES[i + 4]}><planeGeometry args={[0.7, 0.5]} /></mesh>
          </group>
        ))}
      </group>
      {/* Waiting sofas and pictures on the side walls */}
      {[-1, 1].map((x) => (
        <group key={x} position={[x * 4.9, 0, 3.6]} rotation={[0, (-x * Math.PI) / 2, 0]}>
          <Box s={[2, 0.36, 0.85]} p={[0, 0.25, 0]} m={M.fabric} />
          <Box s={[2, 0.5, 0.2]} p={[0, 0.6, -0.36]} m={M.fabric} />
          {[-1.02, 1.02].map((k) => <Box key={k} s={[0.18, 0.56, 0.85]} p={[k, 0.32, 0]} m={M.fabric} />)}
          <Box s={[0.42, 0.36, 0.12]} p={[-0.6, 0.6, -0.18]} r={[-0.25, 0.1, 0]} m={M.gold} />
          {[-0.6, 0.6].map((k, i) => (
            <group key={k} position={[k, 1.75, -0.54]}>
              <Box s={[0.85, 1.05, 0.03]} p={[0, 0, 0]} m={M.charcoal} shadow={false} />
              <Box s={[0.75, 0.95, 0.01]} p={[0, 0, 0.018]} m={M.white} shadow={false} />
              <Box s={[0.36, 0.5, 0.01]} p={[-0.1, 0.05, 0.024]} m={TONES[i + 1]} shadow={false} />
              <Box s={[0.26, 0.3, 0.01]} p={[0.14, -0.18, 0.03]} m={TONES[i + 4]} shadow={false} />
            </group>
          ))}
        </group>
      ))}
      {/* Lamps */}
      {[-2.75, 2.75].map((x) => (
        <group key={x} position={[x, 0, 0.6]}>
          <Rod r={0.006} h={0.55} p={[0, 2.92, 0]} m={M.black} />
          <Rod r={0.2} top={0.05} h={0.17} p={[0, 2.58, 0]} m={M.charcoal} />
          <mesh position={[0, 2.49, 0]} rotation-x={Math.PI / 2} material={M.glow}><circleGeometry args={[0.18, 24]} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** Wide view of the office, or a cut to the working person with a slow push in. */
function Camera({ working, step, still }: { working: SalesAgentId | null; step: number; still: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const shot = useRef({ key: '', t: 0 });
  useFrame((_, dt) => {
    const s = shot.current;
    const key = still || !working ? 'wide' : `${working}:${step}`;
    if (key !== s.key) {
      s.key = key;
      s.t = 0;
    }
    s.t += Math.min(dt, 0.1);
    const aspect = size.width / size.height;
    const seat = key === 'wide' ? undefined : SEATS.find((x) => x.id === working);
    let from: THREE.Vector3;
    let at: THREE.Vector3;
    if (!seat) {
      const reach = Math.max(5, 3.6 / (Math.tan(17 * deg) * aspect));
      const sway = still ? 0 : Math.sin(s.t * 0.22) * 0.35;
      from = new THREE.Vector3(sway, 2.05 + reach * 0.05, 0.9 + reach);
      at = new THREE.Vector3(0, 1.12, -0.6);
    } else {
      const side = camSide(seat);
      const push = 1 - Math.min(s.t, 4) * 0.022;
      const back = aspect < 1.3 ? 1.25 : 1;
      const { act, over } = seat.shots[step] ?? seat.shots[0];
      const held = act === 'phone';
      const p: Vec3 = over ? [side * (held ? 0.36 : 0.8), 1.5, held ? -0.16 : -0.2] : [side * 1.15 * back, 1.5, 0.2 + 1.55 * back];
      const l: Vec3 = over ? (held ? [0, 1.03, 0.42] : [-side * 0.22, 0.98, 0.8]) : [-side * 0.08, 1.03, 0.25];
      const rot = new THREE.Euler(0, seat.yaw, 0);
      const base = new THREE.Vector3(...seat.at);
      at = new THREE.Vector3(...l).applyEuler(rot).add(base);
      from = new THREE.Vector3(...p).applyEuler(rot).add(base).sub(at).multiplyScalar(push).add(at);
    }
    camera.position.copy(from);
    camera.lookAt(at);
    const fov = seat ? (seat.shots[step]?.over ? (seat.shots[step].act === 'phone' ? 30 : 36) : 38) : 34;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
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
  const rows = useMemo(() => SEATS.map((s) => ({ name: s.name, status: status[s.id] })), [status]);
  const line = working ? stepText : done ? '3 drafts ready' : 'Ready to start';
  return (
    <>
      <color attach="background" args={['#e9e1d3']} />
      <Camera working={working} step={step} still={still} />
      <hemisphereLight args={['#fffaf2', '#a8937a', 0.9]} />
      <directionalLight position={[-3.6, 5.2, 5.5]} intensity={1.7} color="#fff3e2" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-radius={5} shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-camera-far={16} />
      <directionalLight position={[4, 3, 3]} intensity={0.45} color="#e8eef5" />
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={1.4} position={[0, 4, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} color="#fff6ea" />
        <Lightformer intensity={1.2} position={[-6, 2, 2]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} color="#eaf2fa" />
        <Lightformer intensity={0.6} position={[0, 2, 8]} rotation-y={Math.PI} scale={[8, 3, 1]} />
      </Environment>
      <Room company={company} owner={owner} rows={rows} line={line} />
      {SEATS.map((s) => (
        <Desk key={s.id} seat={s} status={status[s.id]} step={step} content={working === s.id ? content : undefined} company={company} label={wide && (!working || still)} stepMs={stepMs} />
      ))}
      <ContactShadows position={[0, 0.006, 0]} scale={[8, 6]} opacity={0.35} blur={2} far={0.8} frames={1} resolution={512} />
    </>
  );
}
