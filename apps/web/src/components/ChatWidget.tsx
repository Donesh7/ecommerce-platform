import { FormEvent, useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { apiClient } from '../services/api';

type ChatMessage = { role: 'user' | 'assistant'; content: string };

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending, open]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    const conversation = [...messages, { role: 'user' as const, content }].slice(-12);
    setMessages(conversation);
    setDraft('');
    setError('');
    setSending(true);
    try {
      const response = await apiClient.chat.send(conversation);
      const answer = response.data?.data?.message?.content;
      if (typeof answer !== 'string' || !answer.trim()) throw new Error('The assistant returned an empty response.');
      const assistantMessage: ChatMessage = { role: 'assistant', content: answer };
      setMessages(current => [...current, assistantMessage].slice(-12));
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'The assistant is unavailable right now. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <section aria-label="Doomsday shopping assistant" className="flex h-[min(32rem,calc(100vh-7rem))] w-[min(23rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-secondary-200 bg-white shadow-2xl">
          <header className="flex items-center justify-between bg-primary-700 px-4 py-3 text-white">
            <div><h2 className="font-semibold">Doomsday assistant</h2><p className="text-xs text-white/80">Product and store help</p></div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-full p-2 hover:bg-white/15"><X size={18} /></button>
          </header>
          <div ref={scrollRef} aria-live="polite" className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 && <p className="max-w-[90%] rounded-xl bg-secondary-100 p-3 text-sm text-secondary-700">Hi! Ask me about products or finding your way around the store.</p>}
            {messages.map((message, index) => (
              <p key={`${index}-${message.role}`} className={`max-w-[90%] whitespace-pre-wrap rounded-xl p-3 text-sm ${message.role === 'user' ? 'ml-auto bg-primary-600 text-white' : 'bg-secondary-100 text-secondary-800'}`}>{message.content}</p>
            ))}
            {sending && <p className="text-sm text-secondary-500">Thinking…</p>}
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          </div>
          <form onSubmit={(event) => void submit(event)} className="flex gap-2 border-t border-secondary-200 p-3">
            <input aria-label="Message" maxLength={2000} value={draft} onChange={event => setDraft(event.target.value)} placeholder="Ask about a product…" className="min-w-0 flex-1 rounded-lg border border-secondary-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none" />
            <button type="submit" disabled={sending || !draft.trim()} aria-label="Send message" className="rounded-lg bg-primary-600 p-2.5 text-white hover:bg-primary-700 disabled:opacity-50"><Send size={18} /></button>
          </form>
        </section>
      )}
      <button type="button" onClick={() => setOpen(value => !value)} aria-label={open ? 'Close shopping assistant' : 'Open shopping assistant'} className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-700 text-white shadow-lg transition hover:scale-105 hover:bg-primary-800">
        {open ? <X size={24} /> : <MessageCircle size={24} />}
      </button>
    </div>
  );
}
