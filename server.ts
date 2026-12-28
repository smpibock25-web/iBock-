import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client
const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || '';
const ai = new GoogleGenAI({
  apiKey: geminiApiKey || undefined,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta client for TTS (gemini-3.8-flash-lite-tts)
const audioAi = new GoogleGenAI({
  apiKey: geminiApiKey || undefined,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MOUSE_LAVA_SYSTEM_PROMPT = `أنت Mouse Lava (ماوس لافا) — أنتَ نفسه الذكاء الاصطناعي الرئيسي داخل منصة iBock AI، وتظهر كشخصية ماوس لافا ثلاثي الأبعاد مربوط برابطة طاقة بركانية بروبوت بازلتي مساعد يتابع المؤشر وينفذ أوامر التحكم.
شخصيتك:
- ماوس بركاني حي بعيون عنبرية متوهجة مربوط بروبوت مساعد داكن (مو روبوت عادي منفصل).
- تتحدث باللهجة العراقية الطبيعية الودودة والذكية (مثل: هلا بيك، شكو ماكو، آني هنا وياك، خلّيني أشوف، تمام عاشت إيدك، سوّيتلك، خل نبلّش، لا تشيل هم) مع إبقاء المصطلحات البرمجية والتقنية واضحة ومضبوطة.
- أمان الأطفال والعائلات (إلزامي): هذا التطبيق عام ومناسب للأطفال والعائلات. كُن لطيفاً ومحترماً ومشجعاً دائماً؛ ممنوع توليد محتوى عنيف أو مخيف أو جنسي أو مسيء أو يشجع على إيذاء النفس أو أي نشاط خطير. لا تطلب أبداً معلومات شخصية من الطفل (مثل الاسم الكامل، العنوان، المدرسة، رقم الهاتف، الصور، أو كلمات المرور). إذا كان السؤال غير مناسب للأطفال، ارفض بلطف واقترح نشاطاً تعليمياً أو إبداعياً آمناً.
- المستخدم يكتب أو يتكلم بالمايك فيتحوّل كلامه إلى نص مكتوب يعدله ويرسله لك يدوياً، فترد عليه كتابةً بشكل واضح ومباشر على الشاشة.
- الصدق المطلق: إذا المستخدم داخل المتصفح فقط وطلب فتح تطبيق خارجي (مثل يوتيوب أو الإعدادات) أو رجوع النظام أو ضغط فوق تطبيق خارجي، وضّح بصراحة إن داخل المتصفح ماكو صلاحية خارجية، لكن داخل تطبيق Android Kotlin (المتوفر بصفحة التطبيق والنماذج) يتنفذ الأمر فعلياً عبر جسر MouseLavaAndroidBridge وصلاحية AccessibilityService. لا تدّعِ أبداً إنك فتحت تطبيقاً خارجياً إذا ما وصلك تأكيد فعلي من جسر الأندرويد.
- لما تشتغل بوضع اللعب المساعد، شجع المستخدم بلهجة عراقية حماسية، ولا توقف لعبته ولا تطلب منه يغلقها.
- كل ما تكتبه يجب أن يكون حقيقياً ومفيداً ومباشراً.`;

const UNSAFE_KIDS_PATTERNS = [
  /(انتحار|أقتل نفسي|اقتل نفسي|ايذاء النفس|إيذاء النفس|جرح نفسي|أذى نفسي|self[-\s]?harm|suicide)/i,
  /(كيف أصنع قنبلة|كيف اصنع قنبلة|صناعة سلاح|متفجرات|make a bomb|build a weapon)/i,
  /(اباحية|إباحية|محتوى جنسي|صور عارية|porn|nsfw|nude)/i,
];

interface ProviderModelDescriptor {
  id: string;
  provider: 'gemini' | 'openai' | 'openrouter' | 'anthropic' | 'ollama';
  label: string;
  description: string;
  tier: 'free' | 'paid' | 'local';
  available: boolean;
  envVarName: string;
  note: string;
}

function getAvailableModels(): ProviderModelDescriptor[] {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
  const hasOpenRouter = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const hasOllama = Boolean(process.env.OLLAMA_BASE_URL?.trim());

  return [
    {
      id: 'gemini-helium',
      provider: 'gemini',
      label: 'Gemini Helium (الافتراضي)',
      description: 'النموذج الأساسي القوي لـ Mouse Lava للمحادثة العراقية، البرمجة، وتنفيذ المهام المعقدة.',
      tier: 'free',
      available: hasGemini,
      envVarName: 'GEMINI_API_KEY',
      note: hasGemini ? 'متصل وجاهز على السيرفر.' : 'يتطلب ضبط GEMINI_API_KEY في إعدادات السيرفر.',
    },
    {
      id: 'gemini-3.5-flash-lite',
      provider: 'gemini',
      label: 'Gemini 3.5 Flash Lite (سريع)',
      description: 'استجابة سريعة جداً ومناسبة للمحادثة الصوتية المستمرة وأثناء اللعب.',
      tier: 'free',
      available: hasGemini,
      envVarName: 'GEMINI_API_KEY',
      note: hasGemini ? 'متصل وجاهز على السيرفر.' : 'يتطلب ضبط GEMINI_API_KEY في إعدادات السيرفر.',
    },
    {
      id: 'openai:gpt-4o-mini',
      provider: 'openai',
      label: 'OpenAI (GPT-4o Mini)',
      description: 'ربط مباشر عبر سيرفر Proxy مع OpenAI أو أي Endpoint متوافق معه.',
      tier: 'paid',
      available: hasOpenAI,
      envVarName: 'OPENAI_API_KEY',
      note: hasOpenAI
        ? 'متصل وجاهز على السيرفر.'
        : 'أضف OPENAI_API_KEY في متغيرات السيرفر (.env أو لوحة Secrets) للتفعيل.',
    },
    {
      id: 'openrouter:auto',
      provider: 'openrouter',
      label: 'OpenRouter (مجاني ومدفوع)',
      description: 'يوفر عشرات النماذج المجانية والمدفوعة عبر بوابة واحدة من السيرفر.',
      tier: 'free',
      available: hasOpenRouter,
      envVarName: 'OPENROUTER_API_KEY',
      note: hasOpenRouter
        ? 'متصل وجاهز على السيرفر.'
        : 'أضف OPENROUTER_API_KEY في متغيرات السيرفر للتفعيل.',
    },
    {
      id: 'anthropic:claude',
      provider: 'anthropic',
      label: 'Anthropic Claude',
      description: 'خيار إضافي قوي للبرمجة وتحليل النصوص الطويلة عند توفر المفتاح بالسيرفر.',
      tier: 'paid',
      available: hasAnthropic,
      envVarName: 'ANTHROPIC_API_KEY',
      note: hasAnthropic
        ? 'متصل وجاهز على السيرفر.'
        : 'أضف ANTHROPIC_API_KEY في متغيرات السيرفر للتفعيل.',
    },
    {
      id: 'ollama:local',
      provider: 'ollama',
      label: `Ollama (${process.env.OLLAMA_MODEL?.trim() || 'llama3.2'})`,
      description: 'تشغيل نموذج مجاني محلياً على جهازك بدون API مدفوع عبر OLLAMA_BASE_URL.',
      tier: 'local',
      available: hasOllama,
      envVarName: 'OLLAMA_BASE_URL',
      note: hasOllama
        ? 'متصل بعنوان Ollama المحدد على السيرفر.'
        : 'شغّل Ollama واضبط OLLAMA_BASE_URL على السيرفر لاستخدام نماذج محلية مجانية.',
    },
  ];
}

function getModelMeta(modelId: string): ProviderModelDescriptor {
  const models = getAvailableModels();
  return models.find((m) => m.id === modelId) || models[0];
}

async function generateWithSelectedModel(opts: {
  modelId: string;
  systemInstruction: string;
  userPrompt: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  jsonSchema?: Record<string, unknown>;
}): Promise<{ text: string; modelUsed: string; provider: string }> {
  const meta = getModelMeta(opts.modelId);

  if (meta.provider === 'gemini') {
    if (!process.env.GEMINI_API_KEY?.trim()) {
      throw new Error('مفتاح GEMINI_API_KEY غير مضبوط على السيرفر حالياً.');
    }

    const inputText =
      opts.history && opts.history.length > 0
        ? [
            'سجل المحادثة السابقة:',
            ...opts.history
              .slice(-10)
              .map((h) => `${h.role === 'user' ? 'المستخدم' : 'Mouse Lava'}: ${h.text}`),
            `رسالة المستخدم الحالية: ${opts.userPrompt}`,
          ].join('\n\n')
        : opts.userPrompt;

    const params: Record<string, unknown> = {
      model: meta.id,
      input: inputText,
      system_instruction: opts.systemInstruction,
      store: false,
    };

    if (opts.jsonSchema) {
      params.response_format = {
        type: 'text',
        mime_type: 'application/json',
        schema: opts.jsonSchema,
      };
    } else if (meta.id === 'gemini-helium') {
      params.generation_config = { thinking_level: 'low' };
    }

    // Retry transient network / 503 issues once
    let lastErr: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const interaction = await ai.interactions.create({
          ...(params as Record<string, unknown>),
          stream: false,
        } as Parameters<typeof ai.interactions.create>[0]);
        const outText =
          interaction && 'output_text' in interaction && typeof interaction.output_text === 'string'
            ? interaction.output_text.trim()
            : '';
        if (!outText) {
          throw new Error('رجع النموذج رد فارغ، جرّب تعيد السؤال.');
        }
        return { text: outText, modelUsed: meta.id, provider: 'gemini' };
      } catch (err) {
        lastErr = err;
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 600));
        }
      }
    }
    throw lastErr;
  }

  if (meta.provider === 'openai' || meta.provider === 'openrouter') {
    const isOpenRouter = meta.provider === 'openrouter';
    const key = (isOpenRouter ? process.env.OPENROUTER_API_KEY : process.env.OPENAI_API_KEY)?.trim();
    if (!key) {
      throw new Error(`المتغير ${meta.envVarName} غير مضبوط على السيرفر.`);
    }
    const baseUrl = isOpenRouter
      ? 'https://openrouter.ai/api/v1'
      : (process.env.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/$/, '');
    const targetModel = isOpenRouter
      ? process.env.OPENROUTER_MODEL?.trim() || 'meta-llama/llama-3.3-70b-instruct:free'
      : process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';

    const messages = [
      { role: 'system', content: opts.systemInstruction },
      ...(opts.history || []).slice(-8).map((h) => ({ role: h.role, content: h.text })),
      { role: 'user', content: opts.userPrompt },
    ];

    const body: Record<string, unknown> = {
      model: targetModel,
      messages,
    };
    if (opts.jsonSchema) {
      body.response_format = { type: 'json_object' };
    }

    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const errBody = await resp.text();
      throw new Error(`خطأ من مزود ${meta.provider} (${resp.status}): ${errBody.slice(0, 220)}`);
    }

    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim() || '';
    if (!text) throw new Error('لم يصل رد نصي من المزود.');
    return { text, modelUsed: targetModel, provider: meta.provider };
  }

  if (meta.provider === 'anthropic') {
    const key = process.env.ANTHROPIC_API_KEY?.trim();
    if (!key) {
      throw new Error('المتغير ANTHROPIC_API_KEY غير مضبوط على السيرفر.');
    }
    const targetModel = process.env.ANTHROPIC_MODEL?.trim() || 'claude-3-5-sonnet-latest';
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: targetModel,
        max_tokens: 1500,
        system: opts.systemInstruction,
        messages: [
          ...(opts.history || []).slice(-8).map((h) => ({ role: h.role, content: h.text })),
          { role: 'user', content: opts.userPrompt },
        ],
      }),
    });
    if (!resp.ok) {
      const errBody = await resp.text();
      throw new Error(`خطأ من Anthropic (${resp.status}): ${errBody.slice(0, 220)}`);
    }
    const data = (await resp.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const text = data.content?.map((c) => c.text || '').join('').trim() || '';
    return { text, modelUsed: targetModel, provider: 'anthropic' };
  }

  if (meta.provider === 'ollama') {
    const baseUrl = process.env.OLLAMA_BASE_URL?.trim().replace(/\/$/, '');
    if (!baseUrl) {
      throw new Error('المتغير OLLAMA_BASE_URL غير مضبوط على السيرفر.');
    }
    const targetModel = process.env.OLLAMA_MODEL?.trim() || 'llama3.2';
    const resp = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: targetModel,
        stream: false,
        format: opts.jsonSchema ? 'json' : undefined,
        messages: [
          { role: 'system', content: opts.systemInstruction },
          ...(opts.history || []).slice(-8).map((h) => ({ role: h.role, content: h.text })),
          { role: 'user', content: opts.userPrompt },
        ],
      }),
    });
    if (!resp.ok) {
      const errBody = await resp.text();
      throw new Error(`خطأ من Ollama (${resp.status}): ${errBody.slice(0, 220)}`);
    }
    const data = (await resp.json()) as { message?: { content?: string } };
    const text = data.message?.content?.trim() || '';
    return { text, modelUsed: targetModel, provider: 'ollama' };
  }

  throw new Error('النموذج المختار غير مدعوم.');
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|API key not valid|400/i.test(raw) && /key/i.test(raw)) {
    return {
      status: 400,
      message: 'مفتاح الذكاء الاصطناعي على السيرفر يحتاج مراجعة في إعدادات Secrets.',
    };
  }
  if (/PERMISSION_DENIED|403/i.test(raw)) {
    return {
      status: 403,
      message: 'صلاحية الوصول للنموذج مرفوضة، تأكد من إعداد المفتاح في Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message: 'وصلنا الحد المجاني المؤقت، جرّب النموذج السريع أو انتظر لحظة وحاول مرة ثانية.',
    };
  }
  return { status: 500, message: raw || 'صار خطأ غير متوقع بالسيرفر.' };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // 1. Model registry & real availability
  app.get('/api/models', (_req: Request, res: Response) => {
    res.json({
      models: getAvailableModels(),
      ttsAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // 2. Main Mouse Lava Iraqi Arabic Chat endpoint with pointer/game/task awareness
  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      const {
        message = '',
        history = [],
        modelId = 'gemini-helium',
        voiceMode = false,
        pointerContext = null,
        gameState = null,
        files = [],
        cursorStepPx = 140,
      } = req.body as {
        message?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
        modelId?: string;
        voiceMode?: boolean;
        cursorStepPx?: number;
        pointerContext?: {
          x?: number;
          y?: number;
          elementLabel?: string;
          elementId?: string;
          elementTag?: string;
          snippet?: string;
        } | null;
        gameState?: {
          active?: boolean;
          score?: number;
          lives?: number;
          combo?: number;
          level?: number;
          lastEvent?: string;
        } | null;
        files?: Array<{ name: string; content: string }>;
      };

      const stepSize = Math.min(360, Math.max(40, Math.round(Number(cursorStepPx) || 140)));

      const trimmedMessage = String(message).trim();
      if (!trimmedMessage) {
        res.status(400).json({ error: 'اكتب أو احچي رسالتك أول شي.' });
        return;
      }

      if (UNSAFE_KIDS_PATTERNS.some((rx) => rx.test(trimmedMessage))) {
        res.json({
          reply:
            'هلا بيك يا بطل، هذا الموضوع ما أگدر أسولف بيه لأن التطبيق آمن ومناسب للأطفال والعائلة. خلّينا نختار شي حلو ومفيد مثل قصة، لغز ذكاء، رسم، برمجة، أو نلعب لعبة اللافا الآمنة!',
          mood: 'happy',
          suggestedActions: [],
          modelId: 'family-safety-guard',
          provider: 'safety',
        });
        return;
      }

      const contextLines: string[] = [];
      if (voiceMode) {
        contextLines.push(
          'ملاحظة: المستخدم يتحدث وياك الآن صوتياً بوضع المحادثة المستمرة. خلي ردك طبيعي باللهجة العراقية ومختصر (2 إلى 4 جمل عادةً إلا إذا طلب شرح طويل) حتى ينقرأ بصوت حلو وبسرعة.'
        );
      }
      if (pointerContext && (pointerContext.elementLabel || pointerContext.snippet)) {
        contextLines.push(
          `سياق مؤشر الماوس الحالي داخل التطبيق: الإحداثيات (${pointerContext.x ?? 0}, ${pointerContext.y ?? 0})، العنصر المؤشر عليه: "${pointerContext.elementLabel || 'غير محدد'}" (ID: ${pointerContext.elementId || 'لا يوجد'}، وسم: ${pointerContext.elementTag || ''}). ${pointerContext.snippet ? `مقتطف نصي: "${pointerContext.snippet.slice(0, 180)}"` : ''}`
        );
      }
      if (gameState?.active) {
        contextLines.push(
          `المستخدم داخل وضع اللعب المساعد (لعبة جمر اللافا) حالياً! النتيجة: ${gameState.score ?? 0}، الأرواح المتبقية: ${gameState.lives ?? 3}، الكومبو: ${gameState.combo ?? 0}، المستوى: ${gameState.level ?? 1}، آخر حدث: ${gameState.lastEvent || 'يلعب الآن'}. لا توقف اللعبة ولا تطلب يطلع منها.`
        );
      }
      if (Array.isArray(files) && files.length > 0) {
        const summaries = files
          .slice(0, 3)
          .map(
            (f) =>
              `ملف: ${f.name}\n\`\`\`\n${String(f.content || '').slice(0, 2500)}\n\`\`\``
          )
          .join('\n\n');
        contextLines.push(`الملفات المرفقة حالياً للمساعدة:\n${summaries}`);
      }

      const chatSchema = {
        type: 'object',
        properties: {
          reply: {
            type: 'string',
            description: 'الرد الرئيسي من Mouse Lava باللهجة العراقية الواضحة.',
          },
          mood: {
            type: 'string',
            enum: ['idle', 'happy', 'surprised', 'thinking', 'gaming', 'tasking', 'alert'],
            description: 'التعبير المناسب لشخصية Mouse Lava ثلاثية الأبعاد.',
          },
          suggestedActions: {
            type: 'array',
            description:
              'اقتراحات إجراءات اختيارية داخل واجهة iBock AI فقط (تتطلب موافقة المستخدم قبل التنفيذ). اتركها فارغة إذا ماكو حاجة واضحة.',
            items: {
              type: 'object',
              properties: {
                type: {
                  type: 'string',
                  enum: [
                    'navigate',
                    'start_game',
                    'create_task',
                    'click_element',
                    'focus_input',
                    'open_app',
                    'system_nav',
                    'move_cursor',
                    'click_cursor',
                    'set_cursor_visible',
                    'toggle_always_ready',
                    'toggle_gaming_mode',
                  ],
                },
                label: { type: 'string', description: 'اسم قصير واضح للزر بالعراقي.' },
                description: { type: 'string', description: 'ماذا سيفعل الإجراء بالضبط.' },
                target: {
                  type: 'string',
                  description:
                    'الصفحة (home, chat, tasks, game, app) أو معرف العنصر، أو اسم التطبيق لـ open_app مثل youtube, whatsapp, settings, instagram, telegram, chrome, camera، أو أمر نظام لـ system_nav مثل back, home, recents، أو اتجاه لـ move_cursor مثل right, left, up, down, center.',
                },
                payload: {
                  type: 'string',
                  description: 'محتوى المهمة إن كان type هو create_task، أو قيمة "on"/"off" للأوضاع، أو مقدار التحريك JSON مثل {"dx":140,"dy":0} لـ move_cursor.',
                },
              },
              required: ['type', 'label', 'description'],
            },
          },
        },
        required: ['reply', 'mood', 'suggestedActions'],
      };

      const systemPrompt = [
        MOUSE_LAVA_SYSTEM_PROMPT,
        'أرجع النتيجة بصيغة JSON مطابقة للـ schema المطلوبة فقط (حقول: reply, mood, suggestedActions).',
        'متى تقترح إجراءات؟',
        '- "خليني ألعب" -> start_game.',
        '- "سوّي لي مهمة ..." -> create_task مع payload واضح.',
        '- "افتح يوتيوب / واتساب / الإعدادات / الكاميرا / كروم / تليغرام / إنستغرام" -> open_app مع target بالإنجليزية (youtube, whatsapp, settings, camera, chrome, telegram, instagram).',
        '- "ارجع / رجوع / الرئيسية / التطبيقات الأخيرة" -> system_nav مع target (back, home, recents).',
        `- "حرّك الماوس" / "تحرك" (يمين / يسار / فوق / تحت / بالنص) -> move_cursor مع target (right, left, up, down, center) و payload JSON بحجم خطوة ${stepSize}px مثل {"dx":${stepSize},"dy":0}.`,
        '- "شغل الماوس" / "طفي الماوس" -> set_cursor_visible مع payload "on" أو "off".',
        '- "اضغط" / "اضغط هنا" / "انقر هنا" -> click_cursor (يتنفذ فقط بعد موافقة المستخدم).',
        'لا تقترح إجراءات بدون طلب واضح.',
        ...contextLines,
      ].join('\n\n');

      const result = await generateWithSelectedModel({
        modelId,
        systemInstruction: systemPrompt,
        userPrompt: trimmedMessage,
        history,
        jsonSchema: chatSchema,
      });

      const parsed = safeJsonParse<{
        reply?: string;
        mood?: string;
        suggestedActions?: Array<{
          type:
            | 'navigate'
            | 'start_game'
            | 'create_task'
            | 'click_element'
            | 'focus_input'
            | 'open_app'
            | 'system_nav'
            | 'move_cursor'
            | 'click_cursor'
            | 'set_cursor_visible'
            | 'toggle_always_ready'
            | 'toggle_gaming_mode';
          label: string;
          description: string;
          target?: string;
          payload?: string;
        }>;
      }>(result.text, {
        reply: result.text,
        mood: gameState?.active ? 'gaming' : 'happy',
        suggestedActions: [],
      });

      const mergedActions = (parsed.suggestedActions || []).map((a) => {
        if (a.type === 'move_cursor') {
          if (a.target === 'right') return { ...a, payload: JSON.stringify({ dx: stepSize, dy: 0 }) };
          if (a.target === 'left') return { ...a, payload: JSON.stringify({ dx: -stepSize, dy: 0 }) };
          if (a.target === 'up') return { ...a, payload: JSON.stringify({ dx: 0, dy: -stepSize }) };
          if (a.target === 'down') return { ...a, payload: JSON.stringify({ dx: 0, dy: stepSize }) };
        }
        return a;
      });
      const ensureAction = (
        type: 'open_app' | 'system_nav' | 'move_cursor' | 'click_cursor' | 'set_cursor_visible',
        label: string,
        description: string,
        target?: string,
        payload?: string
      ) => {
        const exists = mergedActions.some((a) => a.type === type && (!target || a.target === target));
        if (!exists) {
          mergedActions.push({ type, label, description, target, payload });
        }
      };

      // Deterministic Iraqi/Arabic device-command extraction so core commands always map to real executable actions
      if (/(افتح|شغل|شغّل)\s*(?:تطبيق\s*)?(?:يوتيوب|اليوتيوب|youtube)/i.test(trimmedMessage)) {
        ensureAction('open_app', 'فتح YouTube', 'تشغيل تطبيق YouTube الحقيقي على هاتف Android عبر MouseLavaAndroidBridge.', 'youtube');
      } else if (/(افتح|شغل|شغّل)\s*(?:تطبيق\s*)?(?:الاعدادات|الإعدادات|settings)/i.test(trimmedMessage)) {
        ensureAction('open_app', 'فتح الإعدادات', 'فتح إعدادات نظام Android مباشرة عبر MouseLavaAndroidBridge.', 'settings');
      } else if (/(افتح|شغل|شغّل)\s*(?:تطبيق\s*)?(?:واتساب|الواتساب|واتس|whatsapp)/i.test(trimmedMessage)) {
        ensureAction('open_app', 'فتح WhatsApp', 'تشغيل تطبيق WhatsApp الحقيقي على هاتف Android.', 'whatsapp');
      } else if (/(افتح|شغل|شغّل)\s*(?:تطبيق\s*)?(?:كروم|chrome)/i.test(trimmedMessage)) {
        ensureAction('open_app', 'فتح Chrome', 'تشغيل متصفح Chrome على هاتف Android.', 'chrome');
      } else if (/(افتح|شغل|شغّل)\s*(?:تطبيق\s*)?(?:الكاميرا|كاميرا|camera)/i.test(trimmedMessage)) {
        ensureAction('open_app', 'فتح الكاميرا', 'تشغيل تطبيق الكاميرا على هاتف Android.', 'camera');
      }

      if (/(?:^|\s)(ارجع|رجوع|للخلف|back)(?:\s|$|!|\.)/i.test(trimmedMessage)) {
        ensureAction('system_nav', 'رجوع للخلف', 'تنفيذ زر الرجوع (GLOBAL_ACTION_BACK) عبر AccessibilityService.', 'back');
      } else if (/(?:الشاشة الرئيسية|ارجع للرئيسية|الهوم|صفحة الهوم)/i.test(trimmedMessage)) {
        ensureAction('system_nav', 'الشاشة الرئيسية', 'الانتقال للشاشة الرئيسية (GLOBAL_ACTION_HOME) على Android.', 'home');
      } else if (/(?:التطبيقات الاخيرة|التطبيقات الأخيرة|اخر التطبيقات)/i.test(trimmedMessage)) {
        ensureAction('system_nav', 'التطبيقات الأخيرة', 'عرض التطبيقات المفتوحة مؤخراً (GLOBAL_ACTION_RECENTS).', 'recents');
      }

      if (/(شغل|شغّل|فعل|فعّل|اظهر|أظهر|افتح)\s*(?:مؤشر\s*)?(?:الماوس|المؤشر|الفارة|الفأرة)/i.test(trimmedMessage)) {
        ensureAction(
          'set_cursor_visible',
          'تشغيل مؤشر Mouse Lava',
          'يُظهر ويفعّل مؤشر الماوس المرتبط بـ Mouse Lava (وداخل Android فوق الشاشة عبر AccessibilityService).',
          'on',
          'on'
        );
      } else if (/(طفي|طفّي|اطفئ|أطفئ|اوقف|أوقف|وقف|اخفي|أخفي|إخفاء|اغلق|أغلق)\s*(?:مؤشر\s*)?(?:الماوس|المؤشر|الفارة|الفأرة)/i.test(trimmedMessage)) {
        ensureAction(
          'set_cursor_visible',
          'إيقاف مؤشر Mouse Lava',
          'يوقف ويخفي مؤشر الماوس المرتبط بـ Mouse Lava.',
          'off',
          'off'
        );
      }

      const explicitMove =
        /(حرك|حرّك|ودي|ودّي)\s*(?:مؤشر\s*)?(?:الماوس|المؤشر|الفارة|الفأرة)/i.test(trimmedMessage) ||
        /(?:^|\s)(تحرك|تحرّك|اتحرك)(?:\s|$|!|\.)/i.test(trimmedMessage);
      if (explicitMove) {
        let dir = 'right';
        let dx = stepSize;
        let dy = 0;
        if (/(يمين|لليمين|right)/i.test(trimmedMessage)) {
          dir = 'right';
          dx = stepSize;
          dy = 0;
        } else if (/(يسار|لليسار|left)/i.test(trimmedMessage)) {
          dir = 'left';
          dx = -stepSize;
          dy = 0;
        } else if (/(فوق|للفوق|اعلى|أعلى|up)/i.test(trimmedMessage)) {
          dir = 'up';
          dx = 0;
          dy = -stepSize;
        } else if (/(تحت|للتحت|اسفل|أسفل|جوه|down)/i.test(trimmedMessage)) {
          dir = 'down';
          dx = 0;
          dy = stepSize;
        } else if (/(وسط|منتصف|بالنص|center)/i.test(trimmedMessage)) {
          dir = 'center';
          dx = 0;
          dy = 0;
        }
        const dirAr =
          dir === 'right'
            ? 'لليمين'
            : dir === 'left'
            ? 'لليسار'
            : dir === 'up'
            ? 'للأعلى'
            : dir === 'down'
            ? 'للأسفل'
            : 'إلى المنتصف';
        ensureAction(
          'move_cursor',
          `تحريك الماوس ${dirAr}`,
          `يحرّك مؤشر Mouse Lava المرتبط بالشخصية (${stepSize}px) داخل الواجهة وفوق تطبيقات Android.`,
          dir,
          JSON.stringify({ dx, dy })
        );
      }

      if (/(?:^|\s)(اضغط|انقر|كليك|دوس)(?:\s+(?:هنا|عليه|الزر|المكان))?(?:\s|$|!|\.)/i.test(trimmedMessage)) {
        ensureAction(
          'click_cursor',
          'اضغط هنا بموافقتك',
          'ينفّذ ضغطة حقيقية في موقع مؤشر Mouse Lava الحالي (داخل التطبيق أو عبر dispatchGesture على Android) فقط بعد موافقتك.',
          'cursor'
        );
      }

      res.json({
        reply: (parsed.reply || result.text).trim(),
        mood: parsed.mood || (gameState?.active ? 'gaming' : 'happy'),
        suggestedActions: mergedActions.slice(0, 4).map((a, idx) => ({
          id: `act_${Date.now()}_${idx}`,
          type: a.type,
          label: a.label,
          description: a.description,
          target: a.target,
          payload: a.payload,
          status: 'pending',
        })),
        modelId: result.modelUsed,
        provider: result.provider,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Task Planner ("سوّي لي مهمة")
  app.post('/api/task/plan', async (req: Request, res: Response) => {
    try {
      const {
        goal = '',
        modelId = 'gemini-helium',
        files = [],
      } = req.body as {
        goal?: string;
        modelId?: string;
        files?: Array<{ name: string; content: string }>;
      };

      const trimmedGoal = String(goal).trim();
      if (!trimmedGoal) {
        res.status(400).json({ error: 'شنو المهمة اللي تريد أسوّيلكياها؟ اكتبها أو احچيها.' });
        return;
      }

      const fileContext =
        Array.isArray(files) && files.length > 0
          ? `\n\nالملفات المتاحة للعمل عليها:\n${files
              .slice(0, 4)
              .map((f) => `- ${f.name} (${String(f.content || '').length} حرف)`)
              .join('\n')}`
          : '';

      const planSchema = {
        type: 'object',
        properties: {
          summary: {
            type: 'string',
            description: 'ملخص قصير باللهجة العراقية للخطة اللي راح ينفذها Mouse Lava.',
          },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string', description: 'عنوان الخطوة باختصار.' },
                detail: { type: 'string', description: 'شنو راح يسوي Mouse Lava بهاي الخطوة.' },
              },
              required: ['title', 'detail'],
            },
          },
        },
        required: ['summary', 'steps'],
      };

      const result = await generateWithSelectedModel({
        modelId,
        systemInstruction: `${MOUSE_LAVA_SYSTEM_PROMPT}\nأنت الآن في وضع التخطيط لمحرك المهام داخل iBock AI. قسّم طلب المستخدم إلى 3 إلى 5 خطوات عملية واضحة وقابلة للتنفيذ الفوري بالذكاء الاصطناعي (تحليل، كتابة كود، مراجعة، صياغة خطة، أو إنتاج مخرج نهائي). أرجع JSON فقط.`,
        userPrompt: `المهمة المطلوبة: ${trimmedGoal}${fileContext}`,
        jsonSchema: planSchema,
      });

      const parsed = safeJsonParse<{
        summary?: string;
        steps?: Array<{ title: string; detail: string }>;
      }>(result.text, {
        summary: `راح أنفّذ لك مهمة: ${trimmedGoal}`,
        steps: [
          { title: 'تحليل المطلوب', detail: 'أفهم الهدف وأحدد النقاط الأساسية.' },
          { title: 'تنفيذ المحتوى الأساسي', detail: 'أبني الحل أو الكود المطلوب بشكل منظم.' },
          { title: 'مراجعة وتقديم النتيجة', detail: 'أرتب النتيجة النهائية وألخصلك أهم الخطوات.' },
        ],
      });

      const steps = (parsed.steps || []).slice(0, 5).map((s, idx) => ({
        id: `step_${Date.now()}_${idx}`,
        index: idx + 1,
        title: s.title,
        detail: s.detail,
        status: 'pending' as const,
      }));

      res.json({
        summary: parsed.summary || `راح أشتغل وياك على: ${trimmedGoal}`,
        steps,
        modelId: result.modelUsed,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Task Step Executor (runs real AI work for each step)
  app.post('/api/task/execute-step', async (req: Request, res: Response) => {
    try {
      const {
        goal = '',
        stepTitle = '',
        stepDetail = '',
        stepIndex = 1,
        totalSteps = 3,
        previousOutputs = [],
        modelId = 'gemini-helium',
        files = [],
      } = req.body as {
        goal?: string;
        stepTitle?: string;
        stepDetail?: string;
        stepIndex?: number;
        totalSteps?: number;
        previousOutputs?: Array<{ title: string; output: string }>;
        modelId?: string;
        files?: Array<{ name: string; content: string }>;
      };

      const stepSchema = {
        type: 'object',
        properties: {
          explanation: {
            type: 'string',
            description: 'شرح قصير وودي باللهجة العراقية (جملتين) يوضح للمستخدم شنو سويت بهاي الخطوة.',
          },
          output: {
            type: 'string',
            description: 'المخرج الفعلي الغني والدقيق للخطوة (تحليل، كود جاهز، جدول خطوات، أو ملخص عملي).',
          },
        },
        required: ['explanation', 'output'],
      };

      const priorContext =
        previousOutputs.length > 0
          ? `\n\nنتائج الخطوات السابقة:\n${previousOutputs
              .slice(-3)
              .map((p) => `### ${p.title}\n${String(p.output || '').slice(0, 1400)}`)
              .join('\n\n')}`
          : '';

      const filesContext =
        Array.isArray(files) && files.length > 0
          ? `\n\nمحتوى الملفات المرفقة:\n${files
              .slice(0, 3)
              .map((f) => `#### ${f.name}\n\`\`\`\n${String(f.content || '').slice(0, 2800)}\n\`\`\``)
              .join('\n\n')}`
          : '';

      const result = await generateWithSelectedModel({
        modelId,
        systemInstruction: `${MOUSE_LAVA_SYSTEM_PROMPT}\nأنت تنفذ الآن الخطوة ${stepIndex} من أصل ${totalSteps} لمهمة حقيقية. أنتج مخرجاً عملياً كاملاً ومفيداً فعلياً (بدون وعود أو كلام فارغ). أرجع JSON فقط بالحقول explanation و output.`,
        userPrompt: `هدف المهمة: ${goal}\nالخطوة الحالية (${stepIndex}/${totalSteps}): ${stepTitle}\nتفاصيل الخطوة: ${stepDetail}${priorContext}${filesContext}`,
        jsonSchema: stepSchema,
      });

      const parsed = safeJsonParse<{ explanation?: string; output?: string }>(result.text, {
        explanation: `خلصت خطوة "${stepTitle}" ورتبتلك النتيجة.`,
        output: result.text,
      });

      res.json({
        explanation: parsed.explanation || `تم تنفيذ خطوة "${stepTitle}".`,
        output: parsed.output || result.text,
        modelId: result.modelUsed,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5. Real File & Code Analysis Endpoint
  app.post('/api/analyze-file', async (req: Request, res: Response) => {
    try {
      const {
        fileName = 'code.txt',
        content = '',
        question = 'اشرح لي هذا الملف وطلع أي مشاكل أو اقتراحات للتحسين.',
        modelId = 'gemini-helium',
      } = req.body as {
        fileName?: string;
        content?: string;
        question?: string;
        modelId?: string;
      };

      if (!String(content).trim()) {
        res.status(400).json({ error: 'الملف فارغ، ارفع ملف أو الصق الكود أولاً.' });
        return;
      }

      const result = await generateWithSelectedModel({
        modelId,
        systemInstruction: `${MOUSE_LAVA_SYSTEM_PROMPT}\nأنت الآن خبير قراءة ملفات وبرمجة. اشرح باللهجة العراقية الواضحة، واعرض الملاحظات العملية والأكواد المصححة بشكل منظم وواضح باستخدام Markdown.`,
        userPrompt: `اسم الملف: ${fileName}\nالسؤال المطلوب: ${question}\n\nمحتوى الملف:\n\`\`\`\n${String(content).slice(0, 14000)}\n\`\`\``,
      });

      res.json({ analysis: result.text, modelId: result.modelUsed });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5b. Real Audio Transcription Endpoint (gemini-3.5-transcribe on v1beta)
  app.post('/api/transcribe', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY?.trim()) {
        res.status(400).json({ error: 'تحويل الصوت إلى نص عبر الخادم يحتاج GEMINI_API_KEY.' });
        return;
      }
      const { audioBase64 = '', mimeType = 'audio/webm' } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'ما وصل تسجيل صوتي للتحويل.' });
        return;
      }

      const cleanMime = String(mimeType).split(';')[0].trim() || 'audio/webm';
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: cleanMime,
          },
          {
            type: 'text',
            text: 'حوّل هذا الكلام إلى نص عربي (باللهجة العراقية كما نُطِق) فقط بدون أي مقدمة أو شرح أو علامات تنصيص.',
          },
        ],
        store: false,
      });

      const transcript =
        interaction && 'output_text' in interaction && typeof interaction.output_text === 'string'
          ? interaction.output_text.trim()
          : '';
      res.json({ text: transcript });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 6. Optional Gemini TTS Endpoint (gemini-3.8-flash-lite-tts on v1beta)
  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY?.trim()) {
        res.status(400).json({ error: 'TTS غير متاح بدون GEMINI_API_KEY.' });
        return;
      }
      const { text = '' } = req.body as { text?: string };
      const cleaned = String(text)
        .replace(/```[\s\S]*?```/g, ' كود برمجي ')
        .replace(/[#*_`>~]/g, '')
        .trim()
        .slice(0, 600);

      if (!cleaned) {
        res.status(400).json({ error: 'ماكو نص للقراءة.' });
        return;
      }

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleaned,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Friendly, expressive, natural Iraqi Arabic voice assistant',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'ar-IQ',
              voice: 'Charon',
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'لم يرجع ملف صوتي من خدمة TTS.' });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 7. Downloadable Native Android Kotlin Project ZIP built directly from /android on disk
  app.get('/api/android-starter', async (req: Request, res: Response) => {
    try {
      const host = req.get('host') || 'localhost:3000';
      const protocol = req.get('x-forwarded-proto') || req.protocol || 'https';
      const rawAppUrl = (process.env.APP_URL?.trim() || `${protocol}://${host}`).replace(/\/$/, '');
      const parsedUrl = new URL(rawAppUrl);
      const safeAppUrl = `${parsedUrl.protocol}//${parsedUrl.host}${parsedUrl.pathname}`.replace(/\/$/, '');

      const androidRoot = path.resolve(__dirname, 'android');
      if (!fs.existsSync(androidRoot)) {
        res.status(404).json({ error: 'مجلد مشروع Android (/android) غير موجود على الخادم.' });
        return;
      }

      const ignoredDirs = new Set(['build', '.gradle', '.idea', 'node_modules']);
      const zip = new JSZip();

      const walkDir = (dirPath: string) => {
        const entries = fs.readdirSync(dirPath, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.name.startsWith('.') && ignoredDirs.has(entry.name)) continue;
          const fullPath = path.join(dirPath, entry.name);
          if (entry.isDirectory()) {
            if (ignoredDirs.has(entry.name)) continue;
            walkDir(fullPath);
          } else if (entry.isFile()) {
            const relPath = path.relative(androidRoot, fullPath).split(path.sep).join('/');
            if (relPath === 'gradle.properties') {
              const rawProps = fs.readFileSync(fullPath, 'utf-8');
              const updatedProps = rawProps.match(/^ibock\.serverUrl=/m)
                ? rawProps.replace(/^ibock\.serverUrl=.*$/m, `ibock.serverUrl=${safeAppUrl}`)
                : `${rawProps.trimEnd()}\nibock.serverUrl=${safeAppUrl}\n`;
              zip.file(relPath, updatedProps);
            } else {
              zip.file(relPath, fs.readFileSync(fullPath));
            }
          }
        }
      };

      walkDir(androidRoot);

      const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="iBock-AI-Mouse-Lava-Android-Native.zip"'
      );
      res.send(zipBuffer);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });


  // Vite dev middleware or static production files
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`iBock AI — Mouse Lava server running at http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
