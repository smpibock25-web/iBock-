import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Crosshair,
  Gamepad2,
  Loader2,
  Menu,
  Mic,
  MicOff,
  Send,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AppAndModelsPanel } from './components/AppAndModelsPanel';
import { LavaArcadeGame } from './components/LavaArcadeGame';
import { LavaCursorOverlay } from './components/LavaCursorOverlay';
import { MarkdownText } from './components/MarkdownText';
import { MouseLavaSettingsModal } from './components/MouseLavaSettingsModal';
import { TaskWorkspace } from './components/TaskWorkspace';
import { useAndroidBridge } from './hooks/useAndroidBridge';
import { useDictationMic } from './hooks/useDictationMic';
import { usePWAInstall } from './hooks/usePWAInstall';
import { usePointerAwareness } from './hooks/usePointerAwareness';
import { MouseLavaScene } from './three/MouseLavaScene';
import type {
  AppRoute,
  ChatActionSuggestion,
  ChatMessage,
  GameTelemetry,
  LavaMood,
  ModelInfo,
  MouseLavaCursorSettings,
  TaskRecord,
  TaskStep,
  UploadedFileItem,
} from './types';

const CHAT_STORAGE_KEY = 'ibock_mouse_lava_chat_v1';
const TASKS_STORAGE_KEY = 'ibock_mouse_lava_tasks_v1';
const MODEL_STORAGE_KEY = 'ibock_mouse_lava_model_v1';
const CURSOR_SETTINGS_KEY = 'ibock_mouse_lava_cursor_v1';

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome_0',
  role: 'assistant',
  text: 'هلا بيك! آني **Mouse Lava** مربوط بروبوتي البركاني المساعد داخل iBock AI.\nاضغط زر **المايك** واحچي باللهجة العراقية حتى ينكتب كلامك داخل مربع الرسالة، أوقفه وعدّله إذا تحب، واضغط **إرسال** وأرد عليك كتابةً.\nوتكدر تجرب أوامر مثل: **«افتح يوتيوب»**، **«افتح الإعدادات»**، **«ارجع»**، **«حرّك الماوس يمين»**، أو **«اضغط هنا»** (الضغط والأوامر الخارجية تتنفذ بعد موافقتك عبر جسر Android Kotlin).',
  timestamp: Date.now(),
  mood: 'happy',
};

const NAV_ITEMS: Array<{ id: AppRoute; label: string }> = [
  { id: 'home', label: 'الرئيسية' },
  { id: 'chat', label: 'ماوس لافا' },
  { id: 'tasks', label: 'المهام' },
  { id: 'game', label: 'اللعب' },
  { id: 'app', label: 'التطبيق والنماذج' },
];

const MOOD_LABELS: Record<LavaMood, string> = {
  idle: 'جاهز',
  listening: 'يسمع كلامك',
  thinking: 'يفكّر بالرد',
  speaking: 'يقرأ الرد',
  gaming: 'وضع اللعب المساعد',
  tasking: 'ينفّذ مهمة',
  happy: 'مبسوط ومتفاعل',
  surprised: 'متحمس',
  alert: 'انتبه',
};

