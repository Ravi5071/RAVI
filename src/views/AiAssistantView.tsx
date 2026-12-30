import React, { useEffect, useState } from 'react';
import { Sparkles, Send, AlertTriangle, RefreshCw } from 'lucide-react';
import { api } from '../api';
import type { PredictiveAlert } from '../types';
import { Card, PageHeader, StatusBadge, ErrorBanner, inputCls, btnPrimary, btnSecondary } from '../components/ui';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  source?: string;
}

export function AiAssistantView({ orgKey }: { orgKey: number }) {
  const [alerts, setAlerts] = useState<PredictiveAlert[]>([]);
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Hello! I am FM Nexus AI. Ask me about overdue PMs, expiring AMCs, low-stock spare parts, abnormal meter readings, or SLA risks for your active client organization.',
    },
  ]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = async () => {
    try {
      const res = await api.get<{ alerts: PredictiveAlert[] }>('/api/ai/predictive-alerts');
      setAlerts(res.alerts || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [orgKey]);

  const send = async (textToSend?: string) => {
    const q = (textToSend ?? prompt).trim();
    if (!q || sending) return;
    setPrompt('');
    setError(null);
    setMessages((p) => [...p, { role: 'user', text: q }]);
    setSending(true);
    try {
      const res = await api.post<{ answer: string; source: string }>('/api/ai/assistant', { prompt: q });
      setMessages((p) => [...p, { role: 'assistant', text: res.answer, source: res.source }]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Assistant request failed');
    } finally {
      setSending(false);
    }
  };

  const quickPrompts = [
    'Summarize urgent facility risks today',
    'Which AMC contracts need renewal soon?',
    'List low-stock spare parts to order',
    'Are there any abnormal utility spikes?',
  ];

  return (
    <div>
      <PageHeader
        title="FM Nexus AI & Predictive Alerts"
        subtitle="Server-side Gemini insights grounded in your live facility database"
        actions={
          <button type="button" onClick={loadAlerts} className={btnSecondary}>
            <RefreshCw className="w-4 h-4" /> Re-scan Risks
          </button>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="p-4 xl:col-span-2 flex flex-col h-[560px]">
          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {m.text}
                  {m.source && (
                    <div className="text-[10px] opacity-70 mt-1 font-mono">Source: {m.source}</div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5 pt-3 pb-2">
            {quickPrompts.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => send(qp)}
                className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-sky-100 dark:hover:bg-sky-500/20 text-slate-600 dark:text-slate-300 font-medium"
              >
                {qp}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
            className="flex gap-2 pt-2 border-t border-slate-200 dark:border-slate-800"
          >
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask about assets, PM compliance, AMCs, energy…"
              className={inputCls}
            />
            <button type="submit" disabled={sending || !prompt.trim()} className={btnPrimary}>
              <Send className="w-4 h-4" /> Ask
            </button>
          </form>
        </Card>

        <Card className="p-4 h-[560px] flex flex-col">
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Predictive Alerts ({alerts.length})</h2>
          </div>
          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
            {alerts.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">No active predictive anomalies detected.</p>
            ) : (
              alerts.map((a) => (
                <div key={a.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase text-slate-500">{a.category}</span>
                    <StatusBadge value={a.severity} />
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    <span>{a.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{a.recommendation}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
