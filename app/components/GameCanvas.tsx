'use client';

import React, { useRef, useEffect } from 'react';
import { Ball, GameMode, GameState, TABLE_WIDTH, TABLE_HEIGHT, CUSHION_WIDTH } from '../types/types';
import { updatePhysics, getAimLine, POCKETS, ShotResult, AimLineSegment } from '../utils/physics';
import { billiardAudio } from '../utils/audio';

interface GameCanvasProps {
  mode: GameMode;
  balls: Ball[];
  setBalls: React.Dispatch<React.SetStateAction<Ball[]>>;
  activeCueBallId: number;
  opponentCueBallId: number | null;
  gameState: GameState;
  onShotStart: () => void;
  onShotComplete: (result: ShotResult) => void;
  isMovable: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  life: number;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  mode,
  balls,
  setBalls,
  activeCueBallId,
  opponentCueBallId,
  gameState,
  onShotStart,
  onShotComplete,
  isMovable,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<Ball[]>(balls);
  const isMovableRef = useRef<boolean>(isMovable);
  
  // Callback refs to prevent stale closures in the loop
  const onShotStartRef = useRef(onShotStart);
  const onShotCompleteRef = useRef(onShotComplete);

  useEffect(() => {
    onShotStartRef.current = onShotStart;
  }, [onShotStart]);

  useEffect(() => {
    onShotCompleteRef.current = onShotComplete;
  }, [onShotComplete]);

  // User input refs for 60fps smooth rendering (no React state updates during drag!)
  const isAimingRef = useRef(false);
  const aimAngleRef = useRef(0);
  const shotPowerRef = useRef(0);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  // DOM refs to update the Power Bar directly without React rendering cycles
  const powerHudRef = useRef<HTMLDivElement | null>(null);
  const powerBarRef = useRef<HTMLDivElement | null>(null);
  const powerTextRef = useRef<HTMLSpanElement | null>(null);

  // Particles & Animations
  const particlesRef = useRef<Particle[]>([]);
  const isRunningRef = useRef<boolean>(false);
  const isShootingRef = useRef<boolean>(false);

  // Keep ref in sync
  useEffect(() => {
    ballsRef.current = balls;
  }, [balls]);

  useEffect(() => {
    isMovableRef.current = isMovable;
  }, [isMovable]);

