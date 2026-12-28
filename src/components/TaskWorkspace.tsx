import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Download,
  FileCode2,
  Loader2,
  Pause,
  Play,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { MarkdownText } from './MarkdownText';
import type { TaskRecord, UploadedFileItem } from '../types';

interface TaskWorkspaceProps {
  tasks: TaskRecord[];
  activeTask: TaskRecord | null;
  files: UploadedFileItem[];
  modelId: string;
  onCreateTask: (goal: string) => Promise<void>;
  onPauseToggle: (taskId: string) => void;
  onCancelTask: (taskId: string) => void;
  onSelectTask: (taskId: string) => void;
  onAddFiles: (newFiles: UploadedFileItem[]) => void;
  onRemoveFile: (name: string) => void;
  onAnalyzeResult: (fileName: string, analysis: string) => void;
}

export function TaskWorkspace({
  tasks,
  activeTask,
  files,
  modelId,
  onCreateTask,
  onPauseToggle,
  onCancelTask,
  onSelectTask,
  onAddFiles,
  onRemoveFile,
  onAnalyzeResult,
}: TaskWorkspaceProps) {
  const [goalInput, setGoalInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pasteName, setPasteName] = useState('snippet.ts');
  const [pasteContent, setPasteContent] = useState('');
  const [analysisQuestion, setAnalysisQuestion] = useState('اشرح لي الكود وطلع أي أخطاء أو تحسينات عملية.');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisText, setAnalysisText] = useState('');
  const [analysisError, setAnalysisError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const g = goalInput.trim();
    if (!g || submitting) return;
    setSubmitting(true);
    try {
      await onCreateTask(g);
      setGoalInput('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const selected = ev.target.files;
    if (!selected || selected.length === 0) return;
    const loaded: UploadedFileItem[] = [];
    for (const file of Array.from(selected).slice(0, 6)) {
      if (file.size > 400_000) continue;
      const content = await file.text();
      loaded.push({
        name: file.name,
        size: file.size,
        type: file.type || 'text/plain',
        content,
      });
    }
    if (loaded.length > 0) {
      onAddFiles(loaded);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAddPastedCode = () => {
    if (!pasteContent.trim()) return;
    onAddFiles([
      {
        name: pasteName.trim() || 'code.txt',
        size: pasteContent.length,
        type: 'text/plain',
        content: pasteContent,
      },
    ]);
    setPasteContent('');
  };

  const handleAnalyze = async (file: UploadedFileItem) => {
    setAnalyzing(true);
    setAnalysisError('');
    try {
      const resp = await fetch('/api/analyze-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          content: file.content,
          question: analysisQuestion,
          modelId,
        }),
      });
      const data = (await resp.json()) as { analysis?: string; error?: string };
      if (!resp.ok) throw new Error(data.error || 'فشل تحليل الملف');
      setAnalysisText(data.analysis || '');
      onAnalyzeResult(file.name, data.analysis || '');
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'صار خطأ أثناء قراءة الملف.');
    } finally {
      setAnalyzing(false);
    }
  };

  const downloadTaskReport = (task: TaskRecord) => {
    const lines = [
      `# ${task.goal}`,
      '',
      `الملخص: ${task.summary}`,
      `التقدم: ${task.progress}%`,
      '',
      ...task.steps.flatMap((s) => [
        `## ${s.index}. ${s.title}`,
        s.explanation ? `الشرح: ${s.explanation}` : '',
        s.output || '',
        '',
      ]),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mouse-lava-task-${task.id.slice(-6)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-8 md:px-6">
      {/* Task Creation Header */}
      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-bold text-[#F5EFEA] md:text-3xl">
            محرك المهام وقراءة الملفات
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-[#B8ABA0]">
            گول لـ Mouse Lava: «سوّي لي مهمة ...» وراح يخطط الخطوات، ينفذها بالذكاء الاصطناعي الحقيقي، يشرحلك شنو يسوي، ويعرض نسبة التقدم والنتيجة النهائية القابلة للتنزيل.
          </p>
        </div>

        <form onSubmit={handleCreate} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={goalInput}
            onChange={(e) => setGoalInput(e.target.value)}
            data-ml-label="حقل إنشاء مهمة جديدة"
            data-ml-id="ml-task-input"
            placeholder="مثال: سوّي لي مهمة لبناء API بـ Node.js مع مصادقة JWT وخطوات اختبار..."
            className="flex-1 rounded-xl border border-[#FFDEBE]/15 bg-[#141210] px-4 py-3 text-sm text-[#F5EFEA] placeholder:text-[#7E7268] focus:border-[#FF5A1F] focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting || !goalInput.trim()}
            data-ml-label="ابدأ تنفيذ المهمة"
            data-ml-id="ml-task-submit"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#FF5A1F] px-6 py-3 text-sm font-semibold text-[#FFF8F2] transition hover:bg-[#E84D14] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            <span>سوّي المهمة</span>
          </button>
        </form>
      </section>

      {/* Active Task Execution + History Split */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Active Task Detail */}
        <div className="space-y-6 lg:col-span-8">
          {!activeTask ? (
            <div className="rounded-2xl border border-[#FFDEBE]/10 bg-[#141210] p-8 text-center">
              <p className="text-sm text-[#B8ABA0]">
                ماكو مهمة شغّالة حالياً. اكتب هدفك فوك أو احچي صوتياً «سوّي لي مهمة...» حتى يبدأ Mouse Lava بالتنفيذ.
              </p>
            </div>
          ) : (
            <div
              data-ml-label="تفاصيل المهمة الحالية"
              data-ml-id="ml-active-task"
              className="space-y-6 rounded-2xl border border-[#FFDEBE]/12 bg-[#141210] p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#FFDEBE]/10 pb-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-[#F5EFEA]">{activeTask.goal}</h3>
                  <p className="text-sm text-[#B8ABA0]">{activeTask.summary}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {(activeTask.status === 'running' || activeTask.status === 'paused') && (
                    <>
                      <button
                        type="button"
                        onClick={() => onPauseToggle(activeTask.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#FFDEBE]/15 px-3 py-1.5 text-xs font-medium text-[#F5EFEA] transition hover:bg-white/5"
                      >
                        {activeTask.status === 'paused' ? (
                          <>
                            <Play className="h-3.5 w-3.5" /> استئناف
                          </>
                        ) : (
                          <>
                            <Pause className="h-3.5 w-3.5" /> إيقاف مؤقت
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onCancelTask(activeTask.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF3B14]/35 px-3 py-1.5 text-xs font-medium text-[#FF8C73] transition hover:bg-[#FF3B14]/10"
                      >
                        <Square className="h-3.5 w-3.5" /> إلغاء
                      </button>
                    </>
                  )}
                  {activeTask.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => downloadTaskReport(activeTask)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D1916] border border-[#FFDEBE]/15 px-3 py-1.5 text-xs font-medium text-[#F5EFEA] transition hover:border-[#FF5A1F]"
                    >
                      <Download className="h-3.5 w-3.5" /> تنزيل النتيجة
                    </button>
                  )}
                </div>
              </div>

              {/* Progress bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[#B8ABA0]">
                  <span>
                    الحالة:{' '}
                    <strong className="text-[#F5EFEA]">
                      {activeTask.status === 'planning'
                        ? 'جاري التخطيط...'
                        : activeTask.status === 'running'
                        ? 'قيد التنفيذ'
                        : activeTask.status === 'paused'
                        ? 'متوقفة مؤقتاً'
                        : activeTask.status === 'completed'
                        ? 'مكتملة'
                        : activeTask.status === 'cancelled'
                        ? 'ملغاة'
                        : 'تعذر الإكمال'}
                    </strong>
                  </span>
                  <span className="font-mono text-sm font-semibold text-[#FFB020] tabular-nums">
                    {activeTask.progress}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#241E1B]">
                  <div
                    className="h-full rounded-full bg-[#FF5A1F] transition-all duration-300"
                    style={{ width: `${activeTask.progress}%` }}
                  />
                </div>
              </div>

              {/* Steps */}
              <div className="divide-y divide-[#FFDEBE]/10">
                {activeTask.steps.map((step) => (
                  <div key={step.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 shrink-0">
                        {step.status === 'completed' ? (
                          <CheckCircle2 className="h-5 w-5 text-[#FFB020]" />
                        ) : step.status === 'running' ? (
                          <Loader2 className="h-5 w-5 animate-spin text-[#FF5A1F]" />
                        ) : (
                          <Circle className="h-5 w-5 text-[#4E4239]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <h4 className="text-sm font-semibold text-[#F5EFEA]">
                            {step.index}. {step.title}
                          </h4>
                          <span className="text-xs text-[#9C8F84] shrink-0">
                            {step.status === 'completed'
                              ? 'منجزة'
                              : step.status === 'running'
                              ? 'يشتغل بيها'
                              : step.status === 'failed'
                              ? 'فشلت'
                              : 'بالانتظار'}
                          </span>
                        </div>
                        <p className="text-xs text-[#B8ABA0]">{step.detail}</p>
                        {step.explanation && (
                          <p className="pt-1 text-xs font-medium text-[#FFB020]">
                            شرح Mouse Lava: {step.explanation}
                          </p>
                        )}
                      </div>
                    </div>

                    {step.output && (
                      <div className="mr-8 rounded-xl border border-[#FFDEBE]/10 bg-[#0E0C0B] p-4 text-sm text-[#EDE5DD]">
                        <MarkdownText text={step.output} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Task History + Files Sidebar */}
        <aside className="space-y-6 lg:col-span-4">
          {/* Task list */}
          <div className="space-y-3 rounded-2xl border border-[#FFDEBE]/10 bg-[#141210] p-5">
            <h3 className="text-sm font-bold text-[#F5EFEA]">سجل المهام ({tasks.length})</h3>
            {tasks.length === 0 ? (
              <p className="text-xs text-[#9C8F84]">المهام اللي تنشئها تظهر هنا.</p>
            ) : (
              <div className="divide-y divide-[#FFDEBE]/10">
                {tasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTask(t.id)}
                    className={`w-full py-3 text-right transition first:pt-1 last:pb-1 ${
                      activeTask?.id === t.id ? 'text-[#FFB020]' : 'text-[#F5EFEA] hover:text-[#FFB020]'
                    }`}
                  >
                    <div className="truncate text-sm font-medium">{t.goal}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-[#9C8F84] tabular-nums">
                      <span>{t.progress}%</span>
                      <span aria-hidden="true">·</span>
                      <span>{t.steps.length} خطوات</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* File & Code Reader */}
          <div
            data-ml-label="قارئ الملفات والبرمجة"
            data-ml-id="ml-file-upload"
            className="space-y-4 rounded-2xl border border-[#FFDEBE]/10 bg-[#141210] p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F5EFEA]">قراءة الملفات والبرمجة</h3>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#FFDEBE]/15 px-3 py-1.5 text-xs font-medium text-[#F5EFEA] transition hover:border-[#FF5A1F]"
              >
                <Upload className="h-3.5 w-3.5" /> رفع ملف
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".ts,.tsx,.js,.jsx,.json,.py,.html,.css,.md,.txt,.java,.kt,.xml,.sql,.sh,.yml,.yaml"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>

            <div className="space-y-2">
              <input
                type="text"
                dir="ltr"
                value={pasteName}
                onChange={(e) => setPasteName(e.target.value)}
                placeholder="example.ts"
                className="w-full rounded-lg border border-[#FFDEBE]/12 bg-[#0E0C0B] px-3 py-1.5 font-mono text-xs text-[#F5EFEA]"
              />
              <textarea
                rows={4}
                dir="ltr"
                value={pasteContent}
                onChange={(e) => setPasteContent(e.target.value)}
                placeholder="أو الصق الكود هنا مباشرة حتى يقرأه Mouse Lava..."
                className="w-full resize-y rounded-lg border border-[#FFDEBE]/12 bg-[#0E0C0B] p-2.5 font-mono text-xs text-[#F5EFEA] placeholder:text-[#6E6259] focus:border-[#FF5A1F] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddPastedCode}
                disabled={!pasteContent.trim()}
                className="w-full rounded-lg bg-[#1D1916] py-2 text-xs font-medium text-[#F5EFEA] transition hover:bg-[#2A231F] disabled:opacity-40"
              >
                إضافة الكود للقراءة
              </button>
            </div>

            {files.length > 0 && (
              <div className="space-y-2 border-t border-[#FFDEBE]/10 pt-3">
                <input
                  type="text"
                  value={analysisQuestion}
                  onChange={(e) => setAnalysisQuestion(e.target.value)}
                  className="w-full rounded-lg border border-[#FFDEBE]/12 bg-[#0E0C0B] px-3 py-1.5 text-xs text-[#F5EFEA]"
                  placeholder="شنو تريد أسوي بالملف؟"
                />
                {files.map((f) => (
                  <div
                    key={f.name}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#FFDEBE]/10 bg-[#0E0C0B] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FileCode2 className="h-4 w-4 shrink-0 text-[#FFB020]" />
                      <span dir="ltr" className="truncate font-mono text-xs text-[#F5EFEA]">
                        {f.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={analyzing}
                        onClick={() => handleAnalyze(f)}
                        className="rounded px-2 py-1 text-xs font-medium text-[#FFB020] hover:bg-white/5"
                      >
                        تحليل
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveFile(f.name)}
                        aria-label={`حذف ${f.name}`}
                        className="rounded p-1 text-[#9C8F84] hover:text-[#FF5A1F]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {analyzing && (
              <div className="flex items-center gap-2 text-xs text-[#FFB020]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Mouse Lava دا يقرأ الملف ويحلله...</span>
              </div>
            )}
            {analysisError && <p className="text-xs text-[#FF8C73]">{analysisError}</p>}
            {analysisText && (
              <div className="max-h-72 overflow-y-auto rounded-xl border border-[#FFDEBE]/10 bg-[#0E0C0B] p-3 text-xs text-[#F5EFEA]">
                <MarkdownText text={analysisText} />
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
