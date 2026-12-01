// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Daily digest page: recipients, email and SMS text, schedule and history
// └──────────────────────────────────────────────────────────────────────────┘

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import { digestApi, type DigestOverview, type DigestRecipient, type DigestTemplates } from '../../api/digest';
import RecipientsTab from './digest/RecipientsTab';
import TemplateTab from './digest/TemplateTab';
import ScheduleTab from './digest/ScheduleTab';
import HistoryTab from './digest/HistoryTab';
import LoadError, { toFailure, type LoadFailure } from './digest/LoadError';

const TABS = [
  { id: 'recipients', label: 'Recipients' },
  { id: 'email', label: 'Email text' },
  { id: 'sms', label: 'SMS text' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'history', label: 'History' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export default function DigestPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('tab');
  const tab: TabId = TABS.some((t) => t.id === requested) ? (requested as TabId) : 'recipients';

  const [overview, setOverview] = useState<DigestOverview | null>(null);
  const [templates, setTemplates] = useState<DigestTemplates | null>(null);
  const [recipients, setRecipients] = useState<DigestRecipient[]>([]);
  const [overviewError, setOverviewError] = useState<LoadFailure | null>(null);
  const [templatesError, setTemplatesError] = useState<LoadFailure | null>(null);

  const loadOverview = useCallback(() => {
    digestApi
      .overview()
      .then((res) => { setOverview(res.data.data); setOverviewError(null); })
      .catch((err) => setOverviewError(toFailure(err)));
  }, []);
  const loadTemplates = useCallback(() => {
    digestApi
      .templates()
      .then((res) => { setTemplates(res.data.data); setTemplatesError(null); })
      .catch((err) => setTemplatesError(toFailure(err)));
  }, []);

  useEffect(() => {
    loadOverview();
    loadTemplates();
  }, [loadOverview, loadTemplates]);

  // the template editors preview "as" each recipient
  useEffect(() => {
    if (tab === 'email' || tab === 'sms') digestApi.recipients().then((res) => setRecipients(res.data.data)).catch(() => undefined);
  }, [tab]);

  return (
    <div>
      <PageMeta title="Daily digest | Tanzania Police Force Corporation Sole" description="End-of-day report by email and SMS" />
      <PageBreadcrumb pageTitle="Daily digest" />

      <div className="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="flex gap-1 overflow-x-auto border-b border-gray-100 px-5 dark:border-gray-800" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setSearchParams(t.id === 'recipients' ? {} : { tab: t.id }, { replace: true })}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium ${
                tab === t.id
                  ? 'border-brand-500 text-brand-600 dark:text-brand-400'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-5">
          {tab === 'recipients' && <RecipientsTab overview={overview} />}
          {(tab === 'email' || tab === 'sms') && templatesError && <LoadError failure={templatesError} onRetry={loadTemplates} />}
          {(tab === 'email' || tab === 'sms') && !templatesError && !templates && <p className="text-sm text-gray-500">Loading…</p>}
          {(tab === 'email' || tab === 'sms') && templates && (
            <TemplateTab key={tab} channel={tab} template={templates[tab]} variables={templates.variables} recipients={recipients} onSaved={loadTemplates} />
          )}
          {tab === 'schedule' && overviewError && <LoadError failure={overviewError} onRetry={loadOverview} />}
          {tab === 'schedule' && !overviewError && !overview && <p className="text-sm text-gray-500">Loading…</p>}
          {tab === 'schedule' && overview && <ScheduleTab overview={overview} onChanged={loadOverview} />}
          {tab === 'history' && <HistoryTab />}
        </div>
      </div>
    </div>
  );
}