  // Pre-render static table background for high performance caching
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = TABLE_WIDTH;
    bgCanvas.height = TABLE_HEIGHT;
    const bgCtx = bgCanvas.getContext('2d');
    if (bgCtx) {
      drawTable(bgCtx);
    }
    bgCanvasRef.current = bgCanvas;
  }, [mode]);

  // Shot result tracker for current stroke
  const shotResultRef = useRef<ShotResult>({
    hitBallIds: [],
    cushionHitsCount: 0,
    cushionsHitList: [],
    opponentCueHit: false,
    pocketedBallIds: [],
    cueBallScratch: false,
  });

  // Reset shot results
  const resetShotResult = () => {
    shotResultRef.current = {
      hitBallIds: [],
      cushionHitsCount: 0,
      cushionsHitList: [],
      opponentCueHit: false,
      pocketedBallIds: [],
      cueBallScratch: false,
    };
  };

  // Spark generation on collision
  const createCollisionSparks = (x: number, y: number, color1: string, color2: string) => {
    const colors = [color1, color2, '#ffffff'];
    for (let i = 0; i < 8; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 2 + 1;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 1.0,
        life: 30 + Math.random() * 20,
      });
    }
  };

  // Audio context resume listener
  useEffect(() => {
    const unlockAudio = () => {
      billiardAudio.resume();
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
    window.addEventListener('click', unlockAudio);
    window.addEventListener('touchstart', unlockAudio);
    return () => {
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
  }, []);

  // Main game loop (Physics + Draw)
  useEffect(() => {
    let animationId: number;
    isRunningRef.current = true;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const loop = () => {
      if (!isRunningRef.current) return;

      // 1. Update Physics
      const ballsMoving = updatePhysics(
        ballsRef.current,
        mode,
        activeCueBallId,
        opponentCueBallId,
        shotResultRef.current
      );

      // Check shot transition
      if (isShootingRef.current && !ballsMoving) {
        isShootingRef.current = false;
        // Notify shot complete
        const finalResult = { ...shotResultRef.current };
        onShotCompleteRef.current(finalResult);
      }

      // Update particles
      particlesRef.current = particlesRef.current.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= 1 / p.life;
        return p.alpha > 0;
      });

      // 2. Draw - Use cached background image if available for fast rendering
      if (bgCanvasRef.current) {
        ctx.drawImage(bgCanvasRef.current, 0, 0);
      } else {
        drawTable(ctx);
      }
      drawBalls(ctx);
      drawParticles(ctx);

      // Find current cue ball from ref
      const currentCueBall = ballsRef.current.find((b) => b.id === activeCueBallId && !b.pocketed);

      // Draw aiming guides if aiming and movable
      if (isMovableRef.current && isAimingRef.current && currentCueBall) {
        drawAimingGuides(ctx, currentCueBall, aimAngleRef.current, shotPowerRef.current);
      }

      animationId = requestAnimationFrame(loop);
    };

    animationId = requestAnimationFrame(loop);

    return () => {
      isRunningRef.current = false;
      cancelAnimationFrame(animationId);
    };
  }, [mode, activeCueBallId, opponentCueBallId]);

  // Drawing Helpers
  function drawTable(ctx: CanvasRenderingContext2D) {
    ctx.clearRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

    // Outer Wooden Frame
    ctx.fillStyle = '#3a2010';
    ctx.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

    const feltColor = mode === 'pocket' ? '#1c6a38' : '#2b5ea3';
    const cushionColor = mode === 'pocket' ? '#134e27' : '#1b3f75';
    
    ctx.fillStyle = cushionColor;
    ctx.fillRect(
      CUSHION_WIDTH - 4,
      CUSHION_WIDTH - 4,
      TABLE_WIDTH - (CUSHION_WIDTH - 4) * 2,
      TABLE_HEIGHT - (CUSHION_WIDTH - 4) * 2
    );

    // Felt
    ctx.fillStyle = feltColor;
    ctx.fillRect(
      CUSHION_WIDTH,
      CUSHION_WIDTH,
      TABLE_WIDTH - CUSHION_WIDTH * 2,
      TABLE_HEIGHT - CUSHION_WIDTH * 2
    );

    // Cushion Inner borders/shadows
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 3;
    ctx.strokeRect(
      CUSHION_WIDTH,
      CUSHION_WIDTH,
      TABLE_WIDTH - CUSHION_WIDTH * 2,
      TABLE_HEIGHT - CUSHION_WIDTH * 2
    );

    // Diamonds
    ctx.fillStyle = '#d4af37';
    const drawDiamond = (x: number, y: number) => {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    };

    for (let i = 1; i <= 7; i++) {
      const x = CUSHION_WIDTH + ((TABLE_WIDTH - CUSHION_WIDTH * 2) * i) / 8;
      drawDiamond(x, CUSHION_WIDTH / 2);
      drawDiamond(x, TABLE_HEIGHT - CUSHION_WIDTH / 2);
    }
    for (let i = 1; i <= 3; i++) {
      const y = CUSHION_WIDTH + ((TABLE_HEIGHT - CUSHION_WIDTH * 2) * i) / 4;
      drawDiamond(CUSHION_WIDTH / 2, y);
      drawDiamond(TABLE_WIDTH - CUSHION_WIDTH / 2, y);
    }

    // Spots
    if (mode !== 'pocket') {
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      ctx.beginPath();
      ctx.arc(TABLE_WIDTH / 4, TABLE_HEIGHT / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(TABLE_WIDTH / 2, TABLE_HEIGHT / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc((TABLE_WIDTH * 3) / 4, TABLE_HEIGHT / 2, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pockets
    if (mode === 'pocket') {
      for (const pocket of POCKETS) {
        ctx.fillStyle = '#6b5321';
        ctx.beginPath();
        ctx.arc(pocket.x, pocket.y, pocket.radius + 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0a0a0a';
        ctx.beginPath();
        ctx.arc(pocket.x, pocket.y, pocket.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#222222';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  };

  const drawBalls = (ctx: CanvasRenderingContext2D) => {
    ballsRef.current.forEach((ball) => {
      if (ball.pocketed) return;

      ctx.save();
      ctx.globalAlpha = ball.opacity;

      ctx.beginPath();
      ctx.arc(ball.x + 2, ball.y + 2, ball.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fill();

      // 3D Ball Radial gradient
      const grad = ctx.createRadialGradient(
        ball.x - ball.radius * 0.3,
        ball.y - ball.radius * 0.3,
        ball.radius * 0.1,
        ball.x,
        ball.y,
        ball.radius
      );

      let baseColor = ball.color;
      let stripeColor = '#ffffff';

      if (mode === 'pocket' && ball.label) {
        const num = parseInt(ball.label);
        if (num >= 9 && num <= 15) {
          baseColor = '#ffffff';
          const stripeColors = [
            '#e6c300', '#0f358a', '#ab1111', '#3b0a5c', '#d6650b', '#1b6329', '#5e141a'
          ];
          stripeColor = stripeColors[(num - 9) % stripeColors.length];
        }
      }

      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.2, baseColor);
      grad.addColorStop(1, multiplyColor(baseColor, 0.4));

      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      if (mode === 'pocket' && ball.label) {
        const num = parseInt(ball.label);
        if (num >= 9 && num <= 15) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
          ctx.clip();

          ctx.fillStyle = stripeColor;
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ball.x - ball.radius * 1.1, ball.y, ball.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(ball.x + ball.radius * 1.1, ball.y, ball.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        }
      }

      if (mode !== 'pocket') {
        if (ball.type === 'cue') {
          ctx.beginPath();
          ctx.arc(ball.x + ball.radius * 0.2, ball.y - ball.radius * 0.2, 1.5, 0, Math.PI * 2);
          ctx.fillStyle = ball.color === '#ffffff' ? '#ab1111' : '#ffffff';
          ctx.fill();
        }
      } else if (ball.label) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ball.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#000000';
        ctx.font = `bold ${ball.radius * 0.65}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ball.label, ball.x, ball.y + 0.5);
      }

      ctx.strokeStyle = 'rgba(0,0,0,0.15)';
      ctx.lineWidth = 0.5;
      ctx.stroke();

      if (isMovable && ball.id === activeCueBallId) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ball.radius + 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
    });
  };

  const drawParticles = (ctx: CanvasRenderingContext2D) => {
    particlesRef.current.forEach((p) => {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  };


  const drawAimingGuides = (
    ctx: CanvasRenderingContext2D,
    currentCueBall: Ball,
    currentAngle: number,
    currentPower: number
  ) => {
    const segments = getAimLine(currentCueBall, ballsRef.current, currentAngle, mode);

    ctx.save();
    ctx.setLineDash([4, 4]);

    segments.forEach((seg, idx) => {
      ctx.strokeStyle = idx === 0 ? 'rgba(255, 255, 255, 0.75)' : 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.5;

      ctx.beginPath();
      ctx.moveTo(seg.start.x, seg.start.y);
      ctx.lineTo(seg.end.x, seg.end.y);
      ctx.stroke();

      if (seg.hitType === 'ball' && idx === 0) {
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(seg.end.x, seg.end.y, currentCueBall.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    ctx.restore();

    // Cue Stick
    const pullDistance = currentPower * 0.7;
    const stickLength = 180;
    const stickWidth = 4.5;
    
    ctx.save();
    ctx.translate(currentCueBall.x, currentCueBall.y);
    ctx.rotate(currentAngle + Math.PI);

    const startDist = currentCueBall.radius + 5 + pullDistance;

    ctx.fillStyle = '#f0f0f0';
    ctx.fillRect(startDist, -stickWidth / 2, 8, stickWidth);

    ctx.fillStyle = '#111111';
    ctx.fillRect(startDist + 8, -stickWidth / 2, 4, stickWidth);

    const shaftGrad = ctx.createLinearGradient(startDist + 12, 0, startDist + stickLength, 0);
    shaftGrad.addColorStop(0, '#ebd2b0');
    shaftGrad.addColorStop(0.7, '#cc9e62');
    shaftGrad.addColorStop(1, '#472f10');
    ctx.fillStyle = shaftGrad;
    ctx.beginPath();
    ctx.moveTo(startDist + 12, -stickWidth * 0.7);
    ctx.lineTo(startDist + stickLength, -stickWidth * 1.2);
    ctx.lineTo(startDist + stickLength, stickWidth * 1.2);
    ctx.lineTo(startDist + 12, stickWidth * 0.7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#222222';
    ctx.fillRect(startDist + stickLength - 60, -stickWidth * 1.1, 45, stickWidth * 2.2);

    ctx.restore();
  };

  const multiplyColor = (hex: string, factor: number) => {
    if (hex.startsWith('rgb')) return hex;
    const hexClean = hex.replace('#', '');
    const r = parseInt(hexClean.substring(0, 2), 16);
    const g = parseInt(hexClean.substring(2, 4), 16);
    const b = parseInt(hexClean.substring(4, 6), 16);

    const outR = Math.floor(r * factor);
    const outG = Math.floor(g * factor);
    const outB = Math.floor(b * factor);

    return `rgb(${outR}, ${outG}, ${outB})`;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isMovableRef.current) return;
    const currentCueBall = ballsRef.current.find((b) => b.id === activeCueBallId && !b.pocketed);
    if (!currentCueBall) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (TABLE_WIDTH / rect.width);
    const y = (e.clientY - rect.top) * (TABLE_HEIGHT / rect.height);

    isAimingRef.current = true;
    dragStartRef.current = { x: currentCueBall.x, y: currentCueBall.y };
    
    const angle = Math.atan2(currentCueBall.y - y, currentCueBall.x - x);
    aimAngleRef.current = angle;
    shotPowerRef.current = 0;
    
    if (powerHudRef.current) {
      powerHudRef.current.style.display = 'none';
    }

    canvas.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isAimingRef.current) return;
    const currentCueBall = ballsRef.current.find((b) => b.id === activeCueBallId && !b.pocketed);
    if (!currentCueBall) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (TABLE_WIDTH / rect.width);
    const y = (e.clientY - rect.top) * (TABLE_HEIGHT / rect.height);

    const dx = currentCueBall.x - x;
    const dy = currentCueBall.y - y;
    const dist = Math.hypot(dx, dy);

    const angle = Math.atan2(dy, dx);
    aimAngleRef.current = angle;

    const maxDragDist = 150;
    const power = Math.min((dist / maxDragDist) * 100, 100);
    shotPowerRef.current = power;

    // Direct DOM manipulation of the HUD overlay to achieve smooth 60fps
    if (powerHudRef.current && powerBarRef.current && powerTextRef.current) {
      if (power > 2) {
        powerHudRef.current.style.display = 'flex';
        powerBarRef.current.style.width = `${power}%`;
        powerTextRef.current.textContent = `${Math.round(power)}%`;
      } else {
        powerHudRef.current.style.display = 'none';
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isAimingRef.current) return;
    const currentCueBall = ballsRef.current.find((b) => b.id === activeCueBallId && !b.pocketed);
    if (!currentCueBall) return;

    isAimingRef.current = false;
    dragStartRef.current = null;
    canvasRef.current?.releasePointerCapture(e.pointerId);

    if (powerHudRef.current) {
      powerHudRef.current.style.display = 'none';
    }

    const power = shotPowerRef.current;
    const angle = aimAngleRef.current;

    if (power > 2) {
      // 44 velocity
      const maxVelocity = 44;
      const speed = (power / 100) * maxVelocity;

      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;

      setBalls((prevBalls) =>
        prevBalls.map((b) =>
          b.id === activeCueBallId ? { ...b, vx, vy } : b
        )
      );

      billiardAudio.playCueHit(power / 100);
      resetShotResult();
      isShootingRef.current = true;
      onShotStartRef.current();
    }

    shotPowerRef.current = 0;
  };

  return (
    <div className="relative w-full flex flex-col items-center">
      <div className="w-full max-w-4xl aspect-[2/1] rounded-lg overflow-hidden shadow-2xl border-4 border-amber-950 bg-amber-950">
        <canvas
          ref={canvasRef}
          width={TABLE_WIDTH}
          height={TABLE_HEIGHT}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="w-full h-full cursor-crosshair touch-none select-none"
        />
      </div>

      {/* Ref-controlled Power Indicator HUD (High Performance, No React render cycles) */}
      <div 
        ref={powerHudRef}
        style={{ display: 'none' }}
        className="absolute bottom-4 flex flex-col items-center bg-black/70 backdrop-blur-md px-4 py-2 rounded-full border border-white/10 text-white select-none pointer-events-none transition-opacity duration-200"
      >
        <div className="text-xs font-semibold uppercase tracking-wider text-amber-400">Power</div>
        <div className="flex items-center gap-2 mt-1">
          <div className="w-32 h-2 bg-white/20 rounded-full overflow-hidden">
            <div 
              ref={powerBarRef}
              className="h-full bg-gradient-to-r from-amber-500 to-red-500 rounded-full transition-all duration-75"
              style={{ width: '0%' }}
            />
          </div>
          <span ref={powerTextRef} className="text-sm font-bold font-mono">0%</span>
        </div>
      </div>
    </div>
  );
};
