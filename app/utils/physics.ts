import { Ball, GameMode, TABLE_WIDTH, TABLE_HEIGHT, CUSHION_WIDTH } from '../types/types';
import { billiardAudio } from './audio';

const FRICTION = 0.989; // Friction multiplier per frame (rolls longer and smoother)
const RESTITUTION = 0.98; // Ball-to-ball elasticity (more bouncy collisions)
const CUSHION_RESTITUTION = 0.88; // Wall bounce loss (more bouncy cushions)
const VELOCITY_STOP_THRESHOLD = 0.12; // Velocity below this is set to zero

export interface CollisionEvent {
  type: 'ball-to-ball' | 'cushion' | 'pocket';
  details?: any;
}

export interface ShotResult {
  hitBallIds: number[];
  cushionHitsCount: number;
  cushionsHitList: string[];
  opponentCueHit: boolean;
  pocketedBallIds: number[];
  cueBallScratch: boolean;
}

// Pocket configuration
export const POCKETS = [
  { id: 'TL', x: CUSHION_WIDTH, y: CUSHION_WIDTH, radius: 24 },
  { id: 'TM', x: TABLE_WIDTH / 2, y: CUSHION_WIDTH - 4, radius: 22 },
  { id: 'TR', x: TABLE_WIDTH - CUSHION_WIDTH, y: CUSHION_WIDTH, radius: 24 },
  { id: 'BL', x: CUSHION_WIDTH, y: TABLE_HEIGHT - CUSHION_WIDTH, radius: 24 },
  { id: 'BM', x: TABLE_WIDTH / 2, y: TABLE_HEIGHT - CUSHION_WIDTH + 4, radius: 22 },
  { id: 'BR', x: TABLE_WIDTH - CUSHION_WIDTH, y: TABLE_HEIGHT - CUSHION_WIDTH, radius: 24 },
];

