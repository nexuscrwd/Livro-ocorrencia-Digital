import React, { useEffect, useRef, useState } from 'react';
import {
  MessageCircle,
  Check,
  Save,
  History,
  Printer,
  RotateCcw,
  ShieldAlert,
  Truck,
  FileText,
  Clock,
  CloudCheck,
  AlertCircle,
  Loader2,
  FilePlus2,
  Pencil,
  X,
  Download,
  Share2,
  Mail,
  ChevronUp,
  ChevronLeft,
  Eye,
  Users,
  Calendar,
  ClipboardCheck,
} from 'lucide-react';
import {
  ShiftReportDBRow,
  ShiftReportForm,
  UserProfile,
  UserProfileDBRow,
} from './types/report';
import {
  SHIFT_OPTIONS,
  detectCurrentShift,
  getTodayISO,
  formatDateBR,
  formatJetLeakDetails,
  generateFormattedReport,
  parseShiftPeriod,
  composeShiftPeriod,
} from './utils/formatReport';
import { FleetListManager } from './components/FleetListManager';
import { AbsenceListManager } from './components/AbsenceListManager';
import { WorkPermitListManager } from './components/WorkPermitListManager';
import { JetLeakListManager } from './components/JetLeakListManager';
import { HistoryModal } from './components/HistoryModal';
import { PrintSheet } from './components/PrintSheet';
import {
  downloadReportPdf,
  shareReportPdfByEmail,
  shareReportPdfToWhatsApp,
} from './utils/generateReportPdf';

const INITIAL_FORM = (defaultLeader = '', defaultSeniores = ''): ShiftReportForm => {
  const defaultPeriodo = detectCurrentShift();
  const parsed = parseShiftPeriod(defaultPeriodo);
  return {
    periodo: defaultPeriodo,
    turno: parsed.turno,
    horarioTurno: parsed.horarioTurno,
    supervisao: '',
    editorLt: '',
    editor: '',
    dataTurno: getTodayISO(),
    seniores: defaultSeniores,
    ausencia: null,
    ausencias: [],
    efetivo: '',
    tevePts: null,
    ptsLista: [],
    ptsEmitidas: '0',
    vazamentoJet: null,
    vazamentosLista: [],
    vazamentoLocal: '',
    vazamentoExemplo: '',
    vazamentoFrota: '',
    vazamentoOperador: '',
    vazamentoUsoMantas: null,
    vazamentoQtdMantas: '',
    vazamentoHoraFato: '',
    teveVazamento: false,
    detalheVazamento: '',
    usouMantas: false,
    detalheMantas: '',
    ocorrenciaTurno: '',
    frotasForaServico: [],
    frotasHibernacao: [],
    observacoesExtra: '',
    liderServico: defaultLeader,
  };
};

function getCallsignDefaults(profile: UserProfile | null): {
  liderServico: string;
  seniores: string;
  targetField: 'liderServico' | 'seniores';
} {
  const callsign = profile?.nomeGuerra.trim() || '';
  if (!callsign) {
    return { liderServico: '', seniores: '', targetField: 'liderServico' };
  }
  const role = (profile?.funcao || '').toLowerCase();
  const isSeniorRole =
    (role.includes('sênior') || role.includes('senior')) &&
    !role.includes('líder') &&
    !role.includes('lider');

  return isSeniorRole
    ? { liderServico: '', seniores: callsign, targetField: 'seniores' }
    : { liderServico: callsign, seniores: '', targetField: 'liderServico' };
}

interface FeedbackBanner {
  type: 'success' | 'error';
  message: string;
}

