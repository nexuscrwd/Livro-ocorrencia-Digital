import React from 'react';
import { ShiftReportForm } from '../types/report';
import { generateFormattedReport } from '../utils/formatReport';

interface PrintSheetProps {
  form: ShiftReportForm;
}

export const PrintSheet: React.FC<PrintSheetProps> = ({ form }) => {
  const plainText = generateFormattedReport(form, 'plain');

  return (
    <div className="hidden print-only print-letterhead-page bg-white text-slate-900 min-h-[297mm] w-full flex-col justify-between">
      <div className="relative w-full aspect-[896/200] overflow-hidden shrink-0">
        <img
          src="/assets/aistudio/papel_timbrado_vibra_3711311a.jpeg"
          alt="Cabeçalho Papel Timbrado Vibra"
          className="absolute top-0 left-0 w-full h-auto max-w-none block"
        />
      </div>

      <div className="flex-1 px-12 pt-2 pb-8">
        <div className="border-b border-emerald-900/25 pb-2.5 mb-5 flex items-end justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900">
              Registro Oficial de Passagem de Turno
              {form.numeroRegistro ? ` • Registro #${form.numeroRegistro}` : ''}
            </p>
          </div>
          <div className="text-right text-[11px] text-slate-500">
            Gerado em {new Date().toLocaleString('pt-BR')}
          </div>
        </div>

        <pre className="whitespace-pre-wrap font-mono-report text-sm leading-relaxed text-slate-900">
          {plainText}
        </pre>
      </div>

      <div className="relative w-full aspect-[896/90] overflow-hidden shrink-0">
        <img
          src="/assets/aistudio/papel_timbrado_vibra_3711311a.jpeg"
          alt="Rodapé Papel Timbrado Vibra"
          className="absolute bottom-0 left-0 w-full h-auto max-w-none block"
        />
      </div>
    </div>
  );
};
