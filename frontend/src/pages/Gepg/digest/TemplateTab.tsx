// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Daily digest: edit the email or SMS text, with placeholders and a live preview
// └──────────────────────────────────────────────────────────────────────────┘

import { useEffect, useRef, useState } from 'react';
import Button from '../../../components/ui/button/Button';
import Label from '../../../components/form/Label';
import { toast } from '../../../components/tpfcs/Toast';
import { digestApi, type DigestPreview, type DigestRecipient, type DigestTemplate, type TemplateVariable } from '../../../api/digest';
import { gepgErrorMessage } from '../../../utils/gepgError';
import { formatDateTime } from '../../../utils/format';
import LoadError, { toFailure, type LoadFailure } from './LoadError';

const field =
  'w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm text-gray-800 shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90';
const selectClass = 'h-9 rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white/90';

interface Props {
  channel: 'email' | 'sms';
  template: DigestTemplate;
  variables: TemplateVariable[];
  recipients: DigestRecipient[];
  onSaved: () => void;
}

export default function TemplateTab({ channel, template, variables, recipients, onSaved }: Props) {
  const [subject, setSubject] = useState(template.subject ?? '');
  const [body, setBody] = useState(template.body);
  const [recipientId, setRecipientId] = useState('');
  const [preview, setPreview] = useState<DigestPreview | null>(null);
  const [previewError, setPreviewError] = useState<LoadFailure | null>(null);
  const [previewTick, setPreviewTick] = useState(0);
  const [saving, setSaving] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState<'subject' | 'body'>('body');

  // a saved or reset template replaces what is in the editor
  useEffect(() => {
    setSubject(template.subject ?? '');
    setBody(template.body);
  }, [template]);

  // live preview with today's real numbers, a moment after typing stops
  useEffect(() => {
    const timer = window.setTimeout(() => {
      digestApi
        .preview({ channel, subject, body, recipientId: recipientId ? Number(recipientId) : undefined })
        .then((res) => { setPreview(res.data.data); setPreviewError(null); })
        .catch((err) => { setPreview(null); setPreviewError(toFailure(err)); });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [channel, subject, body, recipientId, previewTick]);

  const insert = (key: string) => {
    const token = `{{${key}}}`;
    const useSubject = channel === 'email' && focused === 'subject' && !variables.find((v) => v.key === key && v.kind === 'block');
    const el = useSubject ? subjectRef.current : bodyRef.current;
    const value = useSubject ? subject : body;
    const set = useSubject ? setSubject : setBody;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    set(value.slice(0, start) + token + value.slice(end));
    window.setTimeout(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    }, 0);
  };

  const dirty = body !== template.body || (channel === 'email' && subject !== (template.subject ?? ''));
  const unknown = preview?.unknown ?? [];
  const sms = preview?.length;

  const save = async () => {
    setSaving(true);
    try {
      await digestApi.saveTemplate(channel, { subject, body });
      toast.success('Template saved', 'Used from the next digest.');
      onSaved();
    } catch (err) {
      toast.error('Could not save', gepgErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    if (!window.confirm('Go back to the built-in text? Your changes are lost.')) return;
    try {
      await digestApi.resetTemplate(channel);
      toast.success('Back to the default template');
      onSaved();
    } catch (err) {
      toast.error('Could not reset', gepgErrorMessage(err));
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        {channel === 'email' && (
          <div>
            <Label>Subject</Label>
            <input ref={subjectRef} className={`${field} h-9`} value={subject} onChange={(e) => setSubject(e.target.value)} onFocus={() => setFocused('subject')} />
          </div>
        )}
        <div>
          <Label>{channel === 'email' ? 'Message' : 'SMS text'}</Label>
          <textarea
            ref={bodyRef}
            className={`${field} font-mono`}
            rows={channel === 'email' ? 14 : 5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onFocus={() => setFocused('body')}
          />
          {channel === 'sms' && sms && (
            <p className={`mt-1 text-xs ${sms.segments > 2 ? 'text-amber-700 dark:text-amber-400' : 'text-gray-500 dark:text-gray-400'}`}>
              {sms.chars} characters = {sms.segments} SMS{sms.segments === 1 ? '' : 's'} per recipient
              {sms.unicode ? ' (a special character such as ✓ or an accent makes each SMS hold only 70 characters)' : ' (160 characters in one SMS, 153 each when split)'}.
            </p>
          )}
          {channel === 'email' && (
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Plain text. A blank line starts a new paragraph. The tables are inserted where you put them; the header and footer are added for you.</p>
          )}
        </div>

        {unknown.length > 0 && (
          <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
            Unknown placeholder{unknown.length > 1 ? 's' : ''}: {unknown.map((u) => `{{${u}}}`).join(', ')}. Pick them from the list below.
          </p>
        )}

        <div>
          <Label>Placeholders (click to insert)</Label>
          <div className="flex flex-wrap gap-1.5">
            {variables
              .filter((v) => channel === 'email' || v.kind === 'text')
              .map((v) => (
                <button
                  key={v.key}
                  type="button"
                  title={`${v.label}${v.example ? `, for example ${v.example}` : ''}`}
                  onClick={() => insert(v.key)}
                  className="rounded-full border border-gray-300 px-2.5 py-0.5 text-xs text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  {`{{${v.key}}}`}
                </button>
              ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" onClick={save} disabled={saving || !dirty || unknown.length > 0 || !body.trim()}>{saving ? 'Saving…' : 'Save template'}</Button>
          <Button size="sm" variant="outline" onClick={reset} disabled={template.isDefault}>Reset to default</Button>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {template.isDefault ? 'Using the built-in text' : `Edited by ${template.updatedBy ?? '—'}, ${formatDateTime(template.updatedAt)}`}
          </span>
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <Label>Preview with today's real numbers</Label>
          <select className={selectClass} value={recipientId} onChange={(e) => setRecipientId(e.target.value)}>
            <option value="">As me</option>
            {recipients.map((r) => (
              <option key={r.id} value={r.id}>As {r.name}{r.billingSystemCode ? ` (${r.billingSystemCode})` : ''}</option>
            ))}
          </select>
        </div>
        {previewError && <LoadError failure={previewError} onRetry={() => setPreviewTick((t) => t + 1)} />}
        {!preview && !previewError && <p className="text-sm text-gray-500">Loading…</p>}
        {preview && channel === 'email' && (
          <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
            <div className="border-b border-gray-200 bg-gray-50 px-3 py-2 text-sm dark:border-gray-700 dark:bg-white/[0.04]">
              <span className="text-gray-500 dark:text-gray-400">Subject: </span>
              <span className="font-medium text-gray-800 dark:text-white/90">{preview.subject}</span>
            </div>
            <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="h-[520px] w-full bg-white" />
          </div>
        )}
        {preview && channel === 'sms' && (
          <div className="rounded-2xl rounded-bl-sm bg-gray-100 p-4 text-sm text-gray-800 dark:bg-white/[0.06] dark:text-white/90">{preview.message}</div>
        )}
      </div>
    </div>
  );
}
