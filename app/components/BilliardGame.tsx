'use client';

import React, { useState, useEffect, useRef } from 'react';
import { GameMode, GameState, Ball, TABLE_WIDTH, TABLE_HEIGHT, BALL_RADIUS_3_4_BALL, BALL_RADIUS_POCKET, CUSHION_WIDTH } from '../types/types';
import { GameCanvas } from './GameCanvas';
import { ShotResult } from '../utils/physics';
import { billiardAudio } from '../utils/audio';
const GOOGLE_SHEET_URL = '/api/sheet';

interface RecordItem {
  id: number;
  name: string;
  mode: GameMode;
  time: number;
  date: string;
}

// Helper to initialize balls based on the selected mode
function getRandomPosition(balls: Ball[], radius: number): { x: number; y: number } {
  const minX = CUSHION_WIDTH + radius * 2.5;
  const maxX = TABLE_WIDTH - CUSHION_WIDTH - radius * 2.5;
  const minY = CUSHION_WIDTH + radius * 2.5;
  const maxY = TABLE_HEIGHT - CUSHION_WIDTH - radius * 2.5;

  let attempts = 0;
  while (attempts < 300) {
    const x = minX + Math.random() * (maxX - minX);
    const y = minY + Math.random() * (maxY - minY);

    let overlap = false;
    for (const b of balls) {
      if (Math.hypot(b.x - x, b.y - y) < (b.radius + radius) * 2.5) {
        overlap = true;
        break;
      }
    }

    if (!overlap) {
      return { x, y };
    }
    attempts++;
  }
  return { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT / 2 };
}

function getInitialBalls(mode: GameMode): Ball[] {
  const balls: Ball[] = [];

  if (mode === '3-cushion') {
    const r = BALL_RADIUS_3_4_BALL;
    const pos1 = getRandomPosition(balls, r);
    balls.push({
      id: 1,
      x: pos1.x,
      y: pos1.y,
      vx: 0,
      vy: 0,
      radius: r,
      color: '#ffffff',
      type: 'cue',
      mass: 1.0,
      pocketed: false,
      opacity: 1,
    });
    const pos2 = getRandomPosition(balls, r);
    balls.push({
      id: 2,
      x: pos2.x,
      y: pos2.y,
      vx: 0,
      vy: 0,
      radius: r,
      color: '#fcd34d',
      type: 'cue',
      mass: 1.0,
      pocketed: false,
      opacity: 1,
    });
    const pos3 = getRandomPosition(balls, r);
    balls.push({
      id: 3,
      x: pos3.x,
      y: pos3.y,
      vx: 0,
      vy: 0,
      radius: r,
      color: '#d62222',
      type: 'object',
      mass: 1.0,
      pocketed: false,
      opacity: 1,
    });
  } else if (mode === '4-ball') {
    const r = BALL_RADIUS_3_4_BALL;
    const pos1 = getRandomPosition(balls, r);
    balls.push({
      id: 1,
      x: pos1.x,
      y: pos1.y,
      vx: 0,
      vy: 0,
      radius: r,
      color: '#ffffff',
      type: 'cue',
      mass: 1.0,
      pocketed: false,
      opacity: 1,
    });
    const pos2 = getRandomPosition(balls, r);
    balls.push({
      id: 2,
      x: pos2.x,
      y: pos2.y,
      vx: 0,
      vy: 0,
      radius: r,
      color: '#fcd34d',
      type: 'cue',
      mass: 1.0,
      pocketed: false,
      opacity: 1,
    });
    const pos3 = getRandomPosition(balls, r);
    balls.push({
      id: 3,
      x: pos3.x,
      y: pos3.y,
      vx: 0,
      vy: 0,
      radius: r,
      color: '#d62222',
      type: 'object',
      mass: 1.0,
      pocketed: false,
      opacity: 1,
    });
    const pos4 = getRandomPosition(balls, r);
    balls.push({
      id: 4,
      x: pos4.x,
      y: pos4.y,
      vx: 0,
      vy: 0,
      radius: r,
      color: '#d62222',
      type: 'object',
      mass: 1.0,
      pocketed: false,
      opacity: 1,
    });
  } else {
    const r = BALL_RADIUS_POCKET;
    const pos0 = getRandomPosition(balls, r);
    balls.push({
      id: 0,
      x: pos0.x,
      y: pos0.y,
      vx: 0,
      vy: 0,
      radius: r,
      color: '#ffffff',
      type: 'cue',
      mass: 1.0,
      pocketed: false,
      opacity: 1,
    });

    const ballColors = [
      '#e6c300', '#0f358a', '#ab1111', '#3b0a5c', '#d6650b', '#1b6329', '#5e141a',
      '#111111',
      '#e6c300', '#0f358a', '#ab1111', '#3b0a5c', '#d6650b', '#1b6329', '#5e141a',
    ];

    for (let num = 1; num <= 15; num++) {
      const pos = getRandomPosition(balls, r);
      balls.push({
        id: num,
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: r,
        color: ballColors[num - 1],
        type: 'object',
        label: num.toString(),
        mass: 1.0,
        pocketed: false,
        opacity: 1,
      });
    }
  }

  return balls;
}

