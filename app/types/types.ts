export type GameMode = '3-cushion' | '4-ball' | 'pocket';

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  type: 'cue' | 'object';
  label?: string; // numbers for pocket balls
  pocketed: boolean;
  opacity: number; // For pocketing transition effect
  mass: number;
}

export interface GameState {
  mode: GameMode;
  score: number; // 득점 횟수 또는 포켓에 넣은 공의 개수
  cushionHitsCount: number; // 현재 샷에서의 쿠션 충돌 횟수
  cushionsHitList: string[];
  hitBallsThisTurn: number[];
  opponentCueHit: boolean;
  pocketedThisTurn: number[];
  cueBallScratch: boolean;
  foulReason: string | null;
  isGameOver: boolean;
  gameCleared: boolean; // 성공적으로 3회 득점/포켓 완료했는지 여부
  message: string;
  hasStarted: boolean; // 타이머 시작을 위한 첫 격발 감지 여부
  elapsedTime: number; // 소요 시간 (밀리초 또는 초 단위)
  isTimerRunning: boolean;
  targetScore: number; // 목표치 (3구/4구: 3, 포켓볼: 3)
}

export const TABLE_WIDTH = 800;
export const TABLE_HEIGHT = 400;
export const BALL_RADIUS_3_4_BALL = 12.5; // Slightly larger for carom
export const BALL_RADIUS_POCKET = 11; // Slightly smaller for pocket
export const CUSHION_WIDTH = 25;
