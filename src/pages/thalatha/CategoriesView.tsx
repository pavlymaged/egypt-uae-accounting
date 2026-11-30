import { Pencil, Plus, Tags } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../components/ui/Feedback';
import { Field, TextInput, Toggle } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useI18n } from '../../i18n/I18nProvider';
import { matchesQuery } from '../../lib/search';
import { supabase } from '../../lib/supabase';
import { ListToolbar } from '../books/ListToolbar';
import { dbErrorText } from '../books/books';
import { CATEGORY_COLUMNS, categoryName, type ExpenseCategory } from './thalatha';

type Notice = { tone: 'success' | 'error'; text: string };

export function CategoriesView() {
  const { t, lang } = useI18n();
  const [rows, setRows] = useState<ExpenseCategory[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<{ category: ExpenseCategory | null } | null>(null);
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [switching, setSwitching] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    supabase
      .from('thalatha_expense_categories')
      .select(CATEGORY_COLUMNS)
      .order('sort_no')
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !Array.isArray(data)) return setFailed(true);
        setRows(data as ExpenseCategory[]);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const visible = useMemo(() => (rows ?? []).filter((c) => matchesQuery(query, [c.code, c.name_en, c.name_ar])), [rows, query]);

  const openForm = (category: ExpenseCategory | null) => {
    setEditing({ category });
    setNameEn(category?.name_en ?? '');
    setNameAr(category?.name_ar ?? '');
    setFormError(null);
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    setFormError(null);
    const c = editing.category;
    const { error } = await supabase.rpc('save_thalatha_category', {
      p_code: c?.code ?? null,
      p_name_en: nameEn.trim(),
      p_name_ar: nameAr.trim() || null,
      p_active: c?.is_active ?? true,
    });
    setBusy(false);
    if (error) return setFormError(dbErrorText(error, t));
    setEditing(null);
    setNotice({ tone: 'success', text: c ? t('thalathaCategories.renamed') : t('thalathaCategories.added') });
    setAttempt((a) => a + 1);
  };

  const setActive = async (c: ExpenseCategory, active: boolean) => {
    setSwitching(c.code);
    setNotice(null);
    const { error } = await supabase.rpc('save_thalatha_category', {
      p_code: c.code,
      p_name_en: c.name_en,
      p_name_ar: c.name_ar,
      p_active: active,
    });
    setSwitching(null);
    if (error) setNotice({ tone: 'error', text: dbErrorText(error, t) });
    else setNotice({ tone: 'success', text: active ? t('thalathaCategories.activated') : t('thalathaCategories.deactivated') });
    setAttempt((a) => a + 1);
  };

  if (failed) {
    return (
      <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
        {t('common.loadFailed')}
      </Alert>
    );
  }
  if (!rows) return <Spinner label={t('common.loading')} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm leading-relaxed text-ink-600">{t('thalathaCategories.intro')}</p>
        <Button icon={<Plus className="h-4 w-4" />} onClick={() => openForm(null)}>{t('thalathaCategories.add')}</Button>
      </div>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      <Card>
        <ListToolbar query={query} onQuery={setQuery} placeholder={t('thalathaCategories.search')} />
        {visible.length === 0 ? (
          <EmptyState icon={<Tags className="h-6 w-6" />} title={rows.length === 0 ? t('thalathaCategories.empty') : t('books.noMatch')} />
        ) : (
          <ul className="divide-y divide-ink-100">
            {visible.map((c) => (
              <li key={c.code} className="flex flex-wrap items-center gap-4 p-4 transition-colors hover:bg-brand-50/30">
                <div className="min-w-0 flex-1">
                  <p className={`flex flex-wrap items-center gap-2 font-medium ${c.is_active ? 'text-ink-900' : 'text-ink-500'}`}>
                    <span dir="auto">{categoryName(lang, c.name_en, c.name_ar)}</span>
                    {!c.is_active && <Badge tone="neutral">{t('thalathaCategories.inactive')}</Badge>}
                  </p>
                  <p className="text-sm text-ink-500">
                    <span className="font-mono text-xs">{c.code}</span>
                    <span className="mx-2 text-ink-300">·</span>
                    <span dir="auto">{lang === 'ar' ? c.name_en : c.name_ar || t('thalathaCategories.noArabic')}</span>
                  </p>
                </div>
                <div className="w-40">
                  <Toggle
                    checked={c.is_active}
                    disabled={switching === c.code}
                    onChange={(v) => setActive(c, v)}
                    label={t('thalathaCategories.active')}
                  />
                </div>
                <Button variant="ghost" icon={<Pencil className="h-4 w-4" />} onClick={() => openForm(c)}>{t('thalathaCategories.rename')}</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal
        open={!!editing}
        title={editing?.category ? t('thalathaCategories.renameTitle') : t('thalathaCategories.addTitle')}
        description={t('thalathaCategories.formHint')}
        submitLabel={t('common.save')}
        busy={busy}
        onSubmit={save}
        onClose={() => !busy && setEditing(null)}
      >
        <div className="space-y-4">
          {formError && <Alert tone="error">{formError}</Alert>}
          <Field label={t('thalathaCategories.nameEn')}>
            {(id, d) => <TextInput id={id} aria-describedby={d} dir="ltr" maxLength={80} value={nameEn} onChange={(e) => setNameEn(e.target.value)} />}
          </Field>
          <Field label={t('thalathaCategories.nameAr')}>
            {(id, d) => <TextInput id={id} aria-describedby={d} dir="rtl" lang="ar" maxLength={80} value={nameAr} onChange={(e) => setNameAr(e.target.value)} />}
          </Field>
        </div>
      </Modal>
    </div>
  );
}
