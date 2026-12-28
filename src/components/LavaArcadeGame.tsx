import { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, Play, RotateCcw } from 'lucide-react';
import type { GameTelemetry, LavaMood } from '../types';

interface LavaArcadeGameProps {
  onTelemetry: (t: GameTelemetry) => void;
  onReaction: (mood: LavaMood) => void;
}

interface Entity {
  x: number;
  y: number;
  vy: number;
  radius: number;
  kind: 'ember' | 'gold' | 'spike';
  rot: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const HIGH_SCORE_KEY = 'ibock_lava_highscore_v1';

export function LavaArcadeGame({ onTelemetry, onReaction }: LavaArcadeGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'gameover'>('ready');
  const [hud, setHud] = useState<GameTelemetry>(() => ({
    active: true,
    score: 0,
    highScore: Number(localStorage.getItem(HIGH_SCORE_KEY) || 0),
    lives: 3,
    combo: 0,
    level: 1,
    lastEvent: 'جاهز للبدء',
  }));

  const stateRef = useRef({
    running: false,
    paddleX: 0.5,
    targetPaddleX: 0.5,
    score: 0,
    highScore: Number(localStorage.getItem(HIGH_SCORE_KEY) || 0),
    lives: 3,
    combo: 0,
    level: 1,
    spawnTimer: 0,
    entities: [] as Entity[],
    particles: [] as Particle[],
    keys: { left: false, right: false },
    shake: 0,
  });

  const emitHud = useCallback(
    (eventText: string, active = true) => {
      const s = stateRef.current;
      const next: GameTelemetry = {
        active,
        score: s.score,
        highScore: s.highScore,
        lives: s.lives,
        combo: s.combo,
        level: s.level,
        lastEvent: eventText,
      };
      setHud(next);
      onTelemetry(next);
    },
    [onTelemetry]
  );

  const startGame = useCallback(() => {
    const s = stateRef.current;
    s.running = true;
    s.score = 0;
    s.lives = 3;
    s.combo = 0;
    s.level = 1;
    s.spawnTimer = 0.2;
    s.entities = [];
    s.particles = [];
    s.paddleX = 0.5;
    s.targetPaddleX = 0.5;
    s.shake = 0;
    setPhase('playing');
    onReaction('gaming');
    emitHud('بدأت الجولة! اجمع الجمر وتفادى الصخور الحادة.', true);
  }, [emitHud, onReaction]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') stateRef.current.keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') stateRef.current.keys.right = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') stateRef.current.keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') stateRef.current.keys.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    let resizeRafId = 0;
    let lastW = 0;
    let lastH = 0;
    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(300, Math.round(parent.clientWidth));
      const h = Math.max(240, Math.round(parent.clientHeight));
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(resize);
    });
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const spawnBurst = (x: number, y: number, color: string, count = 12) => {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 55 + Math.random() * 140;
        stateRef.current.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 25,
          life: 0.4 + Math.random() * 0.35,
          color,
        });
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const s = stateRef.current;

      const w = canvas.clientWidth || 500;
      const h = canvas.clientHeight || 360;

      // Clear background with subtle obsidian gradient
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0C0A09');
      bg.addColorStop(0.7, '#16110E');
      bg.addColorStop(1, '#26140D');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle volcanic grid lines
      ctx.strokeStyle = 'rgba(255, 130, 60, 0.05)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      if (s.shake > 0) {
        const sx = (Math.random() - 0.5) * s.shake * 10;
        const sy = (Math.random() - 0.5) * s.shake * 10;
        ctx.save();
        ctx.translate(sx, sy);
        s.shake = Math.max(0, s.shake - dt * 3.5);
      }

      if (s.running) {
        if (s.keys.left) s.targetPaddleX -= dt * 0.9;
        if (s.keys.right) s.targetPaddleX += dt * 0.9;
        s.targetPaddleX = Math.max(0.08, Math.min(0.92, s.targetPaddleX));
        s.paddleX += (s.targetPaddleX - s.paddleX) * Math.min(1, dt * 16);

        s.spawnTimer -= dt;
        const spawnRate = Math.max(0.32, 0.92 - s.level * 0.06);
        if (s.spawnTimer <= 0) {
          s.spawnTimer = spawnRate;
          const r = Math.random();
          const kind: Entity['kind'] = r < 0.34 ? 'spike' : r < 0.5 ? 'gold' : 'ember';
          s.entities.push({
            x: 30 + Math.random() * (w - 60),
            y: -20,
            vy: (125 + s.level * 22 + Math.random() * 65) * (kind === 'gold' ? 1.18 : 1),
            radius: kind === 'gold' ? 13 : kind === 'spike' ? 16 : 12,
            kind,
            rot: Math.random() * Math.PI * 2,
          });
        }
      }

      const paddleW = Math.min(126, w * 0.24);
      const paddleH = 16;
      const paddleY = h - 38;
      const paddleCx = s.paddleX * w;

      // Update & draw falling entities
      for (let i = s.entities.length - 1; i >= 0; i--) {
        const ent = s.entities[i];
        if (s.running) {
          ent.y += ent.vy * dt;
          ent.rot += dt * (ent.kind === 'spike' ? 2.4 : 1.5);
        }

        // Draw entity
        ctx.save();
        ctx.translate(ent.x, ent.y);
        ctx.rotate(ent.rot);
        if (ent.kind === 'spike') {
          ctx.fillStyle = '#2B2421';
          ctx.strokeStyle = '#FF3B14';
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let p = 0; p < 6; p++) {
            const a = (p / 6) * Math.PI * 2;
            const rad = p % 2 === 0 ? ent.radius + 3 : ent.radius * 0.55;
            if (p === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, ent.radius * 1.8);
          if (ent.kind === 'gold') {
            glow.addColorStop(0, '#FFF5B8');
            glow.addColorStop(0.5, '#FFB020');
            glow.addColorStop(1, 'rgba(255, 176, 32, 0)');
          } else {
            glow.addColorStop(0, '#FFD480');
            glow.addColorStop(0.45, '#FF5A1F');
            glow.addColorStop(1, 'rgba(255, 90, 31, 0)');
          }
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 0, ent.radius * 1.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = ent.kind === 'gold' ? '#FFE270' : '#FF8233';
          ctx.beginPath();
          ctx.arc(0, 0, ent.radius * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Collision with paddle
        if (
          s.running &&
          ent.y + ent.radius >= paddleY - 4 &&
          ent.y - ent.radius <= paddleY + paddleH &&
          ent.x >= paddleCx - paddleW / 2 - ent.radius * 0.5 &&
          ent.x <= paddleCx + paddleW / 2 + ent.radius * 0.5
        ) {
          s.entities.splice(i, 1);
          if (ent.kind === 'spike') {
            s.lives -= 1;
            s.combo = 0;
            s.shake = 1.0;
            spawnBurst(ent.x, paddleY, '#FF3B14', 18);
            onReaction('alert');
            if (s.lives <= 0) {
              s.running = false;
              setPhase('gameover');
              emitHud(`انتهت الجولة! مجموعك ${s.score}. تكدر تعيدها بأي وقت.`, true);
            } else {
              emitHud(`ضربتك صخرة! بقى عندك ${s.lives} أرواح.`, true);
            }
          } else {
            s.combo += 1;
            const base = ent.kind === 'gold' ? 30 : 10;
            s.score += base + Math.min(20, s.combo * 2);
            s.level = 1 + Math.floor(s.score / 180);
            if (s.score > s.highScore) {
              s.highScore = s.score;
              localStorage.setItem(HIGH_SCORE_KEY, String(s.highScore));
            }
            spawnBurst(ent.x, paddleY, ent.kind === 'gold' ? '#FFD24D' : '#FF5A1F', 12);
            if (ent.kind === 'gold' || s.combo % 5 === 0) {
              onReaction('happy');
            }
            emitHud(
              ent.kind === 'gold' ? `كفو! جمرة ذهبية (+${base})` : `ممتاز! كومبو ${s.combo}`,
              true
            );
          }
          continue;
        }

        if (ent.y > h + 40) {
          s.entities.splice(i, 1);
        }
      }

      // Update & draw particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 220 * dt;
        p.life -= dt;
        if (p.life <= 0) {
          s.particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

      // Draw Lava Shield Paddle
      const pGrad = ctx.createLinearGradient(
        paddleCx - paddleW / 2,
        paddleY,
        paddleCx + paddleW / 2,
        paddleY + paddleH
      );
      pGrad.addColorStop(0, '#FF5A1F');
      pGrad.addColorStop(0.5, '#FFB020');
      pGrad.addColorStop(1, '#FF5A1F');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.roundRect(paddleCx - paddleW / 2, paddleY, paddleW, paddleH, 8);
      ctx.fill();

      ctx.strokeStyle = '#FFF0C2';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      if (s.shake > 0) ctx.restore();
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRafId);
      ro.disconnect();
    };
  }, [emitHud, onReaction]);

  const handlePointer = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    stateRef.current.targetPaddleX = (clientX - rect.left) / Math.max(rect.width, 1);
  };

  return (
    <div
      data-ml-label="لعبة جمر اللافا"
      data-ml-id="ml-game-canvas"
      className="relative flex h-[430px] w-full flex-col overflow-hidden rounded-2xl border border-[#FFDEBE]/12 bg-[#0E0B0A]"
    >
      {/* Top minimal numeric HUD (zero pills!) */}
      <div className="flex items-center justify-between border-b border-[#FFDEBE]/10 px-4 py-2.5 text-xs text-[#B8ABA0]">
        <div className="flex items-center gap-4 tabular-nums">
          <span>
            النتيجة: <strong className="font-mono text-[#F5EFEA]">{hud.score}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            الأعلى: <strong className="font-mono text-[#FFB020]">{hud.highScore}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            المستوى: <strong className="font-mono text-[#F5EFEA]">{hud.level}</strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5" aria-label={`الأرواح ${hud.lives}`}>
          {[0, 1, 2].map((i) => (
            <Flame
              key={i}
              className={`h-4 w-4 transition ${
                i < hud.lives ? 'fill-[#FF5A1F] text-[#FFB020]' : 'text-[#3A302A]'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Playfield */}
      <div
        className="relative flex-1 cursor-crosshair touch-none"
        onMouseMove={(e) => handlePointer(e.clientX)}
        onTouchMove={(e) => {
          if (e.touches[0]) handlePointer(e.touches[0].clientX);
        }}
      >
        <canvas ref={canvasRef} className="block h-full w-full" />

        {phase !== 'playing' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 px-6 text-center">
            <h3 className="text-2xl font-bold text-[#F5EFEA]">
              {phase === 'ready' ? 'جمر اللافا' : `انتهت الجولة — ${hud.score}`}
            </h3>
            <p className="mt-2 max-w-md text-sm text-[#B8ABA0]">
              {phase === 'ready'
                ? 'حرّك الماوس أو الأسهم حتى تلتقط الجمر الذهبي وتتجنب الصخور البركانية. ماوس لافا وياك وما يوقف اللعبة أبداً حتى لو تحچي وياه صوتياً!'
                : `أعلى نتيجة وصلتها: ${hud.highScore}. جاهز لجولة ثانية؟`}
            </p>
            <button
              type="button"
              data-ml-label="ابدأ لعبة جمر اللافا"
              data-ml-id="ml-start-game-btn"
              onClick={startGame}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#FF5A1F] px-6 py-2.5 text-sm font-semibold text-[#FFF8F2] transition hover:bg-[#E84D14]"
            >
              {phase === 'ready' ? <Play className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
              <span>{phase === 'ready' ? 'ابدأ اللعب' : 'إعادة الجولة'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="border-t border-[#FFDEBE]/10 px-4 py-2 text-xs text-[#B8ABA0]">
        التحكم: الماوس أو اللمس أو مفاتيح A / D و الأسهم · {hud.lastEvent}
      </div>
    </div>
  );
}