export const BilliardGame: React.FC = () => {
  const [mode, setMode] = useState<GameMode>('3-cushion');
  const [balls, setBalls] = useState<Ball[]>([]);
  const [isMovable, setIsMovable] = useState(true);
  const [logs, setLogs] = useState<string[]>([]);
  const [muted, setMuted] = useState(false);

  // Player Name Setup
  const [playerName, setPlayerName] = useState('');
  const [isNameEntered, setIsNameEntered] = useState(false);
  const [inputName, setInputName] = useState('');

  // Leaderboard lists
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [activeRightTab, setActiveRightTab] = useState<'logs' | 'leaderboard'>('leaderboard');

  // Timer state
  const [elapsedTime, setElapsedTime] = useState(0);
  const elapsedTimeRef = useRef(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const isSavingRef = useRef(false); // 이중 저장 방지 플래그

  const [gameState, setGameState] = useState<GameState>({
    mode: '3-cushion',
    score: 0,
    cushionHitsCount: 0,
    cushionsHitList: [],
    hitBallsThisTurn: [],
    opponentCueHit: false,
    pocketedThisTurn: [],
    cueBallScratch: false,
    foulReason: null,
    isGameOver: false,
    gameCleared: false,
    message: '첫 번째 샷을 치면 타이머가 가동됩니다.',
    hasStarted: false,
    elapsedTime: 0,
    isTimerRunning: false,
    targetScore: 1,
  });

  const syncRecords = async () => {
    let localRecs: RecordItem[] = [];
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('billiard_records_v1');
      if (saved) {
        try {
          localRecs = JSON.parse(saved);
        } catch (e) {
          console.error(e);
        }
      }
    }
    setRecords(localRecs);

    try {
      const response = await fetch(GOOGLE_SHEET_URL);
      if (response.ok) {
        const remoteRecs = await response.json();
        if (Array.isArray(remoteRecs)) {
          const formattedRemote: RecordItem[] = remoteRecs.map((r: any, index: number) => ({
            id: r.id || (Date.now() - index * 1000),
            name: r.name || r.Name || 'Anonymous',
            mode: r.mode || r.Mode || '3-cushion',
            time: parseFloat(r.time || r.Time || '0'),
            date: r.date || r.Date || ''
          }));

          // 스프레드시트 기록을 기준으로 정렬하여 덮어씌웁니다. (로컬 단독 기록은 무시)
          formattedRemote.sort((a, b) => a.time - b.time);
          setRecords(formattedRemote);
          localStorage.setItem('billiard_records_v1', JSON.stringify(formattedRemote));
        }
      }
    } catch (error) {
      console.error('Failed to sync with Google Sheet:', error);
    }
  };

  // Load records from LocalStorage and sync with Google Sheets on mount and name entered
  useEffect(() => {
    syncRecords();
  }, [isNameEntered]);

  // Clean timer on unmount
  useEffect(() => {
    return () => stopTimer();
  }, []);

  // Re-initialize game on mode change (if name is entered)
  useEffect(() => {
    if (isNameEntered) {
      resetGame(mode);
    }
  }, [mode, isNameEntered]);

  const startTimer = () => {
    if (timerRef.current) return;
    timerRef.current = setInterval(() => {
      elapsedTimeRef.current = parseFloat((elapsedTimeRef.current + 0.1).toFixed(1));
      setElapsedTime(elapsedTimeRef.current);
    }, 100);
    setGameState((prev) => ({
      ...prev,
      hasStarted: true,
      isTimerRunning: true,
    }));
  };

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setGameState((prev) => ({
      ...prev,
      isTimerRunning: false,
    }));
  };

  const resetGame = (newMode: GameMode) => {
    stopTimer();
    isSavingRef.current = false; // 게임 리셋 시 저장 플래그 초기화
    elapsedTimeRef.current = 0;
    setElapsedTime(0);
    const freshBalls = getInitialBalls(newMode);
    setBalls(freshBalls);
    setIsMovable(true);

    const target = newMode === 'pocket' ? 3 : 1;

    setGameState({
      mode: newMode,
      score: 0,
      cushionHitsCount: 0,
      cushionsHitList: [],
      hitBallsThisTurn: [],
      opponentCueHit: false,
      pocketedThisTurn: [],
      cueBallScratch: false,
      foulReason: null,
      isGameOver: false,
      gameCleared: false,
      message: `게임 준비 완료 (${newMode === '3-cushion' ? '3구' : newMode === '4-ball' ? '4구' : '포켓볼'}). 샷을 치면 타이머가 작동합니다!`,
      hasStarted: false,
      elapsedTime: 0,
      isTimerRunning: false,
      targetScore: target,
    });
    setLogs([`타임어택 초기화: ${newMode === '3-cushion' ? '3구 (목표: 1회)' : newMode === '4-ball' ? '4구 (목표: 1회)' : '포켓볼 (목표: 3개)'}`]);
  };

  const activeCueBallId = mode === 'pocket' ? 0 : 1;
  const opponentCueBallId = mode === 'pocket' ? null : 2;

  const handleShotStart = () => {
    setIsMovable(false);
    if (!gameState.hasStarted) {
      startTimer();
      setLogs((prev) => ['⏱️ 타이머 작동 시작!', ...prev]);
    }
    setGameState((prev) => ({
      ...prev,
      message: '공이 구르고 있습니다...',
    }));
  };

  const handleShotComplete = (result: ShotResult) => {
    let scoreGained = 0;
    let isFoul = false;
    let penaltyTime = 0;
    let logMsg = '';
    let foulText = '';

    if (mode === '3-cushion') {
      const hitBoth = result.hitBallIds.includes(2) && result.hitBallIds.includes(3);
      const threeCushions = result.cushionHitsCount >= 3;

      if (hitBoth && threeCushions) {
        scoreGained = 1;
        logMsg = `득점 성공! (쿠션 ${result.cushionHitsCount}회 접촉 후 양쪽 목적구 타격)`;
      } else {
        logMsg = `득점 실패. `;
        if (!hitBoth) {
          logMsg += `두 목적구를 모두 맞추지 못함. `;
        } else if (!threeCushions) {
          logMsg += `쿠션 접촉 횟수 부족 (${result.cushionHitsCount}/3). `;
        }
      }
    } else if (mode === '4-ball') {
      const redBallsHit = result.hitBallIds.filter(id => id === 3 || id === 4).length;

      if (result.opponentCueHit) {
        isFoul = true;
        penaltyTime = 5.0;
        foulText = '황색구 접촉 파울! (패널티 시간 +5.0초)';
        logMsg = `파울! 노란색 적구 충돌 (${foulText})`;
      } else if (redBallsHit === 2) {
        scoreGained = 1;
        logMsg = `득점 성공! 두 적구를 모두 맞췄습니다.`;
      } else {
        logMsg = `득점 실패. 목적구 2개를 모두 맞추지 못했습니다.`;
      }
    } else if (mode === 'pocket') {
      if (result.cueBallScratch) {
        isFoul = true;
        penaltyTime = 5.0;
        foulText = '수구 스크래치! (패널티 시간 +5.0초)';
        logMsg = `파울! 수구 포켓인 (${foulText})`;

        setBalls((prev) =>
          prev.map((b) =>
            b.id === 0
              ? {
                  ...b,
                  x: TABLE_WIDTH / 4,
                  y: TABLE_HEIGHT / 2,
                  vx: 0,
                  vy: 0,
                  pocketed: false,
                  opacity: 1,
                }
              : b
          )
        );
      } else {
        const validPocketed = result.pocketedBallIds.filter(id => id !== 0).length;
        if (validPocketed > 0) {
          scoreGained = validPocketed;
          logMsg = `포켓 성공! 공 ${validPocketed}개를 넣었습니다.`;
        } else {
          logMsg = `포켓 성공한 공이 없습니다.`;
        }
      }
    }

    // 패널티 시간이 있다면 바로 누적 반영
    let finalElapsedTime = elapsedTimeRef.current;
    if (penaltyTime > 0) {
      finalElapsedTime += penaltyTime;
      elapsedTimeRef.current = finalElapsedTime;
      setElapsedTime(finalElapsedTime);
    }

    const newScore = gameState.score + scoreGained;
    const targetScore = gameState.targetScore;
    const cleared = newScore >= targetScore;

    // 클리어 여부에 따른 상태 분기 및 부수효과 처리 (React 상태 업데이트 외부에서 실행)
    if (cleared) {
      stopTimer();
      saveRecord(playerName, mode, finalElapsedTime);
      
      const finalMsg = `🎉 게임 클리어! 최종 시간: ${formatTime(finalElapsedTime)}`;
      setGameState((prev) => ({
        ...prev,
        score: newScore,
        gameCleared: true,
        isGameOver: true,
        foulReason: isFoul ? foulText : null,
        message: finalMsg,
      }));
    } else {
      const finalMsg = isFoul 
        ? `파울 발생: ${foulText} (목표: ${newScore}/${targetScore})`
        : `대기 중... (목표 득점: ${newScore}/${targetScore})`;

      setGameState((prev) => ({
        ...prev,
        score: newScore,
        gameCleared: false,
        foulReason: isFoul ? foulText : null,
        message: finalMsg,
      }));
    }

    if (logMsg) {
      setLogs((prev) => [logMsg, ...prev]);
    }

    setIsMovable(!gameState.gameCleared && !scoreGained && !isFoul ? true : !gameState.gameCleared);
    
    setTimeout(() => {
      setGameState((prev) => {
        if (prev.gameCleared) return prev;
        setIsMovable(true);
        return {
          ...prev,
          message: `격발 준비 완료! (현재 득점: ${prev.score}/${prev.targetScore})`,
        };
      });
    }, 400);
  };

  const saveRecord = async (name: string, currentMode: GameMode, time: number) => {
    if (typeof window === 'undefined') return;
    // 이중 저장 방지: 이미 저장 중이면 즉시 종료
    if (isSavingRef.current) return;
    isSavingRef.current = true;

    const now = new Date();
    const formattedDate = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;

    const newRecord: RecordItem = {
      id: Date.now(),
      name: name || 'Anonymous',
      mode: currentMode,
      time: parseFloat(time.toFixed(1)),
      date: formattedDate
    };

    const saved = localStorage.getItem('billiard_records_v1');
    const existing: RecordItem[] = saved ? JSON.parse(saved) : [];
    const updated = [newRecord, ...existing];
    
    localStorage.setItem('billiard_records_v1', JSON.stringify(updated));
    setRecords(updated);
    setActiveRightTab('leaderboard'); // Switch to leaderboard to show result

    try {
      const response = await fetch(GOOGLE_SHEET_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(newRecord)
      });
      if (response.ok) {
        console.log('Successfully saved to Google Sheets');
      } else {
        console.warn('Failed to save to Google Sheets, response status:', response.status);
      }
    } catch (e) {
      console.error('Failed to post to Google Sheets:', e);
    } finally {
      isSavingRef.current = false;
    }
  };

  const handleMuteToggle = () => {
    const isMuted = billiardAudio.toggleMute();
    setMuted(isMuted);
  };

  const handleStartSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputName.trim() === '') return;
    setPlayerName(inputName.trim());
    setIsNameEntered(true);
  };

  const formatTime = (timeInSeconds: number) => {
    const mins = Math.floor(timeInSeconds / 60);
    const secs = Math.floor(timeInSeconds % 60);
    const tenths = Math.floor((timeInSeconds % 1) * 10);
    const minsStr = mins < 10 ? `0${mins}` : `${mins}`;
    const secsStr = secs < 10 ? `0${secs}` : `${secs}`;
    return `${minsStr}:${secsStr}.${tenths}`;
  };

  // Filter and sort records for Leaderboard
  const filteredRecords = records
    .filter((r) => r.mode === mode)
    .sort((a, b) => a.time - b.time)
    .slice(0, 5); // top 5

  // 1. Welcome Name Input Screen
  if (!isNameEntered) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[80vh] w-full px-4 text-zinc-100 select-none">
        <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
          <div className="absolute inset-0 bg-amber-500/5 pointer-events-none" />
          
          <div className="text-center mb-8">
            <span className="text-4xl block mb-2">🎱</span>
            <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-amber-400 via-amber-200 to-amber-500 bg-clip-text text-transparent">
              Billiards Time Attack
            </h1>
            <p className="mt-2 text-xs text-zinc-400">
              최대한 신속하게 당구 목표를 클리어하는 타임어택 도전입니다!
            </p>
          </div>

          <form onSubmit={handleStartSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-semibold text-zinc-300 mb-2">
                플레이어 닉네임 입력
              </label>
              <input
                type="text"
                autoFocus
                placeholder="예: 당구마스터, Player 1"
                value={inputName}
                onChange={(e) => setInputName(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl py-3 px-4 text-white focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 font-medium transition-all text-center"
                maxLength={12}
              />
            </div>

            <button
              type="submit"
              disabled={inputName.trim() === ''}
              className="w-full bg-gradient-to-r from-amber-500 to-yellow-500 text-black py-3.5 rounded-xl font-bold hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 disabled:pointer-events-none shadow-lg text-sm"
            >
              도전장 입장하기
            </button>
          </form>

          {/* Quick rules preview */}
          <div className="mt-8 pt-6 border-t border-white/5 text-[11px] text-zinc-500 leading-relaxed text-center">
            3구 (쓰리쿠션 1회성공) / 4구 (적구2개 1회성공) / 포켓볼 (아무공 3개 넣기)
          </div>
        </div>
      </div>
    );
  }

  // 2. Active Game HUD & Screen
  return (
    <div className="flex flex-col items-center w-full max-w-6xl mx-auto px-4 py-8 select-none">
      
      {/* Dynamic Header */}
      <header className="w-full text-center mb-8 bg-zinc-900 rounded-2xl p-6 border border-zinc-800 shadow-lg relative overflow-hidden">
        <h1 className="text-4xl font-extrabold tracking-tight bg-gradient-to-r from-amber-400 via-amber-200 to-amber-500 bg-clip-text text-transparent sm:text-5xl">
          Billiards Time Attack
        </h1>
        <p className="mt-2 text-zinc-300 max-w-lg mx-auto text-sm">
          도전자: <span className="text-amber-400 font-bold">{playerName}</span> 님 | 가장 빠른 속도로 당구를 완료하세요!
        </p>

        {/* Global Controls & Mode Switcher */}
        <div className="flex flex-wrap items-center justify-center gap-4 mt-6">
          <div className="flex bg-zinc-900/60 p-1 rounded-xl border border-white/10">
            {(['3-cushion', '4-ball', 'pocket'] as GameMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 uppercase ${
                  mode === m
                    ? 'bg-amber-500 text-black shadow-md'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {m === '3-cushion' ? '3구 (3-Cushion)' : m === '4-ball' ? '4구 (4-Ball)' : '포켓볼 (Pocket)'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => resetGame(mode)}
              className="bg-white/10 hover:bg-white/20 border border-white/10 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all shadow-sm"
            >
              다시 시작
            </button>
            <button
              onClick={() => {
                stopTimer();
                setIsNameEntered(false);
                setPlayerName('');
                setInputName('');
              }}
              className="bg-white/10 hover:bg-white/20 border border-white/10 px-4 py-2 rounded-xl text-sm font-semibold text-zinc-400 transition-all shadow-sm"
            >
              닉네임 변경
            </button>
            <button
              onClick={handleMuteToggle}
              className={`p-2.5 rounded-xl border transition-all ${
                muted
                  ? 'bg-red-500/20 border-red-500/30 text-red-400'
                  : 'bg-white/10 border-white/10 hover:bg-white/20 text-white'
              }`}
            >
              {muted ? (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Grid: Game View & Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 w-full items-start">
        
        {/* Left Side: Stopwatch & Progress */}
        <div className="lg:col-span-1 flex flex-col gap-6 w-full">
          {/* LCD Digital Stopwatch */}
          <div className="bg-zinc-950 border-2 border-zinc-800 rounded-2xl p-6 shadow-2xl flex flex-col items-center relative overflow-hidden">
            <div className="absolute inset-0 bg-green-500/5 pointer-events-none" />
            <h3 className="text-xs font-bold tracking-wider uppercase text-zinc-500 mb-2">ELAPSED TIME</h3>
            <div className="text-4xl font-extrabold font-mono text-green-400 drop-shadow-[0_0_8px_rgba(74,222,128,0.5)]">
              {formatTime(elapsedTime)}
            </div>
            <div className="mt-3 text-[10px] text-zinc-400 font-semibold tracking-widest flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${gameState.isTimerRunning ? 'bg-green-500 animate-ping' : 'bg-red-500'}`} />
              {gameState.isTimerRunning ? 'TIMER RUNNING' : 'TIMER READY'}
            </div>
          </div>

          {/* Target Score & Goal Check */}
          <div className="bg-zinc-900 rounded-2xl p-6 border border-zinc-800 shadow-md flex flex-col items-center text-center">
            <h3 className="text-sm font-semibold tracking-wider uppercase text-amber-400 mb-3">클리어 조건</h3>
            
            <div className="w-full bg-zinc-900/40 border border-white/5 p-4 rounded-xl">
              <div className="text-xs text-zinc-400 font-medium">현재 진행 상황</div>
              <div className="flex items-baseline justify-center gap-1.5 mt-2">
                <span className="text-4xl font-extrabold font-mono text-white">{gameState.score}</span>
                <span className="text-zinc-500 text-sm">/ {gameState.targetScore} {mode === 'pocket' ? '개' : '회'}</span>
              </div>
              <div className="w-full bg-white/10 h-1.5 rounded-full mt-3 overflow-hidden">
                <div 
                  className="bg-amber-500 h-full transition-all duration-300"
                  style={{ width: `${(gameState.score / gameState.targetScore) * 100}%` }}
                />
              </div>
            </div>

            <div className="mt-4 text-xs text-zinc-400 leading-relaxed font-medium">
              {mode === '3-cushion' && `3쿠션을 만족하는 득점을 ${gameState.targetScore}번 성공시키면 클리어 됩니다.`}
              {mode === '4-ball' && `노란공을 치지 않고 적구 2개를 맞추는 득점을 ${gameState.targetScore}번 성공시키면 클리어 됩니다.`}
              {mode === 'pocket' && `목적구 아무거나 총 ${gameState.targetScore}개를 포켓에 넣으면 클리어 됩니다.`}
            </div>
          </div>
        </div>

        {/* Center/Right Side: Game Area (Canvas) */}
        <div className="lg:col-span-3 flex flex-col gap-6">
          {/* Game Canvas Container */}
          <div className="bg-zinc-900/50 rounded-3xl p-6 border border-zinc-800/80 shadow-2xl relative">
            
            {/* Status Messages */}
            <div className="flex justify-between items-center mb-4 text-sm font-semibold tracking-wide text-zinc-300">
              <span className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${gameState.gameCleared ? 'bg-green-500' : 'bg-amber-500 animate-pulse'}`} />
                {gameState.message}
              </span>
              <span className="text-amber-400 font-mono text-xs uppercase">
                {mode === '3-cushion' ? '3구 타임어택' : mode === '4-ball' ? '4구 타임어택' : '포켓볼 타임어택'}
              </span>
            </div>

            {/* Game Canvas */}
            <div className="relative">
              <GameCanvas
                mode={mode}
                balls={balls}
                setBalls={setBalls}
                activeCueBallId={activeCueBallId}
                opponentCueBallId={opponentCueBallId}
                gameState={gameState}
                onShotStart={handleShotStart}
                onShotComplete={handleShotComplete}
                isMovable={isMovable && !gameState.gameCleared}
              />

              {/* Game Clear Overlay Modal */}
              {gameState.gameCleared && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/95 rounded-lg p-6 border-4 border-amber-500/40 text-center animate-fade-in z-20">
                  <span className="text-6xl mb-2 animate-bounce">🏆</span>
                  <h2 className="text-3xl font-extrabold text-amber-400 uppercase tracking-widest drop-shadow-lg">
                    Challenge Cleared!
                  </h2>
                  <p className="text-sm text-zinc-300 mt-2 font-medium">
                    도전자 <span className="text-amber-400 font-bold">{playerName}</span> 님, 축하합니다!
                  </p>
                  
                  <div className="my-6 bg-zinc-900 border border-white/10 px-8 py-4 rounded-xl">
                    <span className="text-xs text-zinc-500 uppercase tracking-wider block font-bold">최종 기록</span>
                    <span className="text-4xl font-extrabold font-mono text-green-400 tracking-tight">
                      {formatTime(elapsedTime)}
                    </span>
                  </div>

                  <button
                    onClick={() => resetGame(mode)}
                    className="bg-gradient-to-r from-amber-500 to-yellow-500 text-black px-8 py-3 rounded-xl font-bold hover:scale-105 active:scale-95 transition-all shadow-lg text-sm"
                  >
                    다시 도전하기
                  </button>
                </div>
              )}
            </div>

            {/* Interactive Control Help */}
            <div className="mt-4 text-center text-xs text-zinc-400 flex items-center justify-center gap-6">
              <span>🖱️ <strong>드래그</strong>: 수구(흰공) 조절 및 샷 세기</span>
              <span>🚀 마우스를 놓아 슈팅</span>
            </div>
          </div>

          {/* Bottom Grid: Instructions & Log/Leaderboard Tabs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Rule Guidelines */}
            <div className="bg-zinc-900 rounded-2xl p-5 border border-zinc-800 shadow-md">
              <h3 className="text-sm font-bold tracking-wider uppercase text-amber-400 mb-3">1인용 규칙 가이드</h3>
              <ul className="text-xs text-zinc-300 space-y-2 list-disc list-inside">
                {mode === '3-cushion' && (
                  <>
                    <li>플레이어는 항상 <strong>흰공</strong>을 칩니다. (공 위치는 매판 무작위로 배치)</li>
                    <li>수구(흰공)로 노란공과 빨간공을 다 맞추고, 맞추기 전 최소 <strong>3회 이상 쿠션</strong>에 튕겨야 점수가 오릅니다.</li>
                    <li>목표 점수 <strong>1점</strong>을 달성하면 게임이 클리어됩니다.</li>
                  </>
                )}
                {mode === '4-ball' && (
                  <>
                    <li>플레이어는 항상 <strong>흰공</strong>을 칩니다. (공 위치는 매판 무작위로 배치)</li>
                    <li>수구(흰공)로 <strong>빨간공 2개</strong>를 모두 맞추면 득점합니다.</li>
                    <li><strong>노란공을 칠 경우 파울</strong>이 선언되며 <strong>패널티 시간 +5초</strong>가 추가됩니다.</li>
                    <li>목표 점수 <strong>1점</strong>을 달성하면 게임이 클리어됩니다.</li>
                  </>
                )}
                {mode === 'pocket' && (
                  <>
                    <li>플레이어는 <strong>흰공</strong>으로 목적구를 포켓시킵니다. (공 위치는 매판 무작위로 배치)</li>
                    <li>아무 번호판 목적구(1-15번) 상관없이 총 <strong>3개</strong>를 넣으면 바로 클리어됩니다.</li>
                    <li>수구(흰공)가 구멍에 빠지면(스크래치) <strong>패널티 시간 +5초</strong>가 추가되며 수구가 리셋됩니다.</li>
                  </>
                )}
              </ul>
            </div>

            {/* Tabbed Panel: Logs & Leaderboard */}
            <div className="bg-zinc-900 rounded-2xl p-5 border border-zinc-800 shadow-md flex flex-col h-[230px]">
              <div className="flex border-b border-white/5 mb-3">
                <button
                  onClick={() => setActiveRightTab('leaderboard')}
                  className={`flex-1 pb-2 text-sm font-bold uppercase tracking-wider transition-colors ${
                    activeRightTab === 'leaderboard'
                      ? 'text-amber-400 border-b-2 border-amber-500'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  🏆 명예의 전당 (Top 5)
                </button>
                <button
                  onClick={() => setActiveRightTab('logs')}
                  className={`flex-1 pb-2 text-sm font-bold uppercase tracking-wider transition-colors ${
                    activeRightTab === 'logs'
                      ? 'text-amber-400 border-b-2 border-amber-500'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  ⏱️ 경기 로그
                </button>
              </div>

              {activeRightTab === 'leaderboard' ? (
                <div className="flex-1 overflow-y-auto pr-1">
                  {filteredRecords.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-zinc-500 italic">
                      아직 등록된 기록이 없습니다. 첫 클리어에 도전하세요!
                    </div>
                  ) : (
                    <table className="w-full text-left font-mono text-xs text-zinc-300">
                      <thead>
                        <tr className="border-b border-white/5 text-zinc-500 font-bold uppercase text-[10px]">
                          <th className="py-1.5">순위</th>
                          <th className="py-1.5">도전자</th>
                          <th className="py-1.5 text-right">기록</th>
                          <th className="py-1.5 text-right">일시</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRecords.map((rec, idx) => (
                          <tr 
                            key={rec.id} 
                            className={`border-b border-white/5 last:border-0 ${
                              rec.name === playerName ? 'bg-amber-500/10 text-amber-300 font-semibold' : ''
                            }`}
                          >
                            <td className="py-1.5 font-bold">{idx + 1}위</td>
                            <td className="py-1.5 truncate max-w-[100px]">{rec.name}</td>
                            <td className="py-1.5 text-right text-green-400 font-bold">{formatTime(rec.time)}</td>
                            <td className="py-1.5 text-right text-zinc-500 text-[10px]">{rec.date}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-1.5 pr-2 font-mono text-xs scrollbar-thin scrollbar-thumb-white/10">
                  {logs.map((log, idx) => (
                    <div key={idx} className={`${idx === 0 ? 'text-white font-semibold' : 'text-zinc-400'}`}>
                      ⏱️ {log}
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        </div>

      </div>
    </div>
  );
};