export default function App() {
  const [route, setRoute] = useState<AppRoute>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [models, setModels] = useState<ModelInfo[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>(
    () => localStorage.getItem(MODEL_STORAGE_KEY) || 'gemini-helium'
  );
  const [ttsAvailable, setTtsAvailable] = useState(false);
  const [useCloudTts, setUseCloudTts] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(CHAT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [WELCOME_MESSAGE];
  });
  const [inputText, setInputText] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [baseMood, setBaseMood] = useState<LavaMood>('idle');
  const [pokeFeedback, setPokeFeedback] = useState('');

  const [tasks, setTasks] = useState<TaskRecord[]>(() => {
    try {
      const raw = localStorage.getItem(TASKS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as TaskRecord[]) : [];
    } catch {
      return [];
    }
  });
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const taskControlRef = useRef<Record<string, 'running' | 'paused' | 'cancelled'>>({});

  const [files, setFiles] = useState<UploadedFileItem[]>([]);
  const [gameTelemetry, setGameTelemetry] = useState<GameTelemetry>({
    active: false,
    score: 0,
    highScore: 0,
    lives: 3,
    combo: 0,
    level: 1,
    lastEvent: '',
  });
  const [gameCoachLine, setGameCoachLine] = useState(
    'گول «خليني ألعب» أو ابدأ الجولة! آني وياك وما أوقف لعبتك أبداً.'
  );
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [cursorSettingsOpen, setCursorSettingsOpen] = useState(false);
  const [cursorSettings, setCursorSettings] = useState<MouseLavaCursorSettings>(() => {
    try {
      const raw = localStorage.getItem(CURSOR_SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<MouseLavaCursorSettings>;
        return {
          enabled: Boolean(parsed.enabled),
          stepPx: [80, 140, 220].includes(Number(parsed.stepPx)) ? Number(parsed.stepPx) : 140,
          showCoords: parsed.showCoords !== false,
        };
      }
    } catch {
      // ignore
    }
    return { enabled: false, stepPx: 140, showCoords: true };
  });
  const [lavaCursor, setLavaCursor] = useState<{
    x: number;
    y: number;
    clicking: boolean;
  }>({
    x: typeof window !== 'undefined' ? Math.round(window.innerWidth * 0.5) : 320,
    y: typeof window !== 'undefined' ? Math.round(window.innerHeight * 0.45) : 280,
    clicking: false,
  });

  useEffect(() => {
    try {
      localStorage.setItem(CURSOR_SETTINGS_KEY, JSON.stringify(cursorSettings));
    } catch {
      // ignore
    }
  }, [cursorSettings]);

  const inputTextRef = useRef(inputText);
  useEffect(() => {
    inputTextRef.current = inputText;
  }, [inputText]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLTextAreaElement | null>(null);
  const { pointer, clickElementById, focusElementById } = usePointerAwareness();
  const androidBridge = useAndroidBridge();
  const pwa = usePWAInstall();

  // Persist chat, tasks, and model preference locally
  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore
    }
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks.slice(0, 20)));
    } catch {
      // ignore
    }
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem(MODEL_STORAGE_KEY, selectedModelId);
  }, [selectedModelId]);

  // Fetch real server-detected models
  useEffect(() => {
    fetch('/api/models')
      .then((r) => r.json())
      .then((data: { models?: ModelInfo[]; ttsAvailable?: boolean }) => {
        if (Array.isArray(data.models)) {
          setModels(data.models);
          const stillValid = data.models.some(
            (m) => m.id === selectedModelId && m.available
          );
          if (!stillValid) {
            const firstAvailable = data.models.find((m) => m.available);
            if (firstAvailable) setSelectedModelId(firstAvailable.id);
          }
        }
        setTtsAvailable(Boolean(data.ttsAvailable));
      })
      .catch(() => {
        // leave empty cleanly
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Scroll chat to newest message
  useEffect(() => {
    if (route === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, route]);

  const activeTask = tasks.find((t) => t.id === activeTaskId) || tasks[0] || null;

  // --- Real Multi-Step Task Engine ("سوّي لي مهمة") ---
  const createAndRunTask = useCallback(
    async (goal: string, speakFn?: (t: string) => void) => {
      const taskId = `task_${Date.now()}`;
      const initial: TaskRecord = {
        id: taskId,
        goal,
        summary: 'جاري تحليل المهمة وتقسيم الخطوات...',
        progress: 5,
        status: 'planning',
        steps: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
        modelId: selectedModelId,
      };
      setTasks((prev) => [initial, ...prev]);
      setActiveTaskId(taskId);
      setRoute('tasks');
      setBaseMood('tasking');
      taskControlRef.current[taskId] = 'running';

      try {
        const planResp = await fetch('/api/task/plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            goal,
            modelId: selectedModelId,
            files: files.map((f) => ({ name: f.name, content: f.content })),
          }),
        });
        const planData = (await planResp.json()) as {
          summary?: string;
          steps?: TaskStep[];
          error?: string;
        };
        if (!planResp.ok) throw new Error(planData.error || 'تعذر تخطيط المهمة.');

        const steps: TaskStep[] = (planData.steps || []).map((s, idx) => ({
          ...s,
          id: s.id || `step_${taskId}_${idx}`,
          index: idx + 1,
          status: 'pending',
        }));

        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  summary: planData.summary || `خطة تنفيذ: ${goal}`,
                  steps,
                  progress: 12,
                  status: 'running',
                  updatedAt: Date.now(),
                }
              : t
          )
        );

        speakFn?.(planData.summary || `بلّشت أنفّذ لك مهمة ${goal}`);

        const completedOutputs: Array<{ title: string; output: string }> = [];

        const getControl = () => taskControlRef.current[taskId];

        for (let i = 0; i < steps.length; i++) {
          // Respect pause / cancel cleanly
          while (getControl() === 'paused') {
            await new Promise((r) => setTimeout(r, 350));
          }
          if (getControl() === 'cancelled') {
            setTasks((prev) =>
              prev.map((t) => (t.id === taskId ? { ...t, status: 'cancelled' } : t))
            );
            setBaseMood('idle');
            return;
          }

          const curStep = steps[i];
          setTasks((prev) =>
            prev.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    steps: t.steps.map((st, si) =>
                      si === i ? { ...st, status: 'running' } : st
                    ),
                    updatedAt: Date.now(),
                  }
                : t
            )
          );

          const stepResp = await fetch('/api/task/execute-step', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              goal,
              stepTitle: curStep.title,
              stepDetail: curStep.detail,
              stepIndex: i + 1,
              totalSteps: steps.length,
              previousOutputs: completedOutputs,
              modelId: selectedModelId,
              files: files.map((f) => ({ name: f.name, content: f.content })),
            }),
          });
          const stepData = (await stepResp.json()) as {
            explanation?: string;
            output?: string;
            error?: string;
          };

          if (!stepResp.ok) {
            throw new Error(stepData.error || `فشلت خطوة ${curStep.title}`);
          }

          completedOutputs.push({
            title: curStep.title,
            output: stepData.output || '',
          });

          const pct = Math.round(12 + ((i + 1) / Math.max(steps.length, 1)) * 88);
          setTasks((prev) =>
            prev.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    progress: pct,
                    steps: t.steps.map((st, si) =>
                      si === i
                        ? {
                            ...st,
                            status: 'completed',
                            explanation: stepData.explanation,
                            output: stepData.output,
                          }
                        : st
                    ),
                    updatedAt: Date.now(),
                  }
                : t
            )
          );
        }

        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? { ...t, progress: 100, status: 'completed', updatedAt: Date.now() }
              : t
          )
        );
        setBaseMood('happy');
        speakFn?.('عاشت إيدك! خلّصت كل خطوات المهمة وتكدر تشوف النتيجة أو تنزلها.');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'صار خطأ أثناء تنفيذ المهمة.';
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? { ...t, status: 'failed', summary: msg, updatedAt: Date.now() }
              : t
          )
        );
        setBaseMood('alert');
      }
    },
    [files, selectedModelId]
  );

  const dictation = useDictationMic({
    useCloudTts,
    getCurrentText: () => inputTextRef.current,
    onTranscriptUpdate: (newFullText) => {
      // ONLY writes text into the editable message box — NEVER auto-sends!
      setInputText(newFullText);
    },
  });

  useEffect(() => {
    if (!dictation.isSpeaking) {
      setSpeakingMessageId(null);
    }
  }, [dictation.isSpeaking]);

  // Main Iraqi Arabic AI Chat Sender (always triggered manually by user)
  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || chatLoading || dictation.isRecording || dictation.isTranscribing) return;

      dictation.stopSpeaking();
      dictation.clearHint();

      // Direct natural Iraqi text shortcuts
      const playTrigger = /(خليني ألعب|اريد العب|أريد ألعب|افتح اللعبة|خل نلعب|يلا نلعب)/i.test(text);
      const taskMatch = text.match(/^(?:سوّي|سوي|اعمل|سويلي|سوّيلي)\s*(?:لي\s*)?(?:مهمة|مهمه)\s*[:\-]?\s*(.+)$/i);

      const userMsg: ChatMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        text,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInputText('');

      if (playTrigger) {
        setRoute('game');
        setBaseMood('gaming');
        const reply = 'تمام يا بطل! فتحنا وضع اللعب المساعد بدون أي توقف. آني باقي وياك هنا — اضغط المايك أو اكتبلي بأي لحظة أثناء اللعب وما راح أوقف لعبتك أبداً.';
        setGameCoachLine(reply);
        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            text: reply,
            timestamp: Date.now(),
            mood: 'gaming',
          },
        ]);
        return;
      }

      if (taskMatch && taskMatch[1].trim().length >= 3) {
        const goal = taskMatch[1].trim();
        const reply = `أبشر! بلّشت أخطط وأنفذ لك مهمة: «${goal}». تگدر تتابع كل خطوة ونسبة التقدم مباشرة.`;
        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            text: reply,
            timestamp: Date.now(),
            mood: 'tasking',
          },
        ]);
        void createAndRunTask(goal);
        return;
      }

      setChatLoading(true);
      setBaseMood('thinking');

      try {
        const resp = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history: messages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
            modelId: selectedModelId,
            voiceMode: false,
            pointerContext: pointer,
            cursorStepPx: cursorSettings.stepPx,
            gameState: route === 'game' ? { ...gameTelemetry, active: true } : { active: false },
            files: files.map((f) => ({ name: f.name, content: f.content })),
          }),
        });

        const data = (await resp.json()) as {
          reply?: string;
          mood?: LavaMood;
          suggestedActions?: ChatActionSuggestion[];
          modelId?: string;
          provider?: string;
          error?: string;
        };

        if (!resp.ok) {
          throw new Error(data.error || 'صار خطأ أثناء الاتصال بالنموذج.');
        }

        const aiText = data.reply || 'وصلتني رسالتك بس الرد جان فارغ.';
        const aiMood: LavaMood = data.mood || (route === 'game' ? 'gaming' : 'happy');

        const aiMsg: ChatMessage = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: aiText,
          timestamp: Date.now(),
          modelId: data.modelId,
          provider: data.provider,
          mood: aiMood,
          actions: data.suggestedActions || [],
        };

        setMessages((prev) => [...prev, aiMsg]);
        setBaseMood(route === 'game' ? 'gaming' : aiMood);
        if (route === 'game') {
          setGameCoachLine(aiText);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذر الاتصال بالسيرفر.';
        setMessages((prev) => [
          ...prev,
          {
            id: `e_${Date.now()}`,
            role: 'assistant',
            text: msg,
            timestamp: Date.now(),
            mood: 'alert',
            error: true,
          },
        ]);
        setBaseMood('alert');
      } finally {
        setChatLoading(false);
      }
    },
    [chatLoading, createAndRunTask, dictation, files, gameTelemetry, messages, pointer, route, selectedModelId]
  );

  // Execute user-approved action suggestion
  const handleActionDecision = (
    messageId: string,
    actionId: string,
    decision: 'approved' | 'dismissed'
  ) => {
    let targetAction: ChatActionSuggestion | undefined;
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId || !m.actions) return m;
        return {
          ...m,
          actions: m.actions.map((a) => {
            if (a.id !== actionId) return a;
            targetAction = a;
            return { ...a, status: decision };
          }),
        };
      })
    );

    if (decision !== 'approved' || !targetAction) return;

    if (targetAction.type === 'start_game') {
      setRoute('game');
      setBaseMood('gaming');
    } else if (targetAction.type === 'navigate' && targetAction.target) {
      const r = targetAction.target as AppRoute;
      if (['home', 'chat', 'tasks', 'game', 'app'].includes(r)) {
        setRoute(r);
      }
    } else if (targetAction.type === 'create_task' && targetAction.payload) {
      void createAndRunTask(targetAction.payload);
    } else if (targetAction.type === 'click_element' && targetAction.target) {
      clickElementById(targetAction.target);
    } else if (targetAction.type === 'focus_input' && targetAction.target) {
      focusElementById(targetAction.target);
    } else if (targetAction.type === 'toggle_always_ready') {
      setRoute('chat');
      const enable = targetAction.payload !== 'off';
      if (enable && !dictation.isRecording) void dictation.startRecording();
      if (!enable && dictation.isRecording) dictation.stopRecording();
    } else if (targetAction.type === 'toggle_gaming_mode') {
      const enable = targetAction.payload !== 'off';
      if (enable) {
        setRoute('game');
        setBaseMood('gaming');
      } else {
        setBaseMood('idle');
      }
    } else if (targetAction.type === 'set_cursor_visible') {
      const enable = targetAction.payload !== 'off' && targetAction.target !== 'off';
      setCursorSettings((prev) => ({ ...prev, enabled: enable }));
      if (androidBridge.status.isNativeAndroid) {
        const res = androidBridge.executeNativeAction({
          type: 'set_cursor_visible',
          payload: enable ? 'on' : 'off',
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `curvis_${Date.now()}`,
            role: 'assistant',
            text: res.message,
            timestamp: Date.now(),
            mood: res.ok ? 'happy' : 'alert',
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `curvis_${Date.now()}`,
            role: 'assistant',
            text: enable
              ? 'شغّلت مؤشر **Mouse Lava** داخل الواجهة! وعلى هاتف Android يظهر نفس المؤشر فوق التطبيقات الأخرى عبر AccessibilityService.'
              : 'أوقفت وأخفيت مؤشر **Mouse Lava**.',
            timestamp: Date.now(),
            mood: 'happy',
          },
        ]);
      }
    } else if (targetAction.type === 'move_cursor') {
      let dx = 0;
      let dy = 0;
      const step = cursorSettings.stepPx;
      if (targetAction.payload) {
        try {
          const parsed = JSON.parse(targetAction.payload) as { dx?: number; dy?: number };
          dx = Number(parsed.dx || 0);
          dy = Number(parsed.dy || 0);
        } catch {
          // ignore
        }
      }
      if (dx === 0 && dy === 0) {
        if (targetAction.target === 'right') dx = step;
        else if (targetAction.target === 'left') dx = -step;
        else if (targetAction.target === 'up') dy = -step;
        else if (targetAction.target === 'down') dy = step;
      }

      setCursorSettings((prev) => ({ ...prev, enabled: true }));

      if (androidBridge.status.isNativeAndroid) {
        const res = androidBridge.executeNativeAction({
          type: 'move_cursor',
          target: targetAction.target,
          payload: JSON.stringify({ dx, dy }),
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `cur_${Date.now()}`,
            role: 'assistant',
            text: res.message,
            timestamp: Date.now(),
            mood: res.ok ? 'happy' : 'alert',
          },
        ]);
        return;
      }

      setLavaCursor((prev) => {
        const vw = Math.max(300, window.innerWidth - 36);
        const vh = Math.max(300, window.innerHeight - 36);
        const nextX =
          targetAction?.target === 'center'
            ? Math.round(window.innerWidth * 0.5)
            : Math.min(vw, Math.max(24, prev.x + dx));
        const nextY =
          targetAction?.target === 'center'
            ? Math.round(window.innerHeight * 0.5)
            : Math.min(vh, Math.max(24, prev.y + dy));
        return { ...prev, x: nextX, y: nextY };
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `cur_${Date.now()}`,
          role: 'assistant',
          text: 'حرّكت مؤشر **Mouse Lava** داخل الواجهة! وعلى هاتف Android (داخل تطبيق Kotlin) يتحرّك نفس المؤشر فوق كل التطبيقات عبر **Accessibility Overlay**.',
          timestamp: Date.now(),
          mood: 'happy',
        },
      ]);
    } else if (targetAction.type === 'click_cursor') {
      setCursorSettings((prev) => ({ ...prev, enabled: true }));
      if (androidBridge.status.isNativeAndroid) {
        const res = androidBridge.executeNativeAction({ type: 'click_cursor' });
        setMessages((prev) => [
          ...prev,
          {
            id: `clk_${Date.now()}`,
            role: 'assistant',
            text: res.message,
            timestamp: Date.now(),
            mood: res.ok ? 'happy' : 'alert',
          },
        ]);
        return;
      }

      const cx = lavaCursor.x;
      const cy = lavaCursor.y;
      setLavaCursor((prev) => ({ ...prev, clicking: true }));
      const el = document.elementFromPoint(cx, cy) as HTMLElement | null;
      const targetBtn = el?.closest('button, a, input, textarea') as HTMLElement | null;
      if (targetBtn && targetBtn !== document.activeElement) {
        targetBtn.click();
      }
      window.setTimeout(() => {
        setLavaCursor((prev) => ({ ...prev, clicking: false }));
      }, 550);
      setMessages((prev) => [
        ...prev,
        {
          id: `clk_${Date.now()}`,
          role: 'assistant',
          text: targetBtn
            ? `نفّذت ضغطة بموافقتك على **${targetBtn.getAttribute('data-ml-label') || targetBtn.textContent?.trim() || 'العنصر'}** عند (${Math.round(cx)}, ${Math.round(cy)}).`
            : `ضغطت بمكان مؤشر Mouse Lava (${Math.round(cx)}, ${Math.round(cy)}) بعد موافقتك — على Android يُنفذ نفس الضغط فوق التطبيقات الأخرى عبر \`dispatchGesture\`.`,
          timestamp: Date.now(),
          mood: 'happy',
        },
      ]);
    } else if (targetAction.type === 'open_app' || targetAction.type === 'system_nav') {
      if (androidBridge.status.isNativeAndroid) {
        const res = androidBridge.executeNativeAction({
          type: targetAction.type,
          target: targetAction.target,
          payload: targetAction.payload,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `sys_${Date.now()}`,
            role: 'assistant',
            text: res.message,
            timestamp: Date.now(),
            mood: res.ok ? 'happy' : 'alert',
          },
        ]);
        return;
      }

      if (targetAction.type === 'system_nav' && targetAction.target === 'back') {
        const prevRoute: Record<AppRoute, AppRoute> = {
          home: 'home',
          chat: 'home',
          tasks: 'chat',
          game: 'chat',
          app: 'chat',
        };
        setRoute((r) => prevRoute[r]);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `sys_${Date.now()}`,
          role: 'assistant',
          text: `وصلني أمر (**${targetAction?.label}**). داخل المتصفح ما عندي صلاحية فتح تطبيقات خارجية أو تنفيذ رجوع النظام، لكن داخل مشروع **Android Kotlin** الموجود بالمجلد \`/android\` (واللي فيه جسر \`MouseLavaAndroidBridge\` و\`AppLauncher\` وصلاحية \`AccessibilityService\`) يتنفذ هذا الأمر فعلياً على هاتفك بعد موافقتك! تكدر تحمّل المشروع من صفحة **التطبيق والنماذج**.`,
          timestamp: Date.now(),
          mood: 'happy',
        },
      ]);
    }
  };

  const handlePoke = useCallback(() => {
    setBaseMood('surprised');
    const lines = [
      'ها شكو؟ آني هنا ومصحصح!',
      'لا تلمس اللافا ترة حارة!',
      'گولي شنو تريد نشتغل اليوم؟',
      'جاهز لأي مهمة أو لعبة وياك!',
    ];
    const line = lines[Math.floor(Math.random() * lines.length)];
    setPokeFeedback(line);
    window.setTimeout(() => {
      setPokeFeedback('');
      setBaseMood((m) => (m === 'surprised' ? (route === 'game' ? 'gaming' : 'idle') : m));
    }, 2200);
  }, [route]);

  const effectiveMood: LavaMood = dictation.isSpeaking
    ? 'speaking'
    : dictation.isRecording
    ? 'listening'
    : dictation.isTranscribing
    ? 'thinking'
    : route === 'game' && baseMood === 'idle'
    ? 'gaming'
    : baseMood;

  const activeModelMeta = models.find((m) => m.id === selectedModelId);

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0A09] text-[#F5EFEA]">
      {/* Strict 3-Zone Top Bar Contract (single row, gap-8) */}
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-8 border-b border-[#FFDEBE]/10 bg-[#0B0A09]/95 px-4 md:px-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => setRoute('home')}
          className="text-lg font-bold tracking-tight text-[#F5EFEA] whitespace-nowrap shrink-0"
          data-ml-label="شعار iBock AI الرئيسية"
          data-ml-id="ml-brand-home"
        >
          iBock AI
        </button>

        {/* Zone 2: 5 clean single-line text nav links */}
        <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
          {NAV_ITEMS.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-ml-label={`فتح صفحة ${item.label}`}
                data-ml-id={`ml-nav-${item.id}`}
                onClick={() => setRoute(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-[#FFB020]' : 'text-[#B8ABA0] hover:text-[#F5EFEA]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-[#FF5A1F]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-ml-label={dictation.isRecording ? 'إيقاف المايك' : 'تشغيل المايك وتحويل الكلام إلى نص'}
            data-ml-id="ml-voice-btn"
            disabled={dictation.isTranscribing}
            onClick={() => {
              if (route !== 'chat' && route !== 'game') {
                setRoute('chat');
              }
              dictation.toggleRecording();
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 disabled:opacity-60 ${
              dictation.isRecording
                ? 'bg-[#D93814] text-[#FFF8F2] hover:bg-[#B82D0E]'
                : 'bg-[#FF5A1F] text-[#FFF8F2] hover:bg-[#E84D14]'
            }`}
          >
            {dictation.isTranscribing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : dictation.isRecording ? (
              <MicOff className="h-3.5 w-3.5" />
            ) : (
              <Mic className="h-3.5 w-3.5" />
            )}
            <span>
              {dictation.isTranscribing
                ? 'جاري الكتابة...'
                : dictation.isRecording
                ? 'إيقاف المايك'
                : 'تحدث بالمايك'}
            </span>
          </button>

          <button
            type="button"
            aria-label="القائمة"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#FFDEBE]/12 text-[#F5EFEA] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Nav Drawer */}
      {mobileMenuOpen && (
        <nav className="flex flex-col border-b border-[#FFDEBE]/10 bg-[#141210] px-4 py-2 md:hidden">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setRoute(item.id);
                setMobileMenuOpen(false);
              }}
              className={`py-2.5 text-right text-sm font-medium ${
                route === item.id ? 'text-[#FFB020]' : 'text-[#B8ABA0]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      )}

      {/* Offline Banner */}
      {!pwa.isOnline && (
        <div className="border-b border-[#FFB020]/30 bg-[#2A1F12] px-4 py-2 text-center text-xs font-medium text-[#FFD98A]">
          أنت الآن بدون إنترنت — تعمل الواجهة بالنسخة المحفوظة محلياً.
        </div>
      )}

      {/* Main Content Views */}
      <main className="flex-1">
        {/* 1. OFFICIAL WEBSITE / HERO */}
        {route === 'home' && (
          <div>
            <section className="relative overflow-hidden border-b border-[#FFDEBE]/10">
              <img
                src="/src/assets/images/volcanic_stage_backdrop_1798480489927.jpg"
                alt=""
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#0B0A09] via-[#0B0A09]/85 to-[#0B0A09]/45" />

              <div className="relative mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl grid-cols-1 items-stretch gap-8 px-4 py-10 md:px-6 lg:grid-cols-12 lg:py-12">
                {/* Editorial Copy Column */}
                <div className="flex flex-col justify-center space-y-6 lg:col-span-6">
                  <div className="space-y-4">
                    <h1 className="text-balance text-4xl font-bold leading-[1.2] text-[#F5EFEA] md:text-5xl">
                      Mouse Lava هو الذكاء الاصطناعي داخل iBock AI
                    </h1>
                    <p className="max-w-xl text-base leading-8 text-[#C5B8AC]">
                      شخصية ماوس لافا ثلاثية الأبعاد مربوطة بروبوتها البركاني المساعد داخل iBock AI. اضغط المايك واحچي باللهجة العراقية حتى ينكتب كلامك بالمربع، عدّله براحتك واضغط إرسال، وجرّب أوامر التحكم والماوس بموافقتك (وبتنفيذ خارجي فعلي داخل تطبيق Android Kotlin).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      data-ml-label="ابدأ المحادثة مع Mouse Lava"
                      data-ml-id="ml-hero-chat-btn"
                      onClick={() => setRoute('chat')}
                      className="rounded-xl bg-[#FF5A1F] px-7 py-3 text-sm font-semibold text-[#FFF8F2] transition hover:bg-[#E84D14]"
                    >
                      ابدأ ويا Mouse Lava
                    </button>
                    <button
                      type="button"
                      data-ml-label="افتح وضع اللعب المساعد"
                      data-ml-id="ml-hero-game-btn"
                      onClick={() => {
                        setBaseMood('gaming');
                        setRoute('game');
                      }}
                      className="rounded-xl border border-[#FFDEBE]/20 bg-[#141210]/80 px-6 py-3 text-sm font-semibold text-[#F5EFEA] transition hover:border-[#FF5A1F]"
                    >
                      خليني ألعب
                    </button>
                  </div>

                  <p className="text-xs leading-6 text-[#9C8F84]">
                    {activeModelMeta
                      ? `النموذج الفعّال: ${activeModelMeta.label} · مايك يحوّل الكلام إلى نص قبل الإرسال · `
                      : 'متاح باللهجة العراقية · مايك يحوّل الكلام إلى نص قبل الإرسال · '}
                    <button
                      type="button"
                      onClick={() => setRoute('app')}
                      className="font-semibold text-[#FFB020] underline-offset-4 hover:underline"
                    >
                      تحميل مشروع Android Kotlin (ZIP)
                    </button>
                  </p>
                </div>

                {/* Live Interactive 3D Mouse Lava Viewport */}
                <div className="relative flex min-h-[380px] flex-col overflow-hidden rounded-3xl border border-[#FFDEBE]/12 bg-[#0E0B0A]/60 lg:col-span-6 lg:min-h-[500px]">
                  <MouseLavaScene
                    mood={effectiveMood}
                    audioLevel={dictation.audioLevel}
                    pointerNormalized={{ x: pointer.normalizedX, y: pointer.normalizedY }}
                    onPoke={handlePoke}
                  />
                  <div className="pointer-events-none flex items-center justify-between border-t border-[#FFDEBE]/10 bg-[#0B0A09]/85 px-5 py-3 text-xs text-[#B8ABA0]">
                    <span>{pokeFeedback || 'حرّك الماوس أو اضغط على Mouse Lava حتى يتفاعل وياك'}</span>
                    <span className="font-medium text-[#FFB020]">{MOOD_LABELS[effectiveMood]}</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Clean 3-Column Capabilities Overview */}
            <section className="mx-auto max-w-6xl px-4 py-16 md:px-6">
              <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
                <div className="space-y-2.5 border-t border-[#FFDEBE]/12 pt-5">
                  <h2 className="text-lg font-bold text-[#F5EFEA]">01. ذكاء حقيقي ولهجة عراقية</h2>
                  <p className="text-sm leading-7 text-[#B8ABA0]">
                    مبني على نماذج Gemini الفعلية عبر السيرفر مع جاهزية ربط OpenAI وOpenRouter وAnthropic أو نماذج Ollama المحلية المجانية.
                  </p>
                  <button
                    type="button"
                    onClick={() => setRoute('app')}
                    className="pt-1 text-xs font-semibold text-[#FFB020] hover:underline"
                  >
                    استعرض النماذج والتطبيق
                  </button>
                </div>

                <div className="space-y-2.5 border-t border-[#FFDEBE]/12 pt-5">
                  <h2 className="text-lg font-bold text-[#F5EFEA]">02. مايكروفون ذكي ووضع اللعب</h2>
                  <p className="text-sm leading-7 text-[#B8ABA0]">
                    اضغط المايك واحچي حتى يتحوّل كلامك لنص مكتوب داخل مربع الرسالة، أوقفه وعدّله براحتك قبل الإرسال، أو ادخل وضع اللعب المساعد بدون ما تتوقف لعبتك.
                  </p>
                  <button
                    type="button"
                    onClick={() => setRoute('game')}
                    className="pt-1 text-xs font-semibold text-[#FFB020] hover:underline"
                  >
                    جرّب وضع اللعب المساعد
                  </button>
                </div>

                <div className="space-y-2.5 border-t border-[#FFDEBE]/12 pt-5">
                  <h2 className="text-lg font-bold text-[#F5EFEA]">03. محرك المهام وقراءة الملفات</h2>
                  <p className="text-sm leading-7 text-[#B8ABA0]">
                    گول «سوّي لي مهمة» حتى يبني خطة وينفذ كل خطوة بالذكاء الاصطناعي مع نسبة التقدم، الشرح العراقي، وتحليل ملفات البرمجة.
                  </p>
                  <button
                    type="button"
                    onClick={() => setRoute('tasks')}
                    className="pt-1 text-xs font-semibold text-[#FFB020] hover:underline"
                  >
                    افتح مساحة المهام والملفات
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* 2. INTERACTIVE 3D MOUSE LAVA + VOICE + POINTER CONTROL CHAT */}
        {route === 'chat' && (
          <div className="mx-auto grid h-[calc(100vh-4rem)] max-w-7xl grid-cols-1 gap-0 lg:grid-cols-12">
            {/* 3D Stage */}
            <div className="relative flex min-h-[270px] flex-col border-b border-[#FFDEBE]/10 bg-[#0D0A09] lg:col-span-5 lg:border-b-0 lg:border-l">
              <div className="relative flex-1">
                <MouseLavaScene
                  mood={effectiveMood}
                  audioLevel={dictation.audioLevel}
                  pointerNormalized={{ x: pointer.normalizedX, y: pointer.normalizedY }}
                  onPoke={handlePoke}
                  compact
                />
              </div>

              {/* Minimal Bottom Control Bar (Zero Side-Panel Occlusion!) */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#FFDEBE]/10 bg-[#120F0D] px-4 py-3 text-xs">
                <div className="flex items-center gap-2 text-[#B8ABA0]">
                  <span className="font-semibold text-[#FFB020]">{MOOD_LABELS[effectiveMood]}</span>
                  {pokeFeedback && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#F5EFEA]">{pokeFeedback}</span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {dictation.isSpeaking && (
                    <button
                      type="button"
                      onClick={dictation.stopSpeaking}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#FF5A1F]/40 bg-[#FF5A1F]/15 px-2.5 py-1 text-xs font-semibold text-[#FFB020]"
                    >
                      <VolumeX className="h-3 w-3" /> إيقاف الصوت
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setBaseMood('gaming');
                      setRoute('game');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#FFDEBE]/12 px-2.5 py-1 text-xs text-[#F5EFEA] hover:border-[#FF5A1F]"
                  >
                    <Gamepad2 className="h-3 w-3" /> اللعب
                  </button>
                </div>
              </div>
            </div>

            {/* Conversation Column */}
            <div className="flex min-h-0 flex-1 flex-col bg-[#0B0A09] lg:col-span-7">
              {/* Quiet Mouse Awareness + Linked Cursor Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FFDEBE]/10 bg-[#120F0D] px-4 py-2 text-xs text-[#B8ABA0]">
                <div className="flex min-w-0 items-center gap-2 tabular-nums">
                  <Crosshair className="h-3.5 w-3.5 shrink-0 text-[#FF5A1F]" />
                  <span dir="ltr" className="font-mono text-[#D5C9BF]">
                    {pointer.x}, {pointer.y}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">
                    المؤشر على: <strong className="text-[#F5EFEA]">{pointer.elementLabel || 'مساحة العمل'}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={androidBridge.status.isNativeAndroid ? 'text-[#FFB020]' : 'text-[#9C8F84]'}>
                    {androidBridge.status.isNativeAndroid
                      ? androidBridge.status.accessibilityEnabled
                        ? 'مرتبط بـ Android'
                        : 'Android (فعّل Accessibility)'
                      : 'وضع المتصفح'}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    data-ml-label="إعدادات مؤشر Mouse Lava"
                    data-ml-id="ml-cursor-settings-btn"
                    onClick={() => setCursorSettingsOpen(true)}
                    className="inline-flex items-center gap-1 font-semibold text-[#D5C9BF] hover:text-[#FFB020] whitespace-nowrap"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>إعدادات الماوس</span>
                  </button>
                  <button
                    type="button"
                    data-ml-label="اسأل Mouse Lava عن العنصر المؤشر"
                    data-ml-id="ml-ask-pointer"
                    onClick={() => {
                      const targetLabel = pointer.elementLabel || 'هذا المكان بالشاشة';
                      void sendMessage(`شنو فائدة هذا العنصر اللي مؤشر عليه حالياً: "${targetLabel}"؟`);
                    }}
                    className="font-semibold text-[#FFB020] hover:underline whitespace-nowrap"
                  >
                    اسأل عن المؤشر
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 md:px-6">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-start' : 'items-end'
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm md:max-w-[82%] ${
                        msg.role === 'user'
                          ? 'bg-[#1D1916] text-[#F5EFEA] border border-[#FFDEBE]/10'
                          : msg.error
                          ? 'bg-[#2A1412] text-[#FFB8A8] border border-[#FF5A1F]/35'
                          : 'bg-[#141210] text-[#F5EFEA] border border-[#FFDEBE]/12'
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between gap-4 text-[11px] text-[#9C8F84]">
                        <span className="font-semibold text-[#FFB020]">
                          {msg.role === 'user' ? 'أنت' : 'Mouse Lava'}
                        </span>
                        <div className="flex items-center gap-2">
                          {msg.modelId && (
                            <span dir="ltr" className="font-mono">
                              {msg.modelId}
                            </span>
                          )}
                          {msg.role === 'assistant' && !msg.error && (
                            <button
                              type="button"
                              title={speakingMessageId === msg.id ? 'إيقاف القراءة' : 'استماع للرد'}
                              onClick={() => {
                                if (speakingMessageId === msg.id) {
                                  dictation.stopSpeaking();
                                  setSpeakingMessageId(null);
                                } else {
                                  setSpeakingMessageId(msg.id);
                                  void dictation.speak(msg.text);
                                }
                              }}
                              className="text-[#9C8F84] transition hover:text-[#FFB020]"
                            >
                              {speakingMessageId === msg.id ? (
                                <VolumeX className="h-3.5 w-3.5 text-[#FFB020]" />
                              ) : (
                                <Volume2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                      <MarkdownText text={msg.text} />

                      {/* User-Approved Action Suggestions (real execution only after approval!) */}
                      {msg.actions && msg.actions.length > 0 && (
                        <div className="mt-4 space-y-2 border-t border-[#FFDEBE]/10 pt-3">
                          <div className="text-[11px] text-[#B8ABA0]">
                            إجراءات مقترحة — تتنفّذ فقط بعد موافقتك:
                          </div>
                          {msg.actions.map((act) => (
                            <div
                              key={act.id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FFDEBE]/12 bg-[#0E0C0B] p-3"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-[#F5EFEA]">{act.label}</div>
                                <div className="text-[11px] text-[#9C8F84]">{act.description}</div>
                              </div>
                              {act.status === 'pending' ? (
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleActionDecision(msg.id, act.id, 'approved')}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#FF5A1F] px-3 py-1.5 text-xs font-semibold text-[#FFF8F2] hover:bg-[#E84D14]"
                                  >
                                    <Check className="h-3.5 w-3.5" /> موافقة
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleActionDecision(msg.id, act.id, 'dismissed')}
                                    className="rounded-lg border border-[#FFDEBE]/15 px-2.5 py-1.5 text-xs text-[#B8ABA0] hover:text-[#F5EFEA]"
                                  >
                                    رفض
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-[#FFB020]">
                                  {act.status === 'approved' ? 'تم التنفيذ' : 'ملغي'}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {chatLoading && (
                  <div className="flex items-center justify-end gap-2 text-xs text-[#FFB020]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Mouse Lava دا يفكّر بالرد...</span>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Dictation Status / Error Bar */}
              {(dictation.micError || dictation.liveHint || dictation.isRecording || dictation.isTranscribing) && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#FFDEBE]/10 bg-[#18120F] px-4 py-2 text-xs">
                  <span className={dictation.micError ? 'text-[#FF8C73]' : 'text-[#FFB020]'}>
                    {dictation.micError
                      ? dictation.micError
                      : dictation.liveHint ||
                        (dictation.isTranscribing
                          ? 'جاري تحويل الصوت إلى نص بدقة...'
                          : 'المايك شغّال — احچي والكلام ينكتب داخل المربع...')}
                  </span>
                  {dictation.isRecording && (
                    <button
                      type="button"
                      onClick={dictation.stopRecording}
                      className="font-semibold text-[#F5EFEA] underline whitespace-nowrap"
                    >
                      إيقاف المايك
                    </button>
                  )}
                  {!dictation.isRecording && !dictation.isTranscribing && (dictation.micError || dictation.liveHint) && (
                    <button
                      type="button"
                      onClick={dictation.clearHint}
                      className="text-[#9C8F84] hover:text-[#F5EFEA]"
                      aria-label="إخفاء التنبيه"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Editable Dictation Composer: Mic -> Live Text -> Stop Mic -> Edit -> Manual Send */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(inputText);
                }}
                className="flex items-end gap-2 border-t border-[#FFDEBE]/10 bg-[#100E0C] px-4 py-3"
              >
                <button
                  type="button"
                  title="مسح المحادثة"
                  onClick={() => {
                    dictation.stopSpeaking();
                    setMessages([WELCOME_MESSAGE]);
                  }}
                  className="inline-flex h-11 w-10 shrink-0 items-center justify-center rounded-xl border border-[#FFDEBE]/12 text-[#9C8F84] transition hover:text-[#F5EFEA]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  data-ml-label={dictation.isRecording ? 'إيقاف المايك' : 'تشغيل المايك'}
                  data-ml-id="ml-chat-mic-btn"
                  disabled={dictation.isTranscribing}
                  onClick={() => {
                    dictation.toggleRecording();
                    chatInputRef.current?.focus();
                  }}
                  title={dictation.isRecording ? 'إيقاف المايك' : 'اضغط واحچي لتحويل الكلام إلى نص'}
                  className={`inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition disabled:opacity-50 ${
                    dictation.isRecording
                      ? 'border-[#FF5A1F] bg-[#D93814] text-[#FFF8F2] hover:bg-[#B82D0E]'
                      : 'border-[#FFDEBE]/18 bg-[#1A1613] text-[#FFB020] hover:border-[#FF5A1F]'
                  }`}
                >
                  {dictation.isTranscribing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : dictation.isRecording ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span className="hidden sm:inline whitespace-nowrap">إيقاف</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" />
                      <span className="hidden sm:inline whitespace-nowrap">مايك</span>
                    </>
                  )}
                </button>

                <textarea
                  ref={chatInputRef}
                  rows={2}
                  data-ml-label="مربع الكتابة مع Mouse Lava"
                  data-ml-id="ml-chat-input"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (!dictation.isRecording && !dictation.isTranscribing && !chatLoading && inputText.trim()) {
                        void sendMessage(inputText);
                      }
                    }
                  }}
                  placeholder={
                    dictation.isRecording
                      ? 'المايك شغّال — كلامك يظهر هنا… اضغط «إيقاف» ثم عدّل النص واضغط «إرسال»'
                      : 'اكتب أو اضغط «مايك» لتحويل كلامك إلى نص، عدّله براحتك ثم اضغط إرسال...'
                  }
                  className="max-h-36 min-h-[44px] flex-1 resize-none rounded-xl border border-[#FFDEBE]/15 bg-[#161311] px-4 py-2.5 text-sm leading-6 text-[#F5EFEA] placeholder:text-[#7C7066] focus:border-[#FF5A1F] focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={
                    chatLoading ||
                    dictation.isRecording ||
                    dictation.isTranscribing ||
                    !inputText.trim()
                  }
                  aria-label="إرسال"
                  title={
                    dictation.isRecording
                      ? 'أوقف المايك أولاً ثم اضغط إرسال'
                      : 'إرسال الرسالة إلى Mouse Lava'
                  }
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#FF5A1F] px-4 text-xs font-semibold text-[#FFF8F2] transition hover:bg-[#E84D14] disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline whitespace-nowrap">إرسال</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* 3. TASKS & FILE READER */}
        {route === 'tasks' && (
          <TaskWorkspace
            tasks={tasks}
            activeTask={activeTask}
            files={files}
            modelId={selectedModelId}
            onCreateTask={(goal) => createAndRunTask(goal)}
            onPauseToggle={(taskId) => {
              const cur = taskControlRef.current[taskId];
              const next = cur === 'paused' ? 'running' : 'paused';
              taskControlRef.current[taskId] = next;
              setTasks((prev) =>
                prev.map((t) => (t.id === taskId ? { ...t, status: next } : t))
              );
            }}
            onCancelTask={(taskId) => {
              taskControlRef.current[taskId] = 'cancelled';
            }}
            onSelectTask={(taskId) => setActiveTaskId(taskId)}
            onAddFiles={(newFiles) =>
              setFiles((prev) => {
                const map = new Map(prev.map((f) => [f.name, f]));
                newFiles.forEach((f) => map.set(f.name, f));
                return Array.from(map.values());
              })
            }
            onRemoveFile={(name) => setFiles((prev) => prev.filter((f) => f.name !== name))}
            onAnalyzeResult={(fileName, analysis) => {
              setMessages((prev) => [
                ...prev,
                {
                  id: `fa_${Date.now()}`,
                  role: 'assistant',
                  text: `حللتلك ملف **${fileName}**:\n\n${analysis}`,
                  timestamp: Date.now(),
                  mood: 'tasking',
                },
              ]);
            }}
          />
        )}

        {/* 4. ASSISTED GAMING MODE ("خليني ألعب") */}
        {route === 'game' && (
          <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 md:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-[#F5EFEA] md:text-3xl">
                  وضع اللعب المساعد
                </h2>
                <p className="mt-1 text-sm text-[#B8ABA0]">
                  العب براحتك وMouse Lava يراقب النتيجة ويتفاعل وياك حياً بدون ما يغلق أو يوقف اللعبة حتى لو تستخدم المايك.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={dictation.isTranscribing}
                  onClick={dictation.toggleRecording}
                  className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold transition disabled:opacity-50 ${
                    dictation.isRecording
                      ? 'bg-[#D93814] text-[#FFF8F2]'
                      : 'border border-[#FFDEBE]/20 bg-[#141210] text-[#F5EFEA] hover:border-[#FF5A1F]'
                  }`}
                >
                  {dictation.isTranscribing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : dictation.isRecording ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                  <span>
                    {dictation.isTranscribing
                      ? 'جاري تحويل الكلام...'
                      : dictation.isRecording
                      ? 'إيقاف المايك'
                      : 'مايك للكتابة'}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <LavaArcadeGame
                  onTelemetry={(t) => setGameTelemetry(t)}
                  onReaction={(m) => {
                    setBaseMood(m);
                    window.setTimeout(() => setBaseMood('gaming'), 1200);
                  }}
                />
              </div>

              <div className="flex flex-col overflow-hidden rounded-2xl border border-[#FFDEBE]/12 bg-[#141210] lg:col-span-4">
                <div className="h-64 flex-1 bg-[#0C0A09]">
                  <MouseLavaScene
                    mood={effectiveMood}
                    audioLevel={dictation.audioLevel}
                    pointerNormalized={{ x: pointer.normalizedX, y: pointer.normalizedY }}
                    onPoke={handlePoke}
                    compact
                  />
                </div>
                <div className="space-y-3 border-t border-[#FFDEBE]/10 p-4">
                  <p className="text-xs leading-6 text-[#F5EFEA]">{gameCoachLine}</p>
                  {(dictation.micError || dictation.liveHint) && (
                    <p className={`text-xs ${dictation.micError ? 'text-[#FF8C73]' : 'text-[#FFB020]'}`}>
                      {dictation.micError || dictation.liveHint}
                    </p>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendMessage(inputText);
                    }}
                    className="flex items-center gap-2"
                  >
                    <button
                      type="button"
                      disabled={dictation.isTranscribing}
                      onClick={dictation.toggleRecording}
                      aria-label={dictation.isRecording ? 'إيقاف المايك' : 'تشغيل المايك'}
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition disabled:opacity-50 ${
                        dictation.isRecording
                          ? 'border-[#FF5A1F] bg-[#D93814] text-[#FFF8F2]'
                          : 'border-[#FFDEBE]/15 bg-[#0E0C0B] text-[#FFB020] hover:border-[#FF5A1F]'
                      }`}
                    >
                      {dictation.isRecording ? (
                        <Square className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Mic className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <input
                      type="text"
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      placeholder="اكتب أو اضغط المايك أثناء اللعب..."
                      className="flex-1 rounded-lg border border-[#FFDEBE]/15 bg-[#0E0C0B] px-3 py-2 text-xs text-[#F5EFEA] focus:border-[#FF5A1F] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={
                        chatLoading ||
                        dictation.isRecording ||
                        dictation.isTranscribing ||
                        !inputText.trim()
                      }
                      className="rounded-lg bg-[#FF5A1F] px-3 py-2 text-xs font-semibold text-[#FFF8F2] disabled:opacity-40"
                    >
                      إرسال
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 5. OFFICIAL ANDROID APP & AI MODELS */}
        {route === 'app' && (
          <AppAndModelsPanel
            models={models}
            selectedModelId={selectedModelId}
            onSelectModel={setSelectedModelId}
            useCloudTts={useCloudTts}
            onToggleCloudTts={setUseCloudTts}
            ttsAvailable={ttsAvailable}
            pwaInstallable={pwa.isInstallable}
            pwaInstalled={pwa.isInstalled}
            isIOS={pwa.isIOS}
            isOnline={pwa.isOnline}
            onInstallPwa={pwa.install}
          />
        )}
      </main>

      {/* Quiet Footer (Home & Info pages only, keeps chat/game full viewport) */}
      {route !== 'chat' && (
        <footer className="border-t border-[#FFDEBE]/10 px-4 py-6 text-center text-xs text-[#8E8176]">
          iBock AI — Mouse Lava · واجهة عربية عراقية مع ذكاء اصطناعي حقيقي وشخصية ثلاثية الأبعاد
        </footer>
      )}

      <LavaCursorOverlay
        visible={cursorSettings.enabled}
        x={lavaCursor.x}
        y={lavaCursor.y}
        clicking={lavaCursor.clicking}
        showCoords={cursorSettings.showCoords}
        label="Mouse Lava"
      />

      <MouseLavaSettingsModal
        open={cursorSettingsOpen}
        settings={cursorSettings}
        cursorX={androidBridge.status.isNativeAndroid ? androidBridge.status.cursorX : lavaCursor.x}
        cursorY={androidBridge.status.isNativeAndroid ? androidBridge.status.cursorY : lavaCursor.y}
        androidStatus={androidBridge.status}
        onClose={() => setCursorSettingsOpen(false)}
        onUpdateSettings={(patch) => {
          setCursorSettings((prev) => {
            const next = { ...prev, ...patch };
            if (androidBridge.status.isNativeAndroid) {
              if (patch.enabled !== undefined) {
                androidBridge.executeNativeAction({
                  type: 'set_cursor_visible',
                  payload: next.enabled ? 'on' : 'off',
                });
              }
              if (patch.stepPx !== undefined) {
                androidBridge.executeNativeAction({
                  type: 'set_cursor_step',
                  payload: String(next.stepPx),
                });
              }
            }
            return next;
          });
        }}
        onMove={(dir) => {
          const step = cursorSettings.stepPx;
          const dx = dir === 'right' ? step : dir === 'left' ? -step : 0;
          const dy = dir === 'down' ? step : dir === 'up' ? -step : 0;
          setCursorSettings((prev) => ({ ...prev, enabled: true }));
          if (androidBridge.status.isNativeAndroid) {
            androidBridge.executeNativeAction({
              type: 'move_cursor',
              target: dir,
              payload: JSON.stringify({ dx, dy }),
            });
          } else {
            setLavaCursor((prev) => {
              const vw = Math.max(300, window.innerWidth - 36);
              const vh = Math.max(300, window.innerHeight - 36);
              const nextX =
                dir === 'center'
                  ? Math.round(window.innerWidth * 0.5)
                  : Math.min(vw, Math.max(24, prev.x + dx));
              const nextY =
                dir === 'center'
                  ? Math.round(window.innerHeight * 0.5)
                  : Math.min(vh, Math.max(24, prev.y + dy));
              return { ...prev, x: nextX, y: nextY };
            });
          }
        }}
        onTestClick={() => {
          setCursorSettings((prev) => ({ ...prev, enabled: true }));
          if (androidBridge.status.isNativeAndroid) {
            androidBridge.executeNativeAction({ type: 'click_cursor' });
          } else {
            setLavaCursor((prev) => ({ ...prev, clicking: true }));
            const el = document.elementFromPoint(lavaCursor.x, lavaCursor.y) as HTMLElement | null;
            const targetBtn = el?.closest('button, a, input, textarea') as HTMLElement | null;
            if (targetBtn && !targetBtn.closest('[role="dialog"]')) {
              targetBtn.click();
            }
            window.setTimeout(() => {
              setLavaCursor((prev) => ({ ...prev, clicking: false }));
            }, 550);
          }
        }}
        onOpenAccessibilitySettings={androidBridge.openAccessibilitySettings}
      />
    </div>
  );
}
