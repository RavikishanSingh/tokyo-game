import { CarSpec } from '../types';
import { AABBCollider, EXPRESSWAY_HALF_W, WORLD_HALF, expresswaySignedDist, getSurfaceInfo } from '../world/CityLayout';

export interface CarInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left) matching Three.js +Y yaw CCW
  handbrake: boolean;
  nitro: boolean;
  shiftUp?: boolean;
  shiftDown?: boolean;
}

export interface CollisionEvent {
  impactSpeed: number;
  pointX: number;
  pointY: number;
  pointZ: number;
  normalX: number;
  normalZ: number;
}

/**
 * 120 Hz fixed-timestep sports car physics engine:
 *  - Weight transfer longitudinal pitch (squat / dive) & lateral roll
 *  - 4-wheel independent spring-damper suspension compression visual feedback
 *  - Pacejka-inspired lateral slip & progressive drift handling (Forza-Horizon feel!)
 *  - Wet asphalt dynamic grip coupling
 *  - Automatic 6/7-speed gearbox with optional manual shifting + shift cut & backfire flags
 *  - Nitro overboost & turbo boost pressure / blow-off valve state
 *  - Building/pier AABB wall sliding + expressway guardrail containment
 */
export class VehiclePhysics {
  public x = 0;
  public y = 0;
  public z = 42;
  public heading = 0; // 0 = facing -Z (North down Shibuya Scramble!)
  public vx = 0;
  public vy = 0;
  public vz = 0;
  public yawRate = 0;

  // Derived telemetry
  public forwardSpeed = 0; // m/s
  public lateralSpeed = 0; // m/s
  public speedKmh = 0;
  public steerAngle = 0; // rad
  public rpm = 950;
  public gear = 1; // -1 = R, 0 = N, 1..N
  public manualMode = false;
  public shiftCooldown = 0;
  public justShifted = false;
  public backfireTimer = 0;

  public nitro = 1.0;
  public nitroActive = false;
  public turboBoost = 0; // 0..1
  public bovTriggered = false;
  private prevThrottle = 0;

  // Suspension & chassis attitude
  public pitch = 0; // rad (+ nose up / squat)
  public roll = 0; // rad (+ lean right)
  public heave = 0;
  public wheelSpin = 0;
  public wheelCompress = [0, 0, 0, 0]; // fl, fr, rl, rr
  public tireSquash = [0, 0, 0, 0]; // visual vertical sidewall deflection per tire!
  public slipRatio = 0;
  public isDrifting = false;
  public braking = false;
  public reversing = false;
  public turnSignal: -1 | 0 | 1 = 0;
  public damage = 0; // 0..1 progressive damage from hard impacts
  public hydroplaning = false;
  public grounded = true;
  public airTime = 0;
  public surfaceType: 'road' | 'sidewalk' | 'expressway' | 'ramp' | 'park' | 'water' = 'road';

  // Pending events drained by GameEngine
  public collisions: CollisionEvent[] = [];

  constructor(public spec: CarSpec) {
    this.rpm = spec.idleRpm;
  }

  public setCarSpec(spec: CarSpec) {
    this.spec = spec;
    this.gear = Math.min(Math.max(1, this.gear), spec.gears.length);
    this.rpm = Math.max(spec.idleRpm, this.rpm);
  }

