import { CheckCircle2, RefreshCw, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useSession } from '../../auth/SessionProvider';
import { Button } from '../../components/ui/Button';
import { TextInput } from '../../components/ui/Field';
import { Alert, Card, EmptyState, PageHeader, Spinner } from '../../components/ui/Feedback';
import { ScreenErrorBoundary } from '../../components/ui/ScreenErrorBoundary';
import { useI18n } from '../../i18n/I18nProvider';
import { matchesQuery } from '../../lib/search';
import {
  companyChips,
  loadWorkRows,
  SECTIONS,
  sectionTotals,
  sumTotals,
  typeLabel,
  workTarget,
  WORK_LIMIT,
  type Section,
  type WorkCount,
  type WorkRow,
  type WorkTarget,
} from './work';
import { WorkItemRow } from './WorkItemRow';
import { useWork } from './WorkProvider';
import { WorkSection } from './WorkSection';
import { readWorkView, writeWorkView } from './workView';

export function MyWorkPage() {
  return (
    <ScreenErrorBoundary>
      <MyWorkScreen />
    </ScreenErrorBoundary>
  );
}

/** A steady empty list, so the numbers below are not recomputed on every screen update while loading. */
const NO_COUNTS: WorkCount[] = [];

function isSection(value: string | null): value is Section {
  return (SECTIONS as readonly (string | null)[]).includes(value);
}

