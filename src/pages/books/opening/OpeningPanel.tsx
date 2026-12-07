import { BookOpen, Play } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Alert, Card, EmptyState, Spinner } from '../../../components/ui/Feedback';
import { ScreenErrorBoundary } from '../../../components/ui/ScreenErrorBoundary';
import { useI18n } from '../../../i18n/I18nProvider';
import { supabase } from '../../../lib/supabase';
import type { BooksAccess } from '../books';
import { loadPeopleNames } from '../entries/EntryTrail';
import { PARTNER_COLUMNS, type Partner } from '../office/office';
import { asCashAccount, BALANCE_COLUMNS, type BalanceAccount } from '../transfers/transfers';
import {
  accountChoices,
  SHEET_COLUMNS,
  VENDOR_SOURCE_COLUMNS,
  withSavedEntities,
  type Choice,
  type OpeningKind,
  type OpeningSheet,
  type Sources,
  type VendorSource,
} from './opening';
import { OpeningEditor } from './OpeningEditor';
import { OpeningView } from './OpeningView';

interface ProjectSource {
  id: string;
  code: string;
  name: string;
  is_operation: boolean;
  is_active: boolean;
}

interface Loaded {
  sheets: OpeningSheet[];
  accounts: BalanceAccount[];
  entities: Record<OpeningKind, Choice[]>;
}

type Mode = 'view' | 'edit' | 'new';
type Notice = { tone: 'success' | 'error'; text: string };

export function OpeningPanel({ access }: { access: BooksAccess }) {
  return (
    <ScreenErrorBoundary>
      <OpeningScreen access={access} />
    </ScreenErrorBoundary>
  );
}

function OpeningScreen({ access }: { access: BooksAccess }) {
  const { t } = useI18n();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<Mode>('view');
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    let cancelled = false;
    const id = access.companyId;
    setFailed(false);
    (async () => {
      const [sheets, accounts, projects, partners, vendors] = await Promise.all([
        supabase.from('opening_balances_list').select(SHEET_COLUMNS).eq('company_id', id).order('created_at', { ascending: false }),
        supabase.from('cash_account_balances').select(BALANCE_COLUMNS).eq('company_id', id).order('name'),
        supabase.from('projects').select('id, code, name, is_operation, is_active').eq('company_id', id).order('code'),
        supabase.from('partners').select(PARTNER_COLUMNS).eq('company_id', id).order('name'),
        supabase.from('vendor_engagements_list').select(VENDOR_SOURCE_COLUMNS).eq('company_id', id).order('vendor_code'),
      ]);
      if (cancelled) return;
      const lists = [sheets, accounts, projects, partners, vendors];
      if (lists.some((r) => r.error || !Array.isArray(r.data))) return setFailed(true);
      const accountRows = accounts.data as unknown as BalanceAccount[];
      const people = await loadPeopleNames(id, accountRows.map((a) => a.engineer_user_id));
      if (cancelled) return;
      setData({
        sheets: sheets.data as unknown as OpeningSheet[],
        accounts: accountRows,
        entities: {
          account: accountChoices(accountRows, people),
          project: (projects.data as unknown as ProjectSource[]).filter((p) => p.is_active && !p.is_operation).map((p) => ({ id: p.id, code: p.code, name: p.name })),
          partner: (partners.data as unknown as Partner[]).filter((p) => p.is_active).map((p) => ({ id: p.id, code: p.code, name: p.name })),
          vendor: (vendors.data as unknown as VendorSource[]).filter((v) => v.is_active && v.vendor_active).map((v) => ({ id: v.engagement_id, code: v.vendor_code, name: v.vendor_name })),
        },
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [access.companyId, attempt]);

  // A company has one live sheet; after a reversal the reversed one stays on record next to a new one.
  const sheet = data?.sheets.find((s) => s.status !== 'reversed') ?? data?.sheets[0] ?? null;
  const seed = sheet?.status === 'reversed' ? sheet : null;
  const editing = mode === 'edit' && sheet?.can_edit ? sheet : null;
  const sources: Sources | null = useMemo(
    () => (data ? { baseCurrency: access.currency, entities: withSavedEntities(data.entities, editing ?? seed) } : null),
    [data, access.currency, editing, seed],
  );
  const cashAccounts = useMemo(() => (data?.accounts ?? []).map(asCashAccount), [data]);

  const refresh = () => setAttempt((a) => a + 1);
  const done = (text: string) => {
    setNotice({ tone: 'success', text });
    setMode('view');
    refresh();
  };
  const refused = (text: string) => {
    setNotice({ tone: 'error', text });
    refresh();
  };

  if (failed) {
    return (
      <Alert tone="error" action={<Button variant="secondary" onClick={refresh}>{t('common.retry')}</Button>}>
        {t('common.loadFailed')}
      </Alert>
    );
  }
  if (!data || !sources) return <Spinner label={t('common.loading')} />;

  const noticeEl = notice && <Alert tone={notice.tone}><p dir="auto" className="whitespace-pre-line">{notice.text}</p></Alert>;

  if (mode === 'new' || (mode === 'edit' && editing)) {
    return (
      <div className="space-y-4">
        {noticeEl}
        <OpeningEditor
          key={mode}
          access={access}
          sources={sources}
          sheet={mode === 'edit' ? editing : null}
          seed={mode === 'new' ? seed : null}
          onCancel={() => setMode('view')}
          onSaved={done}
          onChanged={refresh}
        />
      </div>
    );
  }

  if (!sheet) {
    return (
      <div className="space-y-4">
        {noticeEl}
        <Card>
          <EmptyState icon={<BookOpen className="h-6 w-6" />} title={t('opening.empty')}>
            <p className="max-w-xl text-sm leading-relaxed text-ink-500">{access.selfService ? t('opening.flow.self') : t('opening.flow.managed')}</p>
            {access.canRecord && (
              <Button icon={<Play className="h-4 w-4" />} onClick={() => setMode('new')}>{t('opening.start')}</Button>
            )}
          </EmptyState>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {noticeEl}
      <OpeningView sheet={sheet} access={access} accounts={cashAccounts} onEdit={() => setMode('edit')} onDone={done} onError={refused} onStartAgain={() => setMode('new')} />
    </div>
  );
}
