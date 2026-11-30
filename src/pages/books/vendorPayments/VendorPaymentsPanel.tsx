import { ChevronRight, HandCoins, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../../components/ui/Feedback';
import { SelectInput, TextInput } from '../../../components/ui/Field';
import { ScreenErrorBoundary } from '../../../components/ui/ScreenErrorBoundary';
import { useI18n } from '../../../i18n/I18nProvider';
import { formatDate, todayIn } from '../../../lib/dates';
import { matchesQuery } from '../../../lib/search';
import { supabase } from '../../../lib/supabase';
import type { BooksAccess } from '../books';
import { ListToolbar } from '../ListToolbar';
import { EntryActions, EntryStatusBadge } from '../entries/EntryActions';
import { EntryStatusChips, ReturnNote, statusCounts, type StatusFilter } from '../entries/EntryListParts';
import { absText, asCashAccount, BALANCE_COLUMNS, isNegativeText, money, type BalanceAccount } from '../transfers/transfers';
import { ENGAGEMENT_COLUMNS, type Engagement } from '../vendors/vendors';
import { VendorPaymentDetail } from './VendorPaymentDetail';
import { VendorPaymentForm } from './VendorPaymentForm';
import { isPaymentKind, KIND_LABEL, KIND_TONE, PAYMENT_KINDS, VENDOR_PAYMENT_COLUMNS, type VendorPayment } from './vendorPayments';

interface PaymentData {
  payments: VendorPayment[];
  accounts: BalanceAccount[];
  engagements: Engagement[];
  today: string;
}

type Notice = { tone: 'success' | 'error'; text: string };
type FormState = { payment: VendorPayment | null; engagement: string | null };

export function VendorPaymentsPanel({ access }: { access: BooksAccess }) {
  return (
    <ScreenErrorBoundary>
      <VendorPaymentsView access={access} />
    </ScreenErrorBoundary>
  );
}

function VendorPaymentsView({ access }: { access: BooksAccess }) {
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<PaymentData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [project, setProject] = useState('');
  const [kind, setKind] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [form, setForm] = useState<FormState | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const engagementFilter = params.get('engagement') ?? '';
  const openId = params.get('payment');
  const wantsNew = params.get('new') === '1';

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    Promise.all([
      supabase
        .from('vendor_payments_list')
        .select(VENDOR_PAYMENT_COLUMNS)
        .eq('company_id', access.companyId)
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('cash_account_balances').select(BALANCE_COLUMNS).eq('company_id', access.companyId).order('name'),
      supabase.from('vendor_engagements_list').select(ENGAGEMENT_COLUMNS).eq('company_id', access.companyId).order('project_code').order('profession').order('serial'),
      supabase.from('companies').select('time_zone').eq('id', access.companyId).maybeSingle(),
    ]).then(([payments, accounts, engagements, company]) => {
      if (cancelled) return;
      if (payments.error || accounts.error || engagements.error || company.error || !Array.isArray(payments.data) || !Array.isArray(accounts.data) || !Array.isArray(engagements.data)) {
        return setFailed(true);
      }
      setData({
        payments: payments.data as unknown as VendorPayment[],
        accounts: accounts.data as unknown as BalanceAccount[],
        engagements: engagements.data as unknown as Engagement[],
        today: todayIn(company.data?.time_zone ?? null),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, attempt]);

  const updateParams = (change: (next: URLSearchParams) => void, replace = true) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        change(next);
        return next;
      },
      { replace },
    );

  useEffect(() => {
    if (!wantsNew || !data) return;
    if (access.canRecord) setForm({ payment: null, engagement: engagementFilter || null });
    updateParams((next) => next.delete('new'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsNew, data, access.canRecord, engagementFilter]);

  const counts = useMemo(() => statusCounts(data?.payments ?? []), [data]);
  const cashAccounts = useMemo(() => (data?.accounts ?? []).map(asCashAccount), [data]);
  const vendorChoices = useMemo(() => {
    const seen = new Map<string, string>();
    for (const e of data?.engagements ?? []) seen.set(e.engagement_id, `${e.vendor_code} - ${e.vendor_name}`);
    for (const p of data?.payments ?? []) if (!seen.has(p.engagement_id)) seen.set(p.engagement_id, `${p.vendor_code} - ${p.vendor_name}`);
    return [...seen.entries()];
  }, [data]);
  const projectChoices = useMemo(() => {
    const seen = new Map<string, string>();
    for (const e of data?.engagements ?? []) seen.set(e.project_id, `${e.project_code} - ${e.project_name}`);
    for (const p of data?.payments ?? []) if (!seen.has(p.project_id)) seen.set(p.project_id, `${p.project_code} - ${p.project_name}`);
    return [...seen.entries()];
  }, [data]);

  const visible = useMemo(
    () =>
      (data?.payments ?? []).filter(
        (r) =>
          (status === 'all' || r.status === status) &&
          (!engagementFilter || r.engagement_id === engagementFilter) &&
          (!project || r.project_id === project) &&
          (!kind || r.kind === kind) &&
          (!from || r.entry_date >= from) &&
          (!to || r.entry_date <= to) &&
          matchesQuery(query, [r.vendor_code, r.vendor_name, r.project_code, r.project_name, r.account_name, r.notes, r.client_amount, r.office_amount]),
      ),
    [data, query, status, engagementFilter, project, kind, from, to],
  );

  const openPayment = data?.payments.find((r) => r.entry_id === openId) ?? null;
  const showPayment = (id: string | null) =>
    updateParams((next) => {
      if (id) next.set('payment', id);
      else next.delete('payment');
    }, !id);
  const setEngagementFilter = (id: string) =>
    updateParams((next) => {
      if (id) next.set('engagement', id);
      else next.delete('engagement');
    });

  const refresh = () => setAttempt((a) => a + 1);
  const done = (text: string) => {
    setNotice({ tone: 'success', text });
    setForm(null);
    refresh();
  };
  const refused = (text: string) => {
    setNotice({ tone: 'error', text });
    refresh();
  };
  const saved = (entryId: string, text: string, wasRefused?: boolean) => {
    setNotice({ tone: wasRefused ? 'error' : 'success', text });
    setForm(null);
    refresh();
    showPayment(entryId);
  };

  if (failed) {
    return (
      <Alert tone="error" action={<Button variant="secondary" onClick={refresh}>{t('common.retry')}</Button>}>
        {t('common.loadFailed')}
      </Alert>
    );
  }
  if (!data) return <Spinner label={t('common.loading')} />;

  const noticeEl = notice && <Alert tone={notice.tone}>{notice.text}</Alert>;
  const formEl = (
    <VendorPaymentForm
      open={!!form}
      access={access}
      payment={form?.payment ?? null}
      presetEngagement={form?.engagement ?? null}
      engagements={data.engagements}
      accounts={data.accounts}
      today={data.today}
      onClose={() => setForm(null)}
      onSaved={saved}
    />
  );

  if (openId) {
    return (
      <div className="space-y-4">
        {noticeEl}
        {openPayment ? (
          <VendorPaymentDetail
            payment={openPayment}
            access={access}
            accounts={cashAccounts}
            onBack={() => showPayment(null)}
            onEdit={() => setForm({ payment: openPayment, engagement: null })}
            onDone={done}
            onError={refused}
          />
        ) : (
          <EmptyState icon={<HandCoins className="h-6 w-6" />} title={t('books.notFound')}>
            <Button variant="secondary" onClick={() => showPayment(null)}>{t('vendorPayments.backToList')}</Button>
          </EmptyState>
        )}
        {formEl}
      </div>
    );
  }

  const filteredVendor = vendorChoices.find(([id]) => id === engagementFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm leading-relaxed text-ink-600">{t('vendorPayments.intro')}</p>
        {access.canRecord && (
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setForm({ payment: null, engagement: engagementFilter || null })}>{t('vendorPayments.add')}</Button>
        )}
      </div>
      {noticeEl}
      {filteredVendor && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-700">
          <span>{t('vendorPayments.showingFor')}</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 py-1 pe-1.5 ps-3 font-medium text-brand-800">
            <span dir="auto">{filteredVendor[1]}</span>
            <button type="button" aria-label={t('vendorPayments.clearVendor')} onClick={() => setEngagementFilter('')} className="rounded-full p-0.5 transition-colors hover:bg-brand-100">
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        </div>
      )}
      <EntryStatusChips value={status} counts={counts} onChange={setStatus} />
      <Card>
        <ListToolbar query={query} onQuery={setQuery} placeholder={t('vendorPayments.search')}>
          <SelectInput aria-label={t('vendorPayments.field.vendorCode')} value={engagementFilter} onChange={(e) => setEngagementFilter(e.target.value)} className="w-56">
            <option value="">{t('quotations.allVendors')}</option>
            {vendorChoices.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </SelectInput>
          <SelectInput aria-label={t('vendors.field.project')} value={project} onChange={(e) => setProject(e.target.value)} className="w-52">
            <option value="">{t('vendors.allProjects')}</option>
            {projectChoices.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </SelectInput>
          <SelectInput aria-label={t('vendorPayments.field.kind')} value={kind} onChange={(e) => setKind(e.target.value)} className="w-48">
            <option value="">{t('vendorPayments.allKinds')}</option>
            {PAYMENT_KINDS.map((k) => (
              <option key={k} value={k}>{t(KIND_LABEL[k])}</option>
            ))}
          </SelectInput>
          <label className="flex items-center gap-2 text-sm text-ink-600">
            {t('payments.from')}
            <TextInput type="date" dir="ltr" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
          </label>
          <label className="flex items-center gap-2 text-sm text-ink-600">
            {t('payments.to')}
            <TextInput type="date" dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
          </label>
        </ListToolbar>
        {visible.length === 0 ? (
          <EmptyState icon={<HandCoins className="h-6 w-6" />} title={data.payments.length === 0 ? t('vendorPayments.empty') : t('books.noMatch')}>
            {data.payments.length === 0 && <p className="text-sm text-ink-500">{access.canRecord ? t('vendorPayments.emptyHint') : t('vendorPayments.emptyViewer')}</p>}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-ink-100">
            {visible.map((r) => (
              <PaymentRow key={r.entry_id} payment={r} lang={lang} onOpen={() => showPayment(r.entry_id)} onEdit={() => setForm({ payment: r, engagement: null })} onDone={done} onError={refused} />
            ))}
          </ul>
        )}
      </Card>
      {formEl}
    </div>
  );
}

interface RowProps {
  payment: VendorPayment;
  lang: 'en' | 'ar';
  onOpen: () => void;
  onEdit: () => void;
  onDone: (message: string) => void;
  onError: (message: string) => void;
}

function PaymentRow({ payment: r, lang, onOpen, onEdit, onDone, onError }: RowProps) {
  const { t } = useI18n();
  const kind = isPaymentKind(r.kind) ? r.kind : null;
  const absorbed = isNegativeText(r.commission);
  const confirmations = [
    r.confirm_no_quotation && t('vendorPayments.badge.noQuotation'),
    r.confirm_overpay_vendor && t('vendorPayments.badge.overVendor'),
    r.confirm_overpay_client && t('vendorPayments.badge.overClient'),
    r.confirm_duplicate && t('vendorPayments.badge.duplicate'),
  ].filter((v): v is string => !!v);

  return (
    <li className="transition-colors hover:bg-brand-50/30">
      <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <button
          type="button"
          onClick={onOpen}
          className="grid min-w-0 flex-1 gap-x-6 gap-y-2 rounded-lg text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:grid-cols-[8rem_1fr_auto]"
        >
          <div className="space-y-1">
            <p className="text-sm font-medium tabular-nums text-ink-900">{formatDate(r.entry_date, lang)}</p>
            <EntryStatusBadge status={r.status} />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={kind ? KIND_TONE[kind] : 'neutral'}>{kind ? t(KIND_LABEL[kind]) : r.kind}</Badge>
              {r.is_refund && <Badge tone="sky">{t('vendorPayments.refund')}</Badge>}
            </div>
            <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 font-medium text-ink-900">
              <span dir="ltr" className="font-mono text-sm text-brand-700">{r.vendor_code}</span>
              <span dir="auto" className="truncate">{r.vendor_name}</span>
            </p>
            <p dir="auto" className="truncate text-sm text-ink-600">{`${r.project_code} - ${r.project_name}`}</p>
            <p className="text-xs text-ink-500">
              {t('vendorPayments.field.account')}: <span dir="auto">{r.account_name ?? '-'}</span>
            </p>
            {confirmations.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {confirmations.map((c) => (
                  <Badge key={c} tone="warning">{c}</Badge>
                ))}
              </div>
            )}
          </div>
          <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-sm sm:justify-end">
            <dt className="text-ink-500">{t('vendorPayments.col.client')}</dt>
            <dd dir="ltr" className="text-end font-semibold tabular-nums text-ink-900">{money(r.client_amount, r.currency)}</dd>
            <dt className="text-ink-500">{t('vendorPayments.col.office')}</dt>
            <dd dir="ltr" className="text-end font-semibold tabular-nums text-ink-900">{money(r.office_amount, r.currency)}</dd>
            <dt className="text-ink-500">{absorbed ? t('vendorPayments.absorbedLabel') : t('vendorPayments.commission')}</dt>
            <dd dir="ltr" className={`text-end tabular-nums ${absorbed ? 'text-red-700' : 'text-emerald-700'}`}>{money(absorbed ? absText(r.commission) : r.commission, r.currency)}</dd>
          </dl>
        </button>
        <div className="flex items-center gap-1 lg:justify-end">
          <EntryActions entry={r} kind="vendorPayment" onEdit={onEdit} onDone={onDone} onError={onError} />
          <ChevronRight className="hidden h-5 w-5 shrink-0 text-ink-300 rtl:-scale-x-100 lg:block" />
        </div>
      </div>
      {r.status === 'rejected' && r.reject_comment && <ReturnNote comment={r.reject_comment} />}
    </li>
  );
}
