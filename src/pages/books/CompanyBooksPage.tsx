import { useEffect, useState } from 'react';
import { useSession } from '../../auth/SessionProvider';
import { Button } from '../../components/ui/Button';
import { Alert, PageHeader, Spinner } from '../../components/ui/Feedback';
import type { TranslationKey } from '../../i18n/en';
import { useI18n } from '../../i18n/I18nProvider';
import { supabase } from '../../lib/supabase';
import { canSeeOffice, type Company, type CompanyMembership } from '../../types';
import { NotFoundPage } from '../NotFoundPage';
import { BookPanel, type BookSection } from './BookPanel';
import { memberBooksAccess, type BooksAccess, type MemberSwitches } from './books';

const TITLES: Record<BookSection, { title: TranslationKey; subtitle: TranslationKey }> = {
  projects: { title: 'nav.projects', subtitle: 'projects.subtitle' },
  clients: { title: 'nav.clients', subtitle: 'clients.subtitle' },
  cash: { title: 'nav.cashAccounts', subtitle: 'cash.subtitle' },
  payments: { title: 'nav.payments', subtitle: 'payments.subtitle' },
  expenses: { title: 'nav.expenses', subtitle: 'expenses.subtitle' },
  transfers: { title: 'nav.transfers', subtitle: 'transfers.subtitle' },
  vendors: { title: 'nav.vendors', subtitle: 'vendors.subtitle' },
  quotations: { title: 'nav.quotations', subtitle: 'quotations.subtitle' },
  vendorPayments: { title: 'nav.vendorPayments', subtitle: 'vendorPayments.subtitle' },
  vendorBalances: { title: 'nav.vendorBalances', subtitle: 'vendorBalances.subtitle' },
  claims: { title: 'nav.siteClaims', subtitle: 'claims.subtitle' },
  engineers: { title: 'nav.engineers', subtitle: 'engineers.subtitle' },
  fees: { title: 'nav.feeCharges', subtitle: 'feeCharges.subtitle' },
  opening: { title: 'nav.opening', subtitle: 'opening.subtitle' },
  months: { title: 'nav.months', subtitle: 'months.subtitle' },
  office: { title: 'nav.office', subtitle: 'office.subtitle' },
  reports: { title: 'nav.reports', subtitle: 'reports.subtitle' },
};

function allowedMember(membership: CompanyMembership, section: BookSection): boolean {
  const { role } = membership;
  if (section === 'office' || section === 'reports') return canSeeOffice(membership);
  if (section === 'engineers') return role === 'owner';
  if (section === 'claims') return role === 'owner' || (role === 'bookkeeper' && membership.can_review_claims === true);
  return role === 'owner' || role === 'bookkeeper';
}

export function CompanyBooksPage({ section }: { section: BookSection }) {
  const { t } = useI18n();
  const { identity, activeCompany, session } = useSession();
  const membership = identity?.kind === 'company' && activeCompany && allowedMember(activeCompany, section) ? activeCompany : null;
  const userId = session?.user.id;
  const [access, setAccess] = useState<BooksAccess | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed' | 'notFound'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!membership || !userId) return;
    let cancelled = false;
    setState('loading');
    Promise.all([
      supabase.from('companies').select('id, service_model, status, base_currency').eq('id', membership.company_id).maybeSingle(),
      supabase.from('company_users').select('can_record, can_post, can_manage_vendors, can_edit_quotations, can_export').eq('company_id', membership.company_id).eq('user_id', userId).maybeSingle(),
    ]).then(([company, me]) => {
      if (cancelled) return;
      if (company.error || me.error) return setState('failed');
      if (!company.data || !me.data) return setState('notFound');
      const row = company.data as Pick<Company, 'id' | 'service_model' | 'status' | 'base_currency'>;
      setAccess(memberBooksAccess(membership.role, me.data as MemberSwitches, row));
      setState('ready');
    });
    return () => {
      cancelled = true;
    };
  }, [membership, userId, attempt]);

  if (!membership || state === 'notFound') return <NotFoundPage />;

  return (
    <div className="animate-fade-in">
      <PageHeader title={t(TITLES[section].title)} subtitle={t(TITLES[section].subtitle)} />
      {state === 'loading' && <Spinner label={t('common.loading')} />}
      {state === 'failed' && (
        <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
          {t('common.loadFailed')}
        </Alert>
      )}
      {state === 'ready' && access && <BookPanel section={section} access={access} routed />}
    </div>
  );
}