  public reset(x: number, y: number, z: number, heading: number) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.heading = heading;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yawRate = 0;
    this.forwardSpeed = 0;
    this.lateralSpeed = 0;
    this.speedKmh = 0;
    this.pitch = 0;
    this.roll = 0;
    this.heave = 0;
    this.gear = 1;
    this.rpm = this.spec.idleRpm;
    this.slipRatio = 0;
    this.isDrifting = false;
    this.grounded = true;
    this.airTime = 0;
    this.turnSignal = 0;
    this.hydroplaning = false;
  }

  public repair() {
    this.damage = 0;
  }

  public step(dt: number, input: CarInput, wetness: number, colliders: AABBCollider[], windSpeed = 0) {
    const sp = this.spec;
    this.justShifted = false;
    this.bovTriggered = false;
    if (this.shiftCooldown > 0) this.shiftCooldown -= dt;
    if (this.backfireTimer > 0) this.backfireTimer -= dt;

    // Forward (-Z at heading 0) & Right (+X at heading 0)
    const fx = -Math.sin(this.heading);
    const fz = -Math.cos(this.heading);
    const rx = Math.cos(this.heading);
    const rz = -Math.sin(this.heading);

    // Local velocities
    let vF = this.vx * fx + this.vz * fz;
    let vR = this.vx * rx + this.vz * rz;

    // Surface evaluation & elevation
    const surf = getSurfaceInfo(this.x, this.z, this.y);
    this.surfaceType = surf.surfaceType;

    // Wetness reduces tire grip dynamically + high-speed puddle hydroplaning micro-pull!
    const absSpeed = Math.abs(vF);
    const wetGrip = 1.0 - wetness * 0.25;
    const damageGrip = 1.0 - this.damage * 0.08;
    const baseGrip = surf.gripMult * wetGrip * damageGrip;
    this.hydroplaning = wetness > 0.78 && absSpeed > 32 && this.grounded && surf.surfaceType === 'road';

    // Automatic subtle turn-signal suggestion on strong low-speed cornering
    if (Math.abs(input.steer) > 0.78 && this.speedKmh < 120) {
      this.turnSignal = input.steer > 0 ? -1 : 1; // left=-1, right=+1
    } else if (Math.abs(input.steer) < 0.15) {
      this.turnSignal = 0;
    }

    // Speed-sensitive steering lock (sharp at low speed, stable at 280+ km/h!)
    const maxSteer = THREE_lerp(0.62, 0.21, Math.min(1, absSpeed / 58));
    const targetSteer = input.steer * maxSteer;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 11.5);

    // Gearbox logic (Automatic or Manual)
    const maxGears = sp.gears.length;
    if (this.manualMode) {
      if (input.shiftUp && this.gear < maxGears && this.shiftCooldown <= 0) {
        this.gear = this.gear < 1 ? 1 : this.gear + 1;
        this.shiftCooldown = 0.22;
        this.justShifted = true;
        this.backfireTimer = 0.16;
      }
      if (input.shiftDown && this.gear > -1 && this.shiftCooldown <= 0) {
        this.gear -= 1;
        this.shiftCooldown = 0.20;
        this.justShifted = true;
        this.backfireTimer = 0.12;
      }
    } else {
      // Smooth automatic gearbox with reverse handling
      if (vF < 0.8 && input.brake > 0.25 && input.throttle < 0.1) {
        this.gear = -1;
      } else if (vF > -0.5 && input.throttle > 0.1 && this.gear === -1) {
        this.gear = 1;
      } else if (this.gear >= 1) {
        const gearRatio = sp.gears[this.gear - 1];
        const estRpm = (Math.max(0, vF) / (sp.wheelRadius * 2 * Math.PI)) * gearRatio * sp.finalDrive * 60;
        if (estRpm > sp.redlineRpm * 0.94 && this.gear < maxGears && this.shiftCooldown <= 0) {
          this.gear++;
          this.shiftCooldown = 0.26;
          this.justShifted = true;
          this.backfireTimer = 0.18;
        } else if (estRpm < sp.redlineRpm * 0.44 && this.gear > 1 && this.shiftCooldown <= 0) {
          this.gear--;
          this.shiftCooldown = 0.22;
          this.justShifted = true;
          this.backfireTimer = 0.14;
        }
      }
    }

    // RPM curve
    const curRatio = this.gear === -1 ? sp.gears[0] : (this.gear >= 1 ? sp.gears[this.gear - 1] : 1);
    const wheelRpm = (Math.abs(vF) / (sp.wheelRadius * 2 * Math.PI)) * curRatio * sp.finalDrive * 60;
    const targetRpm = Math.max(sp.idleRpm + input.throttle * 1400, Math.min(sp.redlineRpm, wheelRpm + input.throttle * 380));
    this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 14);

    // Turbo spool + BOV flutter when lifting off throttle
    const targetBoost = input.throttle > 0.35 ? Math.min(1, (this.rpm / sp.redlineRpm) * input.throttle) : 0;
    if (this.prevThrottle > 0.5 && input.throttle < 0.15 && this.turboBoost > 0.45) {
      this.bovTriggered = true;
    }
    this.turboBoost += (targetBoost - this.turboBoost) * Math.min(1, dt * 5.2);
    this.prevThrottle = input.throttle;

    // Nitro overboost management (refills while drifting!)
    this.nitroActive = input.nitro && this.nitro > 0.04 && input.throttle > 0.1 && this.gear >= 1;
    if (this.nitroActive) {
      this.nitro = Math.max(0, this.nitro - dt * 0.28);
    } else {
      this.nitro = Math.min(1, this.nitro + dt * (this.isDrifting ? 0.18 : 0.045));
    }

    // Longitudinal forces
    let driveForce = 0;
    this.braking = false;
    this.reversing = false;
    // Subtle aerodynamic damage cap (never cripples drivability — caps penalty at 14%!)
    const maxSpdMs = (sp.maxSpeedKmh * (1.0 - this.damage * 0.14)) / 3.6;

    if (this.gear >= 1) {
      if (input.throttle > 0 && this.shiftCooldown < 0.12) {
        // Rich torque curve peaking at mid-high RPM
        const normRpm = this.rpm / sp.redlineRpm;
        const torqueCurve = 0.72 + 0.38 * Math.sin(normRpm * Math.PI * 0.85);
        const topRatio = Math.max(0.08, 1.0 - Math.pow(Math.max(0, vF) / (maxSpdMs * (this.nitroActive ? 1.15 : 1.0)), 2.2));
        driveForce = input.throttle * sp.maxPower * torqueCurve * topRatio * (this.nitroActive ? 1.48 : 1.0);
      }
      if (input.brake > 0) {
        if (vF > 0.5) {
          driveForce -= input.brake * sp.brakeForce * baseGrip;
          this.braking = true;
        } else {
          driveForce -= input.brake * sp.maxPower * 0.45;
          this.reversing = true;
        }
      }
    } else {
      // Reverse gear
      if (input.brake > 0) {
        this.reversing = true;
        if (vF > -14) {
          driveForce = -input.brake * sp.maxPower * 0.42;
        }
      } else if (input.throttle > 0) {
        driveForce = input.throttle * sp.brakeForce;
        this.braking = true;
      }
    }

    if (input.handbrake) {
      driveForce -= Math.sign(vF) * sp.brakeForce * 0.42;
      this.braking = true;
    }

    // Realistic quadratic aerodynamic drag + modest constant/viscous rolling resistance
    // (previously `185 * vF` created 9,250 N drag at 180 km/h, preventing sports cars from reaching top speed!)
    const drag = 0.42 * vF * Math.abs(vF);
    const rolling = (Math.abs(vF) > 0.2 ? 260 * Math.sign(vF) : 0) + 18 * vF;
    const longAccel = this.grounded ? (driveForce - drag - rolling) / sp.mass : 0;

    if (this.grounded) {
      vF += longAccel * dt;
      if (Math.abs(vF) < 0.12 && input.throttle < 0.05 && input.brake < 0.05) vF = 0;

      // Steering yaw + Pacejka-inspired rear drift slip!
      const speedFactor = Math.min(1, absSpeed / 5.5);
      const dirSign = vF >= -0.2 ? 1 : -1;
      const rearGripMult = input.handbrake ? 0.34 : (this.isDrifting ? 0.62 * sp.driftFactor : 1.0);

      // Desired angular velocity from bicycle kinematic model + drift kick
      const bikeYaw = (vF / sp.wheelbase) * Math.tan(this.steerAngle);
      const driftBoost = input.handbrake ? this.steerAngle * 1.65 * speedFactor : 0;
      const oversteer = input.throttle > 0.6 && Math.abs(this.steerAngle) > 0.14 && absSpeed > 11
        ? this.steerAngle * (1.28 - rearGripMult) * 0.95 * sp.driftFactor
        : 0;
      const desiredYaw = bikeYaw * 1.08 + (driftBoost + oversteer) * dirSign;

      this.yawRate += (desiredYaw - this.yawRate) * Math.min(1, dt * (input.handbrake ? 5.2 : 8.5));
      // Apply gentle damping when steering neutral so car exits drifts cleanly like Forza Horizon!
      if (Math.abs(input.steer) < 0.05 && !input.handbrake) {
        this.yawRate *= Math.pow(0.08, dt);
      }
      this.heading += this.yawRate * dt;

      // Lateral friction (resists sideways sliding based on rear grip & wetness!)
      const latGrip = (sp.gripFront + sp.gripRear) * 0.5 * baseGrip * rearGripMult;
      const maxLatAccel = latGrip * 11.2;
      // Rotate existing world velocity into new heading basis
      const nfx = -Math.sin(this.heading);
      const nfz = -Math.cos(this.heading);
      const nrx = Math.cos(this.heading);
      const nrz = -Math.sin(this.heading);

      // Project pre-yaw world vel + forward thrust onto new axes
      const wx = vF * fx + vR * rx + nfx * (longAccel * dt);
      const wz = vF * fz + vR * rz + nfz * (longAccel * dt);
      vF = wx * nfx + wz * nfz;
      vR = wx * nrx + wz * nrz;

      // Apply smooth Pacejka lateral restoring force
      const latSign = Math.sign(vR);
      const latCorrection = Math.min(Math.abs(vR), maxLatAccel * dt);
      vR -= latSign * latCorrection;
      // Extra gentle stability damping if not handbraking
      if (!input.handbrake) {
        vR *= Math.pow(wetness > 0.6 ? 0.30 : 0.16, dt);
      }

      // Compute slip & drifting state
      const slipAngle = absSpeed > 3.5 ? Math.abs(Math.atan2(vR, Math.max(1.5, Math.abs(vF)))) : 0;
      this.slipRatio = Math.min(1.5, slipAngle / 0.42 + (input.handbrake && absSpeed > 6 ? 0.55 : 0));
      this.isDrifting = absSpeed > 8.5 && (slipAngle > 0.16 || (input.handbrake && absSpeed > 7));

      // Recompute world velocity + subtle storm crosswind & hydroplaning pull at high speed!
      const crosswindForce = this.grounded ? (windSpeed * 0.022 * Math.min(1, absSpeed / 30)) : 0;
      const hydroPull = this.hydroplaning ? Math.sin(this.x * 0.17 + this.z * 0.19) * 0.45 : 0;
      vR += (crosswindForce + hydroPull) * dt;
      this.vx = vF * nfx + vR * nrx;
      this.vz = vF * nfz + vR * nrz;
      this.forwardSpeed = vF;
      this.lateralSpeed = vR;
      this.speedKmh = Math.hypot(this.vx, this.vz) * 3.6;

      // Suspension pitch/roll weight transfer
      const targetPitch = THREE_clamp(-longAccel * 0.0042 + (this.nitroActive ? 0.022 : 0), -0.055, 0.055);
      const targetRoll = THREE_clamp(vR * 0.011 + this.yawRate * 0.032, -0.08, 0.08);
      this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 8.5);
      this.roll += (targetRoll - this.roll) * Math.min(1, dt * 9.0);
    }

    // Integrate position
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.wheelSpin -= (vF / sp.wheelRadius) * dt;

    // Vertical suspension & ground height / ramps / jumps
    const nextSurf = getSurfaceInfo(this.x, this.z, this.y);
    if (this.y > nextSurf.height + 0.12) {
      this.vy -= 21.5 * dt; // Gravity
      this.y += this.vy * dt;
      this.grounded = false;
      this.airTime += dt;
      if (this.y <= nextSurf.height) {
        // Landed! Compress suspension
        this.heave = -Math.min(0.14, Math.abs(this.vy) * 0.016);
        this.y = nextSurf.height;
        this.vy = 0;
        this.grounded = true;
        this.airTime = 0;
      }
    } else {
      const prevH = this.y;
      this.y = nextSurf.height;
      // Preserve upward momentum when cresting a ramp!
      this.vy = Math.max(0, (this.y - prevH) / Math.max(dt, 0.001));
      this.grounded = true;
      this.airTime = 0;
    }
    this.heave *= Math.pow(0.02, dt);

    // Individual wheel suspension compression & subtle tire sidewall squash under weight transfer!
    const halfPitch = this.pitch * 1.1;
    const halfRoll = this.roll * 0.9;
    this.wheelCompress[0] = THREE_clamp(-halfPitch + halfRoll + this.heave, -0.09, 0.09);
    this.wheelCompress[1] = THREE_clamp(-halfPitch - halfRoll + this.heave, -0.09, 0.09);
    this.wheelCompress[2] = THREE_clamp(halfPitch + halfRoll + this.heave, -0.09, 0.09);
    this.wheelCompress[3] = THREE_clamp(halfPitch - halfRoll + this.heave, -0.09, 0.09);
    for (let wi = 0; wi < 4; wi++) {
      this.tireSquash[wi] = THREE_clamp(this.wheelCompress[wi] * 0.55 + (this.isDrifting ? 0.015 : 0), -0.03, 0.065);
    }

    // Elevated Expressway side guardrail containment (so you don't accidentally fall off during 300km/h cornering!)
    if (this.y > 6.5) {
      const ed = expresswaySignedDist(this.x, this.z);
      const maxD = EXPRESSWAY_HALF_W - 1.35;
      if (Math.abs(ed) > maxD) {
        // Estimate gradient normal via finite differences
        const gx = expresswaySignedDist(this.x + 0.5, this.z) - expresswaySignedDist(this.x - 0.5, this.z);
        const gz = expresswaySignedDist(this.x, this.z + 0.5) - expresswaySignedDist(this.x, this.z - 0.5);
        const gl = Math.hypot(gx, gz) || 1;
        const sign = ed > 0 ? -1 : 1;
        const nx = (gx / gl) * sign;
        const nz = (gz / gl) * sign;
        const pen = Math.abs(ed) - maxD;
        this.x += nx * pen;
        this.z += nz * pen;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          this.vx -= 1.25 * vn * nx;
          this.vz -= 1.25 * vn * nz;
          this.vx *= 0.96;
          this.vz *= 0.96;
          if (Math.abs(vn) > 2.2) {
            this.collisions.push({
              impactSpeed: Math.abs(vn),
              pointX: this.x - nx * 1.1, pointY: this.y + 0.65, pointZ: this.z - nz * 1.1,
              normalX: nx, normalZ: nz,
            });
          }
        }
      }
    }

    // World boundary clamp
    const lim = WORLD_HALF - 110;
    if (Math.abs(this.x) > lim) {
      this.x = Math.sign(this.x) * lim;
      this.vx *= -0.35;
    }
    if (this.z < -lim) {
      this.z = -lim;
      this.vz *= -0.35;
    }

    // Solid building / pier / seawall circle-vs-AABB sliding collisions
    const carR = 1.52;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (this.y > c.maxY - 0.5) continue; // Drive cleanly over lower barriers / under roofs
      const cx = Math.max(c.minX, Math.min(c.maxX, this.x));
      const cz = Math.max(c.minZ, Math.min(c.maxZ, this.z));
      const dx = this.x - cx;
      const dz = this.z - cz;
      const dist2 = dx * dx + dz * dz;
      if (dist2 < carR * carR) {
        let nx = 0;
        let nz = 1;
        let pen = carR;
        if (dist2 > 1e-6) {
          const d = Math.sqrt(dist2);
          nx = dx / d;
          nz = dz / d;
          pen = carR - d;
        }
        this.x += nx * pen;
        this.z += nz * pen;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          this.vx -= 1.28 * vn * nx;
          this.vz -= 1.28 * vn * nz;
          this.vx *= 0.91;
          this.vz *= 0.91;
          this.yawRate *= 0.5;
          if (Math.abs(vn) > 2.0) {
            if (Math.abs(vn) > 6.5) {
              this.damage = Math.min(1.0, this.damage + (Math.abs(vn) - 5.0) * 0.018);
            }
            this.collisions.push({
              impactSpeed: Math.abs(vn),
              pointX: cx, pointY: this.y + 0.65, pointZ: cz,
              normalX: nx, normalZ: nz,
            });
          }
        }
      }
    }
  }
}

function THREE_lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function THREE_clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