export function updatePhysics(
  balls: Ball[],
  mode: GameMode,
  activeCueBallId: number,
  opponentCueBallId: number | null,
  shotResult: ShotResult
): boolean {
  let anyBallMoving = false;

  // 1. Update positions and apply friction
  for (let i = 0; i < balls.length; i++) {
    const ball = balls[i];
    if (ball.pocketed) continue;

    if (ball.opacity < 1) {
      // In the middle of pocketing animation
      ball.opacity -= 0.05;
      if (ball.opacity <= 0) {
        ball.pocketed = true;
        ball.vx = 0;
        ball.vy = 0;
        if (ball.id === activeCueBallId) {
          shotResult.cueBallScratch = true;
        } else {
          shotResult.pocketedBallIds.push(ball.id);
        }
      } else {
        // Drag towards pocket center
        // Will be updated below in pocket detection
      }
      anyBallMoving = true;
      continue;
    }

    ball.x += ball.vx;
    ball.y += ball.vy;

    // Apply friction
    ball.vx *= FRICTION;
    ball.vy *= FRICTION;

    // Stop extremely slow balls to prevent infinite creeping
    if (Math.abs(ball.vx) < VELOCITY_STOP_THRESHOLD) ball.vx = 0;
    if (Math.abs(ball.vy) < VELOCITY_STOP_THRESHOLD) ball.vy = 0;

    if (ball.vx !== 0 || ball.vy !== 0) {
      anyBallMoving = true;
    }
  }

  // 2. Pocket detection (only for pocket mode)
  if (mode === 'pocket') {
    for (let i = 0; i < balls.length; i++) {
      const ball = balls[i];
      if (ball.pocketed || ball.opacity < 1) continue;

      for (const pocket of POCKETS) {
        const dx = ball.x - pocket.x;
        const dy = ball.y - pocket.y;
        const dist = Math.hypot(dx, dy);

        // If ball is within pocket opening, start pocketing animation
        if (dist < pocket.radius + 2) {
          // Add suction force towards pocket center
          const angle = Math.atan2(dy, dx);
          const pull = 0.5;
          ball.vx = -Math.cos(angle) * pull;
          ball.vy = -Math.sin(angle) * pull;
          
          if (dist < pocket.radius * 0.7) {
            ball.opacity = 0.95; // trigger fade animation
            billiardAudio.playPocket();
          }
          anyBallMoving = true;
        }
      }
    }
  }

  // 3. Wall/Cushion collisions
  const leftWall = CUSHION_WIDTH;
  const rightWall = TABLE_WIDTH - CUSHION_WIDTH;
  const topWall = CUSHION_WIDTH;
  const bottomWall = TABLE_HEIGHT - CUSHION_WIDTH;

  for (let i = 0; i < balls.length; i++) {
    const ball = balls[i];
    if (ball.pocketed || ball.opacity < 1) continue;

    let hitCushion = false;
    let cushionName = '';

    // Left & Right bounds
    if (ball.x - ball.radius < leftWall) {
      ball.x = leftWall + ball.radius;
      ball.vx = -ball.vx * CUSHION_RESTITUTION;
      hitCushion = true;
      cushionName = 'left';
    } else if (ball.x + ball.radius > rightWall) {
      ball.x = rightWall - ball.radius;
      ball.vx = -ball.vx * CUSHION_RESTITUTION;
      hitCushion = true;
      cushionName = 'right';
    }

    // Top & Bottom bounds
    if (ball.y - ball.radius < topWall) {
      ball.y = topWall + ball.radius;
      ball.vy = -ball.vy * CUSHION_RESTITUTION;
      hitCushion = true;
      cushionName = 'top';
    } else if (ball.y + ball.radius > bottomWall) {
      ball.y = bottomWall - ball.radius;
      ball.vy = -ball.vy * CUSHION_RESTITUTION;
      hitCushion = true;
      cushionName = 'bottom';
    }

    if (hitCushion) {
      const speed = Math.hypot(ball.vx, ball.vy);
      billiardAudio.playCushion(speed / 10);

      // Track cushion hits for the active cue ball
      if (ball.id === activeCueBallId) {
        // In 3-cushion, cushion hits only count before hitting the second ball
        if (shotResult.hitBallIds.length < 2) {
          shotResult.cushionHitsCount++;
          shotResult.cushionsHitList.push(cushionName);
        }
      }
    }
  }

  // 4. Ball-to-ball collisions
  for (let i = 0; i < balls.length; i++) {
    const b1 = balls[i];
    if (b1.pocketed || b1.opacity < 1) continue;

    for (let j = i + 1; j < balls.length; j++) {
      const b2 = balls[j];
      if (b2.pocketed || b2.opacity < 1) continue;

      const dx = b2.x - b1.x;
      const dy = b2.y - b1.y;
      const dist = Math.hypot(dx, dy);
      const minDist = b1.radius + b2.radius;

      if (dist < minDist) {
        // Resolve overlap (prevent sticking)
        const overlap = minDist - dist;
        const nx = dx / dist;
        const ny = dy / dist;

        // Move balls apart relative to inverse mass
        const totalMass = b1.mass + b2.mass;
        const ratio1 = b2.mass / totalMass;
        const ratio2 = b1.mass / totalMass;

        b1.x -= nx * overlap * ratio1;
        b1.y -= ny * overlap * ratio1;
        b2.x += nx * overlap * ratio2;
        b2.y += ny * overlap * ratio2;

        // Elastic Collision Vector Math
        // Tangent vector
        const tx = -ny;
        const ty = nx;

        // Project velocities onto normal and tangent vectors
        const v1n = b1.vx * nx + b1.vy * ny;
        const v1t = b1.vx * tx + b1.vy * ty;
        const v2n = b2.vx * nx + b2.vy * ny;
        const v2t = b2.vx * tx + b2.vy * ty;

        // Calculate new normal velocities using 1D elastic collision formulas
        const u1n = (v1n * (b1.mass - b2.mass) + 2 * b2.mass * v2n) / totalMass;
        const u2n = (v2n * (b2.mass - b1.mass) + 2 * b1.mass * v1n) / totalMass;

        // Apply coefficient of restitution to the normal components
        b1.vx = (u1n * nx + v1t * tx) * RESTITUTION;
        b1.vy = (u1n * ny + v1t * ty) * RESTITUTION;
        b2.vx = (u2n * nx + v2t * tx) * RESTITUTION;
        b2.vy = (u2n * ny + v2t * ty) * RESTITUTION;
        // Play collision sound
        const relativeVelocity = Math.abs(v1n - v2n);
        billiardAudio.playCollision(relativeVelocity / 8);

        // Record hits if one of them is the active cue ball
        if (b1.id === activeCueBallId || b2.id === activeCueBallId) {
          const hitBall = b1.id === activeCueBallId ? b2 : b1;

          // Record hits
          if (!shotResult.hitBallIds.includes(hitBall.id)) {
            shotResult.hitBallIds.push(hitBall.id);
          }

          // In 4-ball, check if we hit the opponent cue ball
          if (mode === '4-ball' && opponentCueBallId !== null && hitBall.id === opponentCueBallId) {
            shotResult.opponentCueHit = true;
          }
        }
      }
    }
  }

  return anyBallMoving;
}

// Path prediction helper
export interface Point {
  x: number;
  y: number;
}