export function App() {
  const [form, setForm] = useState<ShiftReportForm>(() => INITIAL_FORM());
  const [profile, setProfile] = useState<UserProfile | null>({
    nome: 'Operador',
    sobrenome: '',
    nomeGuerra: '',
    email: '',
    funcao: 'Líder de Serviço',
    avatarUrl: '',
  });
  const [profileLoading, setProfileLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [pdfAction, setPdfAction] = useState<'save' | 'whatsapp' | 'email' | null>(null);
  const [pdfSavedDone, setPdfSavedDone] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const shareMenuRef = useRef<HTMLDivElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  useEffect(() => {
    if (!isPreviewOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPreviewOpen(false);
        setShareMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPreviewOpen]);

  const formattedOutput = generateFormattedReport(form, 'plain');
  const isEditingExisting = Boolean(form.id);

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((curr) => (curr?.message === message ? null : curr));
    }, 4500);
  };

  const applyCallsignToForm = (
    targetProfile: UserProfile | null,
    previousCallsign = ''
  ) => {
    const callsign = targetProfile?.nomeGuerra.trim() || '';
    if (!callsign) return;
    const { targetField } = getCallsignDefaults(targetProfile);

    setForm((prev) => {
      if (targetField === 'seniores') {
        if (!prev.seniores.trim() || prev.seniores.trim() === previousCallsign) {
          return { ...prev, seniores: callsign };
        }
        return prev;
      }
      if (!prev.liderServico.trim() || prev.liderServico.trim() === previousCallsign) {
        return { ...prev, liderServico: callsign };
      }
      return prev;
    });
  };

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        const res = await fetch('/api/profile');
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = (await res.json().catch(() => ({}))) as {
            profile?: UserProfileDBRow | null;
          };
          if (active && data.profile) {
            const loaded: UserProfile = {
              id: data.profile.id,
              nome: data.profile.nome || '',
              sobrenome: data.profile.sobrenome || '',
              nomeGuerra: data.profile.nome_guerra || '',
              email: data.profile.email || '',
              funcao: data.profile.funcao || '',
              avatarUrl: data.profile.avatar_url || '',
            };
            setProfile(loaded);
            applyCallsignToForm(loaded);
          }
        }
      } catch {
        // Usa perfil padrão em caso de falha de rede
      } finally {
        if (active) setProfileLoading(false);
      }
    };
    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const handleProfileSaved = (updated: UserProfile) => {
    const previousCallsign = profile?.nomeGuerra.trim() || '';
    setProfile(updated);
    applyCallsignToForm(updated, previousCallsign);
    showFeedback('success', 'Perfil do usuário salvo no banco de dados!');
  };

  const handleApplyCallsignExplicitly = (targetProfile: UserProfile) => {
    const callsign = targetProfile.nomeGuerra.trim();
    if (!callsign) return;
    const { targetField } = getCallsignDefaults(targetProfile);
    setForm((prev) =>
      targetField === 'seniores'
        ? { ...prev, seniores: callsign }
        : { ...prev, liderServico: callsign }
    );
    showFeedback(
      'success',
      `Nome de guerra "${callsign}" aplicado em ${
        targetField === 'seniores' ? 'SENIORES' : 'LÍDER DE SERVIÇO'
      }.`
    );
  };

  useEffect(() => {
    if (!shareMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        shareMenuRef.current &&
        !shareMenuRef.current.contains(event.target as Node)
      ) {
        setShareMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShareMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [shareMenuOpen]);

  const handleDownloadPdf = async () => {
    if (pdfAction) return;
    setShareMenuOpen(false);
    setPdfAction('save');
    try {
      const { filename } = await downloadReportPdf(form);
      setPdfSavedDone(true);
      setTimeout(() => setPdfSavedDone(false), 3000);
      showFeedback('success', `PDF "${filename}" salvo no dispositivo com sucesso!`);
    } catch {
      showFeedback(
        'error',
        'Não foi possível gerar o PDF do relatório. Tente novamente.'
      );
    } finally {
      setPdfAction(null);
    }
  };

  const handleShareWhatsApp = async () => {
    if (pdfAction) return;
    setShareMenuOpen(false);
    setPdfAction('whatsapp');
    try {
      const result = await shareReportPdfToWhatsApp(form);
      if (result.method === 'cancelled') {
        return;
      }

      setCopied(true);
      setTimeout(() => setCopied(false), 3500);

      if (result.method === 'web-share') {
        showFeedback(
          'success',
          `PDF "${result.filename}" gerado e compartilhado no WhatsApp!`
        );
      } else {
        showFeedback(
          'success',
          `PDF "${result.filename}" salvo e WhatsApp aberto — basta anexar o arquivo baixado.`
        );
      }
    } catch {
      showFeedback(
        'error',
        'Não foi possível preparar o PDF para o WhatsApp. Tente novamente.'
      );
    } finally {
      setPdfAction(null);
    }
  };

  const handleShareEmail = async () => {
    if (pdfAction) return;
    setShareMenuOpen(false);
    setPdfAction('email');
    try {
      const result = await shareReportPdfByEmail(form);
      if (result.method === 'cancelled') {
        return;
      }

      setCopied(true);
      setTimeout(() => setCopied(false), 3500);

      if (result.method === 'web-share') {
        showFeedback(
          'success',
          `PDF "${result.filename}" gerado e compartilhado por e-mail!`
        );
      } else {
        showFeedback(
          'success',
          `PDF "${result.filename}" salvo e e-mail aberto — basta anexar o arquivo baixado.`
        );
      }
    } catch {
      showFeedback(
        'error',
        'Não foi possível preparar o PDF para envio por e-mail. Tente novamente.'
      );
    } finally {
      setPdfAction(null);
    }
  };

  const handleOpenHistory = () => {
    setIsHistoryOpen(true);
  };

  const handleSaveReport = async (forceCreateNew = false) => {
    setSaving(true);
    setFeedback(null);

    const shouldUpdate = Boolean(form.id) && !forceCreateNew;
    const endpoint = shouldUpdate ? `/api/reports/${encodeURIComponent(form.id!)}` : '/api/reports';
    const method = shouldUpdate ? 'PUT' : 'POST';

    const { id: _id, numeroRegistro: _num, ...cleanPayload } = form;

    try {
      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanPayload),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        showFeedback(
          'error',
          'A rota /api/reports não retornou JSON. Verifique o Worker e os secrets no servidor.'
        );
        return;
      }

      const result = (await response.json().catch(() => ({}))) as {
        report?: ShiftReportDBRow;
        error?: string;
      };

      if (!response.ok) {
        showFeedback(
          'error',
          `Falha ao salvar no banco de dados: ${result.error || response.statusText}`
        );
        return;
      }

      const savedNum = result.report?.numero_registro;
      const numLabel = savedNum ? ` #${savedNum}` : '';

      if (shouldUpdate) {
        setForm((prev) => ({
          ...prev,
          id: result.report?.id ?? prev.id,
          numeroRegistro: result.report?.numero_registro ?? prev.numeroRegistro,
        }));
        showFeedback('success', `Registro${numLabel} atualizado no Supabase com sucesso!`);
      } else {
        setForm((prev) => ({
          ...prev,
          id: undefined,
          numeroRegistro: undefined,
        }));
        showFeedback(
          'success',
          `Novo registro${numLabel} salvo no Supabase! Próximo salvamento criará outro registro.`
        );
      }
    } catch {
      showFeedback('error', 'Não foi possível conectar ao servidor para salvar o relatório.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetConfirm = () => {
    const defaults = getCallsignDefaults(profile);
    setForm({
      ...INITIAL_FORM(defaults.liderServico, defaults.seniores),
      ausencias: [],
      ptsLista: [],
      vazamentosLista: [],
      frotasForaServico: [],
      frotasHibernacao: [],
    });
    setConfirmReset(false);
    showFeedback('success', 'Formulário limpo para um novo turno.');
  };

  const handleLoadFleetsOnly = (historical: ShiftReportForm) => {
    setForm((prev) => ({
      ...prev,
      id: undefined,
      numeroRegistro: undefined,
      frotasForaServico: historical.frotasForaServico.map((f) => ({
        ...f,
        id: crypto.randomUUID(),
      })),
      frotasHibernacao: historical.frotasHibernacao.map((f) => ({
        ...f,
        id: crypto.randomUUID(),
      })),
    }));
    showFeedback('success', 'Frotas importadas! Este formulário criará um novo registro ao salvar.');
  };

  const handleLoadAsNewBase = (historical: ShiftReportForm) => {
    const nextPeriodo = detectCurrentShift();
    const parsed = parseShiftPeriod(nextPeriodo);
    setForm({
      ...historical,
      id: undefined,
      numeroRegistro: undefined,
      dataTurno: getTodayISO(),
      periodo: nextPeriodo,
      turno: parsed.turno,
      horarioTurno: parsed.horarioTurno,
      frotasForaServico: historical.frotasForaServico.map((f) => ({
        ...f,
        id: crypto.randomUUID(),
      })),
      frotasHibernacao: historical.frotasHibernacao.map((f) => ({
        ...f,
        id: crypto.randomUUID(),
      })),
    });
    showFeedback('success', 'Dados carregados como base para um novo registro.');
  };

  const handleExitEditMode = () => {
    setForm((prev) => ({
      ...prev,
      id: undefined,
      numeroRegistro: undefined,
    }));
    showFeedback('success', 'Modo de novo registro ativado. Ao salvar será criado um novo item.');
  };

  return (
    <>
      <div className="min-h-screen flex flex-col no-print">
        <header className="bg-emerald-950 text-white border-b border-emerald-800 sticky top-0 z-30 shadow-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 px-2.5 rounded-[4px] bg-white flex items-center justify-center shadow-xs shrink-0">
                <img
                  src="/assets/vibra-logo.png"
                  alt="Vibra Energia"
                  className="h-6 sm:h-7 w-auto object-contain block"
                />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-lg font-bold tracking-tight leading-tight truncate">
                  Livro de Ocorrência Digital
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsPreviewOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium border rounded-lg transition cursor-pointer ${
                  isPreviewOpen
                    ? 'bg-emerald-700 border-emerald-500 text-white'
                    : 'bg-emerald-900 hover:bg-emerald-800 text-emerald-100 border-emerald-700'
                }`}
                title="Abrir pré-visualização do relatório"
              >
                <Eye className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">Pré-visualizar</span>
              </button>

              <button
                type="button"
                onClick={handleOpenHistory}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium bg-emerald-900 hover:bg-emerald-800 text-emerald-100 border border-emerald-700 rounded-lg transition cursor-pointer"
              >
                <History className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">Histórico</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSaveReport(false)}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold bg-amber-400 hover:bg-amber-300 text-emerald-950 rounded-lg transition shadow-xs cursor-pointer disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>
                  {saving
                    ? 'Salvando...'
                    : isEditingExisting
                      ? 'Atualizar Registro'
                      : 'Concluir'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium bg-emerald-900 hover:bg-emerald-800 text-white border border-emerald-700 rounded-lg transition cursor-pointer"
                title="Imprimir ou Salvar PDF"
              >
                <Printer className="w-4 h-4" />
              </button>

              {confirmReset ? (
                <div className="flex items-center gap-1 bg-red-950/90 border border-red-700 rounded-lg px-2 py-1">
                  <button
                    type="button"
                    onClick={handleResetConfirm}
                    className="text-xs font-bold text-white bg-red-600 hover:bg-red-500 px-2 py-1 rounded cursor-pointer"
                  >
                    Limpar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="text-xs text-slate-200 hover:text-white px-1.5 py-1 cursor-pointer"
                    title="Cancelar limpeza"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium bg-emerald-900 hover:bg-red-900/80 text-emerald-200 hover:text-white border border-emerald-700 rounded-lg transition cursor-pointer"
                  title="Limpar formulário"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}


            </div>
          </div>
        </header>

        {feedback && (
          <div
            className={`text-xs sm:text-sm font-medium py-2.5 px-4 text-center flex items-center justify-center gap-2 shadow-sm ${
              feedback.type === 'error'
                ? 'bg-red-700 text-white'
                : 'bg-emerald-700 text-white'
            }`}
          >
            {feedback.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-200 shrink-0" />
            ) : (
              <CloudCheck className="w-4 h-4 text-amber-300 shrink-0" />
            )}
            <span>{feedback.message}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="ml-2 p-0.5 rounded hover:bg-black/15 cursor-pointer"
              aria-label="Fechar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isEditingExisting && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-amber-950">
              <div className="flex items-center gap-2 font-medium">
                <Pencil className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Editando registro existente{' '}
                  {form.numeroRegistro ? `#${form.numeroRegistro}` : ''} (
                  {formatDateBR(form.dataTurno)} — {form.periodo})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveReport(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg transition cursor-pointer disabled:opacity-60"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  Salvar como Novo Registro
                </button>
                <button
                  type="button"
                  onClick={handleExitEditMode}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold rounded-lg transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Sair da Edição
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6">
          <div className="space-y-6">
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-emerald-700" />
                  <h2 className="font-bold text-slate-900">1. Identificação do Turno</h2>
                </div>
                <span
                  aria-label="Data automática"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900"
                >
                  <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{formatDateBR(form.dataTurno)}</span>
                </span>
              </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Selecionar Turno
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {SHIFT_OPTIONS.map((opt) => {
                      const active =
                        (form.turno || '').trim().toUpperCase() === opt.label;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              turno: opt.label,
                              horarioTurno: opt.hours,
                              periodo: composeShiftPeriod(opt.label, opt.hours),
                            }))
                          }
                          className={`px-3 py-2.5 rounded-xl border text-left transition cursor-pointer ${
                            active
                              ? 'bg-emerald-900 border-emerald-900 text-white shadow-xs'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-emerald-500'
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.label}</div>
                          <div
                            className={`text-[11px] ${
                              active ? 'text-amber-300 font-medium' : 'text-slate-500'
                            }`}
                          >
                            {opt.hours}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Supervisão
                    </label>
                    <input
                      type="text"
                      value={form.supervisao ?? ''}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, supervisao: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Líder de Turno (LT)
                    </label>
                    <input
                      type="text"
                      value={form.editorLt ?? ''}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          editorLt: e.target.value,
                          liderServico: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Editor
                    </label>
                    <input
                      type="text"
                      value={form.editor ?? ''}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, editor: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Users className="w-5 h-5 text-emerald-700" />
                <h2 className="font-bold text-slate-900">2. Efetivo</h2>
              </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-600 mb-2">
                    Ausência
                  </span>
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:border-emerald-500 cursor-pointer select-none transition">
                      <input
                        type="checkbox"
                        checked={form.ausencia === 'sim'}
                        onChange={() =>
                          setForm((prev) => ({
                            ...prev,
                            ausencia: prev.ausencia === 'sim' ? null : 'sim',
                          }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-emerald-700 accent-emerald-700 focus:ring-emerald-600 cursor-pointer"
                      />
                      <span>Sim</span>
                    </label>
                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:border-emerald-500 cursor-pointer select-none transition">
                      <input
                        type="checkbox"
                        checked={form.ausencia === 'nao'}
                        onChange={() =>
                          setForm((prev) => ({
                            ...prev,
                            ausencia: prev.ausencia === 'nao' ? null : 'nao',
                          }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-emerald-700 accent-emerald-700 focus:ring-emerald-600 cursor-pointer"
                      />
                      <span>Não</span>
                    </label>
                  </div>
                </div>

                {form.ausencia === 'sim' && (
                  <AbsenceListManager
                    items={form.ausencias ?? []}
                    onChange={(updated) =>
                      setForm((prev) => ({ ...prev, ausencias: updated }))
                    }
                  />
                )}

            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <ClipboardCheck className="w-5 h-5 text-emerald-700" />
                <h2 className="font-bold text-slate-900">
                  3. Permissões de Trabalho (PT&apos;s)
                </h2>
              </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-600 mb-2">
                    PT&apos;s Emitidas
                  </span>
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:border-emerald-500 cursor-pointer select-none transition">
                      <input
                        type="checkbox"
                        checked={form.tevePts === 'sim'}
                        onChange={() =>
                          setForm((prev) => {
                            const next = prev.tevePts === 'sim' ? null : 'sim';
                            return {
                              ...prev,
                              tevePts: next,
                              ptsEmitidas:
                                next === 'sim'
                                  ? String((prev.ptsLista ?? []).length)
                                  : '0',
                            };
                          })
                        }
                        className="h-4 w-4 rounded border-slate-300 text-emerald-700 accent-emerald-700 focus:ring-emerald-600 cursor-pointer"
                      />
                      <span>Sim</span>
                    </label>
                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:border-emerald-500 cursor-pointer select-none transition">
                      <input
                        type="checkbox"
                        checked={form.tevePts === 'nao'}
                        onChange={() =>
                          setForm((prev) => ({
                            ...prev,
                            tevePts: prev.tevePts === 'nao' ? null : 'nao',
                            ptsEmitidas: '0',
                          }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-emerald-700 accent-emerald-700 focus:ring-emerald-600 cursor-pointer"
                      />
                      <span>Não</span>
                    </label>
                  </div>
                </div>

                {form.tevePts === 'sim' && (
                  <WorkPermitListManager
                    items={form.ptsLista ?? []}
                    onChange={(updated) =>
                      setForm((prev) => ({
                        ...prev,
                        ptsLista: updated,
                        ptsEmitidas: String(updated.length),
                      }))
                    }
                  />
                )}

            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <ShieldAlert className="w-5 h-5 text-amber-600" />
                <h2 className="font-bold text-slate-900">
                  4. Segurança Operacional e Meio Ambiente
                </h2>
              </div>

                <div className="space-y-4">
                  <div className="space-y-3">
                    <div>
                      <span className="block text-xs font-semibold text-slate-600 mb-2">
                        Vazamento de Jet
                      </span>
                      <div className="flex items-center gap-4">
                        <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:border-emerald-500 cursor-pointer select-none transition">
                          <input
                            type="checkbox"
                            checked={form.vazamentoJet === 'sim'}
                            onChange={() =>
                              setForm((prev) => {
                                const next = prev.vazamentoJet === 'sim' ? null : 'sim';
                                return {
                                  ...prev,
                                  vazamentoJet: next,
                                  teveVazamento: next === 'sim',
                                  vazamentosLista:
                                    next === 'sim' ? prev.vazamentosLista ?? [] : [],
                                  detalheVazamento:
                                    next === 'sim' ? prev.detalheVazamento : '',
                                  usouMantas: next === 'sim' ? prev.usouMantas : false,
                                  detalheMantas: next === 'sim' ? prev.detalheMantas : '',
                                  ocorrenciaTurno: next === 'sim' ? prev.ocorrenciaTurno : '',
                                };
                              })
                            }
                            className="h-4 w-4 rounded border-slate-300 text-emerald-700 accent-emerald-700 focus:ring-emerald-600 cursor-pointer"
                          />
                          <span>Sim</span>
                        </label>
                      </div>
                    </div>

                    {form.vazamentoJet === 'sim' && (
                      <JetLeakListManager
                        items={form.vazamentosLista ?? []}
                        onChange={(updated) =>
                          setForm((prev) => ({
                            ...prev,
                            vazamentosLista: updated,
                            teveVazamento: prev.vazamentoJet === 'sim',
                            detalheVazamento: updated
                              .map((item) => formatJetLeakDetails(item))
                              .join('\n'),
                            usouMantas: updated.some((item) => Boolean(item.usouMantas)),
                            detalheMantas: updated
                              .filter((item) => item.usouMantas && item.qtdMantas?.trim())
                              .map((item) => item.qtdMantas!.trim())
                              .join(', '),
                            ocorrenciaTurno: updated
                              .map((item) => item.observacoes?.trim())
                              .filter(Boolean)
                              .join('\n'),
                          }))
                        }
                      />
                    )}
                  </div>
                </div>

            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-6">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Truck className="w-5 h-5 text-emerald-700" />
                <h2 className="font-bold text-slate-900">
                  5. Status Frotas
                </h2>
              </div>

                <FleetListManager
                  title="Fora de Serviço"
                  badgeColor="amber"
                  formId="fleet-out-of-service-form"
                  showRegistrationTime
                  reasonOptions={[
                    'Mecânica',
                    'Elétrica',
                    'Borracharia',
                    'Módulo Abastec.',
                    'Teste',
                    'Outros',
                  ]}
                  items={form.frotasForaServico}
                  onChange={(updated) =>
                    setForm((prev) => ({ ...prev, frotasForaServico: updated }))
                  }
                />

                <hr className="border-slate-100" />

                <FleetListManager
                  title="Em Hibernação"
                  badgeColor="sky"
                  formId="fleet-hibernation-form"
                  showRegistrationTime
                  useDateRange
                  items={form.frotasHibernacao}
                  onChange={(updated) =>
                    setForm((prev) => ({ ...prev, frotasHibernacao: updated }))
                  }
                />

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Observações Adicionais (Opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={form.observacoesExtra}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, observacoesExtra: e.target.value }))
                    }
                    placeholder="Outras observações pontuais para constar antes do encerramento..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

            </section>
          </div>
        </main>

        {!isPreviewOpen && (
          <button
            type="button"
            onClick={() => setIsPreviewOpen(true)}
            aria-label="Abrir pré-visualização"
            className="no-print hidden md:flex fixed right-0 top-1/2 -translate-y-1/2 z-30 items-center gap-1.5 pl-2.5 pr-2 py-3 rounded-l-xl bg-emerald-950 hover:bg-emerald-900 text-white border border-r-0 border-emerald-800 shadow-lg transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 text-amber-400" />
            <span className="[writing-mode:vertical-rl] rotate-180 text-xs font-semibold tracking-wide uppercase">
              Prévia
            </span>
          </button>
        )}

        <div
          aria-hidden={!isPreviewOpen}
          className={`fixed inset-0 z-40 transition-opacity duration-200 ${
            isPreviewOpen
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          <div
            onClick={() => {
              setIsPreviewOpen(false);
              setShareMenuOpen(false);
            }}
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-[1px]"
          />

          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Pré-visualização do relatório"
            className={`fixed top-0 right-0 z-50 h-full w-full max-w-xl bg-white text-slate-900 border-l border-slate-200 shadow-2xl flex flex-col transition-transform duration-300 ease-out ${
              isPreviewOpen ? 'translate-x-0' : 'translate-x-full'
            }`}
          >
            <div className="px-4 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-800" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Pré-visualização
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPreviewOpen(false);
                  setShareMenuOpen(false);
                }}
                aria-label="Fechar pré-visualização"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 p-3 sm:p-5 overflow-y-auto bg-slate-200/75">
              <div className="bg-white shadow-md ring-1 ring-slate-300/80 rounded-xs w-full min-h-[540px] flex flex-col justify-between overflow-hidden">
                <div className="relative w-full aspect-[896/200] overflow-hidden shrink-0 select-none pointer-events-none">
                  <img
                    src="/assets/aistudio/papel_timbrado_vibra_3711311a.jpeg"
                    alt="Cabeçalho Papel Timbrado Vibra"
                    className="absolute top-0 left-0 w-full h-auto max-w-none block"
                  />
                </div>

                <div className="flex-1 px-6 sm:px-8 pt-1 pb-6">
                  <pre className="whitespace-pre-wrap font-mono-report text-xs sm:text-[13px] leading-relaxed text-slate-800">
                    {formattedOutput}
                  </pre>
                </div>

                <div className="relative w-full aspect-[896/90] overflow-hidden shrink-0 select-none pointer-events-none">
                  <img
                    src="/assets/aistudio/papel_timbrado_vibra_3711311a.jpeg"
                    alt="Rodapé Papel Timbrado Vibra"
                    className="absolute bottom-0 left-0 w-full h-auto max-w-none block"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 bg-white border-t border-slate-200 shrink-0">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(pdfAction)}
                  onClick={() => void handleDownloadPdf()}
                  className={`py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-xs disabled:opacity-70 disabled:cursor-wait ${
                    pdfSavedDone
                      ? 'bg-emerald-700 text-white'
                      : 'bg-emerald-950 hover:bg-emerald-900 text-white'
                  }`}
                >
                  {pdfAction === 'save' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>Gerando...</span>
                    </>
                  ) : pdfSavedDone ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>PDF Salvo!</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 shrink-0" />
                      <span>Salvar PDF</span>
                    </>
                  )}
                </button>

                <div ref={shareMenuRef} className="relative">
                  {shareMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Opções de compartilhamento"
                      className="absolute bottom-full right-0 mb-2 w-60 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-30"
                    >
                      <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Compartilhar PDF via
                      </div>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleShareWhatsApp()}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-emerald-50 flex items-center gap-3 transition cursor-pointer"
                      >
                        <span className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                          <MessageCircle className="w-4 h-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-slate-900 leading-tight">
                            WhatsApp
                          </span>
                          <span className="block text-[11px] text-slate-500 leading-tight mt-0.5">
                            Enviar PDF no WhatsApp
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleShareEmail()}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-amber-50 border-t border-slate-100 flex items-center gap-3 transition cursor-pointer"
                      >
                        <span className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                          <Mail className="w-4 h-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-slate-900 leading-tight">
                            E-mail
                          </span>
                          <span className="block text-[11px] text-slate-500 leading-tight mt-0.5">
                            Preparar PDF por e-mail
                          </span>
                        </span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={Boolean(pdfAction)}
                    aria-expanded={shareMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setShareMenuOpen((prev) => !prev)}
                    className={`w-full py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-xs disabled:opacity-70 disabled:cursor-wait ${
                      copied
                        ? 'bg-emerald-700 text-white'
                        : 'bg-amber-400 hover:bg-amber-300 text-emerald-950'
                    }`}
                  >
                    {pdfAction === 'whatsapp' || pdfAction === 'email' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>Preparando...</span>
                      </>
                    ) : copied ? (
                      <>
                        <Check className="w-4 h-4 shrink-0" />
                        <span>Pronto!</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-4 h-4 shrink-0" />
                        <span>Compartilhar</span>
                        <ChevronUp
                          className={`w-4 h-4 shrink-0 transition-transform ${
                            shareMenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <PrintSheet form={form} />

      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onLoadFull={(report) => {
          setForm(report);
          showFeedback(
            'success',
            `Registro ${report.numeroRegistro ? `#${report.numeroRegistro} ` : ''}carregado para edição.`
          );
        }}
        onLoadAsNew={handleLoadAsNewBase}
        onLoadFleetsOnly={handleLoadFleetsOnly}
      />
    </>
  );
}

export default App;
