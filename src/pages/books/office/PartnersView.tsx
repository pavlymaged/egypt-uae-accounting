import { Pencil, Plus, UsersRound } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n/I18nProvider';
import { matchesQuery } from '../../../lib/search';
import { supabase } from '../../../lib/supabase';
import type { BooksAccess } from '../books';
import { subtractText } from '../entries/entries';
import { ListToolbar } from '../ListToolbar';
import { isNegativeText, money } from '../transfers/transfers';
import { PARTNER_BALANCE_COLUMNS, PARTNER_COLUMNS, type Partner, type PartnerBalance } from './office';
import { PartnerDialog } from './PartnerDialog';
import { PartnerStatement } from './PartnerStatement';

interface PartnersData {
  balances: PartnerBalance[];
  partners: Partner[];
}

export function PartnersView({ access }: { access: BooksAccess }) {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<PartnersData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<{ partner: Partner | null } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    Promise.all([
      supabase.from('partner_balances').select(PARTNER_BALANCE_COLUMNS).eq('company_id', access.companyId).order('name'),
      supabase.from('partners').select(PARTNER_COLUMNS).eq('company_id', access.companyId),
    ]).then(([balances, partners]) => {
      if (cancelled) return;
      if (balances.error || partners.error || !Array.isArray(balances.data) || !Array.isArray(partners.data)) return setFailed(true);
      setData({ balances: balances.data as unknown as PartnerBalance[], partners: partners.data as unknown as Partner[] });
    });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, attempt]);

  const visible = useMemo(() => (data?.balances ?? []).filter((p) => matchesQuery(query, [p.name, p.code])), [data, query]);
  const byId = useMemo(() => new Map((data?.partners ?? []).map((p) => [p.id, p])), [data]);

  const openId = params.get('partner');
  const setOpen = (id: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('partner', id);
        else next.delete('partner');
        return next;
      },
      { replace: !id },
    );

  const refresh = () => setAttempt((a) => a + 1);

  if (failed) {
    return (
      <Alert tone="error" action={<Button variant="secondary" onClick={refresh}>{t('common.retry')}</Button>}>
        {t('common.loadFailed')}
      </Alert>
    );
  }
  if (!data) return <Spinner label={t('common.loading')} />;

  const open = openId ? data.balances.find((p) => p.partner_id === openId) ?? null : null;
  if (openId) {
    return open ? (
      <PartnerStatement access={access} partner={open} onBack={() => setOpen(null)} />
    ) : (
      <EmptyState icon={<UsersRound className="h-6 w-6" />} title={t('books.notFound')}>
        <Button variant="secondary" onClick={() => setOpen(null)}>{t('partners.backToList')}</Button>
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm leading-relaxed text-ink-600">{t('partners.intro')}</p>
        {access.canManageSetup && (
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setDialog({ partner: null })}>{t('partners.add')}</Button>
        )}
      </div>
      {notice && <Alert tone="success">{notice}</Alert>}

      <Card>
        <ListToolbar query={query} onQuery={setQuery} placeholder={t('partners.search')} />
        {visible.length === 0 ? (
          <EmptyState icon={<UsersRound className="h-6 w-6" />} title={data.balances.length === 0 ? t('partners.empty') : t('books.noMatch')}>
            {data.balances.length === 0 && (
              <p className="text-sm text-ink-500">{access.canManageSetup ? t('partners.emptyHint') : access.selfService ? t('partners.onlyOwner') : t('partners.onlyManager')}</p>
            )}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-ink-100">
            {visible.map((p) => {
              const diff = subtractText(p.capital_in, p.distributions_out);
              const partner = byId.get(p.partner_id);
              return (
                <li key={p.partner_id} className="flex flex-col gap-3 p-4 transition-colors hover:bg-brand-50/30 lg:flex-row lg:items-center">
                  <button
                    type="button"
                    onClick={() => setOpen(p.partner_id)}
                    className="grid min-w-0 flex-1 gap-x-6 gap-y-3 rounded-lg text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:grid-cols-[minmax(0,1fr)_repeat(3,9.5rem)]"
                  >
                    <div className="min-w-0 space-y-1">
                      <p dir="auto" className="truncate font-medium text-ink-900">{p.name}</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span dir="ltr" className="font-mono text-xs text-ink-500">{p.code}</span>
                        <Badge tone={p.is_active ? 'success' : 'neutral'}>{p.is_active ? t('common.active') : t('common.inactive')}</Badge>
                      </div>
                    </div>
                    <Figure label={t('partners.capitalIn')} value={money(p.capital_in, access.currency)} />
                    <Figure label={t('partners.distributionsOut')} value={money(p.distributions_out, access.currency)} />
                    <Figure label={t('partners.difference')} value={diff === null ? '-' : money(diff, access.currency)} negative={isNegativeText(diff)} strong />
                  </button>
                  {access.canManageSetup && partner && (
                    <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setDialog({ partner })}>{t('common.edit')}</Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <PartnerDialog
        open={!!dialog}
        access={access}
        partner={dialog?.partner ?? null}
        onClose={() => setDialog(null)}
        onSaved={(message) => {
          setDialog(null);
          setNotice(message);
          refresh();
        }}
      />
    </div>
  );
}

function Figure({ label, value, negative, strong }: { label: string; value: string; negative?: boolean; strong?: boolean }) {
  return (
    <div className="space-y-0.5 sm:text-end">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</p>
      <p dir="ltr" className={`tabular-nums rtl:text-end ${strong ? 'font-semibold' : ''} ${negative ? 'text-red-700' : 'text-ink-900'}`}>{value}</p>
    </div>
  );
}
