/**
 * Moves one office person: a recorded sitting motion underneath, and on top of it the hands
 * (reached with two-bone arm bending), the fingers and the head for the work being shown.
 * Desk space: the person sits at 0,0,0 and looks along +z; +x is their left. Metres.
 */
import * as THREE from 'three';

export interface HandPose {
  /** Wrist position. */
  at: [number, number, number];
  /** Where the fingers point. */
  fingers: [number, number, number];
  /** Where the palm looks. */
  palm: [number, number, number];
  /** Finger bend in radians per joint. */
  curl: number;
}
export interface BodyPose {
  L: HandPose;
  R: HandPose;
  look: [number, number, number];
}

interface HandAxes {
  basis: THREE.Quaternion;
}
interface BindAxes {
  L: HandAxes;
  R: HandAxes;
  face: THREE.Vector3;
}

const V = () => new THREE.Vector3();
const bone = (root: THREE.Object3D, name: string) => root.getObjectByName(name) as THREE.Bone;

function basisOf(fingers: THREE.Vector3, palm: THREE.Vector3) {
  const f = fingers.clone().normalize();
  const p = palm.clone().addScaledVector(f, -palm.dot(f)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, p, V().crossVectors(f, p)));
}

export class PersonRig {
  private mixer: THREE.AnimationMixer;
  private axes: BindAxes;
  private touched: THREE.Bone[] = [];
  private saved: THREE.Quaternion[] = [];
  private fingers: Record<'L' | 'R', THREE.Bone[]>;

  constructor(private root: THREE.Object3D, clip: THREE.AnimationClip, offset: number) {
    // The models are cached, so their rest directions are read only once, before any motion.
    if (!root.userData.axes) root.userData.axes = this.readAxes();
    this.axes = root.userData.axes as BindAxes;
    const f = (s: 'L' | 'R') => ['1', '11', '12', '2', '21', '22', '3', '31', '32', '4', '41', '42'].map((n) => bone(root, `Bip01_${s}_Finger${n}`)).filter(Boolean);
    this.fingers = { L: f('L'), R: f('R') };
    for (const s of ['L', 'R']) for (const n of ['UpperArm', 'Forearm', 'Hand']) this.touched.push(bone(root, `Bip01_${s}_${n}`));
    this.touched.push(...this.fingers.L, ...this.fingers.R, bone(root, 'Bip01_Head'), bone(root, 'Bip01_Neck'));
    this.saved = this.touched.map((b) => b.quaternion.clone());
    this.mixer = new THREE.AnimationMixer(root);
    const act = this.mixer.clipAction(clip);
    act.setLoop(THREE.LoopPingPong, Infinity).play();
    act.time = offset % clip.duration;
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
  }

  private readAxes(): BindAxes {
    this.root.updateWorldMatrix(true, true);
    const rootQ = this.root.getWorldQuaternion(new THREE.Quaternion());
    const hand = (s: 'L' | 'R'): HandAxes => {
      const b = (n: string) => bone(this.root, `Bip01_${s}_Finger${n}`).position;
      const along = b('2').clone();
      const toThumb = b('1').clone().sub(b('4'));
      const palm = V().crossVectors(along, toThumb).multiplyScalar(s === 'L' ? 1 : -1);
      return { basis: basisOf(along, palm).invert() };
    };
    const headQ = bone(this.root, 'Bip01_Head').getWorldQuaternion(new THREE.Quaternion());
    return { L: hand('L'), R: hand('R'), face: V().set(0, 0, 1).applyQuaternion(rootQ).applyQuaternion(headQ.invert()) };
  }

  /** @param frame desk space; @param w 0 = recorded motion only, 1 = working pose. */
  update(dt: number, frame: THREE.Object3D, pose: BodyPose, w: number, tap: number) {
    // Undo our own changes first: the mixer only writes bones whose recorded value changed.
    this.touched.forEach((b, i) => b.quaternion.copy(this.saved[i]));
    this.mixer.update(dt);
    this.touched.forEach((b, i) => this.saved[i].copy(b.quaternion));
    if (w < 0.002) return;
    this.root.updateWorldMatrix(true, true);
    this.arm('L', frame, pose.L, w, tap);
    this.arm('R', frame, pose.R, w, tap);
    this.lookAt(frame, pose.look, w);
  }

  private turn(b: THREE.Bone, delta: THREE.Quaternion) {
    const world = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(delta);
    this.setWorld(b, world);
  }
  private setWorld(b: THREE.Bone, world: THREE.Quaternion) {
    b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
    b.updateWorldMatrix(false, true);
  }

  private arm(s: 'L' | 'R', frame: THREE.Object3D, pose: HandPose, w: number, tap: number) {
    const [up, fore, hand] = ['UpperArm', 'Forearm', 'Hand'].map((n) => bone(this.root, `Bip01_${s}_${n}`));
    const a = up.getWorldPosition(V());
    const b = fore.getWorldPosition(V());
    const c = hand.getWorldPosition(V());
    const target = c.clone().lerp(frame.localToWorld(V().fromArray(pose.at)), w);
    const l1 = a.distanceTo(b);
    const l2 = b.distanceTo(c);
    const dir = target.clone().sub(a);
    const d = Math.min(dir.length(), (l1 + l2) * 0.995);
    dir.normalize();
    // The elbow goes down and a little out.
    const frameQ = frame.getWorldQuaternion(new THREE.Quaternion());
    const pole = V().set(s === 'L' ? 0.55 : -0.55, -1, -0.25).applyQuaternion(frameQ);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const cos = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const elbow = a.clone().addScaledVector(dir, l1 * cos).addScaledVector(pole, l1 * Math.sqrt(1 - cos * cos));
    this.turn(up, new THREE.Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(), elbow.clone().sub(a).normalize()));
    const b2 = fore.getWorldPosition(V());
    const c2 = hand.getWorldPosition(V());
    this.turn(fore, new THREE.Quaternion().setFromUnitVectors(c2.sub(b2).normalize(), a.clone().addScaledVector(dir, d).sub(b2).normalize()));
    const want = frameQ.clone().multiply(basisOf(V().fromArray(pose.fingers), V().fromArray(pose.palm))).multiply(this.axes[s].basis);
    this.setWorld(hand, hand.getWorldQuaternion(new THREE.Quaternion()).slerp(want, w));
    this.fingers[s].forEach((f, i) => {
      const finger = Math.floor(i / 3);
      const press = tap ? Math.max(0, Math.sin(tap * 9 + finger * 1.9 + (s === 'L' ? 2.4 : 0))) * 0.22 : 0;
      const curl = new THREE.Quaternion().setFromAxisAngle(V().set(0, 0, 1), pose.curl + (i % 3 === 0 ? press : 0));
      f.quaternion.slerp(curl, w);
    });
  }

  private lookAt(frame: THREE.Object3D, at: [number, number, number], w: number) {
    const head = bone(this.root, 'Bip01_Head');
    for (const [b, share] of [[bone(this.root, 'Bip01_Neck'), 0.35], [head, 0.75]] as const) {
      const now = this.axes.face.clone().applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()));
      const want = frame.localToWorld(V().fromArray(at)).sub(head.getWorldPosition(V())).normalize();
      this.turn(b, new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(now, want), share * w));
    }
  }
}