function MyWorkScreen() {
  const { t, lang } = useI18n();
  const { identity, activeCompany, chooseCompany } = useSession();
  const work = useWork();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();

  // Where the person was last time, used only when they come back from an item they opened here.
  const [initial] = useState(readWorkView);
  const [query, setQuery] = useState(initial.restore ? initial.query : '');
  const [collapsed, setCollapsed] = useState<Partial<Record<Section, boolean>>>(initial.collapsed);
  const [notice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null);
  const [rows, setRows] = useState<WorkRow[] | null>(null);
  const [rowsProblem, setRowsProblem] = useState<'failed' | 'notInstalled' | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const scrolled = useRef(false);

  const company = params.get('company') ?? '';
  const askedSection = params.get('section');

  // The success text travelled here in the navigation; show it once and clear it so a reload does not repeat it.
  useEffect(() => {
    if (location.state) navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Coming back from an item: put the company filter back and use the saved view only once.
  useEffect(() => {
    if (initial.restore) {
      writeWorkView({ restore: false });
      if (!params.get('company') && initial.company) {
        setParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set('company', initial.company);
            return next;
          },
          { replace: true },
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    writeWorkView({ company, query, collapsed });
  }, [company, query, collapsed]);

  // The minute-old numbers and the rows are loaded together: whenever the provider has fresh numbers, read the rows again.
  const ready = work.state.status === 'ready';
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setBusy(true);
    void loadWorkRows().then((result) => {
      if (cancelled) return;
      setBusy(false);
      if (result.status === 'ok') {
        setRows(result.rows);
        setRowsProblem(null);
        setNow(Date.now());
      } else setRowsProblem(result.status);
    });
    return () => {
      cancelled = true;
    };
  }, [ready, work.version]);

  // Keep "waiting 2 hours" fresh while the page stays open.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const counts = work.state.status === 'ready' ? work.state.counts : NO_COUNTS;
  const chips = useMemo(() => companyChips(counts), [counts]);
  const totals = useMemo(() => sectionTotals(counts, company || null), [counts, company]);
  const everythingDone = sumTotals(totals) === 0;

  const bySection = useMemo(() => {
    const result: Record<Section, WorkRow[]> = { to_post: [], to_review: [], returned: [], drafts: [] };
    for (const row of rows ?? []) {
      if (company && row.company_id !== company) continue;
      if (!matchesQuery(query, [row.title, row.type_name, typeLabel(row, lang, t), row.project_code, row.person_name])) continue;
      result[row.section].push(row);
    }
    // Oldest first: what has waited longest is on top.
    for (const s of SECTIONS) result[s].sort((a, b) => new Date(a.since).getTime() - new Date(b.since).getTime());
    return result;
  }, [rows, company, query, lang, t]);

  // A link such as "Returned (2)" from a company page asks for one section: open it and bring it into view.
  useEffect(() => {
    if (!rows || !isSection(askedSection)) return;
    setCollapsed((c) => ({ ...c, [askedSection]: false }));
    const timer = window.setTimeout(() => document.getElementById(`work-${askedSection}`)?.scrollIntoView({ block: 'start' }), 60);
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('section');
        return next;
      },
      { replace: true },
    );
    scrolled.current = true;
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, askedSection]);

  // Back from an item: the same place on the page.
  useEffect(() => {
    if (!rows || scrolled.current || !initial.restore) return;
    scrolled.current = true;
    const timer = window.setTimeout(() => window.scrollTo(0, initial.scrollY), 60);
    return () => window.clearTimeout(timer);
  }, [rows, initial]);

  const chooseChip = (id: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('company', id);
        else next.delete('company');
        return next;
      },
      { replace: true },
    );

  const open = (target: WorkTarget) => {
    writeWorkView({ company, query, collapsed, scrollY: window.scrollY, restore: true });
    if (target.switchTo && activeCompany?.company_id !== target.switchTo) chooseCompany(target.switchTo);
    navigate(target.to);
  };

  const refresh = () => work.refresh();

  const problem = work.state.status === 'notInstalled' || rowsProblem === 'notInstalled' ? 'notInstalled' : work.state.status === 'failed' || rowsProblem === 'failed' ? 'failed' : null;
  const loading = work.state.status === 'loading' || (ready && rows === null && !rowsProblem);
  const capped = (rows?.length ?? 0) >= WORK_LIMIT;
  const selectedKnown = chips.some((c) => c.id === company);

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title={t('work.title')}
        subtitle={t('work.subtitle')}
        actions={
          <Button variant="secondary" icon={<RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />} onClick={refresh} disabled={busy}>
            {t('work.refresh')}
          </Button>
        }
      />

      {notice && <Alert tone="success">{notice}</Alert>}

      {problem === 'notInstalled' && <Alert tone="warning">{t('work.notInstalled')}</Alert>}
      {problem === 'failed' && (
        <Alert tone="error" action={<Button variant="secondary" onClick={refresh}>{t('common.retry')}</Button>}>
          {t('common.loadFailed')}
        </Alert>
      )}

      {loading && !problem && <Spinner label={t('common.loading')} />}

      {!problem && !loading && (
        <>
          <div role="group" aria-label={t('work.companies')} className="flex flex-wrap gap-2">
            <CompanyChip label={t('work.allCompanies')} count={undefined} selected={company === ''} onClick={() => chooseChip('')} />
            {chips.map((c) => (
              <CompanyChip key={c.id} label={c.isInternal ? t('work.thalatha') : c.name} count={c.items} selected={company === c.id} onClick={() => chooseChip(c.id)} />
            ))}
            {company && !selectedKnown && <CompanyChip label={t('work.thisCompany')} count={0} selected onClick={() => chooseChip(company)} />}
          </div>

          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('work.search')} aria-label={t('work.search')} className="ps-9" />
          </div>

          {capped && <Alert tone="info">{t('work.truncated', { n: WORK_LIMIT })}</Alert>}

          {everythingDone ? (
            <Card>
              <EmptyState icon={<CheckCircle2 className="h-6 w-6 text-emerald-600" />} title={t('work.caughtUp')}>
                <p className="text-sm text-ink-500">{t('work.caughtUpHint')}</p>
              </EmptyState>
            </Card>
          ) : (
            <div className="space-y-4">
              {SECTIONS.map((section) => {
                const list = bySection[section];
                return (
                  <WorkSection
                    key={section}
                    section={section}
                    count={totals[section]}
                    shown={query.trim() === '' && !company ? totals[section] : list.length}
                    collapsed={collapsed[section] === true}
                    onToggle={() => setCollapsed((c) => ({ ...c, [section]: !c[section] }))}
                  >
                    {list.length === 0 ? (
                      <p className="px-4 py-5 text-sm text-ink-500">{totals[section] === 0 ? t('work.nothing') : t('work.noMatch')}</p>
                    ) : (
                      <ul className="divide-y divide-ink-100">
                        {list.map((row) => {
                          const target = workTarget(row, identity);
                          return (
                            <WorkItemRow
                              key={`${row.section}-${row.item_kind}-${row.item_id}`}
                              row={row}
                              showCompany={!company}
                              now={now}
                              target={target}
                              onOpen={() => target && open(target)}
                            />
                          );
                        })}
                      </ul>
                    )}
                  </WorkSection>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CompanyChip({ label, count, selected, onClick }: { label: string; count: number | undefined; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex min-h-[2.25rem] items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
        selected ? 'border-brand-700 bg-brand-700 text-white' : 'border-ink-200 bg-white text-ink-700 hover:border-ink-300 hover:bg-ink-50'
      }`}
    >
      <bdi>{label}</bdi>
      {count !== undefined && <span className={`rounded-full px-1.5 text-xs tabular-nums ${selected ? 'bg-white/20 text-white' : 'bg-ink-100 text-ink-600'}`}>{count}</span>}
    </button>
  );
}
