import { Download, Lock } from 'lucide-react';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui/Button';
import { useI18n } from '../../../i18n/I18nProvider';
import { supabase } from '../../../lib/supabase';
import { dbErrorText } from '../books';
import { isNotFound, type ExportParams, type ExportReport } from './reports';

interface ExportSetup {
  companyId: string;
  companyCode: string;
  today: string;
  allowed: boolean;
  refuse: () => void;
}

const ExportContext = createContext<ExportSetup | null>(null);

export function ReportExportProvider({ companyId, companyCode, today, canExport, children }: { companyId: string; companyCode: string; today: string; canExport: boolean; children: ReactNode }) {
  const [refused, setRefused] = useState(false);
  return (
    <ExportContext.Provider value={{ companyId, companyCode, today, allowed: canExport && !refused, refuse: () => setRefused(true) }}>
      {children}
    </ExportContext.Provider>
  );
}

function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportButton({ report, params = {}, disabled = false }: { report: ExportReport; params?: ExportParams; disabled?: boolean }) {
  const { t } = useI18n();
  const setup = useContext(ExportContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!setup) return null;
  if (!setup.allowed) {
    return (
      <p className="inline-flex items-center gap-1.5 text-sm text-ink-500">
        <Lock className="h-4 w-4" />
        {t('reports.export.noRight')}
      </p>
    );
  }

  async function run() {
    if (!setup) return;
    setBusy(true);
    setError(null);
    const sent: Record<string, string> = {};
    for (const [key, value] of Object.entries(params)) if (value) sent[key] = value;
    const { data, error: failure } = await supabase.rpc('export_report_csv', { p_company: setup.companyId, p_report: report, p_params: sent });
    setBusy(false);
    if (failure) {
      if (isNotFound(failure)) return setup.refuse();
      return setError(dbErrorText(failure, t));
    }
    if (typeof data !== 'string') return setError(t('common.unexpected'));
    download(data, `Thalatha-${setup.companyCode}-${report}-${setup.today}.csv`);
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="secondary" icon={<Download className="h-4 w-4" />} loading={busy} disabled={busy || disabled} onClick={run}>
        {t('reports.export.button')}
      </Button>
      {error && <p role="alert" className="max-w-xs text-end text-xs text-red-700">{error}</p>}
    </div>
  );
}