export interface AimLineSegment {
  start: Point;
  end: Point;
  hitType: 'none' | 'cushion' | 'ball';
  hitName?: string;
}

export function getAimLine(
  cueBall: Ball,
  balls: Ball[],
  angle: number, // Aim direction angle
  mode: GameMode
): AimLineSegment[] {
  const segments: AimLineSegment[] = [];
  const currentPos = { x: cueBall.x, y: cueBall.y };
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);

  const leftWall = CUSHION_WIDTH + cueBall.radius;
  const rightWall = TABLE_WIDTH - CUSHION_WIDTH - cueBall.radius;
  const topWall = CUSHION_WIDTH + cueBall.radius;
  const bottomWall = TABLE_HEIGHT - CUSHION_WIDTH - cueBall.radius;

  // Let's trace up to 2 bounces for a premium guiding line
  let x = currentPos.x;
  let y = currentPos.y;
  let vx = dirX;
  let vy = dirY;
  
  const tempBalls = balls.filter(b => b.id !== cueBall.id && !b.pocketed);

  for (let bounce = 0; bounce < 2; bounce++) {
    let tMin = Infinity;
    let hitType: 'none' | 'cushion' | 'ball' = 'none';
    let hitObject: Ball | string | null = null;

    // 1. Check cushion hits
    // Left wall: x + t*vx = leftWall => t = (leftWall - x)/vx
    if (vx < 0) {
      const t = (leftWall - x) / vx;
      if (t > 0.01 && t < tMin) {
        tMin = t;
        hitType = 'cushion';
        hitObject = 'left';
      }
    }
    // Right wall
    if (vx > 0) {
      const t = (rightWall - x) / vx;
      if (t > 0.01 && t < tMin) {
        tMin = t;
        hitType = 'cushion';
        hitObject = 'right';
      }
    }
    // Top wall
    if (vy < 0) {
      const t = (topWall - y) / vy;
      if (t > 0.01 && t < tMin) {
        tMin = t;
        hitType = 'cushion';
        hitObject = 'top';
      }
    }
    // Bottom wall
    if (vy > 0) {
      const t = (bottomWall - y) / vy;
      if (t > 0.01 && t < tMin) {
        tMin = t;
        hitType = 'cushion';
        hitObject = 'bottom';
      }
    }

    // 2. Check ball hits (ray-sphere intersection)
    for (const b of tempBalls) {
      const dx = b.x - x;
      const dy = b.y - y;
      // Project dx, dy onto velocity vector: projection length = dx*vx + dy*vy
      const proj = dx * vx + dy * vy;
      if (proj <= 0) continue; // behind the ray

      // Distance squared from ball center to closest point on ray
      const closestX = x + proj * vx;
      const closestY = y + proj * vy;
      const perpDistSq = Math.pow(b.x - closestX, 2) + Math.pow(b.y - closestY, 2);
      const minDist = cueBall.radius + b.radius;

      if (perpDistSq < minDist * minDist) {
        // Intersection exists! Solve for exact collision time t
        const a = vx * vx + vy * vy; // 1
        const bCoeff = -2 * (dx * vx + dy * vy);
        const c = dx * dx + dy * dy - minDist * minDist;
        const disc = bCoeff * bCoeff - 4 * a * c;

        if (disc >= 0) {
          const t = (-bCoeff - Math.sqrt(disc)) / (2 * a);
          if (t > 0.01 && t < tMin) {
            tMin = t;
            hitType = 'ball';
            hitObject = b;
          }
        }
      }
    }

    // If no collision found (should not happen since cushions enclose), break
    if (tMin === Infinity) {
      segments.push({
        start: { x, y },
        end: { x: x + vx * 200, y: y + vy * 200 },
        hitType: 'none',
      });
      break;
    }

    // Record segment
    const endX = x + vx * tMin;
    const endY = y + vy * tMin;

    segments.push({
      start: { x, y },
      end: { x: endX, y: endY },
      hitType,
      hitName: hitType === 'cushion' ? (hitObject as string) : (hitObject as Ball)?.color,
    });

    // If hit a ball, stop aiming line there (or bounce line)
    // To make it look super premium, let's stop aiming line when it hits a ball,
    // and if it hits a cushion, bounce and continue the ray.
    if (hitType === 'ball') {
      break;
    }

    // Update position to collision point
    x = endX;
    y = endY;

    // Bounce off cushion
    if (hitObject === 'left' || hitObject === 'right') {
      vx = -vx;
    } else if (hitObject === 'top' || hitObject === 'bottom') {
      vy = -vy;
    }
  }

  return segments;
}
