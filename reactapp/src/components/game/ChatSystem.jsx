import { useState, useEffect, useRef, useCallback } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { gameAPI } from '../../services/api';

export default function ChatSystem({ roomId, phase, isAlive }) {
  const { t } = useLanguage();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);

  const canChat =
    phase === 'discussion' || phase === 'role_reveal' || phase === 'waiting';

  const fetchChat = useCallback(async () => {
    try {
      const data = await gameAPI.getChat(roomId, true);
      setMessages(data.messages || []);
    } catch {
      // ignore
    }
  }, [roomId]);

  useEffect(() => {
    fetchChat();
    const interval = setInterval(fetchChat, 3000);
    return () => clearInterval(interval);
  }, [fetchChat]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!input.trim() || sending) return;

    setSending(true);
    try {
      await gameAPI.postChat(roomId, input.trim());
      setInput('');
      await fetchChat();
    } catch {
      // ignore
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="card flex flex-col h-[400px] lg:h-[calc(100vh-200px)]">
      <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
        <i className="fa-solid fa-comments mr-2" />
        Chat
      </h3>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-2 mb-3 pr-1">
        {messages.length === 0 ? (
          <div className="text-center text-gray-600 text-sm py-8">
            No messages yet
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className="group">
              <div className="flex items-start gap-2">
                <div className="w-7 h-7 rounded-full bg-primary-600/20 flex items-center justify-center text-xs font-bold text-primary-400 flex-shrink-0 mt-0.5">
                  {msg.name?.[0] || '?'}
                </div>
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-medium text-gray-200">
                      {msg.name}
                    </span>
                    <span className="text-[10px] text-gray-600">
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-sm text-gray-300 break-words">
                    {msg.message}
                  </p>
                </div>
              </div>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSend} className="flex gap-2">
        <input
          type="text"
          className="input text-sm flex-1"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            !isAlive
              ? t('chat.deadCannotChat')
              : !canChat
                ? t('chat.silenced')
                : t('chat.placeholder')
          }
          disabled={!isAlive || !canChat}
          maxLength={500}
        />
        <button
          type="submit"
          disabled={!input.trim() || sending || !isAlive || !canChat}
          className="btn-primary px-3 text-sm"
        >
          <i className="fa-solid fa-paper-plane" />
        </button>
      </form>
    </div>
  );
}
