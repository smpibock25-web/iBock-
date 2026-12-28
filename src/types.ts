export type AppRoute = 'home' | 'chat' | 'tasks' | 'game' | 'app';

export type LavaMood =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'gaming'
  | 'tasking'
  | 'happy'
  | 'surprised'
  | 'alert';

export interface ModelInfo {
  id: string;
  provider: 'gemini' | 'openai' | 'openrouter' | 'anthropic' | 'ollama';
  label: string;
  description: string;
  tier: 'free' | 'paid' | 'local';
  available: boolean;
  envVarName: string;
  note: string;
}

export interface ChatActionSuggestion {
  id: string;
  type:
    | 'navigate'
    | 'start_game'
    | 'create_task'
    | 'click_element'
    | 'scroll_to'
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
  status: 'pending' | 'approved' | 'dismissed' | 'executed';
}

export interface MouseLavaCursorSettings {
  enabled: boolean;
  stepPx: number;
  showCoords: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  modelId?: string;
  provider?: string;
  mood?: LavaMood;
  actions?: ChatActionSuggestion[];
  error?: boolean;
}

export interface TaskStep {
  id: string;
  index: number;
  title: string;
  detail: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  explanation?: string;
  output?: string;
}

export interface TaskRecord {
  id: string;
  goal: string;
  summary: string;
  progress: number;
  status: 'planning' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled';
  steps: TaskStep[];
  finalResult?: string;
  createdAt: number;
  updatedAt: number;
  modelId: string;
}

export interface UploadedFileItem {
  name: string;
  size: number;
  type: string;
  content: string;
}

export interface PointerContext {
  x: number;
  y: number;
  normalizedX: number;
  normalizedY: number;
  elementLabel: string;
  elementId: string;
  elementTag: string;
  elementRole: string;
  snippet: string;
}

export interface GameTelemetry {
  active: boolean;
  score: number;
  highScore: number;
  lives: number;
  combo: number;
  level: number;
  lastEvent: string;
}
