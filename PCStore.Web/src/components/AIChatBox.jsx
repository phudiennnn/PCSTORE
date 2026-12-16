import { useEffect, useRef, useState } from 'react';
import { Bot, Loader2, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { aiService, getApiErrorMessage } from '../services/api';
import { buildLineTotal, formatBuildPrice } from '../services/buildPricing';

const welcomeMessage = {
  role: 'assistant',
  text: 'Xin chào! Tôi là trợ lý AI của PCSTORE. Bạn cần tư vấn linh kiện hay sản phẩm nào?',
};

export default function AIChatBox({ isOpen, setIsOpen, onApplyBuild, canAddToCart = true }) {
  useEffect(() => {
    if (!isOpen) return;
    const close = event => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) setIsOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [isOpen, setIsOpen]);
  const [messages, setMessages] = useState([welcomeMessage]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [applyError, setApplyError] = useState(null);
  const buildContext = useRef(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  const sendMessage = async event => {
    event.preventDefault();
    const message = input.trim();
    if (!message || isSending) return;

    setInput('');
    setMessages(current => [...current, { role: 'user', text: message }]);
    setIsSending(true);
    try {
      const result = await aiService.consult(message, buildContext.current);
      buildContext.current = result.buildContext ?? null;
      setMessages(current => [
        ...current,
        {
          role: 'assistant',
          text: result.response || 'AI chưa có câu trả lời cho yêu cầu này.',
          recommendation: result.recommendation,
        },
      ]);
    } catch (error) {
      setMessages(current => [
        ...current,
        { role: 'error', text: getApiErrorMessage(error, 'Chưa thể kết nối với trợ lý AI. Vui lòng thử lại.') },
      ]);
    } finally {
      setIsSending(false);
      inputRef.current?.focus();
    }
  };

  const applyRecommendation = async (recommendation, destination, index) => {
    setIsApplying(true);
    setApplyError(null);
    try {
      await onApplyBuild(recommendation.items, destination);
      setIsOpen(false);
    } catch (error) {
      setApplyError({ index, text: getApiErrorMessage(error, 'Không thể sử dụng cấu hình này.') });
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="shop-chat fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {isOpen && (
        <section
          aria-label="Tư vấn linh kiện"
          className="flex h-[min(72vh,560px)] max-h-[calc(100vh-110px)] w-[min(calc(100vw-2rem),380px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <header className="flex items-center justify-between bg-gradient-to-r from-brand-700 to-brand-500 px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-bold">Chatbox AI PCSTORE</h2>
                <p className="text-[10px] text-brand-100">Tư vấn linh kiện và sản phẩm</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Đóng chatbox AI"
              className="rounded-lg p-2 transition hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3" aria-live="polite">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`flex items-start gap-2 ${message.role === 'user' ? 'justify-end' : ''}`}
              >
                {message.role !== 'user' && (
                  <span className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    message.role === 'error' ? 'bg-rose-100 text-rose-600' : 'bg-brand-100 text-brand-700'
                  }`}>
                    <Bot className="h-4 w-4" />
                  </span>
                )}
                <div className={`min-w-0 max-w-[86%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                  message.role === 'user'
                    ? 'rounded-br-sm bg-brand-600 text-white'
                    : message.role === 'error'
                      ? 'rounded-bl-sm border border-rose-200 bg-rose-50 text-rose-700'
                      : 'rounded-bl-sm border border-slate-200 bg-white text-slate-700'
                }`}>
                  <p className="whitespace-pre-wrap break-words">{message.text}</p>
                  {message.recommendation && (
                    <section aria-label="Cấu hình PC đề xuất" className="mt-2 rounded-xl border border-brand-100 bg-brand-50/50 p-2.5">
                      <dl className="divide-y divide-slate-200">
                        {message.recommendation.items.map(item => (
                          <div key={item.id} className="grid grid-cols-[1fr_auto] gap-2 py-1.5">
                            <dt className="min-w-0 break-words text-slate-800">{item.name}<span className="ml-1 text-slate-500">×{item.quantity ?? 1}</span></dt>
                            <dd className="whitespace-nowrap font-semibold tabular-nums">{formatBuildPrice(item.lineTotal ?? buildLineTotal(item.price, item.quantity))}</dd>
                          </div>
                        ))}
                      </dl>
                      <div className="mt-1 flex justify-between gap-2 border-t border-brand-200 pt-1.5 font-bold text-brand-900">
                        <span>Tổng tiền</span>
                        <span>{formatBuildPrice(message.recommendation.totalPrice)}</span>
                      </div>
                      <p className="text-[10px] text-slate-500">
                        Ngân sách {formatBuildPrice(message.recommendation.budget)}
                        {' · '}Còn {formatBuildPrice(message.recommendation.budget - message.recommendation.totalPrice)}
                      </p>
                      <div className="mt-2 grid gap-1.5">
                        <button type="button" disabled={isApplying}
                          onClick={() => applyRecommendation(message.recommendation, 'builder', index)}
                          className="rounded-lg border border-brand-600 bg-white px-2 py-1.5 font-bold text-brand-700 disabled:opacity-50">
                          Thêm vào Build PC
                        </button>
                        <button type="button" disabled={isApplying || !canAddToCart}
                          onClick={() => applyRecommendation(message.recommendation, 'cart', index)}
                          className="rounded-lg bg-brand-700 px-2 py-1.5 font-bold text-white disabled:opacity-50">
                          Thêm vào giỏ hàng
                        </button>
                      </div>
                      {applyError?.index === index && <p role="alert" className="mt-1.5 text-rose-700">{applyError.text}</p>}
                    </section>
                  )}
                </div>
              </div>
            ))}
            {isSending && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                  <Bot className="h-4 w-4" />
                </span>
                <span className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> AI đang trả lời...
                </span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={sendMessage} className="border-t border-slate-200 bg-white p-3">
            <label htmlFor="pcstore-ai-chat-input" className="sr-only">Nhập tin nhắn cho trợ lý AI</label>
            <div className="flex items-end gap-2">
              <textarea
                id="pcstore-ai-chat-input"
                ref={inputRef}
                value={input}
                onChange={event => setInput(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                maxLength={4000}
                rows={1}
                placeholder="Nhập câu hỏi tư vấn..."
                className="max-h-28 min-h-10 flex-1 resize-y rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              />
              <button
                type="submit"
                disabled={!input.trim() || isSending}
                aria-label="Gửi tin nhắn"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-1.5 text-right text-[9px] text-slate-400">Enter để gửi · Shift + Enter xuống dòng</p>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setIsOpen(open => !open)}
        aria-label={isOpen ? 'Đóng chatbox AI PCSTORE' : 'Mở chatbox AI PCSTORE'}
        aria-expanded={isOpen}
        className="group flex items-center gap-2 rounded-full bg-gradient-to-r from-brand-700 to-brand-500 px-4 py-3 text-white shadow-xl ring-4 ring-white/80 transition hover:scale-[1.03] hover:shadow-2xl focus:outline-none focus:ring-4 focus:ring-brand-200"
      >
        {isOpen ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5 " />}
        <span className="text-xs font-black tracking-wide">Tư vấn AI</span>
      </button>
    </div>
  );
}
