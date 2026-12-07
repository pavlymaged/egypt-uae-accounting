import { EngineersPanel } from '../claims/EngineersPanel';
import { SiteClaimsPanel } from '../claims/SiteClaimsPanel';
import type { BooksAccess } from './books';
import { CashAccountsPanel } from './CashAccountsPanel';
import { ClientsPanel } from './ClientsPanel';
import { ExpensesPanel } from './expenses/ExpensesPanel';
import { FeeChargesPanel } from './fees/FeeChargesPanel';
import { MonthsPanel } from './MonthsPanel';
import { OfficePanel } from './office/OfficePanel';
import { OpeningPanel } from './opening/OpeningPanel';
import { ReportsPanel } from './reports/ReportsPanel';
import { PaymentsPanel } from './payments/PaymentsPanel';
import { ProjectsPanel } from './ProjectsPanel';
import { QuotationsPanel } from './quotations/QuotationsPanel';
import { TransfersPanel } from './transfers/TransfersPanel';
import { VendorBalancesPanel, type VendorPaymentsHref } from './vendorPayments/VendorBalancesPanel';
import { VendorPaymentsPanel } from './vendorPayments/VendorPaymentsPanel';
import { VendorsPanel } from './vendors/VendorsPanel';

export type BookSection = 'projects' | 'clients' | 'cash' | 'payments' | 'expenses' | 'vendors' | 'quotations' | 'vendorPayments' | 'vendorBalances' | 'transfers' | 'claims' | 'engineers' | 'fees' | 'opening' | 'months' | 'office' | 'reports';

/** `routed` is the member menu (one page per section); otherwise the sections are tabs on a company page. */
export function BookPanel({ section, access, routed = false }: { section: BookSection; access: BooksAccess; routed?: boolean }) {
  const chargeHref = (entryId: string) => `${routed ? '/fee-charges' : ''}?${new URLSearchParams(routed ? { charge: entryId } : { tab: 'fees', charge: entryId })}`;
  const quotationHref = (quotationId: string) =>
    `${routed ? '/quotations' : ''}?${new URLSearchParams(routed ? { quotation: quotationId, edit: '1' } : { tab: 'quotations', quotation: quotationId, edit: '1' })}`;
  const paymentsHref: VendorPaymentsHref = (engagementId, startNew) => {
    const query = new URLSearchParams(routed ? {} : { tab: 'vendorPayments' });
    query.set('engagement', engagementId);
    if (startNew) query.set('new', '1');
    return `${routed ? '/vendor-payments' : ''}?${query}`;
  };
  if (section === 'projects') return <ProjectsPanel access={access} chargeHref={chargeHref} />;
  if (section === 'clients') return <ClientsPanel access={access} />;
  if (section === 'payments') return <PaymentsPanel access={access} />;
  if (section === 'expenses') return <ExpensesPanel access={access} />;
  if (section === 'vendors') return <VendorsPanel access={access} quotationHref={quotationHref} paymentsHref={paymentsHref} />;
  if (section === 'quotations') return <QuotationsPanel access={access} />;
  if (section === 'vendorPayments') return <VendorPaymentsPanel access={access} />;
  if (section === 'vendorBalances') return <VendorBalancesPanel access={access} paymentsHref={paymentsHref} />;
  if (section === 'transfers') return <TransfersPanel access={access} />;
  if (section === 'claims') return <SiteClaimsPanel access={access} />;
  if (section === 'engineers') return <EngineersPanel access={access} />;
  if (section === 'fees') return <FeeChargesPanel access={access} />;
  if (section === 'opening') return <OpeningPanel access={access} />;
  if (section === 'months') return <MonthsPanel access={access} />;
  if (section === 'office') return <OfficePanel access={access} />;
  if (section === 'reports') return <ReportsPanel access={access} officeHref={routed ? '/office' : '?tab=office'} />;
  return <CashAccountsPanel access={access} />;
}
