import idleUrl from './assets/dafeiyu/notail_idle.webp';
import blinkUrl from './assets/dafeiyu/notail_blink.webp';
import shyUrl from './assets/dafeiyu/notail_shy.webp';
import happyUrl from './assets/dafeiyu/notail_happy2.webp';
import twinkleIdleUrl from './assets/twinkle/twinkle_idle.webp';
import twinkleBlinkUrl from './assets/twinkle/twinkle_blink.webp';
import twinkleShyUrl from './assets/twinkle/twinkle_shy.webp';
import twinkleHappyUrl from './assets/twinkle/twinkle_happy.webp';

export interface SpritePetEmotionState {
  sleepAmount: number;
  asleep: boolean;
  crossAmount: number;
  crossHuffDir: -1 | 1;
  curiousAmount: number;
  boopAmount: number;
  boopCrossEye: number;
  boopShake: number;
  chinAmount: number;
  dizzyAmount: number;
  dizzyPhase: number;
  dizzyWobblePhase: number;
  dizzyStarPhase: number;
  scruffAmount: number;
  scruffSwing: number;
  dozeLidClose: number;
  dozeNod: number;
  yawnAmount: number;
  stretchAmount: number;
  groomAmount: number;
  groomSide: -1 | 1;
  kneadAmount: number;
  kneadPhase: number;
  treatActive: boolean;
  treatPhase: 'idle' | 'tracking' | 'approach' | 'licking' | 'impatient' | 'afterglow';
  treatTipX: number;
  treatTipY: number;
  treatLickAmt: number;
  treatLickPhase: number;
  treatBlissAmt: number;
  treatImpatientAmt: number;
  starTapFlash: number;
  bodyBounce: number;
  sneezeFiredAt: number;
  idleShowKind?: 'none' | 'knit' | 'trumpet' | 'starhold' | 'tea' | 'bubbles';
  idleShowAmount?: number;
  idleShowPhase?: number;
  knitStage?: 0 | 1 | 2 | 3;
  knitProgress?: number;
}

export interface DaFeiYuLayout {
  logicalW: number;
  kbCenterX: number;
  kbCenterY: number;
  kbWidth: number;
  kbHeight: number;
  kbTiltRad: number;
  mouseBtnX: number;
  mouseBtnY: number;
  cursor: { x: number; y: number } | null;
  mouseNX: number;
  mouseLeft: boolean;
  mouseRight: boolean;
  mouseActiveAt: number;
  mouseClickAt: number;
  petEnergy: number;
  privacyMode: boolean;
  privacyTypingAt: number;
  is108: boolean;
  keyboardLayout?: '65' | '98' | '108' | 'macbook';
  peekAmount?: number;
  emotion?: SpritePetEmotionState;
}

export interface DaFeiYuFishingPose {
  headTilt?: number;
  eyeLookX?: number;
  eyeLookY?: number;
  happy?: boolean;
  curious?: number;
  cross?: number;
  hopY?: number;
  tailBoost?: number;
}

export interface DaFeiYuFishingMetrics {
  charCenterX: number;
  charBaseY: number;
  headX: number;
  headY: number;
  crownX: number;
  crownY: number;
  headTilt: number;
  leftShoulder: { x: number; y: number };
  rightShoulder: { x: number; y: number };
}

function resolveBigFishLayoutMetrics(layout: DaFeiYuLayout) {
  const id = layout.keyboardLayout ?? (layout.is108 ? '108' : '65');
  if (id === '108') {
    return {
      charX: 268,
      baseCharY: 366,
      drawW: 268,
      mouseShiftTyping: -88,
      mouseShiftIdle: -125,
      typingShiftAmp: 22,
      maxMouseReach: 96,
    };
  }
  if (id === '98') {
    return {
      charX: 232,
      baseCharY: 365,
      drawW: 265,
      mouseShiftTyping: -64,
      mouseShiftIdle: -84,
      typingShiftAmp: 18,
      maxMouseReach: 92,
    };
  }
  return {
    charX: 192,
    baseCharY: 364,
    drawW: 262,
    mouseShiftTyping: -38,
    mouseShiftIdle: -38,
    typingShiftAmp: 13,
    maxMouseReach: 88,
  };
}

interface HandState {
  x: number;
  y: number;
  tx: number;
  ty: number;
  lastAt: number;
  squash: number;
  heldVks: Set<number>;
}

interface WaterRipple {
  x: number;
  y: number;
  r: number;
  life: number;
}

interface FloatingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  kind: 'heart' | 'drop' | 'love' | 'zzz' | 'puff' | 'note' | 'bubble' | 'sparkle';
  size?: number;
  hue?: number;
  phase?: number;
  glyph?: string;
}

/**
 * BigFish (大肥鱼 / 鲸鱼娘) companion renderer for KuroCat.
 * Uses MIT-licensed `PC2005-cloud/dsh-pet` (via `QCYTSN/dsh-dafeiyu`) armless/tailless sprites
 * with Live2D-style eye gaze tracking toward mouse/keyboard, procedural pure-round chibi hands,
 * plump flared maid sleeves, animated ocean-blue whale tail slapping right-edge keys,
 * calm hysteresis-locked typing-speed cheek blush, 3-limb simultaneous mouse+keyboard+tail
 * support, and adorable hands-covering-eyes password privacy mode.
 */
export class DaFeiYuRenderer {
  private variant: 'dafeiyu' | 'twinkle' = 'dafeiyu';
  private sprites: Record<'idle' | 'blink' | 'shy' | 'happy', HTMLImageElement> | null = null;
  private hairBangsCanvas: HTMLCanvasElement | null = null;
  private hairBangsAttempted = false;

  private lastKeyAt = -10000;
  private lastKeyGazeAt = -10000;
  private lastKeyPtX = 214;
  private lastKeyPtY = 353;
  private lastMouseClickAt = -10000;
  private keyTimes: number[] = [];
  private typingHeat = 0;
  private blushLevel = 0;
  private moodTier: 0 | 1 | 2 = 0;
  private moodChangedAt = -10000;
  private nextBlinkAt = performance.now() + 3600 + Math.random() * 2600;
  private blinkUntil = 0;

  // Live2D eye gaze offset in native 224x278 sprite pixel coordinates
  private eyeGazeX = 0;
  private eyeGazeY = 0;
  private eyeGazeTargetX = 0;
  private eyeGazeTargetY = 0;

  private bodyShiftX = 0;
  private bodyShiftVel = 0;
  private bodyShiftTarget = 0;
  private bodyTilt = 0;
  private bodyTiltVel = 0;
  private bodyTiltTarget = 0;
  private bodyDiveY = 0;
  private bodyDiveTarget = 0;
  private bodyBob = 0;
  private leftHandTargetX = 155;
  private leftHandTargetY = 312;
  private rightHandTargetX = 235;
  private rightHandTargetY = 312;
  private handsInitialized = false;
  private lastLayoutKey = '';
  private lastIsPeeking = false;
  private lastPrivacyMode = false;

  private leftHand: HandState = {
    x: 155,
    y: 312,
    tx: 155,
    ty: 312,
    lastAt: -10000,
    squash: 0,
    heldVks: new Set(),
  };
  private rightHand: HandState = {
    x: 235,
    y: 312,
    tx: 235,
    ty: 312,
    lastAt: -10000,
    squash: 0,
    heldVks: new Set(),
  };

  private tail = {
    relX: 84,
    relY: -36,
    activeWag: 0,
    wagPhaseX: 0,
    wagPhaseY: 0,
    slapAt: -10000,
    releaseAt: -10000,
    slapTargetX: 340,
    slapTargetY: 355,
    heldVks: new Set<number>(),
    squash: 0,
    phase: 0,
  };

  private ripples: WaterRipple[] = [];
  private particles: FloatingParticle[] = [];
  private lastSleepZAt = -10000;
  private lastSneezeSpawnAt = -10000;
  private lastStarBurstFlash = 0;
  private lastIdleFxAt = -10000;

  constructor() {
    // Sprites are lazy-loaded on first render so default cat skins never decode 4 PNGs into RAM.
  }

  public setVariant(v: 'dafeiyu' | 'twinkle'): void {
    if (this.variant === v) return;
    this.releaseSprites();
    this.variant = v;
    this.tail.heldVks.clear();
    this.tail.phase = 0;
    this.ripples.length = 0;
    this.particles.length = 0;
  }

  private getShoulderAnchors(g: ReturnType<DaFeiYuRenderer['computeGeom']>): {
    shL: { x: number; y: number };
    shR: { x: number; y: number };
  } {
    if (this.variant === 'twinkle') {
      return {
        shL: g.spritePointToWorld(0.415, 0.732),
        shR: g.spritePointToWorld(0.650, 0.732),
      };
    }
    return {
      shL: g.spritePointToWorld(0.39, 0.653),
      shR: g.spritePointToWorld(0.61, 0.653),
    };
  }

  public getTwinkleLandmarks(
    now: number,
    layout: DaFeiYuLayout,
  ): {
    starTip: { x: number; y: number };
    nose: { x: number; y: number };
    mouth: { x: number; y: number };
    chin: { x: number; y: number };
    head: { x: number; y: number };
    body: { x: number; y: number };
  } {
    const g = this.computeGeom(now, layout);
    return {
      starTip: g.spritePointToWorld(0.298, 0.095),
      nose: g.spritePointToWorld(0.589, 0.525),
      mouth: g.spritePointToWorld(0.585, 0.575),
      chin: g.spritePointToWorld(0.580, 0.640),
      head: g.spritePointToWorld(0.545, 0.450),
      body: g.spritePointToWorld(0.535, 0.795),
    };
  }

  private ensureSprites(): Record<'idle' | 'blink' | 'shy' | 'happy', HTMLImageElement> {
    if (!this.sprites) {
      const mk = (src: string) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = src;
        return img;
      };
      if (this.variant === 'twinkle') {
        this.sprites = {
          idle: mk(twinkleIdleUrl),
          blink: mk(twinkleBlinkUrl),
          shy: mk(twinkleShyUrl),
          happy: mk(twinkleHappyUrl),
        };
      } else {
        this.sprites = {
          idle: mk(idleUrl),
          blink: mk(blinkUrl),
          shy: mk(shyUrl),
          happy: mk(happyUrl),
        };
      }
    }
    return this.sprites;
  }

  public releaseSprites(): void {
    if (this.sprites) {
      for (const img of Object.values(this.sprites)) {
        img.src = '';
      }
      this.sprites = null;
    }
    if (this.hairBangsCanvas) {
      this.hairBangsCanvas.width = 0;
      this.hairBangsCanvas.height = 0;
      this.hairBangsCanvas = null;
    }
    this.hairBangsAttempted = false;
  }

  public onPrivacyModeChanged(active: boolean): void {
    if (active) {
      this.leftHand.heldVks.clear();
      this.rightHand.heldVks.clear();
      this.tail.heldVks.clear();
      this.ripples.length = 0;
    }
  }

  public onPrivacyTyping(): void {
    this.bodyBob = Math.min(0.65, this.bodyBob + 0.42);
  }

  public resetLeftHandForMouse(): void {
    this.leftHand.lastAt = -10000;
  }

  public onMouseAction(now: number = performance.now()): void {
    this.lastMouseClickAt = now;
  }

  public getHandBusyState(now: number): { leftHeld: number; rightHeld: number; rightBusy: boolean } {
    const leftHeld = this.leftHand.heldVks.size;
    const rightHeld = this.rightHand.heldVks.size;
    const rightBusy = rightHeld > 0 || now - this.rightHand.lastAt < 135;
    return { leftHeld, rightHeld, rightBusy };
  }

  public triggerTailPreview(pt: { x: number; y: number }, layout: DaFeiYuLayout): void {
    if (layout.privacyMode || this.variant === 'twinkle') return;
    const now = performance.now();
    this.lastKeyGazeAt = now;
    this.lastKeyPtX = pt.x;
    this.lastKeyPtY = pt.y;
    this.tail.slapAt = now;
    this.tail.releaseAt = now + 220;
    this.tail.slapTargetX = pt.x;
    this.tail.slapTargetY = pt.y;
    this.tail.squash = 1;
    this.bodyBob = Math.min(1.0, this.bodyBob + 0.55);
    const normX = Math.max(-1, Math.min(1, (pt.x - layout.kbCenterX) / (layout.kbWidth * 0.46)));
    this.bodyTiltTarget = normX * 0.065;
    this.bodyShiftTarget = normX * 8;
    this.ripples.push({ x: pt.x, y: pt.y, r: 6, life: 1 });
    this.ripples.push({ x: pt.x, y: pt.y, r: 2, life: 0.85 });
    this.spawnParticles(pt.x, pt.y - 8, 3, true);
  }

  public onKeyDown(
    vk: number,
    pt: { x: number; y: number },
    layout: DaFeiYuLayout,
    repeat: boolean,
    useTail: boolean,
  ): void {
    if (layout.privacyMode || repeat) return;
    const now = performance.now();
    this.lastKeyAt = now;
    this.lastKeyGazeAt = now;
    this.lastKeyPtX = pt.x;
    this.lastKeyPtY = pt.y;
    this.keyTimes.push(now);
    this.bodyBob = Math.min(1.1, this.bodyBob + 0.72);

    const metrics = resolveBigFishLayoutMetrics(layout);
    const charX = metrics.charX;
    const normX = Math.max(-1, Math.min(1, (pt.x - layout.kbCenterX) / (layout.kbWidth * 0.46)));
    const mouseBusy = layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900;
    const isLeftSide = pt.x < layout.kbCenterX - 2;

    const effectiveTail = this.variant === 'twinkle' ? false : useTail;
    if (effectiveTail) {
      // Animated ocean-blue whale tail slap onto any configured/smart key!
      this.tail.slapAt = now;
      this.tail.releaseAt = -10000;
      this.tail.heldVks.add(vk);
      this.tail.slapTargetX = pt.x;
      this.tail.slapTargetY = pt.y;
      this.tail.squash = 1;
      if (!mouseBusy) {
        this.bodyTiltTarget = normX >= 0 ? -0.075 : 0.055;
        this.bodyShiftTarget = normX >= 0 ? -7 : 8;
      }
      this.ripples.push({ x: pt.x, y: pt.y, r: 6, life: 1 });
      this.ripples.push({ x: pt.x, y: pt.y, r: 2, life: 0.85 });
      this.spawnParticles(pt.x, pt.y - 8, 3, true);
    } else if (mouseBusy) {
      // Simultaneous mouse + keyboard: left hand stays glued on mouse, right hand taps main keyboard!
      const shiftBase = metrics.mouseShiftTyping;
      const curCharX = charX + shiftBase;
      const comfortX = Math.max(curCharX - 10, Math.min(curCharX + 92, pt.x));
      const comfortY = Math.min(layout.kbCenterY + 6, pt.y);
      this.rightHand.tx = comfortX;
      this.rightHand.ty = comfortY;
      this.rightHand.lastAt = now;
      this.rightHand.squash = 1;
      this.rightHand.heldVks.add(vk);
    } else {
      // Cozy two-handed typing with gentle micro-sway (±5.5°)
      this.bodyTiltTarget = normX * 0.095;
      this.bodyShiftTarget = normX * metrics.typingShiftAmp;
      const comfortX =
        charX +
        this.bodyShiftTarget +
        Math.max(-76, Math.min(76, (pt.x - charX) * 0.78));
      const comfortY = Math.min(layout.kbCenterY + 10, pt.y);
      if (isLeftSide) {
        this.leftHand.tx = comfortX;
        this.leftHand.ty = comfortY;
        this.leftHand.lastAt = now;
        this.leftHand.squash = 1;
        this.leftHand.heldVks.add(vk);
      } else {
        this.rightHand.tx = comfortX;
        this.rightHand.ty = comfortY;
        this.rightHand.lastAt = now;
        this.rightHand.squash = 1;
        this.rightHand.heldVks.add(vk);
      }
    }
  }

  public onKeyUp(vk: number): void {
    const now = performance.now();
    this.leftHand.heldVks.delete(vk);
    this.rightHand.heldVks.delete(vk);
    if (this.tail.heldVks.has(vk)) {
      this.tail.heldVks.delete(vk);
      if (this.tail.heldVks.size === 0) {
        this.tail.releaseAt = now;
      }
    }
  }

  private spawnParticles(x: number, y: number, count: number, onlyDrop: boolean): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * (onlyDrop ? 28 : 48),
        y: y + (Math.random() - 0.5) * 16,
        vx: (Math.random() - 0.5) * (onlyDrop ? 2.2 : 0.8),
        vy: -1.1 - Math.random() * 1.2,
        life: 1,
        kind: onlyDrop ? 'drop' : Math.random() > 0.45 ? 'heart' : 'drop',
      });
    }
  }

  public update(dt: number, now: number, layout: DaFeiYuLayout): void {
    this.bodyBob *= Math.exp(-12 * dt);

    const em = this.variant === 'twinkle' ? layout.emotion : undefined;
    const isHappy = !layout.privacyMode && layout.petEnergy > 0.25;
    const isTyping =
      !layout.privacyMode &&
      (now - this.lastKeyAt < 550 ||
        this.tail.heldVks.size > 0 ||
        this.leftHand.heldVks.size > 0 ||
        this.rightHand.heldVks.size > 0);
    const hasEmotionOverride = Boolean(
      em &&
        (em.crossAmount > 0.1 ||
          em.dizzyAmount > 0.1 ||
          em.boopAmount > 0.1 ||
          em.chinAmount > 0.1 ||
          em.scruffAmount > 0.1 ||
          em.sleepAmount > 0.2 ||
          em.yawnAmount > 0.1 ||
          em.stretchAmount > 0.1 ||
          em.groomAmount > 0.1 ||
          em.kneadAmount > 0.1 ||
          (em.idleShowAmount ?? 0) > 0.08 ||
          em.treatActive),
    );
    const mouseMode =
      !layout.privacyMode &&
      !isHappy &&
      !hasEmotionOverride &&
      (layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900);

    // 1) Calm 2.8s typing-speed window + hysteresis-locked blush mood (min 2.2s dwell, zero flicker!)
    while (this.keyTimes.length && now - this.keyTimes[0] > 2800) {
      this.keyTimes.shift();
    }
    const typingCPS = this.keyTimes.length / 2.8;
    const heatTarget = layout.privacyMode
      ? 0
      : Math.min(1, Math.max(0, (typingCPS - 2.4) / 5.4));
    if (heatTarget > this.typingHeat) {
      this.typingHeat += (heatTarget - this.typingHeat) * (1 - Math.exp(-2.2 * dt));
    } else {
      this.typingHeat += (heatTarget - this.typingHeat) * (1 - Math.exp(-0.65 * dt));
    }

    const dwell = now - this.moodChangedAt;
    if (this.moodTier === 0) {
      if (this.typingHeat >= 0.40 && dwell >= 1400) {
        this.moodTier = 1;
        this.moodChangedAt = now;
      }
    } else if (this.moodTier === 1) {
      if (this.typingHeat >= 0.78 && dwell >= 1800) {
        this.moodTier = 2;
        this.moodChangedAt = now;
      } else if (this.typingHeat < 0.22 && dwell >= 2200) {
        this.moodTier = 0;
        this.moodChangedAt = now;
      }
    } else if (this.moodTier === 2) {
      if (this.typingHeat < 0.55 && dwell >= 2200) {
        this.moodTier = 1;
        this.moodChangedAt = now;
      }
    }

    const targetBlush = Math.max(
      this.typingHeat * 0.92,
      isHappy ? 0.45 : 0,
      layout.privacyMode ? 0.46 : 0,
      em
        ? Math.max(
            em.chinAmount * 0.78,
            em.crossAmount * 0.55,
            em.treatBlissAmt * 0.72,
            em.boopAmount * 0.38,
            em.idleShowKind === 'trumpet'
              ? (em.idleShowAmount ?? 0) * 0.58
              : em.idleShowKind === 'tea'
                ? (em.idleShowAmount ?? 0) * 0.48
                : em.idleShowKind === 'starhold'
                  ? (em.idleShowAmount ?? 0) * 0.42
                  : em.idleShowKind === 'knit'
                    ? (em.idleShowAmount ?? 0) * 0.28
                    : 0,
          )
        : 0,
      this.moodTier === 1 ? 0.55 : this.moodTier === 2 ? 0.85 : 0,
    );
    this.blushLevel += (targetBlush - this.blushLevel) * (1 - Math.exp(-3.2 * dt));

    // Natural calm blinking every 4.5 - 7.2s
    if (now >= this.nextBlinkAt) {
      this.blinkUntil = now + 135;
      this.nextBlinkAt = now + 4500 + Math.random() * 2700;
    }

    const metrics = resolveBigFishLayoutMetrics(layout);
    const charX = metrics.charX;
    if (isHappy && Math.random() < 0.06) {
      this.spawnParticles(charX + this.bodyShiftX, 120, 1, false);
    } else if (!layout.privacyMode && this.moodTier === 2 && Math.random() < 0.025) {
      this.spawnParticles(charX + this.bodyShiftX, 124, 1, false);
    }
    if (em && !layout.privacyMode) {
      if ((em.chinAmount > 0.35 || em.treatBlissAmt > 0.35) && Math.random() < 0.065) {
        this.particles.push({
          x: charX + this.bodyShiftX + (Math.random() - 0.5) * 76,
          y: 128 + (Math.random() - 0.5) * 24,
          vx: (Math.random() - 0.5) * 0.65,
          vy: -1.05 - Math.random() * 0.7,
          life: 1,
          kind: Math.random() < 0.62 ? 'love' : 'heart',
        });
      }
      if (em.sleepAmount > 0.45 && now - this.lastSleepZAt > 1250) {
        this.lastSleepZAt = now;
        this.particles.push({
          x: charX + this.bodyShiftX + 42 + (Math.random() - 0.5) * 10,
          y: 112,
          vx: 0.35 + Math.random() * 0.25,
          vy: -0.62 - Math.random() * 0.22,
          life: 1.15,
          kind: 'zzz',
          size: 13 + Math.random() * 4,
        });
      }
      if (em.sneezeFiredAt > 0 && em.sneezeFiredAt !== this.lastSneezeSpawnAt) {
        this.lastSneezeSpawnAt = em.sneezeFiredAt;
        for (const s of [-1, -0.35, 0.35, 1]) {
          this.particles.push({
            x: charX + this.bodyShiftX + 16 + s * 10,
            y: 174 + Math.abs(s) * 4,
            vx: s * 2.1 + (Math.random() - 0.5) * 0.5,
            vy: 0.35 + Math.random() * 0.55,
            life: 0.9,
            kind: 'puff',
            size: 7.5 - Math.abs(s) * 2.0,
          });
        }
      }
      if (em.starTapFlash > 0.72 && this.lastStarBurstFlash <= 0.72) {
        const gStar = this.computeGeom(now, layout);
        const st = gStar.spritePointToWorld(0.298, 0.095);
        for (let i = 0; i < 9; i++) {
          const ang = (i / 9) * Math.PI * 2 + Math.random() * 0.35;
          const spd = 1.35 + Math.random() * 1.1;
          this.particles.push({
            x: st.x + Math.cos(ang) * 6,
            y: st.y + Math.sin(ang) * 6,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 0.45,
            life: 1.15,
            kind: i % 2 === 0 ? 'heart' : 'drop',
          });
        }
      }
      this.lastStarBurstFlash = em.starTapFlash;

      // Idle mini-show dynamic ambient FX particles (notes, iridescent bubbles, golden stardust, knit gleam)
      const showAmt = em.idleShowAmount ?? 0;
      const showKind = em.idleShowKind ?? 'none';
      const showPhase = em.idleShowPhase ?? 0;
      if (showAmt > 0.45 && showKind !== 'none') {
        const gFx = this.computeGeom(now, layout);
        if (showKind === 'trumpet' && now - this.lastIdleFxAt > 460) {
          this.lastIdleFxAt = now;
          const mouthPt = gFx.spritePointToWorld(0.587, 0.577);
          const sway = Math.sin(showPhase * 3.6) * 0.08;
          const bellX = mouthPt.x + Math.cos(-0.22 + sway) * 58;
          const bellY = mouthPt.y + Math.sin(-0.22 + sway) * 58;
          const glyphs = ['♪', '♫', '♩'];
          this.particles.push({
            x: bellX + (Math.random() - 0.5) * 6,
            y: bellY + (Math.random() - 0.5) * 6,
            vx: 0.78 + Math.random() * 0.55,
            vy: -0.95 - Math.random() * 0.45,
            life: 1.15,
            kind: 'note',
            size: 14 + Math.random() * 4,
            hue: [42, 24, 345, 198][Math.floor(Math.random() * 4)],
            phase: Math.random() * Math.PI * 2,
            glyph: glyphs[Math.floor(Math.random() * glyphs.length)],
          });
        } else if (showKind === 'bubbles') {
          const blowPulse = Math.sin(showPhase * 2.2);
          if (blowPulse > 0.15 && now - this.lastIdleFxAt > 360) {
            this.lastIdleFxAt = now;
            const mouthPt = gFx.spritePointToWorld(0.587, 0.577);
            this.particles.push({
              x: mouthPt.x + 34 + (Math.random() - 0.5) * 6,
              y: mouthPt.y - 6 + (Math.random() - 0.5) * 6,
              vx: 0.65 + Math.random() * 0.65,
              vy: -0.78 - Math.random() * 0.42,
              life: 1.45,
              kind: 'bubble',
              size: 6.5 + Math.random() * 6.5,
              hue: (now * 0.09 + Math.random() * 140) % 360,
              phase: Math.random() * Math.PI * 2,
            });
          }
        } else if (showKind === 'starhold' && now - this.lastIdleFxAt > 440) {
          this.lastIdleFxAt = now;
          const { shL: fxShL, shR: fxShR } = this.getShoulderAnchors(gFx);
          const cx = (fxShL.x + fxShR.x) * 0.5 + 2;
          const cy = (fxShL.y + fxShR.y) * 0.5 + 2;
          this.particles.push({
            x: cx + (Math.random() - 0.5) * 44,
            y: cy + (Math.random() - 0.5) * 26,
            vx: (Math.random() - 0.5) * 0.35,
            vy: -0.65 - Math.random() * 0.4,
            life: 1.05,
            kind: 'sparkle',
            size: 5 + Math.random() * 4,
            phase: Math.random() * Math.PI * 2,
          });
        } else if (showKind === 'knit' && now - this.lastIdleFxAt > 1150) {
          this.lastIdleFxAt = now;
          const { shL: fxShL, shR: fxShR } = this.getShoulderAnchors(gFx);
          this.particles.push({
            x: (fxShL.x + fxShR.x) * 0.5 + (Math.random() - 0.5) * 28,
            y: (fxShL.y + fxShR.y) * 0.5 + 10,
            vx: (Math.random() - 0.5) * 0.3,
            vy: -0.55 - Math.random() * 0.25,
            life: 0.9,
            kind: 'sparkle',
            size: 4.5 + Math.random() * 3,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }
    }

    const peekAmt = Math.max(0, Math.min(1, layout.peekAmount ?? 0));
    const isPeeking = peekAmt > 0.08;
    this.lastIsPeeking = isPeeking;
    this.lastPrivacyMode = layout.privacyMode;

    // 2) Body spring physics
    if (isPeeking) {
      // Keep head cleanly anchored on the peek pivot (no off-center mouse-lean shift or typing dive)
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = Math.sin(now * 0.0026) * 0.025;
      this.bodyDiveTarget = 0;
      this.bodyDiveY *= Math.exp(-10 * dt);
    } else if (layout.privacyMode) {
      this.bodyShiftTarget = 0;
      const shySway =
        Math.sin(now * 0.0042) * 0.032 +
        (now - layout.privacyTypingAt < 240 ? Math.sin(now * 0.04) * 0.024 : 0);
      this.bodyTiltTarget = shySway;
      this.bodyDiveTarget = 0;
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else if (em && em.scruffAmount > 0.08) {
      this.bodyShiftTarget = -em.scruffSwing * 10 * em.scruffAmount;
      this.bodyTiltTarget = -em.scruffSwing * 0.14 * em.scruffAmount;
      this.bodyDiveTarget = -14 * em.scruffAmount;
      this.bodyDiveY += (this.bodyDiveTarget - this.bodyDiveY) * (1 - Math.exp(-12 * dt));
    } else if (em && em.dizzyAmount > 0.08) {
      this.bodyShiftTarget = Math.sin(em.dizzyWobblePhase) * 10 * em.dizzyAmount;
      this.bodyTiltTarget = Math.sin(em.dizzyWobblePhase) * 0.18 * em.dizzyAmount;
      this.bodyDiveTarget = 0;
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else if (em && em.crossAmount > 0.08) {
      const huffBounce = Math.abs(Math.sin(now * 0.011)) * 2.5 * em.crossAmount;
      this.bodyShiftTarget = em.crossHuffDir * 7 * em.crossAmount;
      this.bodyTiltTarget = em.crossHuffDir * 0.095 * em.crossAmount + Math.sin(now * 0.018) * 0.018 * em.crossAmount;
      this.bodyDiveTarget = -huffBounce;
      this.bodyDiveY += (this.bodyDiveTarget - this.bodyDiveY) * (1 - Math.exp(-14 * dt));
    } else if (em && em.boopAmount > 0.08) {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = em.boopShake * 0.95;
      this.bodyDiveTarget = -5 * em.boopAmount;
      this.bodyDiveY += (this.bodyDiveTarget - this.bodyDiveY) * (1 - Math.exp(-14 * dt));
    } else if (em && em.chinAmount > 0.08) {
      this.bodyShiftTarget = Math.sin(now * 0.0034) * 5 * em.chinAmount;
      this.bodyTiltTarget = Math.sin(now * 0.0034) * 0.09 * em.chinAmount;
      this.bodyDiveTarget = -3 * em.chinAmount;
      this.bodyDiveY += (this.bodyDiveTarget - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if (em && em.sleepAmount > 0.12) {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = 0.075 * em.sleepAmount;
      this.bodyDiveTarget = 8 * em.sleepAmount;
      this.bodyDiveY += (this.bodyDiveTarget - this.bodyDiveY) * (1 - Math.exp(-6 * dt));
    } else if (em && em.treatActive) {
      const tdx = Math.max(-1, Math.min(1, (em.treatTipX - charX) / 110));
      this.bodyShiftTarget = tdx * 16;
      this.bodyTiltTarget =
        em.treatPhase === 'licking'
          ? Math.sin(em.treatLickPhase * 0.5) * 0.08
          : tdx * 0.12;
      this.bodyDiveTarget = em.treatPhase === 'licking' ? -3 : 0;
      this.bodyDiveY += (this.bodyDiveTarget - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if (em && em.curiousAmount > 0.12 && !isTyping && !mouseMode) {
      const cdx = layout.cursor ? Math.max(-1, Math.min(1, (layout.cursor.x - charX) / 120)) : 0.6;
      this.bodyShiftTarget = cdx * 6 * em.curiousAmount;
      this.bodyTiltTarget = cdx * 0.135 * em.curiousAmount;
      this.bodyDiveTarget = -3 * em.curiousAmount;
      this.bodyDiveY += (this.bodyDiveTarget - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if (em && (em.idleShowAmount ?? 0) > 0.05 && em.idleShowKind && em.idleShowKind !== 'none') {
      const a = Math.min(1, em.idleShowAmount ?? 0);
      const p = em.idleShowPhase ?? 0;
      if (em.idleShowKind === 'knit') {
        this.bodyShiftTarget = Math.sin(p * 2.2) * 3.5 * a;
        this.bodyTiltTarget = Math.sin(p * 3.1) * 0.048 * a;
        this.bodyDiveTarget = 2.5 * a + Math.sin(p * 4.4) * 1.4 * a;
      } else if (em.idleShowKind === 'trumpet') {
        this.bodyShiftTarget = -6 * a + Math.sin(p * 3.6) * 4 * a;
        this.bodyTiltTarget = (-0.06 + Math.sin(p * 3.6) * 0.085) * a;
        this.bodyDiveTarget = -Math.abs(Math.sin(p * 3.6)) * 5.2 * a;
      } else if (em.idleShowKind === 'starhold') {
        const toss = Math.max(0, Math.sin(p * 2.1 - 0.5));
        this.bodyShiftTarget = Math.sin(p * 1.8) * 3 * a;
        this.bodyTiltTarget = Math.sin(p * 1.8) * 0.068 * a;
        this.bodyDiveTarget = -toss * 4.5 * a;
      } else if (em.idleShowKind === 'tea') {
        const sipWave = Math.max(0, Math.sin(p * 1.25 - 0.65));
        this.bodyShiftTarget = 0;
        this.bodyTiltTarget = (-0.03 + sipWave * 0.065 + Math.sin(p * 1.6) * 0.025) * a;
        this.bodyDiveTarget = sipWave * 2.2 * a;
      } else if (em.idleShowKind === 'bubbles') {
        const blow = Math.max(0, Math.sin(p * 2.2));
        this.bodyShiftTarget = -4 * a;
        this.bodyTiltTarget = (-0.045 - blow * 0.035 + Math.sin(p * 1.9) * 0.03) * a;
        this.bodyDiveTarget = -blow * 2.5 * a;
      }
      this.bodyDiveY += (this.bodyDiveTarget - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if (em && (em.dozeNod > 0.05 || em.yawnAmount > 0.05 || em.stretchAmount > 0.05 || em.kneadAmount > 0.05)) {
      this.bodyShiftTarget = em.kneadAmount > 0.05 ? Math.sin(em.kneadPhase) * 6 * em.kneadAmount : 0;
      this.bodyTiltTarget =
        em.dozeNod * 0.11 +
        (em.kneadAmount > 0.05 ? Math.sin(em.kneadPhase) * 0.065 * em.kneadAmount : 0);
      this.bodyDiveTarget = em.dozeNod * 6 - em.stretchAmount * 9;
      this.bodyDiveY += (this.bodyDiveTarget - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if (mouseMode) {
      const baseShift = metrics.mouseShiftIdle;
      this.bodyShiftTarget = baseShift + (layout.mouseNX - 0.5) * 12;
      this.bodyTiltTarget = -0.10;
      this.bodyDiveTarget = 8;
      this.bodyDiveY += (8 - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if (!isTyping) {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = 0;
      this.bodyDiveTarget = 0;
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else {
      this.bodyDiveTarget = 0;
      this.bodyDiveY *= Math.exp(-9 * dt);
    }

    const steps = Math.max(1, Math.ceil(dt * 240));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const shiftAcc = (this.bodyShiftTarget - this.bodyShiftX) * 160 - this.bodyShiftVel * 18;
      this.bodyShiftVel += shiftAcc * h;
      this.bodyShiftX += this.bodyShiftVel * h;

      const tiltAcc = (this.bodyTiltTarget - this.bodyTilt) * 180 - this.bodyTiltVel * 17;
      this.bodyTiltVel += tiltAcc * h;
      this.bodyTilt += this.bodyTiltVel * h;
    }

    const g = this.computeGeom(now, layout);

    // 2a) Follow the pointer between glances at keys and tail slap targets.
    const lastClickTs = Math.max(this.lastMouseClickAt, layout.mouseClickAt || -10000);
    const activeMouseClick =
      !layout.privacyMode &&
      !isHappy &&
      !isPeeking &&
      (layout.mouseLeft || layout.mouseRight || now - lastClickTs < 950);
    const activeKeyGaze =
      !layout.privacyMode &&
      !isHappy &&
      !isPeeking &&
      (now - this.lastKeyGazeAt < 950 ||
        this.leftHand.heldVks.size > 0 ||
        this.rightHand.heldVks.size > 0 ||
        this.tail.heldVks.size > 0);

    let gazeTarget = !layout.privacyMode && !isHappy ? layout.cursor : null;
    if (em?.treatActive && !layout.privacyMode) {
      gazeTarget = { x: em.treatTipX, y: em.treatTipY };
    } else if (
      em &&
      !layout.privacyMode &&
      (em.idleShowAmount ?? 0) > 0.25 &&
      em.idleShowKind &&
      em.idleShowKind !== 'none'
    ) {
      const { shL: gShL, shR: gShR } = this.getShoulderAnchors(g);
      const midX = (gShL.x + gShR.x) * 0.5;
      const midY = (gShL.y + gShR.y) * 0.5;
      if (em.idleShowKind === 'knit') {
        gazeTarget = { x: midX - 2, y: midY + 26 };
      } else if (em.idleShowKind === 'starhold') {
        gazeTarget = { x: midX + 2, y: midY + 12 };
      } else if (em.idleShowKind === 'tea') {
        gazeTarget = { x: midX + 2, y: midY + 18 };
      } else if (em.idleShowKind === 'bubbles') {
        gazeTarget = { x: midX + 86, y: midY - 90 };
      } else if (em.idleShowKind === 'trumpet') {
        gazeTarget = { x: midX + 74, y: midY - 40 };
      }
    } else if (activeKeyGaze && (!activeMouseClick || this.lastKeyGazeAt > lastClickTs)) {
      gazeTarget = { x: this.lastKeyPtX, y: this.lastKeyPtY };
    } else if (!gazeTarget && !isPeeking && (activeMouseClick || mouseMode)) {
      gazeTarget = { x: layout.mouseBtnX, y: layout.mouseBtnY };
    }

    let gazeTx = 0;
    let gazeTy = 0;
    if (gazeTarget) {
      const eyeWorld =
        this.variant === 'twinkle'
          ? g.spritePointToWorld(0.58, 0.472)
          : g.spritePointToWorld(0.49, 0.495);
      const wdx = gazeTarget.x - eyeWorld.x;
      const wdy = gazeTarget.y - eyeWorld.y;
      const c = Math.cos(-this.bodyTilt);
      const s = Math.sin(-this.bodyTilt);
      const localDx = wdx * c - wdy * s;
      const localDy = wdx * s + wdy * c;
      gazeTx = Math.max(-4.6, Math.min(4.6, localDx / 21));
      gazeTy = Math.max(-4.3, Math.min(4.3, localDy / 29));
    }
    this.eyeGazeTargetX = gazeTx;
    this.eyeGazeTargetY = gazeTy;

    const gazeRate = gazeTarget ? 24 : 8.5;
    const gazeLerp = 1 - Math.exp(-gazeRate * dt);
    this.eyeGazeX += (gazeTx - this.eyeGazeX) * gazeLerp;
    this.eyeGazeY += (gazeTy - this.eyeGazeY) * gazeLerp;

    // 2b) Whale tail physics (relative to waist anchor so rapid body shifts NEVER detach the tail!)
    const tailRoot = g.spritePointToWorld(0.56, 0.785);
    const wagSpeed = isHappy
      ? 0.015
      : this.typingHeat > 0.45
        ? 0.014
        : isTyping
          ? 0.0082
          : 0.0042;
    const wagRate = wagSpeed * 1000;
    this.tail.wagPhaseX = (this.tail.wagPhaseX + dt * wagRate) % (Math.PI * 2);
    this.tail.wagPhaseY = (this.tail.wagPhaseY + dt * wagRate * 1.15) % (Math.PI * 2);
    const idleWag = Math.sin(this.tail.wagPhaseX) * (isHappy ? 0.34 : 0.16 + this.typingHeat * 0.16);
    const maxIdleOffX = Math.max(54, Math.min(86, layout.logicalW - 26 - tailRoot.x));
    const idleOffX = maxIdleOffX + Math.sin(this.tail.wagPhaseX) * 9;
    const idleOffY = -36 + Math.cos(this.tail.wagPhaseY) * 7;

    const tailAge = Math.max(0, now - this.tail.slapAt);
    const holdingSlap =
      !layout.privacyMode &&
      (this.tail.heldVks.size > 0 || (this.tail.slapAt > 0 && tailAge < 260));
    let targetPhase = 0;
    if (holdingSlap) {
      targetPhase = Math.min(1, tailAge / 65);
    } else if (!layout.privacyMode && this.tail.slapAt > 0) {
      const holdEnd = Math.max(this.tail.slapAt + 260, this.tail.releaseAt);
      const retElapsed = Math.max(0, now - holdEnd);
      targetPhase = Math.max(0, 1 - retElapsed / 220);
    }
    this.tail.phase += (targetPhase - this.tail.phase) * (1 - Math.exp(-34 * dt));
    if (this.tail.phase < 0.002 && targetPhase === 0) this.tail.phase = 0;

    const slapOffX = this.tail.slapTargetX - tailRoot.x;
    const slapOffY = this.tail.slapTargetY - tailRoot.y;
    const targetRelX = idleOffX + (slapOffX - idleOffX) * this.tail.phase;
    const targetRelY = idleOffY + (slapOffY - idleOffY) * this.tail.phase;
    const tLerp = 1 - Math.exp(-36 * dt);
    this.tail.relX += (targetRelX - this.tail.relX) * tLerp;
    this.tail.relY += (targetRelY - this.tail.relY) * tLerp;
    this.tail.squash *= Math.exp(-11 * dt);
    this.tail.activeWag = idleWag * (1 - this.tail.phase) + -0.08 * this.tail.phase;

    // 2c) Pure round chibi hand target & exponential smoothing (lives in update() so isAnimating() sees exact hand convergence)
    const { shL, shR } = this.getShoulderAnchors(g);
    const { lTargetX, lTargetY, rTargetX, rTargetY } = this.computeHandTargets(
      now,
      layout,
      g,
      shL,
      shR,
      isHappy,
      mouseMode,
    );
    this.leftHandTargetX = lTargetX;
    this.leftHandTargetY = lTargetY;
    this.rightHandTargetX = rTargetX;
    this.rightHandTargetY = rTargetY;

    const layoutKey = layout.keyboardLayout ?? (layout.is108 ? '108' : '65');
    if (!this.handsInitialized || this.lastLayoutKey !== layoutKey) {
      this.handsInitialized = true;
      this.lastLayoutKey = layoutKey;
      this.leftHand.x = lTargetX;
      this.leftHand.y = lTargetY;
      this.rightHand.x = rTargetX;
      this.rightHand.y = rTargetY;
    } else {
      const hLerp = 1 - Math.exp(-26 * dt);
      this.leftHand.x += (lTargetX - this.leftHand.x) * hLerp;
      this.leftHand.y += (lTargetY - this.leftHand.y) * hLerp;
      this.rightHand.x += (rTargetX - this.rightHand.x) * hLerp;
      this.rightHand.y += (rTargetY - this.rightHand.y) * hLerp;
    }
    this.leftHand.squash *= Math.exp(-14 * dt);
    this.rightHand.squash *= Math.exp(-14 * dt);

    // 3) Ripples & particles
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += 58 * dt;
      rp.life -= 2.2 * dt;
      if (rp.life <= 0) this.ripples.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (p.kind === 'bubble') {
        p.x += p.vx + Math.sin(now * 0.0055 + (p.phase ?? 0)) * 0.42;
        p.y += p.vy;
        p.life -= 0.0115 * (dt * 60);
      } else if (p.kind === 'note') {
        p.x += p.vx + Math.sin(now * 0.007 + (p.phase ?? 0)) * 0.3;
        p.y += p.vy;
        p.life -= 0.016 * (dt * 60);
      } else if (p.kind === 'sparkle') {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.020 * (dt * 60);
      } else {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.022 * (dt * 60);
      }
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  public isAnimating(): boolean {
    if (
      Math.abs(this.bodyShiftTarget - this.bodyShiftX) > 0.6 ||
      Math.abs(this.bodyShiftVel) > 2.5
    ) {
      return true;
    }
    if (
      !this.lastIsPeeking &&
      !this.lastPrivacyMode &&
      (Math.abs(this.bodyTiltTarget - this.bodyTilt) > 0.004 ||
        Math.abs(this.bodyTiltVel) > 0.02)
    ) {
      return true;
    }
    if (Math.abs(this.bodyDiveTarget - this.bodyDiveY) > 0.2 || this.bodyBob > 0.02) {
      return true;
    }
    if (
      !this.lastPrivacyMode &&
      this.handsInitialized &&
      (Math.hypot(this.leftHand.x - this.leftHandTargetX, this.leftHand.y - this.leftHandTargetY) > 1.5 ||
        Math.hypot(this.rightHand.x - this.rightHandTargetX, this.rightHand.y - this.rightHandTargetY) > 1.5)
    ) {
      return true;
    }
    if (this.tail.phase > 0.01 || this.ripples.length > 0 || this.particles.length > 0) {
      return true;
    }
    if (
      Math.hypot(this.eyeGazeTargetX - this.eyeGazeX, this.eyeGazeTargetY - this.eyeGazeY) > 0.12
    ) {
      return true;
    }
    return false;
  }

  private computeHandTargets(
    now: number,
    layout: DaFeiYuLayout,
    g: ReturnType<DaFeiYuRenderer['computeGeom']>,
    shL: { x: number; y: number },
    shR: { x: number; y: number },
    isHappy: boolean,
    mouseMode: boolean,
  ): { lTargetX: number; lTargetY: number; rTargetX: number; rTargetY: number } {
    const leftTyping =
      !layout.privacyMode &&
      !mouseMode &&
      (now - this.leftHand.lastAt < 380 || this.leftHand.heldVks.size > 0);
    const rightTyping =
      !layout.privacyMode &&
      (now - this.rightHand.lastAt < 380 || this.rightHand.heldVks.size > 0);

    const em = this.variant === 'twinkle' ? layout.emotion : undefined;
    let lTargetX: number;
    let lTargetY: number;
    let rTargetX: number;
    let rTargetY: number;
    if (layout.privacyMode) {
      const eyeL =
        this.variant === 'twinkle'
          ? g.spritePointToWorld(0.52, 0.475)
          : g.spritePointToWorld(0.390, 0.476);
      const eyeR =
        this.variant === 'twinkle'
          ? g.spritePointToWorld(0.65, 0.468)
          : g.spritePointToWorld(0.598, 0.476);
      const shyBob = Math.sin(now * 0.008) * 1.4;
      lTargetX = eyeL.x;
      lTargetY = eyeL.y + shyBob;
      rTargetX = eyeR.x;
      rTargetY = eyeR.y - shyBob;
    } else if (em && em.stretchAmount > 0.12) {
      const s = Math.min(1, em.stretchAmount);
      lTargetX = shL.x - 16 - 4 * s;
      lTargetY = shL.y + 18 - 54 * s;
      rTargetX = shR.x + 16 + 4 * s;
      rTargetY = shR.y + 18 - 54 * s;
    } else if (em && em.scruffAmount > 0.12) {
      const kick = Math.sin(now * 0.018) * 5;
      const sw = em.scruffSwing * 8;
      lTargetX = shL.x - 12 + sw;
      lTargetY = shL.y + 26 + kick;
      rTargetX = shR.x + 12 + sw;
      rTargetY = shR.y + 26 - kick;
    } else if (em && em.dizzyAmount > 0.12) {
      const flail = Math.sin(now * 0.015) * 9;
      lTargetX = shL.x - 26;
      lTargetY = shL.y + 2 + flail;
      rTargetX = shR.x + 26;
      rTargetY = shR.y + 2 - flail;
    } else if (em && em.boopAmount > 0.12) {
      const recoil = Math.sin(now * 0.025) * 3;
      const cheekL = g.spritePointToWorld(0.42, 0.60);
      const cheekR = g.spritePointToWorld(0.69, 0.60);
      lTargetX = cheekL.x - 6;
      lTargetY = cheekL.y + recoil;
      rTargetX = cheekR.x + 4;
      rTargetY = cheekR.y - recoil;
    } else if (em && em.crossAmount > 0.12) {
      // Cute grumpy folded/akimbo star arms across chest
      const huff = Math.sin(now * 0.018) * 2.2;
      lTargetX = shL.x + 20;
      lTargetY = shL.y + 9 + huff;
      rTargetX = shR.x - 20;
      rTargetY = shR.y + 9 - huff;
    } else if (em && em.yawnAmount > 0.12) {
      const mouth = g.spritePointToWorld(0.56, 0.59);
      lTargetX = mouth.x - 10;
      lTargetY = mouth.y + 6;
      rTargetX = shR.x + 15;
      rTargetY = shR.y + 22;
    } else if (em && em.groomAmount > 0.12) {
      const rub = Math.sin(now * 0.018) * 7;
      if (em.groomSide < 0) {
        const star = g.spritePointToWorld(0.41, 0.34);
        lTargetX = star.x + rub * 0.6;
        lTargetY = star.y + rub;
        rTargetX = shR.x + 15;
        rTargetY = shR.y + 22;
      } else {
        const cheek = g.spritePointToWorld(0.66, 0.56);
        lTargetX = shL.x - 15;
        lTargetY = shL.y + 22;
        rTargetX = cheek.x - rub * 0.5;
        rTargetY = cheek.y + rub;
      }
    } else if (em && em.kneadAmount > 0.12) {
      const kl = Math.max(0, Math.sin(em.kneadPhase)) * 9;
      const kr = Math.max(0, -Math.sin(em.kneadPhase)) * 9;
      lTargetX = shL.x - 6;
      lTargetY = shL.y + 28 - kl;
      rTargetX = shR.x + 6;
      rTargetY = shR.y + 28 - kr;
    } else if (em && em.chinAmount > 0.12) {
      const wig = Math.sin(now * 0.014) * 4.5;
      lTargetX = shL.x - 14;
      lTargetY = shL.y - 2 + wig;
      rTargetX = shR.x + 14;
      rTargetY = shR.y - 2 - wig;
    } else if (em && em.treatActive && em.treatPhase === 'impatient') {
      lTargetX = shL.x - 14;
      lTargetY = shL.y + 20;
      rTargetX = em.treatTipX - 6;
      rTargetY = em.treatTipY + 6;
    } else if (em && em.treatActive && (em.treatPhase === 'licking' || em.treatPhase === 'afterglow')) {
      const bounce = Math.sin(em.treatLickPhase) * 4;
      lTargetX = shL.x - 10;
      lTargetY = shL.y + 4 + bounce;
      rTargetX = shR.x + 10;
      rTargetY = shR.y + 4 - bounce;
    } else if (em && (em.idleShowAmount ?? 0) > 0.12 && em.idleShowKind && em.idleShowKind !== 'none') {
      const p = em.idleShowPhase ?? 0;
      const midX = (shL.x + shR.x) * 0.5;
      const midY = (shL.y + shR.y) * 0.5;
      if (em.idleShowKind === 'knit') {
        const cyc = p * 4.4;
        const stitchX = Math.sin(cyc) * 4.2;
        const liftL = Math.sin(cyc) * 3.8;
        const liftR = Math.cos(cyc) * 4.2;
        lTargetX = midX - 24 + stitchX;
        lTargetY = midY + 14 + liftL;
        rTargetX = midX + 24 - stitchX;
        rTargetY = midY + 14 + liftR;
      } else if (em.idleShowKind === 'trumpet') {
        const mouthPt = g.spritePointToWorld(0.587, 0.577);
        const sway = Math.sin(p * 3.6) * 0.08;
        const ang = -0.22 + sway;
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        const valveBounce = Math.sin(p * 11.5) * 2.2;
        lTargetX = mouthPt.x + cos * 18 - sin * 8;
        lTargetY = mouthPt.y + sin * 18 + cos * 8;
        rTargetX = mouthPt.x + cos * 32 - sin * (2 - valveBounce);
        rTargetY = mouthPt.y + sin * 32 + cos * (2 - valveBounce);
      } else if (em.idleShowKind === 'starhold') {
        const bob = Math.sin(p * 2.8) * 3.5;
        const toss = Math.max(0, Math.sin(p * 2.1 - 0.5)) * 9;
        const starY = midY + 12 + bob - toss;
        lTargetX = midX - 18;
        lTargetY = starY + 4;
        rTargetX = midX + 20;
        rTargetY = starY + 4;
      } else if (em.idleShowKind === 'tea') {
        const sipWave = Math.max(0, Math.sin(p * 1.25 - 0.65));
        const sipSmooth = sipWave * sipWave * (3 - 2 * sipWave);
        const mouthPt = g.spritePointToWorld(0.587, 0.577);
        const restX = midX + 2;
        const restY = midY + 14;
        const mugX = restX + (mouthPt.x - restX) * sipSmooth * 0.72;
        const mugY = restY + (mouthPt.y + 12 - restY) * sipSmooth;
        lTargetX = mugX - 18;
        lTargetY = mugY + 2;
        rTargetX = mugX + 18;
        rTargetY = mugY + 2;
      } else {
        // bubbles: right arm holds the star wand near mouth, left hand rests cutely near cheek/belly
        const mouthPt = g.spritePointToWorld(0.587, 0.577);
        const wave = Math.sin(p * 2.6) * 3.5;
        lTargetX = shL.x - 10;
        lTargetY = shL.y + 14 + Math.sin(p * 2.2) * 2.5;
        rTargetX = mouthPt.x + 26 + wave * 0.5;
        rTargetY = mouthPt.y + 16 + wave;
      }
    } else if (em && em.sleepAmount > 0.25) {
      lTargetX = shL.x - 10;
      lTargetY = shL.y + 24;
      rTargetX = shR.x + 10;
      rTargetY = shR.y + 24;
    } else if (isHappy) {
      const cheer = Math.sin(now * 0.016) * 5.0;
      lTargetX = shL.x - (this.variant === 'twinkle' ? 18 : 14);
      lTargetY = shL.y + (this.variant === 'twinkle' ? -4 : 4) + cheer;
      rTargetX = shR.x + (this.variant === 'twinkle' ? 18 : 14);
      rTargetY = shR.y + (this.variant === 'twinkle' ? -4 : 4) - cheer;
    } else if (em && em.curiousAmount > 0.18 && !mouseMode && !leftTyping && !rightTyping) {
      const chin = g.spritePointToWorld(0.61, 0.64);
      lTargetX = shL.x - 15;
      lTargetY = shL.y + 22;
      rTargetX = chin.x + 2;
      rTargetY = chin.y + 2;
    } else {
      const restOut = this.variant === 'twinkle' ? 16 : 15;
      const restDown = this.variant === 'twinkle' ? 24 : 34;
      if (mouseMode) {
        const pressOff = layout.mouseLeft || layout.mouseRight ? 2.5 : 0;
        lTargetX = layout.mouseBtnX;
        lTargetY = layout.mouseBtnY + pressOff;
      } else if (leftTyping) {
        lTargetX = this.leftHand.tx;
        lTargetY = this.leftHand.ty;
      } else {
        lTargetX = shL.x - restOut;
        lTargetY = shL.y + restDown;
      }
      if (rightTyping) {
        rTargetX = this.rightHand.tx;
        rTargetY = this.rightHand.ty;
      } else {
        rTargetX = shR.x + restOut;
        rTargetY = shR.y + restDown;
      }
    }
    return { lTargetX, lTargetY, rTargetX, rTargetY };
  }

  private computeGeom(now: number, layout: DaFeiYuLayout) {
    const metrics = resolveBigFishLayoutMetrics(layout);
    const charX = metrics.charX;
    const baseCharY = metrics.baseCharY;
    const breath = Math.sin(now * 0.0034) * 2.2 + this.bodyBob * 3.8 + this.bodyDiveY;
    const charCenterX = charX + this.bodyShiftX;
    const charBaseY = baseCharY + breath;
    const drawW = metrics.drawW;
    const drawH = drawW * (278 / 224);
    const pivotOff = 48;
    const pivotY = charBaseY - pivotOff;

    const spritePointToWorld = (normX: number, normY: number) => {
      const lx = (normX - 0.5) * drawW;
      const ly = normY * drawH - drawH + pivotOff;
      const c = Math.cos(this.bodyTilt);
      const s = Math.sin(this.bodyTilt);
      return {
        x: charCenterX + lx * c - ly * s,
        y: pivotY + lx * s + ly * c,
      };
    };

    return {
      charCenterX,
      charBaseY,
      drawW,
      drawH,
      pivotOff,
      pivotY,
      spritePointToWorld,
    };
  }

  private ensureHairBangsCanvas(img: HTMLImageElement): HTMLCanvasElement | null {
    if (this.hairBangsAttempted) return this.hairBangsCanvas;
    if (!img.complete || img.naturalWidth <= 0) return null;
    this.hairBangsAttempted = true;
    try {
      const cropX = 60;
      const cropY = 105;
      const cropW = 102;
      const cropH = 42;
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = 224;
      srcCanvas.height = 278;
      const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
      if (!sctx) return null;
      sctx.drawImage(img, 0, 0, 224, 278);
      const idata = sctx.getImageData(cropX, cropY, cropW, cropH);
      const d = idata.data;
      for (let ly = 0; ly < cropH; ly++) {
        const y = cropY + ly;
        for (let lx = 0; lx < cropW; lx++) {
          const x = cropX + lx;
          const idx = (ly * cropW + lx) * 4;
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          const a = d[idx + 3];
          const inCenterBangs =
            (x >= 96 && x <= 122 && y <= 137) || (x >= 100 && x <= 118 && y <= 141);
          const inOuterHair = (x <= 69 || x >= 149) && y <= 145;
          const isHairPixel =
            a > 90 && ((r < 175 && b >= r - 6) || (r < 125 && g < 120 && b < 165));
          if (!((inCenterBangs || inOuterHair) && isHairPixel)) {
            d[idx + 3] = 0;
          }
        }
      }
      const out = document.createElement('canvas');
      out.width = cropW;
      out.height = cropH;
      const octx = out.getContext('2d', { willReadFrequently: true }) ?? out.getContext('2d');
      if (!octx) return null;
      octx.putImageData(idata, 0, 0);
      this.hairBangsCanvas = out;
      return out;
    } catch {
      return null;
    }
  }

  private traceClosedSpline(
    ctx: CanvasRenderingContext2D,
    pts: ReadonlyArray<readonly [number, number]>,
  ): void {
    const n = pts.length;
    if (n < 3) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
      const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
      const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
      const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2[0], p2[1]);
    }
    ctx.closePath();
  }

  /**
   * Draws Live2D-style moving sapphire eyes in native 224x278 sprite space when looking toward mouse/keyboard.
   * Smoothly crossfades to 100% original untouched sprite pixels when looking straight ahead at rest.
   */
  private renderTwinkleLiveEyes(
    ctx: CanvasRenderingContext2D,
    gazeX: number,
    gazeY: number,
    curiousBoost = 0,
  ): void {
    const gazeMag = Math.hypot(gazeX, gazeY);
    const alpha = Math.max(Math.min(1, gazeMag / 0.5), Math.min(1, curiousBoost * 1.4));
    if (alpha <= 0.02) return;

    const eyes = [
      { cx: 116.8, cy: 132.0, rx: 8.6, ry: 16.2, prx: 4.4, pry: 9.4 },
      { cx: 145.2, cy: 130.2, rx: 7.4, ry: 15.4, prx: 4.0, pry: 8.8 },
    ];

    ctx.save();
    ctx.globalAlpha = alpha;
    const pScale = 1 + curiousBoost * 0.22;
    for (const e of eyes) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(e.cx, e.cy, e.rx, e.ry, -0.06, 0, Math.PI * 2);
      ctx.fillStyle = '#fffdf7';
      ctx.fill();
      ctx.clip();

      const prx = Math.min(e.rx - 1.2, e.prx * pScale);
      const pry = Math.min(e.ry - 1.5, e.pry * pScale);
      const maxDx = Math.max(0.5, e.rx - prx - 1.0);
      const maxDy = Math.max(0.5, e.ry - pry - 1.2);
      const dx = Math.max(-maxDx, Math.min(maxDx, gazeX * 0.72));
      const dy = Math.max(-maxDy, Math.min(maxDy, gazeY * 1.15));
      const px = e.cx + dx;
      const py = e.cy + dy;

      ctx.fillStyle = '#462012';
      ctx.beginPath();
      ctx.ellipse(px, py, prx, pry, -0.06, 0, Math.PI * 2);
      ctx.fill();

      // Glossy warm-white specular highlight (extra bright sparkle when curious!)
      ctx.fillStyle = 'rgba(255, 253, 246, 0.96)';
      ctx.beginPath();
      ctx.ellipse(
        px - prx * 0.32,
        py - pry * 0.40,
        1.45 + curiousBoost * 0.75,
        2.05 + curiousBoost * 0.85,
        -0.1,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      if (curiousBoost > 0.15) {
        ctx.fillStyle = `rgba(255, 248, 220, ${(Math.min(1, curiousBoost) * 0.88).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px + prx * 0.30, py + pry * 0.36, 1.25 * Math.min(1, curiousBoost), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // Crisp warm brown eye outline
      ctx.strokeStyle = '#4e2415';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(e.cx, e.cy, e.rx, e.ry, -0.06, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Native 224x278 precision storybook vector emotion overlays for Twinkle Twinkle.
   * Blends cleanly onto the exact sampled coral-peach face (#df7641) with zero art-style clash.
   */
  private renderTwinkleEmotionFace(
    ctx: CanvasRenderingContext2D,
    now: number,
    em: SpritePetEmotionState,
  ): void {
    const eyes = [
      { cx: 116.8, cy: 132.0, rx: 8.6, ry: 16.2, side: -1 as const },
      { cx: 145.2, cy: 130.2, rx: 7.4, ry: 15.4, side: 1 as const },
    ];
    const patchMouth = (a = 1) => {
      ctx.save();
      ctx.globalAlpha = a;
      const mg = ctx.createRadialGradient(131.5, 160.5, 2, 131.5, 160.5, 13.5);
      mg.addColorStop(0, '#dd7344');
      mg.addColorStop(0.72, '#dc7142');
      mg.addColorStop(1, 'rgba(220, 113, 66, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(131.5, 160.5, 14.5, 9.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    const patchBrows = (a = 1) => {
      ctx.save();
      ctx.globalAlpha = a;
      for (const [bx, by, col] of [
        [113.5, 102.5, '#de753f'],
        [143.5, 100.5, '#e07744'],
      ] as const) {
        const bg = ctx.createRadialGradient(bx, by, 2, bx, by, 12.0);
        bg.addColorStop(0, col);
        bg.addColorStop(0.68, col);
        bg.addColorStop(1, 'rgba(223, 118, 65, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.ellipse(bx, by, 12.5, 6.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    // 1) Shaken dizzy: spinning spiral eyes (@ @) + wobbly ~ mouth
    if (em.dizzyAmount > 0.06) {
      const a = Math.min(1, em.dizzyAmount * 1.25);
      ctx.save();
      ctx.globalAlpha = a;
      for (const e of eyes) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(e.cx, e.cy, e.rx + 0.6, e.ry + 0.4, -0.06, 0, Math.PI * 2);
        ctx.fillStyle = '#fffdf7';
        ctx.fill();
        ctx.strokeStyle = '#4e2415';
        ctx.lineWidth = 2.0;
        ctx.stroke();
        ctx.clip();

        ctx.translate(e.cx, e.cy);
        ctx.scale(1, e.ry / e.rx * 0.72);
        ctx.rotate(em.dizzyPhase * e.side);
        ctx.strokeStyle = '#462012';
        ctx.lineWidth = 1.9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const turns = 2.3;
        const steps = 42;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const ang = t * turns * Math.PI * 2;
          const rad = 0.8 + t * (e.rx - 1.2);
          const x = Math.cos(ang) * rad;
          const y = Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }
      patchMouth(a);
      ctx.strokeStyle = '#552107';
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const wobble = Math.sin(now * 0.014) * 1.4;
      ctx.moveTo(123.5, 160 + wobble);
      ctx.quadraticCurveTo(127.5, 156.5 - wobble, 131.5, 160);
      ctx.quadraticCurveTo(135.5, 163.5 + wobble, 139.5, 159.5 - wobble);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // 2) Nose boop: adorable cross-eyed recoil -> scrunched > < sneeze + tiny "o" mouth!
    if (em.boopAmount > 0.05) {
      const a = Math.min(1, em.boopAmount * 1.25);
      const isSneezing = Math.abs(em.boopShake) > 0.025;
      ctx.save();
      ctx.globalAlpha = a;
      if (isSneezing) {
        for (const e of eyes) {
          ctx.fillStyle = '#df7641';
          ctx.beginPath();
          ctx.ellipse(e.cx, e.cy, e.rx + 1.5, e.ry + 1.5, -0.06, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#4e2415';
          ctx.lineWidth = 2.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          if (e.side < 0) {
            ctx.moveTo(e.cx - 5.5, e.cy - 5.5);
            ctx.lineTo(e.cx + 4.5, e.cy);
            ctx.lineTo(e.cx - 5.5, e.cy + 5.5);
          } else {
            ctx.moveTo(e.cx + 5.5, e.cy - 5.5);
            ctx.lineTo(e.cx - 4.5, e.cy);
            ctx.lineTo(e.cx + 5.5, e.cy + 5.5);
          }
          ctx.stroke();
        }
      } else {
        for (const e of eyes) {
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(e.cx, e.cy, e.rx + 0.5, e.ry + 0.4, -0.06, 0, Math.PI * 2);
          ctx.fillStyle = '#fffdf7';
          ctx.fill();
          ctx.clip();
          const inward = -e.side * 3.8 * Math.max(0.5, em.boopCrossEye);
          const px = e.cx + inward;
          const py = e.cy + 3.8;
          ctx.fillStyle = '#462012';
          ctx.beginPath();
          ctx.ellipse(px, py, 4.1, 8.2, -0.06, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fffdf7';
          ctx.beginPath();
          ctx.arc(px - 1.3, py - 3.2, 1.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          ctx.strokeStyle = '#4e2415';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.ellipse(e.cx, e.cy, e.rx + 0.5, e.ry + 0.4, -0.06, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      patchMouth(a);
      ctx.fillStyle = '#9b3528';
      ctx.strokeStyle = '#552107';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.ellipse(131.5, 160.2, isSneezing ? 4.4 : 3.2, isSneezing ? 5.2 : 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    // 3) Angry / Grumpy pout: furrowed sharp V-brows, fierce upper eyelids, puffed pout mouth
    if (em.crossAmount > 0.08) {
      const a = Math.min(1, em.crossAmount * 1.25);
      ctx.save();
      ctx.globalAlpha = a;
      patchBrows(a);
      // Fierce upper eyelid slant masking top-inner corner of eyes
      for (const e of eyes) {
        ctx.fillStyle = '#df7641';
        ctx.beginPath();
        if (e.side < 0) {
          ctx.moveTo(e.cx - e.rx - 2, e.cy - e.ry - 2);
          ctx.lineTo(e.cx + e.rx + 3, e.cy - e.ry - 2);
          ctx.lineTo(e.cx + e.rx + 3, e.cy - 2.5);
          ctx.lineTo(e.cx - e.rx - 2, e.cy - 10.5);
        } else {
          ctx.moveTo(e.cx - e.rx - 3, e.cy - e.ry - 2);
          ctx.lineTo(e.cx + e.rx + 2, e.cy - e.ry - 2);
          ctx.lineTo(e.cx + e.rx + 2, e.cy - 10.5);
          ctx.lineTo(e.cx - e.rx - 3, e.cy - 2.5);
        }
        ctx.closePath();
        ctx.fill();
      }
      // Crisp furrowed angry eyebrows (\ /)
      ctx.strokeStyle = '#552107';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(106.5, 113.5);
      ctx.lineTo(125.0, 121.0);
      ctx.moveTo(153.5, 111.5);
      ctx.lineTo(137.0, 119.5);
      ctx.stroke();

      // Cute pouting grumpy mouth (upside-down curved frown)
      patchMouth(a);
      ctx.strokeStyle = '#552107';
      ctx.lineWidth = 2.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(123.5, 162.8);
      ctx.quadraticCurveTo(131.5, 155.8, 139.2, 162.2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // 4) Cozy big yawn: smooth opening rosy oval yawning mouth
    if (em.yawnAmount > 0.08) {
      const y = Math.min(1, em.yawnAmount);
      ctx.save();
      patchMouth(Math.min(1, y * 1.4));
      const rx = 2.8 + y * 5.2;
      const ry = 2.2 + y * 7.4;
      ctx.fillStyle = '#99342a';
      ctx.strokeStyle = '#552107';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(131.5, 160.8, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cute pink tongue curve inside yawn
      if (y > 0.35) {
        ctx.fillStyle = '#f28b82';
        ctx.beginPath();
        ctx.ellipse(131.5, 160.8 + ry * 0.42, rx * 0.68, ry * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    // 5) Pre-sleep heavy drooping eyelids while nodding off (dozeLidClose)
    if (em.dozeLidClose > 0.08 && em.sleepAmount < 0.45) {
      const lid = Math.min(0.92, em.dozeLidClose);
      ctx.save();
      for (const e of eyes) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(e.cx, e.cy, e.rx + 1.2, e.ry + 1.2, -0.06, 0, Math.PI * 2);
        ctx.clip();
        const coverY = e.cy - e.ry + lid * (e.ry * 1.85);
        ctx.fillStyle = '#df7641';
        ctx.fillRect(e.cx - e.rx - 3, e.cy - e.ry - 3, e.rx * 2 + 6, coverY - (e.cy - e.ry - 3));
        ctx.strokeStyle = '#552107';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(e.cx - e.rx - 1, coverY);
        ctx.quadraticCurveTo(e.cx, coverY + 2.5, e.cx + e.rx + 1, coverY);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 6) Treat licking munch mouth
    if (em.treatActive && em.treatPhase === 'licking') {
      const open = 0.35 + 0.65 * Math.abs(Math.sin(em.treatLickPhase));
      ctx.save();
      patchMouth(0.95);
      ctx.fillStyle = '#99342a';
      ctx.strokeStyle = '#552107';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.ellipse(131.5, 160.5, 4.6, 2.2 + open * 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f28b82';
      ctx.beginPath();
      ctx.ellipse(131.5, 161.6 + open * 1.4, 3.0, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // 7) Twinkle idle mini-show mouth & cheek overlays (puffed cheeks while blowing trumpet / bubbles)
    const showAmt = em.idleShowAmount ?? 0;
    const showKind = em.idleShowKind ?? 'none';
    const showPhase = em.idleShowPhase ?? 0;
    if (showAmt > 0.2 && (showKind === 'trumpet' || showKind === 'bubbles')) {
      const a = Math.min(1, (showAmt - 0.2) / 0.4);
      const blow =
        showKind === 'trumpet'
          ? 0.55 + 0.45 * Math.sin(showPhase * 4.8)
          : Math.max(0, Math.sin(showPhase * 2.2));
      ctx.save();
      ctx.globalAlpha = a;
      // Puffed rosy cheeks expanding gently when blowing
      if (blow > 0.15) {
        const puffScale = 1 + blow * 0.34;
        for (const [cx, cy] of [
          [104, 152],
          [156, 150],
        ] as const) {
          const cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, 13 * puffScale);
          cg.addColorStop(0, `rgba(255, 118, 128, ${(0.42 * blow).toFixed(3)})`);
          cg.addColorStop(1, 'rgba(255, 118, 128, 0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(cx, cy, 13 * puffScale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Cute blowing "o" embouchure mouth
      patchMouth(a);
      ctx.fillStyle = '#a43a2c';
      ctx.strokeStyle = '#552107';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(131.5, 160.2, 2.6 + blow * 1.0, 2.8 + blow * 1.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    // 8) Curious / Scruff surprised tiny "o" mouth
    const oAmt = Math.max(em.scruffAmount, em.curiousAmount * 0.85);
    if (oAmt > 0.25 && em.sleepAmount < 0.2) {
      const a = Math.min(1, (oAmt - 0.25) / 0.45);
      ctx.save();
      ctx.globalAlpha = a;
      patchMouth(a);
      ctx.fillStyle = '#a43a2c';
      ctx.strokeStyle = '#552107';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(131.5, 160.4, 3.0, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderLiveEyes(
    ctx: CanvasRenderingContext2D,
    gazeX: number,
    gazeY: number,
    idleImg: HTMLImageElement,
  ): void {
    if (this.variant === 'twinkle') {
      this.renderTwinkleLiveEyes(ctx, gazeX, gazeY);
      return;
    }
    const gazeMag = Math.hypot(gazeX, gazeY);
    const alpha = Math.min(1, gazeMag / 0.55);
    if (alpha <= 0.02) return;

    const eyes: Array<{
      side: -1 | 1;
      ix: number;
      iy: number;
      irx: number;
      iry: number;
      pts: ReadonlyArray<readonly [number, number]>;
    }> = [
      {
        side: -1,
        ix: 84.5,
        iy: 137.4,
        irx: 9.7,
        iry: 10.2,
        pts: [
          [69.8, 132.8],
          [76.0, 128.0],
          [85.0, 127.4],
          [93.5, 129.4],
          [97.2, 134.5],
          [95.5, 143.5],
          [89.0, 147.2],
          [80.0, 147.2],
          [72.5, 143.8],
          [69.8, 138.0],
        ],
      },
      {
        side: 1,
        ix: 133.5,
        iy: 137.2,
        irx: 9.8,
        iry: 10.2,
        pts: [
          [120.8, 134.5],
          [124.5, 129.2],
          [133.5, 127.2],
          [142.5, 128.0],
          [148.2, 132.8],
          [148.2, 138.0],
          [145.5, 143.8],
          [138.0, 147.2],
          [129.0, 147.2],
          [122.5, 143.5],
        ],
      },
    ];

    ctx.save();
    ctx.globalAlpha = alpha;

    for (const e of eyes) {
      ctx.save();
      this.traceClosedSpline(ctx, e.pts);
      ctx.clip();

      // 1) Warm anime sclera + cool-lavender upper-lash cast shadow
      const scleraGrad = ctx.createLinearGradient(0, 127, 0, 146);
      scleraGrad.addColorStop(0.0, '#c0b4c8');
      scleraGrad.addColorStop(0.28, '#e8dce2');
      scleraGrad.addColorStop(0.58, '#f6ecf0');
      scleraGrad.addColorStop(1.0, '#faf3f5');
      ctx.fillStyle = scleraGrad;
      ctx.fillRect(e.ix - 18, 125, 36, 25);

      // 2) Moving ocean-sapphire iris (matched 1:1 to notail_idle.png)
      const icx = e.ix + gazeX;
      const icy = e.iy + gazeY;
      const irx = e.irx;
      const iry = e.iry;

      ctx.fillStyle = '#1a2446';
      ctx.beginPath();
      ctx.ellipse(icx, icy, irx, iry, 0, 0, Math.PI * 2);
      ctx.fill();

      const irisGrad = ctx.createLinearGradient(icx, icy - iry * 0.92, icx, icy + iry * 0.92);
      irisGrad.addColorStop(0.0, '#162654');
      irisGrad.addColorStop(0.36, '#28407c');
      irisGrad.addColorStop(0.66, '#5898ca');
      irisGrad.addColorStop(0.88, '#b6e4f6');
      irisGrad.addColorStop(1.0, '#90b8cc');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(icx, icy, irx * 0.91, iry * 0.91, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(164, 226, 248, 0.62)';
      ctx.beginPath();
      ctx.ellipse(icx, icy + iry * 0.44, irx * 0.62, iry * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deep central pupil with subtle gaze parallax
      const pcx = icx + gazeX * 0.22;
      const pcy = icy + gazeY * 0.22 - 0.4;
      const prx = irx * 0.42;
      const pry = iry * 0.46;
      ctx.fillStyle = 'rgba(10, 30, 74, 0.92)';
      ctx.beginPath();
      ctx.ellipse(pcx, pcy, prx, pry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(4, 18, 52, 0.96)';
      ctx.beginPath();
      ctx.ellipse(pcx, pcy, prx * 0.52, pry * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      // Soft upper-lash shadow across top of iris
      ctx.fillStyle = 'rgba(18, 28, 64, 0.40)';
      ctx.beginPath();
      ctx.ellipse(icx, icy - iry * 0.72, irx * 0.95, iry * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glossy starlight catchlights
      const hlX = icx + (e.side === -1 ? 0.6 : -0.3);
      const hlY = icy - iry * 0.50;
      ctx.fillStyle = 'rgba(244, 250, 255, 0.97)';
      ctx.beginPath();
      ctx.arc(hlX, hlY, 2.1, 0, Math.PI * 2);
      ctx.fill();

      const hl2X = icx + (e.side === -1 ? -3.4 : 3.4);
      const hl2Y = icy + iry * 0.30;
      ctx.fillStyle = 'rgba(235, 250, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(hl2X, hl2Y, 0.85, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Re-composite exact center bangs & outer side hair ON TOP of eye sockets!
    const bangs = this.ensureHairBangsCanvas(idleImg);
    if (bangs) {
      ctx.drawImage(bangs, 60, 105);
    }

    ctx.restore();
  }

  /** Layer 1 (drawn BEFORE keyboard & mouse): waist-anchored whale tail + BigFish sprite + Live2D eyes + soft blush. */
  public renderBody(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: DaFeiYuLayout,
    peekAmount = 0,
  ): void {
    const g = this.computeGeom(now, layout);
    const isHappy = !layout.privacyMode && layout.petEnergy > 0.25;
    const isBlinking = now < this.blinkUntil;
    const peekP = Math.max(0, Math.min(1, peekAmount));

    // Draw whale tail behind body sprite & keyboard so its root emerges naturally from her waist
    // and NEVER floats on top of the keyboard or detaches when shifting left for mouseMode (Fixes #11).
    // Fade and hide smoothly while peeking from the screen edge so only her whale-hooded head shows.
    if (this.variant !== 'twinkle' && peekP <= 0.35) {
      const tailRoot = g.spritePointToWorld(0.56, 0.785);
      const tipX = tailRoot.x + this.tail.relX;
      const tipY = tailRoot.y + this.tail.relY;
      ctx.save();
      if (peekP > 0.05) {
        ctx.globalAlpha *= Math.max(0, 1 - (peekP - 0.05) / 0.30);
      }
      this.drawWhaleTail(
        ctx,
        tailRoot.x,
        tailRoot.y,
        tipX,
        tipY,
        this.tail.phase,
        this.tail.activeWag,
        layout.logicalW,
        'back',
      );
      ctx.restore();
    }

    const em = this.variant === 'twinkle' ? layout.emotion : undefined;
    let exprKey: 'idle' | 'blink' | 'shy' | 'happy' = 'idle';
    if (layout.privacyMode) exprKey = 'blink';
    else if (em && (em.dizzyAmount > 0.08 || em.boopAmount > 0.08 || em.crossAmount > 0.08 || em.scruffAmount > 0.12)) {
      exprKey = 'idle';
    } else if (em && (em.sleepAmount > 0.45 || em.yawnAmount > 0.25)) {
      exprKey = 'blink';
    } else if (em && (em.chinAmount > 0.25 || em.kneadAmount > 0.25 || em.groomAmount > 0.25)) {
      exprKey = 'shy';
    } else if (em && (em.idleShowAmount ?? 0) > 0.35 && em.idleShowKind && em.idleShowKind !== 'none') {
      const p = em.idleShowPhase ?? 0;
      if (em.idleShowKind === 'trumpet') {
        exprKey = Math.sin(p * 2.4) > -0.15 ? 'shy' : 'idle';
      } else if (em.idleShowKind === 'starhold') {
        exprKey = Math.sin(p * 2.1 - 0.5) > 0.25 ? 'happy' : 'shy';
      } else if (em.idleShowKind === 'tea') {
        const sipWave = Math.max(0, Math.sin(p * 1.25 - 0.65));
        exprKey = sipWave > 0.35 ? 'shy' : isBlinking ? 'blink' : 'idle';
      } else if (em.idleShowKind === 'knit') {
        exprKey = isBlinking ? 'blink' : Math.sin(p * 0.9) > 0.72 ? 'shy' : 'idle';
      } else {
        exprKey = isBlinking ? 'blink' : 'idle';
      }
    } else if (isHappy || this.moodTier === 2 || (em && (em.treatBlissAmt > 0.35 || em.stretchAmount > 0.35))) {
      exprKey = 'happy';
    } else if (this.moodTier === 1) {
      exprKey = 'shy';
    } else if (isBlinking && !(em && em.curiousAmount > 0.2)) {
      exprKey = 'blink';
    }

    const sprites = this.ensureSprites();
    const img = sprites[exprKey] || sprites.idle;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.save();
      if (peekP < 0.05) {
        ctx.beginPath();
        ctx.rect(0, 0, layout.logicalW, layout.kbCenterY - layout.kbHeight * 0.36);
        ctx.clip();
      }
      ctx.translate(g.charCenterX, g.pivotY);
      ctx.rotate(this.bodyTilt);
      const stretchS = em ? em.stretchAmount : 0;
      const bounceS = em ? Math.max(-0.08, Math.min(0.08, em.bodyBounce * 0.04)) : 0;
      const sx = 1 + this.bodyBob * 0.022 + bounceS - stretchS * 0.045;
      const sy = 1 - this.bodyBob * 0.018 - bounceS + stretchS * 0.075;
      ctx.scale(sx, sy);
      ctx.drawImage(img, -g.drawW * 0.5, -g.drawH + g.pivotOff, g.drawW, g.drawH);

      // Live2D eye gaze toward mouse/keyboard when eyes are open
      if (exprKey === 'idle') {
        ctx.save();
        ctx.translate(-g.drawW * 0.5, -g.drawH + g.pivotOff);
        ctx.scale(g.drawW / 224, g.drawH / 278);
        if (this.variant === 'twinkle') {
          const skipLiveEyes = Boolean(em && (em.dizzyAmount > 0.06 || em.boopAmount > 0.05));
          if (!skipLiveEyes) {
            this.renderTwinkleLiveEyes(ctx, this.eyeGazeX, this.eyeGazeY, em ? em.curiousAmount : 0);
          }
        } else {
          this.renderLiveEyes(ctx, this.eyeGazeX, this.eyeGazeY, sprites.idle);
        }
        ctx.restore();
      }

      // Twinkle Twinkle native vector emotion face overlays (angry, boop, dizzy, yawn, sleepy lids, curious, munch)
      if (this.variant === 'twinkle' && em && !layout.privacyMode) {
        ctx.save();
        ctx.translate(-g.drawW * 0.5, -g.drawH + g.pivotOff);
        ctx.scale(g.drawW / 224, g.drawH / 278);
        this.renderTwinkleEmotionFace(ctx, now, em);
        ctx.restore();
      }

      // Soft natural watercolor cheek blush strictly BELOW her eyes
      if (this.blushLevel > 0.08) {
        const cheeks =
          this.variant === 'twinkle'
            ? [
                { x: (0.455 - 0.5) * g.drawW, y: 0.555 * g.drawH - g.drawH + g.pivotOff },
                { x: (0.695 - 0.5) * g.drawW, y: 0.545 * g.drawH - g.drawH + g.pivotOff },
              ]
            : [
                { x: (0.372 - 0.5) * g.drawW, y: 0.562 * g.drawH - g.drawH + g.pivotOff },
                { x: (0.616 - 0.5) * g.drawW, y: 0.562 * g.drawH - g.drawH + g.pivotOff },
              ];
        for (const ch of cheeks) {
          const rX = 11.5 + this.blushLevel * 4.5;
          const rY = 6.2 + this.blushLevel * 2.2;
          const grad = ctx.createRadialGradient(ch.x, ch.y, 1, ch.x, ch.y, rX);
          grad.addColorStop(0, `rgba(255, 110, 148, ${(this.blushLevel * 0.46).toFixed(3)})`);
          grad.addColorStop(0.55, `rgba(255, 138, 170, ${(this.blushLevel * 0.22).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255, 140, 170, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(ch.x, ch.y, rX, rY, 0, 0, Math.PI * 2);
          ctx.fill();

          if (this.blushLevel > 0.52) {
            const lineA = Math.min(1, (this.blushLevel - 0.52) / 0.40) * 0.36;
            ctx.strokeStyle = `rgba(235, 88, 132, ${lineA.toFixed(3)})`;
            ctx.lineWidth = 1.05;
            ctx.lineCap = 'round';
            ctx.beginPath();
            for (const ox of [-3.4, 0, 3.4]) {
              ctx.moveTo(ch.x + ox - 0.9, ch.y + 1.8);
              ctx.lineTo(ch.x + ox + 1.0, ch.y - 1.5);
            }
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
  }

  /** Layer 2 (drawn AFTER keyboard & mouse): water ripples, animated whale tail, plump round hands, particles. */
  public renderForeground(
    ctx: CanvasRenderingContext2D,
    _dt: number,
    now: number,
    layout: DaFeiYuLayout,
  ): void {
    const g = this.computeGeom(now, layout);
    const { shL, shR } = this.getShoulderAnchors(g);
    const tailRoot = g.spritePointToWorld(0.56, 0.785);

    const isHappy = !layout.privacyMode && layout.petEnergy > 0.25;
    const mouseMode =
      !layout.privacyMode &&
      !isHappy &&
      (layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900);

    // 1) Water slap ripples on keyboard
    for (const rp of this.ripples) {
      ctx.save();
      ctx.globalAlpha = rp.life * 0.82;
      ctx.strokeStyle = '#67d8ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2) Only draw the arching front half & fluke of the whale tail in foreground while slapping a key,
    // keeping the waist root strictly behind her body & keyboard bezel!
    if (this.variant !== 'twinkle' && this.tail.phase > 0.12) {
      const tipX = tailRoot.x + this.tail.relX;
      const tipY = tailRoot.y + this.tail.relY;
      this.drawWhaleTail(
        ctx,
        tailRoot.x,
        tailRoot.y,
        tipX,
        tipY,
        this.tail.phase,
        this.tail.activeWag,
        layout.logicalW,
        'front',
      );
    }

    // 3) Pure round chibi hands (positions updated in update(); guard first frame / layout switch before update)
    const layoutKey = layout.keyboardLayout ?? (layout.is108 ? '108' : '65');
    if (!this.handsInitialized || this.lastLayoutKey !== layoutKey) {
      const { lTargetX, lTargetY, rTargetX, rTargetY } = this.computeHandTargets(
        now,
        layout,
        g,
        shL,
        shR,
        isHappy,
        mouseMode,
      );
      this.handsInitialized = true;
      this.lastLayoutKey = layoutKey;
      this.leftHand.x = lTargetX;
      this.leftHand.y = lTargetY;
      this.rightHand.x = rTargetX;
      this.rightHand.y = rTargetY;
      this.leftHandTargetX = lTargetX;
      this.leftHandTargetY = lTargetY;
      this.rightHandTargetX = rTargetX;
      this.rightHandTargetY = rTargetY;
    }

    const maxMouseReach = resolveBigFishLayoutMetrics(layout).maxMouseReach;
    const emShow = this.variant === 'twinkle' && !layout.privacyMode ? layout.emotion : undefined;
    const idleShowAmt = emShow ? Math.max(0, Math.min(1, emShow.idleShowAmount ?? 0)) : 0;
    const idleShowKind = emShow?.idleShowKind ?? 'none';

    if (idleShowAmt > 0.02 && idleShowKind !== 'none') {
      this.renderTwinkleIdleShowLayer(ctx, now, g, layout, shL, shR, emShow!, 'back');
    }

    this.drawChubbyArm(
      ctx,
      shL.x,
      shL.y,
      this.leftHand.x,
      this.leftHand.y,
      'left',
      this.leftHand.squash,
      mouseMode ? maxMouseReach : 76,
    );
    if (idleShowAmt > 0.02 && idleShowKind === 'trumpet') {
      // Trumpet sits cleanly between left supporting hand and right valve hand!
      this.renderTwinkleIdleShowLayer(ctx, now, g, layout, shL, shR, emShow!, 'mid');
    }
    this.drawChubbyArm(
      ctx,
      shR.x,
      shR.y,
      this.rightHand.x,
      this.rightHand.y,
      'right',
      this.rightHand.squash,
      mouseMode ? 86 : 78,
    );

    if (idleShowAmt > 0.02 && idleShowKind !== 'none') {
      this.renderTwinkleIdleShowLayer(ctx, now, g, layout, shL, shR, emShow!, 'front');
    }

    // 4) Particles (stars, sparkles, hearts, sleepy Zzz, sneeze puffs, notes, bubbles) + Twinkle emotion foreground FX
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      if (p.kind === 'zzz') {
        const sz = p.size ?? 14;
        ctx.font = `bold ${sz.toFixed(0)}px "Segoe UI", sans-serif`;
        ctx.strokeStyle = 'rgba(90, 50, 18, 0.72)';
        ctx.lineWidth = 2.8;
        ctx.strokeText('Z', p.x, p.y);
        ctx.fillStyle = '#fff4c2';
        ctx.fillText('Z', p.x, p.y);
      } else if (p.kind === 'puff') {
        const r = Math.max(2, (p.size ?? 7) * (1.25 - p.life * 0.35));
        ctx.fillStyle = 'rgba(255, 253, 246, 0.90)';
        ctx.strokeStyle = 'rgba(180, 155, 130, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'note') {
        const sz = p.size ?? 16;
        const hue = p.hue ?? 42;
        ctx.font = `bold ${sz.toFixed(0)}px "Segoe UI", sans-serif`;
        ctx.strokeStyle = 'rgba(110, 56, 18, 0.85)';
        ctx.lineWidth = 3.0;
        ctx.lineJoin = 'round';
        ctx.strokeText(p.glyph ?? '♪', p.x, p.y);
        ctx.fillStyle = `hsl(${hue}, 92%, 68%)`;
        ctx.fillText(p.glyph ?? '♪', p.x, p.y);
      } else if (p.kind === 'bubble') {
        const r = (p.size ?? 9) * (p.life < 0.14 ? 1.28 : 1);
        const hue = p.hue ?? 200;
        if (p.life < 0.14) {
          // Delicate pop starburst lines right before vanishing
          ctx.strokeStyle = `hsla(${hue}, 85%, 78%, ${(p.life / 0.14).toFixed(3)})`;
          ctx.lineWidth = 1.5;
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(p.x + Math.cos(a) * (r * 0.65), p.y + Math.sin(a) * (r * 0.65));
            ctx.lineTo(p.x + Math.cos(a) * (r * 1.15), p.y + Math.sin(a) * (r * 1.15));
            ctx.stroke();
          }
        } else {
          const bg = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.1, p.x, p.y, r);
          bg.addColorStop(0, 'rgba(255, 255, 255, 0.80)');
          bg.addColorStop(0.45, `hsla(${hue}, 95%, 82%, 0.38)`);
          bg.addColorStop(0.78, `hsla(${(hue + 95) % 360}, 95%, 76%, 0.64)`);
          bg.addColorStop(1, `hsla(${(hue + 190) % 360}, 95%, 74%, 0.88)`);
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `hsla(${(hue + 40) % 360}, 92%, 88%, 0.90)`;
          ctx.lineWidth = 1.45;
          ctx.stroke();
          // Glossy crescent highlight + secondary shimmer dot
          ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
          ctx.beginPath();
          ctx.ellipse(p.x - r * 0.34, p.y - r * 0.34, r * 0.30, r * 0.15, -0.65, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `hsla(${(hue + 140) % 360}, 100%, 88%, 0.78)`;
          ctx.beginPath();
          ctx.arc(p.x + r * 0.32, p.y + r * 0.32, Math.max(1.2, r * 0.13), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (p.kind === 'sparkle') {
        const s = (p.size ?? 6) * (0.7 + 0.35 * Math.sin(now * 0.012 + (p.phase ?? 0)));
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#fff5b8';
        ctx.strokeStyle = 'rgba(145, 84, 33, 0.55)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const rad = k % 2 === 0 ? s : s * 0.32;
          const sx = Math.cos(a) * rad;
          const sy = Math.sin(a) * rad;
          if (k === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.font = '14px sans-serif';
        const glyph =
          p.kind === 'love'
            ? '💗'
            : this.variant === 'twinkle'
              ? p.kind === 'heart'
                ? '⭐'
                : '✨'
              : p.kind === 'heart'
                ? '💙'
                : '💧';
        ctx.fillText(glyph, p.x, p.y);
      }
      ctx.restore();
    }

    if (this.variant === 'twinkle' && layout.emotion && !layout.privacyMode) {
      this.renderTwinkleEmotionFx(ctx, now, g, layout.emotion);
    }
  }

  private renderTwinkleEmotionFx(
    ctx: CanvasRenderingContext2D,
    now: number,
    g: ReturnType<DaFeiYuRenderer['computeGeom']>,
    em: SpritePetEmotionState,
  ): void {
    // 1) Pulsing comic anger vein (💢) beside upper hood when grumpy/cross
    if (em.crossAmount > 0.12) {
      const pt = g.spritePointToWorld(0.76, 0.30);
      const pulse = 1 + Math.sin(now * 0.018) * 0.12;
      const sc = Math.min(1, em.crossAmount) * pulse;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(0.14);
      ctx.scale(sc, sc);
      ctx.globalAlpha = Math.min(1, em.crossAmount * 1.15);
      ctx.lineCap = 'round';
      const drawVein = (color: string, width: number) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        const r = 5.2;
        const off = 6.0;
        ctx.beginPath();
        ctx.arc(-off, -off, r, 0.05 * Math.PI, 0.45 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(off, -off, r, 0.55 * Math.PI, 0.95 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(off, off, r, 1.05 * Math.PI, 1.45 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-off, off, r, 1.55 * Math.PI, 1.95 * Math.PI);
        ctx.stroke();
      };
      drawVein('#fffaf0', 5.2);
      drawVein('#e2483d', 2.6);
      ctx.restore();
    }

    // 2) Orbiting 3 golden 5-pointed dizzy stars halo around the pointed hood
    if (em.dizzyAmount > 0.08) {
      const pt = g.spritePointToWorld(0.50, 0.22);
      const fade = Math.min(1, em.dizzyAmount * 1.15);
      ctx.save();
      ctx.globalAlpha = fade * 0.45;
      ctx.strokeStyle = '#ffe566';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, 44, 12, this.bodyTilt * 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 0; i < 3; i++) {
        const ang = em.dizzyStarPhase + (i * Math.PI * 2) / 3;
        const depth = 0.5 + 0.5 * Math.sin(ang);
        const sx = pt.x + Math.cos(ang) * 44;
        const sy = pt.y + Math.sin(ang) * 12;
        const rOuter = (6.6 + depth * 2.6) * (0.65 + 0.35 * fade);
        const rInner = rOuter * 0.45;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(em.dizzyStarPhase * 1.3 + i);
        ctx.globalAlpha = fade * (0.62 + 0.38 * depth);
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
          const rad = k % 2 === 0 ? rOuter : rInner;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = '#ffe252';
        ctx.strokeStyle = '#7a4418';
        ctx.lineWidth = 1.5;
        ctx.lineJoin = 'round';
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 3) Floating golden "?" curiosity bubble beside the hood
    if (em.curiousAmount > 0.22 && em.crossAmount < 0.1 && em.dizzyAmount < 0.1 && !em.treatActive) {
      const a = Math.min(1, (em.curiousAmount - 0.22) / 0.35);
      const pt = g.spritePointToWorld(0.79, 0.31);
      const bob = Math.sin(now * 0.008) * 3.2;
      ctx.save();
      ctx.translate(pt.x, pt.y + bob);
      ctx.rotate(0.15 + Math.sin(now * 0.006) * 0.08);
      ctx.globalAlpha = a;
      ctx.font = 'bold 22px "Segoe UI", sans-serif';
      ctx.strokeStyle = '#6b3b14';
      ctx.lineWidth = 4.2;
      ctx.lineJoin = 'round';
      ctx.strokeText('?', 0, 0);
      ctx.fillStyle = '#ffe46b';
      ctx.fillText('?', 0, 0);
      ctx.restore();
    }

    // 4) Hat-tip star golden glow + radiant starburst rays when tapped!
    if (em.starTapFlash > 0.04) {
      const st = g.spritePointToWorld(0.298, 0.095);
      const f = Math.min(1, em.starTapFlash);
      const radius = 32 + (1 - f) * 24;
      ctx.save();
      const rg = ctx.createRadialGradient(st.x, st.y, 1, st.x, st.y, radius);
      rg.addColorStop(0, `rgba(255, 254, 232, ${(f * 0.98).toFixed(3)})`);
      rg.addColorStop(0.38, `rgba(255, 224, 96, ${(f * 0.75).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(255, 200, 60, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(st.x, st.y, radius, 0, Math.PI * 2);
      ctx.fill();

      // Sparkling rotating 4-point starburst gleam right on the star tip
      ctx.translate(st.x, st.y);
      ctx.rotate((1 - f) * 0.9);
      ctx.globalAlpha = f * 0.95;
      ctx.fillStyle = '#fffbe0';
      const rayOuter = 20 + (1 - f) * 14;
      const rayInner = 4.5;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const rad = k % 2 === 0 ? rayOuter : rayInner;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  /**
   * Renders Twinkle Twinkle's 5 bespoke storybook 2D idle mini-shows with proper arm depth layering:
   * - knit: crimson yarn ball + yarn thread + bamboo knitting needles + growing red-and-white Santa hat
   * - trumpet: gleaming golden brass mini-trumpet with moving valves & musical notes
   * - starhold: luminous plump golden 5-pointed star cradled warmly in both hands
   * - tea: cozy steaming cream-and-terracotta star mug lifted for gentle sips
   * - bubbles: pastel sky & gold star-ring bubble wand blowing iridescent bubbles
   */
  private renderTwinkleIdleShowLayer(
    ctx: CanvasRenderingContext2D,
    now: number,
    g: ReturnType<DaFeiYuRenderer['computeGeom']>,
    layout: DaFeiYuLayout,
    shL: { x: number; y: number },
    shR: { x: number; y: number },
    em: SpritePetEmotionState,
    layer: 'back' | 'mid' | 'front',
  ): void {
    const a = Math.max(0, Math.min(1, em.idleShowAmount ?? 0));
    const kind = em.idleShowKind ?? 'none';
    const p = em.idleShowPhase ?? 0;
    if (a <= 0.01 || kind === 'none') return;

    const midX = (shL.x + shR.x) * 0.5;
    const midY = (shL.y + shR.y) * 0.5;
    const popScale = 0.72 + 0.28 * a;

    ctx.save();
    ctx.globalAlpha *= a;

    if (kind === 'knit') {
      const yarnX = Math.max(54, g.charCenterX - 76);
      const yarnY = Math.min(layout.kbCenterY - 2, shL.y + 34);
      const workX = midX + 2;
      const workY = midY + 12;
      const cyc = p * 4.4;
      const tug = Math.sin(cyc) * 2.8;
      const stage = em.knitStage ?? 0;
      const prog = Math.max(0, Math.min(1, em.knitProgress ?? 0));

      if (layer === 'back') {
        // 1) Cozy red wool yarn ball resting cleanly beside Twinkle (faithful to 3D knitting cat!)
        ctx.save();
        ctx.translate(yarnX, yarnY);
        ctx.scale(popScale, popScale);
        // Contact shadow
        ctx.fillStyle = 'rgba(42, 16, 20, 0.24)';
        ctx.beginPath();
        ctx.ellipse(0, 14.5, 19.5, 6.2, 0, 0, Math.PI * 2);
        ctx.fill();

        const ballR = 17.5;
        ctx.rotate(Math.sin(p * 1.45) * 0.22);
        const yg = ctx.createRadialGradient(-5, -6, 2, 0, 0, ballR);
        yg.addColorStop(0, '#f44a5c');
        yg.addColorStop(0.55, '#cb1e35');
        yg.addColorStop(1, '#780c1c');
        ctx.fillStyle = yg;
        ctx.strokeStyle = '#5c0a16';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, ballR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Criss-crossing wool yarn texture arcs inside clipped ball
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, ballR - 1, 0, Math.PI * 2);
        ctx.clip();
        ctx.lineCap = 'round';
        for (const [rot, col, lw] of [
          [-0.45, 'rgba(255, 178, 188, 0.42)', 1.9],
          [0.52, 'rgba(105, 10, 24, 0.42)', 2.1],
          [1.25, 'rgba(255, 195, 202, 0.34)', 1.6],
        ] as const) {
          ctx.save();
          ctx.rotate(rot);
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          for (const dy of [-9, -3.5, 2, 7.5]) {
            ctx.beginPath();
            ctx.moveTo(-ballR - 2, dy);
            ctx.quadraticCurveTo(0, dy + 4.5, ballR + 2, dy - 1);
            ctx.stroke();
          }
          ctx.restore();
        }
        ctx.restore();
        ctx.restore();

        // 2) Trailing red yarn strand curving naturally from yarn ball up to the knit hat
        ctx.save();
        ctx.strokeStyle = '#c81c33';
        ctx.lineWidth = 2.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(yarnX + 14 * popScale, yarnY + 3 * popScale);
        ctx.quadraticCurveTo(
          (yarnX + workX) * 0.5 - 4,
          yarnY + 12 + tug * 0.7,
          workX - 15,
          workY + 5,
        );
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 170, 182, 0.45)';
        ctx.lineWidth = 1.0;
        ctx.stroke();
        ctx.restore();
      } else if (layer === 'front') {
        // 3) Crisp honey-bamboo knitting needles criss-crossing visibly through Twinkle's hands & knit hat!
        const drawNeedle = (side: -1 | 1) => {
          const swing = side < 0 ? Math.sin(cyc) * 0.09 : -Math.cos(cyc) * 0.09;
          ctx.save();
          ctx.translate(workX, workY + 1);
          ctx.rotate((side < 0 ? -0.52 : 0.52) + swing);
          ctx.scale(popScale, popScale);
          const xOuter = side * 44;
          const xTip = -side * 34;
          ctx.strokeStyle = '#7a471b';
          ctx.lineWidth = 5.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(xOuter, 0);
          ctx.lineTo(xTip, 0);
          ctx.stroke();
          ctx.strokeStyle = '#f0cc8e';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(xOuter, 0);
          ctx.lineTo(xTip, 0);
          ctx.stroke();
          // Cute crimson wooden stopper bead on outer upper end of each needle
          ctx.fillStyle = '#e53348';
          ctx.strokeStyle = '#68101c';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(xOuter, 0, 4.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(255, 224, 228, 0.65)';
          ctx.beginPath();
          ctx.arc(xOuter - 1.2, -1.2, 1.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        };
        drawNeedle(-1);
        drawNeedle(1);

        // 4) Growing red-and-white plush knitted Santa hat held right over the needle junction!
        const visualGrow = Math.max(0.32, Math.min(1, 0.32 + prog * 0.68 + stage * 0.14));
        const knitBob = Math.sin(cyc) * 1.6;
        ctx.save();
        ctx.translate(workX, workY + 5 + knitBob);
        ctx.scale(popScale, popScale);

        // Velvet crimson knit body growing smoothly with cumulative progress
        const bodyH = 12 + visualGrow * 16;
        const bodyGrad = ctx.createLinearGradient(-16, -bodyH, 18, 6);
        bodyGrad.addColorStop(0, '#f03e52');
        bodyGrad.addColorStop(0.55, '#cf1e34');
        bodyGrad.addColorStop(1, '#841022');
        ctx.fillStyle = bodyGrad;
        ctx.strokeStyle = '#5c0a16';
        ctx.lineWidth = 1.9;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-17, 1);
        ctx.bezierCurveTo(-15, -bodyH * 0.72, -3, -bodyH * 1.05, 8, -bodyH * 0.88);
        if (visualGrow > 0.62) {
          // Cute drooping Santa cone tail
          ctx.bezierCurveTo(18, -bodyH * 0.72, 23, -bodyH * 0.32, 24, -bodyH * 0.14);
          ctx.bezierCurveTo(18, -bodyH * 0.25, 16, -bodyH * 0.35, 11, -bodyH * 0.28);
          ctx.lineTo(17, 1);
        } else {
          ctx.bezierCurveTo(14, -bodyH * 0.65, 16, -bodyH * 0.28, 17, 1);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Cozy knit V-stitch horizontal ribbing lines
        ctx.strokeStyle = 'rgba(255, 195, 202, 0.36)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-11, -4);
        ctx.quadraticCurveTo(0, -6.5, 11, -4);
        if (bodyH > 18) {
          ctx.moveTo(-8, -11);
          ctx.quadraticCurveTo(1, -13.5, 9, -10.5);
        }
        ctx.stroke();

        // Fluffy white pom-pom once hat approaches completion (stage >= 2)
        if (visualGrow > 0.74) {
          ctx.fillStyle = '#fffdf8';
          ctx.strokeStyle = '#8b7f8c';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(25, -bodyH * 0.10, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Pillowy cream-white ribbed cuff at the bottom of the knit work
        const cuffG = ctx.createLinearGradient(0, -4, 0, 9);
        cuffG.addColorStop(0, '#fffdf9');
        cuffG.addColorStop(0.65, '#f1ebe4');
        cuffG.addColorStop(1, '#cfc5ce');
        ctx.fillStyle = cuffG;
        ctx.strokeStyle = '#8b7f8c';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.roundRect(-19, -2.5, 38, 10.5, 5.2);
        ctx.fill();
        ctx.stroke();

        // Tiny rib stitch notches on cuff
        ctx.strokeStyle = 'rgba(139, 127, 140, 0.42)';
        ctx.lineWidth = 1.1;
        for (const rx of [-11, -4, 3, 10]) {
          ctx.beginPath();
          ctx.moveTo(rx, -1);
          ctx.lineTo(rx, 6.2);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else if (kind === 'trumpet' && layer === 'mid') {
      // Classic POP MART Twinkle Twinkle golden brass mini-trumpet!
      const mouthPt = g.spritePointToWorld(0.587, 0.577);
      const sway = Math.sin(p * 3.6) * 0.08;
      const blowPulse = 1 + Math.max(0, Math.sin(p * 4.8)) * 0.045;
      ctx.save();
      ctx.translate(mouthPt.x + 2, mouthPt.y + 1);
      ctx.rotate(-0.22 + sway);
      ctx.scale(popScale * blowPulse, popScale);

      const brassGrad = ctx.createLinearGradient(0, -14, 0, 14);
      brassGrad.addColorStop(0, '#fff2a6');
      brassGrad.addColorStop(0.38, '#f6c23e');
      brassGrad.addColorStop(0.78, '#d98a1c');
      brassGrad.addColorStop(1, '#9e560d');

      // Lower loop tube under valves
      ctx.strokeStyle = '#7a4414';
      ctx.lineWidth = 5.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.roundRect(14, 2, 24, 9.5, 4.5);
      ctx.stroke();
      ctx.strokeStyle = '#ebb031';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Main trumpet body & gracefully flared bell
      ctx.fillStyle = brassGrad;
      ctx.strokeStyle = '#7a4414';
      ctx.lineWidth = 2.0;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -2.8);
      ctx.lineTo(36, -3.5);
      ctx.quadraticCurveTo(47, -4.5, 55, -14.5);
      ctx.lineTo(58, -14.5);
      ctx.quadraticCurveTo(60, 0, 58, 14.5);
      ctx.lineTo(55, 14.5);
      ctx.quadraticCurveTo(47, 4.5, 36, 3.5);
      ctx.lineTo(0, 2.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Mouthpiece cup
      ctx.fillStyle = '#ffe588';
      ctx.beginPath();
      ctx.roundRect(-2, -4.2, 5.5, 8.4, 2.2);
      ctx.fill();
      ctx.stroke();

      // Warm shaded bell interior ellipse
      ctx.fillStyle = '#994c10';
      ctx.strokeStyle = '#6b370d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(57.2, 0, 3.4, 13.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 3 tiny golden valves popping rhythmically as Twinkle plays!
      for (let vi = 0; vi < 3; vi++) {
        const vx = 20 + vi * 5.8;
        const press = Math.max(0, Math.sin(p * 10 + vi * 2.1)) * 2.4;
        ctx.fillStyle = '#f8cb4b';
        ctx.strokeStyle = '#7a4414';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(vx - 1.8, -10.5 + press, 3.6, 8.2 - press, 1.4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff6c7';
        ctx.beginPath();
        ctx.arc(vx, -10.8 + press, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Gleaming top highlight along brass bell
      ctx.strokeStyle = 'rgba(255, 253, 232, 0.85)';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(8, -1.6);
      ctx.lineTo(35, -2.0);
      ctx.quadraticCurveTo(46, -3.5, 52.5, -10.5);
      ctx.stroke();
      ctx.restore();
    } else if (kind === 'starhold') {
      const bob = Math.sin(p * 2.8) * 3.5;
      const toss = Math.max(0, Math.sin(p * 2.1 - 0.5)) * 10.5;
      const sx = midX + 2;
      const sy = midY + 10 + bob - toss;
      const pulse = 1 + Math.sin(p * 4.2) * 0.06;

      if (layer === 'back') {
        // Soft warm golden radiance behind hands & star
        const auraR = 46 * pulse * popScale;
        const aura = ctx.createRadialGradient(sx, sy, 4, sx, sy, auraR);
        aura.addColorStop(0, 'rgba(255, 244, 168, 0.72)');
        aura.addColorStop(0.5, 'rgba(255, 215, 86, 0.32)');
        aura.addColorStop(1, 'rgba(255, 200, 60, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(sx, sy, auraR, 0, Math.PI * 2);
        ctx.fill();
      } else if (layer === 'front') {
        // Plump storybook glowing 5-pointed mini star nestled in Twinkle's hands!
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(Math.sin(p * 2.4) * 0.14);
        ctx.scale(popScale * pulse, popScale * pulse);

        const starG = ctx.createRadialGradient(-4, -5, 2, 0, 0, 23);
        starG.addColorStop(0, '#fffce0');
        starG.addColorStop(0.45, '#ffe066');
        starG.addColorStop(0.85, '#f2ad2e');
        starG.addColorStop(1, '#d9881d');

        const outerR = 20.5;
        const innerR = 11.4;
        ctx.fillStyle = starG;
        ctx.strokeStyle = '#915421';
        ctx.lineWidth = 2.1;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
          const r = i % 2 === 0 ? outerR : innerR;
          const px = Math.cos(ang) * r;
          const py = Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Warm glossy inner highlight dot
        ctx.fillStyle = 'rgba(255, 255, 245, 0.82)';
        ctx.beginPath();
        ctx.ellipse(-4.5, -5.8, 4.2, 2.4, -0.5, 0, Math.PI * 2);
        ctx.fill();

        // Tiny dreamy blush cheeks on the mini star
        ctx.fillStyle = 'rgba(255, 130, 118, 0.45)';
        ctx.beginPath();
        ctx.arc(-5.6, 2.4, 2.2, 0, Math.PI * 2);
        ctx.arc(5.6, 2.4, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (kind === 'tea') {
      const sipWave = Math.max(0, Math.sin(p * 1.25 - 0.65));
      const sipSmooth = sipWave * sipWave * (3 - 2 * sipWave);
      const mouthPt = g.spritePointToWorld(0.587, 0.577);
      const restX = midX + 2;
      const restY = midY + 15;
      const mugX = restX + (mouthPt.x - restX) * sipSmooth * 0.72;
      const mugY = restY + (mouthPt.y + 12 - restY) * sipSmooth;
      const mugTilt = -0.22 * sipSmooth + Math.sin(p * 1.8) * 0.03;

      if (layer === 'front') {
        ctx.save();
        ctx.translate(mugX, mugY);
        ctx.rotate(mugTilt);
        ctx.scale(popScale, popScale);

        // Right-side ceramic handle
        ctx.strokeStyle = '#8a4f24';
        ctx.lineWidth = 6.2;
        ctx.beginPath();
        ctx.arc(16, 1, 7.5, -Math.PI * 0.48, Math.PI * 0.48);
        ctx.stroke();
        ctx.strokeStyle = '#fff5e4';
        ctx.lineWidth = 3.0;
        ctx.stroke();

        // Warm cream ceramic mug body
        const mugG = ctx.createLinearGradient(-16, -14, 16, 16);
        mugG.addColorStop(0, '#fffbf2');
        mugG.addColorStop(0.6, '#f6e8d4');
        mugG.addColorStop(1, '#dfc8ad');
        ctx.fillStyle = mugG;
        ctx.strokeStyle = '#8a4f24';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.roundRect(-16, -13, 32, 28, [4, 4, 11, 11]);
        ctx.fill();
        ctx.stroke();

        // Cozy terracotta-caramel belly band + cute tiny star print
        ctx.fillStyle = '#e58e58';
        ctx.fillRect(-15, -3.5, 30, 10.5);
        ctx.fillStyle = '#ffe57a';
        ctx.strokeStyle = '#915421';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * Math.PI * 2 - Math.PI / 2;
          const r = k % 2 === 0 ? 4.8 : 2.3;
          const sx = Math.cos(ang) * r;
          const sy = 1.8 + Math.sin(ang) * r;
          if (k === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Hot milk-tea / cocoa surface inside cup rim
        ctx.fillStyle = '#a85f34';
        ctx.strokeStyle = '#8a4f24';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.ellipse(0, -12.2, 15.2, 4.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 236, 212, 0.55)';
        ctx.beginPath();
        ctx.ellipse(-4, -12.6, 5.2, 1.4, 0, 0, Math.PI * 2);
        ctx.fill();

        // 3 gentle curling white steam wisps drifting upward
        ctx.lineCap = 'round';
        for (let si = 0; si < 3; si++) {
          const phase = (p * 1.35 + si * 0.34) % 1;
          const steamAlpha = Math.sin(phase * Math.PI) * 0.72;
          const sx0 = (si - 1) * 7.5;
          const sy0 = -17 - phase * 18;
          const swayS = Math.sin(p * 3.8 + si * 2.1) * 3.5;
          ctx.strokeStyle = `rgba(255, 252, 246, ${steamAlpha.toFixed(3)})`;
          ctx.lineWidth = 2.0 - phase * 0.6;
          ctx.beginPath();
          ctx.moveTo(sx0, sy0 + 8);
          ctx.quadraticCurveTo(sx0 + swayS, sy0 + 2, sx0 - swayS * 0.6, sy0 - 5);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else if (kind === 'bubbles' && layer === 'front') {
      // Cute pastel-sky & golden star-ring bubble wand held cleanly in right hand!
      const hx = this.rightHand.x;
      const hy = this.rightHand.y;
      const tilt = -0.34 + Math.sin(p * 2.5) * 0.09;
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(tilt);
      ctx.scale(popScale, popScale);

      // Pastel sky wand handle sticking out above right paw
      ctx.strokeStyle = '#3b6d94';
      ctx.lineWidth = 5.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(0, -18);
      ctx.stroke();
      ctx.strokeStyle = '#7ec8f4';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Golden star-shaped bubble hoop with shimmering iridescent soap film
      ctx.translate(0, -27);
      const filmG = ctx.createRadialGradient(-2, -2, 1, 0, 0, 10);
      filmG.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      filmG.addColorStop(0.55, 'rgba(182, 232, 255, 0.42)');
      filmG.addColorStop(1, 'rgba(255, 192, 234, 0.56)');
      ctx.fillStyle = filmG;
      ctx.strokeStyle = '#915421';
      ctx.lineWidth = 4.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const ang = (k / 10) * Math.PI * 2 - Math.PI / 2;
        const r = k % 2 === 0 ? 11.2 : 6.2;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffd95e';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawWhaleTail(
    ctx: CanvasRenderingContext2D,
    rootX: number,
    rootY: number,
    tipX: number,
    tipY: number,
    slapPhase: number,
    wagAngle: number,
    logicalW: number,
    layer: 'back' | 'front',
  ): void {
    const idleCtrlX = rootX + 52;
    const idleCtrlY = rootY - 6;
    // Smoothly wrap around the right hip and sweep over the keyboard deck when slapping far-left keys
    // so the whale tail never cuts across her torso or face!
    const crossLeft = Math.max(0, Math.min(1, (rootX + 24 - tipX) / 145));
    const nearSlapCtrlX = Math.min(logicalW - 18, Math.max(rootX + 94, tipX + 42));
    const nearSlapCtrlY = Math.min(rootY - 42, (rootY + tipY) * 0.5 - 64);
    const farSlapCtrlX = Math.min(logicalW - 16, rootX + 104);
    const farSlapCtrlY = Math.max(rootY + 28, tipY - 14);
    const slapCtrlX = nearSlapCtrlX + (farSlapCtrlX - nearSlapCtrlX) * crossLeft;
    const slapCtrlY = nearSlapCtrlY + (farSlapCtrlY - nearSlapCtrlY) * crossLeft;

    const ctrlX = idleCtrlX + (slapCtrlX - idleCtrlX) * slapPhase;
    const ctrlY = idleCtrlY + (slapCtrlY - idleCtrlY) * slapPhase;

    const steps = 14;
    const pts: Array<{ x: number; y: number; nx: number; ny: number; r: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * 0.90;
      const omt = 1 - t;
      const x = omt * omt * rootX + 2 * omt * t * ctrlX + t * t * tipX;
      const y = omt * omt * rootY + 2 * omt * t * ctrlY + t * t * tipY;
      const tx = 2 * omt * (ctrlX - rootX) + 2 * t * (tipX - ctrlX);
      const ty = 2 * omt * (ctrlY - rootY) + 2 * t * (tipY - ctrlY);
      const len = Math.max(0.001, Math.hypot(tx, ty));
      const nx = -ty / len;
      const ny = tx / len;
      const r = t < 0.14 ? 7.2 + (t / 0.14) * 2.8 : 10.0 * (1 - ((t - 0.14) / 0.86) * 0.56);
      pts.push({ x, y, nx, ny, r });
    }

    const startIdx = layer === 'front' ? Math.floor(steps * 0.42) : 0;
    const drawFluke = layer === 'front' ? true : slapPhase <= 0.12;
    const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (layer === 'front' && slapPhase > 0.25) {
      ctx.save();
      ctx.fillStyle = 'rgba(20, 40, 88, 0.22)';
      ctx.beginPath();
      ctx.ellipse(tipX, tipY + 6, 22, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const stemGrad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
    stemGrad.addColorStop(0, 'rgba(24, 34, 68, 0.92)');
    stemGrad.addColorStop(0.18, '#1d3269');
    stemGrad.addColorStop(0.55, '#2957a4');
    stemGrad.addColorStop(1, '#52b2eb');

    ctx.beginPath();
    ctx.moveTo(
      pts[startIdx].x + pts[startIdx].nx * pts[startIdx].r,
      pts[startIdx].y + pts[startIdx].ny * pts[startIdx].r,
    );
    for (let i = startIdx + 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x + pts[i].nx * pts[i].r, pts[i].y + pts[i].ny * pts[i].r);
    }
    for (let i = pts.length - 1; i >= startIdx; i--) {
      ctx.lineTo(pts[i].x - pts[i].nx * pts[i].r, pts[i].y - pts[i].ny * pts[i].r);
    }
    ctx.closePath();
    ctx.fillStyle = stemGrad;
    ctx.fill();

    const edgeStart = Math.max(1, startIdx);
    ctx.strokeStyle = '#16203d';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = edgeStart; i < pts.length; i++) {
      const px = pts[i].x + pts[i].nx * pts[i].r;
      const py = pts[i].y + pts[i].ny * pts[i].r;
      if (i === edgeStart) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.beginPath();
    for (let i = edgeStart; i < pts.length; i++) {
      const px = pts[i].x - pts[i].nx * pts[i].r;
      const py = pts[i].y - pts[i].ny * pts[i].r;
      if (i === edgeStart) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    const hlStart = Math.max(2, startIdx);
    ctx.strokeStyle = 'rgba(170, 232, 255, 0.48)';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    for (let i = hlStart; i < pts.length; i++) {
      const hx = pts[i].x + pts[i].nx * (pts[i].r * 0.35);
      const hy = pts[i].y + pts[i].ny * (pts[i].r * 0.35);
      if (i === hlStart) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.stroke();

    if (!drawFluke) {
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(tipAng);
    const sq = this.tail.squash;
    const scaleMult = 1.05 + slapPhase * 0.10;
    ctx.scale(scaleMult * (1 + sq * 0.16), scaleMult * (1 - sq * 0.10));

    const flukeGrad = ctx.createRadialGradient(-6, 0, 2, 4, 0, 28);
    flukeGrad.addColorStop(0, '#96ecff');
    flukeGrad.addColorStop(0.38, '#4ba8e6');
    flukeGrad.addColorStop(0.78, '#26539e');
    flukeGrad.addColorStop(1, '#182f68');

    ctx.fillStyle = flukeGrad;
    ctx.strokeStyle = '#151f3b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-13, -4);
    ctx.bezierCurveTo(-8, -19, 8, -30, 19, -23);
    ctx.bezierCurveTo(22, -14, 14, -4, 3, 0);
    ctx.bezierCurveTo(14, 4, 22, 14, 19, 23);
    ctx.bezierCurveTo(8, 30, -8, 19, -13, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(215, 248, 255, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-8, -2);
    ctx.quadraticCurveTo(2, -11, 13, -17);
    ctx.moveTo(-8, 2);
    ctx.quadraticCurveTo(2, 11, 13, 17);
    ctx.moveTo(-6, -1);
    ctx.quadraticCurveTo(1, -6, 8, -9);
    ctx.moveTo(-6, 1);
    ctx.quadraticCurveTo(1, 6, 8, 9);
    ctx.stroke();

    ctx.fillStyle = 'rgba(230, 252, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-4, -7, 4.2, 2.2, -0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  private drawTwinkleArm(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    targetX: number,
    targetY: number,
    side: 'left' | 'right',
    squash: number,
    maxLen: number,
  ): void {
    const dx = targetX - sx;
    const dy = targetY - sy;
    const rawLen = Math.max(1, Math.hypot(dx, dy));
    const len = Math.min(rawLen, maxLen);
    const ux = dx / rawLen;
    const uy = dy / rawLen;
    const px = sx + ux * len;
    const py = sy + uy * len;
    const nx = -uy;
    const ny = ux;
    const ang = Math.atan2(dy, dx);
    const sgn = side === 'left' ? -1 : 1;

    // Exact matte warm honey tones sampled directly from twinkle_idle.webp torso shoulders
    const rootColor = side === 'left' ? '#e1a039' : '#e6ab3f';
    const midColor = '#e9b143';
    const tipColor = '#df9d34';

    // Rounded seamless shoulder root (fits cleanly inside torso at ALL angles, zero flat corners!)
    const rSh = 10.6;
    const rMid = 9.2;
    const rTip = 7.4 * (1 + squash * 0.14);
    const bend = Math.min(7.0, len * 0.13) * sgn;
    const midX = (sx + px) * 0.5 + nx * bend;
    const midY = (sy + py) * 0.5 + ny * bend;

    ctx.save();
    const grad = ctx.createLinearGradient(sx, sy, px, py);
    grad.addColorStop(0, rootColor);
    grad.addColorStop(0.55, midColor);
    grad.addColorStop(1, tipColor);

    // 1) Organic smoothly-rounded tapered star-point arm body (rounded arc at BOTH tip AND shoulder root!)
    ctx.beginPath();
    ctx.moveTo(sx + nx * rSh, sy + ny * rSh);
    ctx.quadraticCurveTo(midX + nx * rMid, midY + ny * rMid, px + nx * rTip, py + ny * rTip);
    ctx.arc(px, py, rTip, ang + Math.PI / 2, ang - Math.PI / 2, true);
    ctx.quadraticCurveTo(midX - nx * rMid, midY - ny * rMid, sx - nx * rSh, sy - ny * rSh);
    ctx.arc(sx, sy, rSh, ang - Math.PI / 2, ang + Math.PI / 2, true);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // 2) Subtle inward chest-side blend staying strictly inside the torso
    const meltX = sx - sgn * 5.0;
    const meltY = sy + 1.0;
    const meltR = rSh * 0.82;
    const meltGrad = ctx.createRadialGradient(meltX, meltY, 1.5, meltX, meltY, meltR);
    meltGrad.addColorStop(0, rootColor);
    meltGrad.addColorStop(0.55, rootColor);
    meltGrad.addColorStop(1, side === 'left' ? 'rgba(225, 160, 57, 0)' : 'rgba(230, 171, 63, 0)');
    ctx.fillStyle = meltGrad;
    ctx.beginPath();
    ctx.arc(meltX, meltY, meltR, 0, Math.PI * 2);
    ctx.fill();

    // 3) Subtle matte storybook painterly warmth (NO stark white plastic highlight!)
    const hlGrad = ctx.createLinearGradient(sx, sy, px, py);
    hlGrad.addColorStop(0, 'rgba(255, 236, 175, 0)');
    hlGrad.addColorStop(0.35, 'rgba(255, 236, 175, 0.22)');
    hlGrad.addColorStop(0.85, 'rgba(255, 236, 175, 0.14)');
    hlGrad.addColorStop(1, 'rgba(255, 236, 175, 0)');
    ctx.strokeStyle = hlGrad;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + ux * (len * 0.18) + nx * (sgn * -2.6), sy + uy * (len * 0.18) + ny * (sgn * -2.6));
    ctx.quadraticCurveTo(
      midX + nx * (sgn * -3.4),
      midY + ny * (sgn * -3.4),
      px - ux * 4 + nx * (sgn * -2.0),
      py - uy * 4 + ny * (sgn * -2.0),
    );
    ctx.stroke();

    // 4) Gradient-faded soft warm cinnamon-ochre outline (#915421, matches sprite body edge!)
    //    Starts at alpha=0 inside the shoulder root so ZERO hard brown line ever cuts across the chest!
    const outlineGrad = ctx.createLinearGradient(sx, sy, px, py);
    outlineGrad.addColorStop(0.0, 'rgba(145, 84, 33, 0)');
    outlineGrad.addColorStop(0.16, 'rgba(145, 84, 33, 0)');
    outlineGrad.addColorStop(0.36, 'rgba(145, 84, 33, 0.78)');
    outlineGrad.addColorStop(0.65, 'rgba(145, 84, 33, 0.92)');
    outlineGrad.addColorStop(1.0, 'rgba(130, 72, 26, 0.96)');

    ctx.strokeStyle = outlineGrad;
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + nx * rSh, sy + ny * rSh);
    ctx.quadraticCurveTo(midX + nx * rMid, midY + ny * rMid, px + nx * rTip, py + ny * rTip);
    ctx.arc(px, py, rTip, ang + Math.PI / 2, ang - Math.PI / 2, true);
    ctx.quadraticCurveTo(midX - nx * rMid, midY - ny * rMid, sx - nx * rSh, sy - ny * rSh);
    ctx.stroke();
    ctx.restore();
  }

  private drawChubbyArm(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    targetX: number,
    targetY: number,
    side: 'left' | 'right',
    squash: number,
    maxLen: number,
  ): void {
    if (this.variant === 'twinkle') {
      this.drawTwinkleArm(ctx, sx, sy, targetX, targetY, side, squash, maxLen);
      return;
    }
    const dx = targetX - sx;
    const dy = targetY - sy;
    const rawLen = Math.max(1, Math.hypot(dx, dy));
    const len = Math.min(rawLen, maxLen);
    const ux = dx / rawLen;
    const uy = dy / rawLen;
    const px = sx + ux * len;
    const py = sy + uy * len;
    const nx = -uy;
    const ny = ux;
    const ang = Math.atan2(dy, dx);
    const sgn = side === 'left' ? -1 : 1;

    const wristDist = Math.max(14, len - 9);
    const wx = sx + ux * wristDist;
    const wy = sy + uy * wristDist;
    const rSh = 9.2;
    const rCuff = 12.0;
    const midX = (sx + wx) * 0.5 + nx * (sgn * 2.5);
    const midY = (sy + wy) * 0.5 + ny * (sgn * 2.5);

    ctx.save();
    const grad = ctx.createLinearGradient(sx, sy, wx, wy);
    grad.addColorStop(0, '#1f223b');
    grad.addColorStop(0.65, '#272b4b');
    grad.addColorStop(1, '#31365e');

    ctx.beginPath();
    ctx.moveTo(sx + nx * rSh, sy + ny * rSh);
    ctx.quadraticCurveTo(midX + nx * 11.0, midY + ny * 11.0, wx + nx * rCuff, wy + ny * rCuff);
    ctx.lineTo(wx - nx * rCuff, wy - ny * rCuff);
    ctx.quadraticCurveTo(midX - nx * 11.0, midY - ny * 11.0, sx - nx * rSh, sy - ny * rSh);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(sx, sy, rSh, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#181a2e';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + nx * rSh, sy + ny * rSh);
    ctx.quadraticCurveTo(midX + nx * 11.0, midY + ny * 11.0, wx + nx * rCuff, wy + ny * rCuff);
    ctx.moveTo(sx - nx * rSh, sy - ny * rSh);
    ctx.quadraticCurveTo(midX - nx * 11.0, midY - ny * 11.0, wx - nx * rCuff, wy - ny * rCuff);
    ctx.stroke();

    const trimDist = Math.max(8, wristDist - 5.5);
    ctx.save();
    ctx.translate(sx + ux * trimDist, sy + uy * trimDist);
    ctx.rotate(ang + Math.PI / 2);
    ctx.strokeStyle = 'rgba(205, 212, 232, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-rCuff + 2, 0);
    ctx.lineTo(rCuff - 2, 0);
    ctx.stroke();
    ctx.fillStyle = '#e7c67b';
    ctx.beginPath();
    ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(ang + Math.PI / 2);
    ctx.fillStyle = '#f8f9fe';
    ctx.strokeStyle = '#252844';
    ctx.lineWidth = 1.8;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(i * 4.4, 0, 4.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(0, -0.5, 10.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Pure round chibi hand (zero thumb!)
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.fillStyle = '#fde7df';
    ctx.strokeStyle = '#3d2c35';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8.4 * (1 + squash * 0.14), 8.2 * (1 - squash * 0.10), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath();
    ctx.arc(-2.2, -2.2, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  /**
   * Draws two adorable 大肥鱼 chibi sailor hands wrapping flush around the vertical left/right
   * screen edge cleanly above & below her peeking head (midY ± 72) so they never overlap her face.
   */
  public renderEdgePeekHands(
    ctx: CanvasRenderingContext2D,
    edgeX: number,
    midY: number,
    isLeft: boolean,
    peekP: number,
    now: number,
  ): void {
    const alpha = Math.max(0, Math.min(1, (peekP - 0.22) / 0.38));
    if (alpha <= 0.001) return;

    const dir = isLeft ? 1 : -1;
    const slide = (1 - Math.min(1, peekP)) * 24;

    ctx.save();
    ctx.globalAlpha *= alpha;

    for (const side of [-1, 1] as const) {
      const bob = Math.sin(now * 0.0032 + (side < 0 ? 0 : Math.PI)) * 1.4;
      const py = midY + side * 72 + bob;
      const anchorX = edgeX - dir * slide;

      ctx.save();
      ctx.translate(anchorX, py);
      ctx.scale(dir, 1);

      if (this.variant === 'twinkle') {
        const g = ctx.createLinearGradient(-16, 0, 22, 0);
        g.addColorStop(0, '#dc9b33');
        g.addColorStop(0.55, '#e8b042');
        g.addColorStop(1, '#ecc05c');
        ctx.fillStyle = g;
        ctx.strokeStyle = '#915421';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.ellipse(6.5, 0, 15.5, 8.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 236, 175, 0.30)';
        ctx.beginPath();
        ctx.ellipse(9.0, -2.5, 4.8, 2.0, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      // Subtle soft shadow behind the gripping chibi hand & cuff
      ctx.fillStyle = 'rgba(24, 26, 46, 0.14)';
      ctx.beginPath();
      ctx.ellipse(12.8, 2.2, 10.6, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // 1) Navy sailor sleeve stub emerging from behind the vertical screen border (x = -18 .. +5.2)
      const sleeveGrad = ctx.createLinearGradient(-18, 0, 5.2, 0);
      sleeveGrad.addColorStop(0, '#1f223b');
      sleeveGrad.addColorStop(0.55, '#272b4b');
      sleeveGrad.addColorStop(1, '#31365e');

      ctx.fillStyle = sleeveGrad;
      ctx.beginPath();
      ctx.moveTo(-18, -9.4);
      ctx.quadraticCurveTo(-4, -10.2, 5.2, -11.4);
      ctx.lineTo(5.2, 11.4);
      ctx.quadraticCurveTo(-4, 10.2, -18, 9.4);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#181a2e';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-18, -9.4);
      ctx.quadraticCurveTo(-4, -10.2, 5.2, -11.4);
      ctx.moveTo(-18, 9.4);
      ctx.quadraticCurveTo(-4, 10.2, 5.2, 11.4);
      ctx.stroke();

      // Subtle silver sailor cuff trim + tiny gold button right inside the border edge
      ctx.strokeStyle = 'rgba(205, 212, 232, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(2.0, -9.4);
      ctx.lineTo(2.0, 9.4);
      ctx.stroke();
      ctx.fillStyle = '#e7c67b';
      ctx.beginPath();
      ctx.arc(2.0, 0, 1.5, 0, Math.PI * 2);
      ctx.fill();

      // 2) Scalloped white ruffled lace cuff flush along the border edge
      ctx.fillStyle = '#f8f9fe';
      ctx.strokeStyle = '#252844';
      ctx.lineWidth = 1.8;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(6.6, i * 4.2, 4.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(6.1, 0, 3.2, 9.4, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3) Plump round peach chibi hand gripping inward onto the screen (x ≈ +6 .. +22)
      ctx.fillStyle = '#fde7df';
      ctx.strokeStyle = '#3d2c35';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(14.0, 0, 8.2, 7.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Soft warm blush shade on the lower curve of the plump hand
      ctx.fillStyle = 'rgba(235, 168, 158, 0.24)';
      ctx.beginPath();
      ctx.ellipse(14.8, 3.0, 5.2, 2.4, 0.12, 0, Math.PI * 2);
      ctx.fill();

      // Glossy white highlight dot
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(12.0, -2.3, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  /** Returns the world-space crown anchor on her maid headdress (or Twinkle's hood crown) during normal desk mode. */
  public getDesktopCrownAnchor(
    now: number,
    layout: DaFeiYuLayout,
  ): { x: number; y: number; tilt: number } {
    const g = this.computeGeom(now, layout);
    if (this.variant === 'twinkle') {
      const pt = g.spritePointToWorld(0.535, 0.255);
      return { x: pt.x, y: pt.y, tilt: this.bodyTilt + 0.20 };
    }
    const pt = g.spritePointToWorld(0.50, 0.165);
    return { x: pt.x, y: pt.y, tilt: this.bodyTilt };
  }

  /** Steps DaFeiYu's blink, Live2D bobber gaze, gentle blush, and whale tail sway during 2D Fishing mode. */
  public stepFishing(
    dt: number,
    now: number,
    pose: DaFeiYuFishingPose | null,
  ): void {
    const safeDt = Math.max(0.001, Math.min(0.05, dt));
    if (now >= this.nextBlinkAt) {
      this.blinkUntil = now + 110 + Math.random() * 65;
      this.nextBlinkAt = now + 3200 + Math.random() * 2800;
    }

    // Return keyboard-mode body shift/slap smoothly to neutral
    this.bodyShiftX *= Math.exp(-12 * safeDt);
    this.bodyShiftVel = 0;
    this.bodyDiveY *= Math.exp(-12 * safeDt);
    this.bodyBob *= Math.exp(-10 * safeDt);
    this.tail.phase *= Math.exp(-14 * safeDt);
    this.tail.squash *= Math.exp(-12 * safeDt);

    const targetTilt = (pose?.headTilt ?? 0) * 0.65;
    this.bodyTilt += (targetTilt - this.bodyTilt) * (1 - Math.exp(-12 * safeDt));

    // Live2D sapphire eyes track the bobber/catch smoothly
    const gazeTx = Math.max(-4.2, Math.min(4.2, (pose?.eyeLookX ?? 0.25) * 4.5));
    const gazeTy = Math.max(-3.0, Math.min(4.2, (pose?.eyeLookY ?? 0.5) * 4.4));
    const gLerp = 1 - Math.exp(-14 * safeDt);
    this.eyeGazeX += (gazeTx - this.eyeGazeX) * gLerp;
    this.eyeGazeY += (gazeTy - this.eyeGazeY) * gLerp;

    // Gentle excited blush when catching or fighting a rare catch
    const blushGoal = pose?.happy ? 0.72 : (pose?.curious ?? 0) > 0.4 || (pose?.cross ?? 0) > 0.35 ? 0.46 : 0.12;
    this.blushLevel += (blushGoal - this.blushLevel) * (1 - Math.exp(-8 * safeDt));

    // Incremental phase accumulation for ocean-blue whale tail wag behind the wooden pier
    const wagRate = 3.6 + (pose?.tailBoost ?? 0) * 1.45 + (pose?.happy ? 4.8 : 0);
    this.tail.wagPhaseX = (this.tail.wagPhaseX + safeDt * wagRate) % (Math.PI * 200);
    this.tail.wagPhaseY = (this.tail.wagPhaseY + safeDt * wagRate * 1.12) % (Math.PI * 200);
    this.tail.activeWag = Math.sin(this.tail.wagPhaseX) * (pose?.happy ? 0.32 : 0.18);
  }

  /** Computes DaFeiYu's standing-on-pier geometry for 2D Fishing mode. */
  public computeFishingMetrics(
    now: number,
    layout: DaFeiYuLayout,
    pose: DaFeiYuFishingPose | null,
    centerX: number,
    pierFootY: number,
  ): DaFeiYuFishingMetrics & {
    drawW: number;
    drawH: number;
    pivotY: number;
    pivotOff: number;
    spritePointToWorld: (nx: number, ny: number) => { x: number; y: number };
  } {
    const breath = Math.sin(now * 0.0034) * 1.6;
    const hopY = pose?.hopY ?? 0;
    const charCenterX = centerX;
    const charBaseY = pierFootY + breath + hopY;
    // Scale cleanly (~206×256) so her full maid outfit + shoes rest squarely on the wooden pier
    // with generous headroom above her headdress for the 2D Straw Hat or 1% Golden Crown!
    const drawW = 206;
    const drawH = drawW * (278 / 224);
    const pivotOff = 38;
    const pivotY = charBaseY - pivotOff;
    const tilt = this.bodyTilt;

    const spritePointToWorld = (normX: number, normY: number) => {
      const lx = (normX - 0.5) * drawW;
      const ly = normY * drawH - drawH + pivotOff;
      const c = Math.cos(tilt);
      const s = Math.sin(tilt);
      return {
        x: charCenterX + lx * c - ly * s,
        y: pivotY + lx * s + ly * c,
      };
    };

    const headPt = spritePointToWorld(0.50, 0.48);
    // Sit straw hat & 1% golden crown right atop her hair crown / frilly maid headband
    const crownPt =
      this.variant === 'twinkle' ? spritePointToWorld(0.45, 0.14) : spritePointToWorld(0.50, 0.175);
    const leftShoulder =
      this.variant === 'twinkle' ? spritePointToWorld(0.392, 0.728) : spritePointToWorld(0.39, 0.653);
    const rightShoulder =
      this.variant === 'twinkle' ? spritePointToWorld(0.678, 0.728) : spritePointToWorld(0.61, 0.653);

    return {
      charCenterX,
      charBaseY,
      headX: headPt.x,
      headY: headPt.y,
      crownX: crownPt.x,
      crownY: crownPt.y,
      headTilt: tilt,
      leftShoulder,
      rightShoulder,
      drawW,
      drawH,
      pivotY,
      pivotOff,
      spritePointToWorld,
    };
  }

  /** Renders DaFeiYu's whale tail + full maid body standing on the wooden pier during 2D Fishing mode. */
  public renderFishingBody(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: DaFeiYuLayout,
    pose: DaFeiYuFishingPose | null,
    centerX: number,
    pierFootY: number,
  ): DaFeiYuFishingMetrics {
    const g = this.computeFishingMetrics(now, layout, pose, centerX, pierFootY);

    // 1) Ocean-blue whale tail sweeping gently low beside her skirt along the pier edge
    // (positioned clearly below the fishing rod & tip so tail fluke and rod never collide!)
    if (this.variant !== 'twinkle') {
      const tailRoot = g.spritePointToWorld(0.57, 0.82);
      const tailTipX = Math.min(layout.logicalW - 22, tailRoot.x + 74 + Math.sin(this.tail.wagPhaseX) * 8);
      const tailTipY = tailRoot.y + 10 + Math.cos(this.tail.wagPhaseY) * 6;
      this.drawWhaleTail(
        ctx,
        tailRoot.x,
        tailRoot.y,
        tailTipX,
        tailTipY,
        0,
        this.tail.activeWag,
        layout.logicalW,
        'back',
      );
    }

    // 2) Full unclipped maid sprite perched cozily on her nautical pier cushion!
    const isBlinking = now < this.blinkUntil;
    let exprKey: 'idle' | 'blink' | 'shy' | 'happy' = 'idle';
    if (layout.privacyMode) exprKey = 'blink';
    else if (pose?.happy) exprKey = 'happy';
    else if ((pose?.cross ?? 0) > 0.7) exprKey = 'shy';
    else if (isBlinking && !(pose?.curious && pose.curious > 0.5)) exprKey = 'blink';

    const sprites = this.ensureSprites();
    const img = sprites[exprKey] || sprites.idle;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.save();
      // Cozy sky-blue nautical cushion on the wooden pier right under her shoes/dress hem
      ctx.fillStyle = 'rgba(20, 12, 6, 0.28)';
      ctx.beginPath();
      ctx.ellipse(g.charCenterX, pierFootY + 2, 48, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const cushGrad = ctx.createLinearGradient(g.charCenterX - 42, pierFootY - 8, g.charCenterX + 42, pierFootY + 6);
      cushGrad.addColorStop(0, '#bae6fd');
      cushGrad.addColorStop(0.5, '#e0f2fe');
      cushGrad.addColorStop(1, '#7dd3fc');
      ctx.fillStyle = cushGrad;
      ctx.strokeStyle = '#1e3a5f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(g.charCenterX, pierFootY - 2, 44, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Subtle contact shadow under her little black Mary-Jane shoes
      ctx.fillStyle = 'rgba(28, 16, 40, 0.22)';
      ctx.beginPath();
      ctx.ellipse(g.charCenterX, pierFootY - 3, 28, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(g.charCenterX, g.pivotY);
      ctx.rotate(g.headTilt);
      ctx.drawImage(img, -g.drawW * 0.5, -g.drawH + g.pivotOff, g.drawW, g.drawH);

      // Live2D moving sapphire eyes gazing toward the bobber when open
      if (exprKey === 'idle') {
        ctx.save();
        ctx.translate(-g.drawW * 0.5, -g.drawH + g.pivotOff);
        ctx.scale(g.drawW / 224, g.drawH / 278);
        this.renderLiveEyes(ctx, this.eyeGazeX, this.eyeGazeY, sprites.idle);
        ctx.restore();
      }

      // Soft watercolor cheek blush
      if (this.blushLevel > 0.08) {
        const cheeks = [
          { x: (0.372 - 0.5) * g.drawW, y: 0.562 * g.drawH - g.drawH + g.pivotOff },
          { x: (0.616 - 0.5) * g.drawW, y: 0.562 * g.drawH - g.drawH + g.pivotOff },
        ];
        for (const ch of cheeks) {
          const rX = 9.5 + this.blushLevel * 3.8;
          const rY = 5.2 + this.blushLevel * 1.8;
          const grad = ctx.createRadialGradient(ch.x, ch.y, 1, ch.x, ch.y, rX);
          grad.addColorStop(0, `rgba(255, 110, 148, ${(this.blushLevel * 0.44).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255, 140, 170, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(ch.x, ch.y, rX, rY, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    if (layout.privacyMode) {
      const eyeL =
        this.variant === 'twinkle'
          ? g.spritePointToWorld(0.52, 0.475)
          : g.spritePointToWorld(0.390, 0.476);
      const eyeR =
        this.variant === 'twinkle'
          ? g.spritePointToWorld(0.65, 0.468)
          : g.spritePointToWorld(0.598, 0.476);
      const shyBob = Math.sin(now * 0.008) * 1.4;
      this.drawFishingArm(ctx, 'left', g.leftShoulder.x, g.leftShoulder.y, eyeL.x, eyeL.y + shyBob, 0);
      this.drawFishingArm(ctx, 'right', g.rightShoulder.x, g.rightShoulder.y, eyeR.x, eyeR.y - shyBob, 0);
    }

    return g;
  }

  /** Draws DaFeiYu's authentic navy sailor-maid sleeve + lace cuff + round chibi hand for 2D Fishing. */
  public drawFishingArm(
    ctx: CanvasRenderingContext2D,
    side: 'left' | 'right',
    sx: number,
    sy: number,
    px: number,
    py: number,
    squash = 0,
  ): void {
    // Soft moonlit rim behind navy sleeve so her arms pop cleanly against her dark navy maid dress
    ctx.save();
    ctx.strokeStyle =
      this.variant === 'twinkle' ? 'rgba(255, 232, 145, 0.34)' : 'rgba(186, 224, 255, 0.34)';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.restore();
    this.drawChubbyArm(ctx, sx, sy, px, py, side, squash, 88);
  }
}
