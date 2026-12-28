'use client';

import { useEffect, useState, useRef } from 'react';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { getSocket } from '@/lib/socket';
import Icon from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Screen';
import ReportBlock from '@/components/ReportBlock';
import { formatTime } from '@/lib/jobs';

interface Message {
  id: string;
  content: string;
  senderId: string;
  sender: {
    id: string;
    name: string;
    avatar?: string;
  };
  createdAt: string;
}

interface ChatProps {
  jobId: string;
  peerId?: string;
  peerName?: string;
  subtitle?: string;
  quickReplies?: string[];
  onClose?: () => void;
  /** The other person was blocked from the chat. */
  onBlocked?: () => void;
}

// Full-screen job chat, styled after the "Pro Chat" screen.
export default function Chat({ jobId, peerId, peerName, subtitle, quickReplies = [], onClose, onBlocked }: ChatProps) {
  const { user } = useAuthStore();
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [error, setError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void fetchMessages();

    const socket = getSocket();
    const joinJob = () => socket.emit('join-job', jobId);
    const handleMessage = (message: Message) => {
      setMessages((previous) =>
        previous.some((item) => item.id === message.id) ? previous : [...previous, message]
      );
    };

    socket.on('connect', joinJob);
    socket.on('message', handleMessage);
    if (socket.connected) joinJob();

    return () => {
      socket.off('connect', joinJob);
      socket.off('message', handleMessage);
      // Don't leave the job room here: the job page shares this socket and
      // still needs status updates after the chat closes (e.g. on completion).
    };
  }, [jobId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const fetchMessages = async () => {
    try {
      const response = await api.get(`/messages/job/${jobId}`);
      setMessages((previous) => {
        const byId = new Map(previous.map((message) => [message.id, message]));
        response.data.forEach((message: Message) => byId.set(message.id, message));
        return Array.from(byId.values()).sort(
          (first, second) => new Date(first.createdAt).getTime() - new Date(second.createdAt).getTime()
        );
      });
    } catch (error) {
      console.error('Failed to fetch messages:', error);
      setError('Could not load messages. Check your connection and try again.');
    } finally {
      setLoadingMessages(false);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const sendMessage = async (e?: React.FormEvent, text?: string) => {
    e?.preventDefault();
    const content = (text ?? newMessage).trim();
    if (!content || loading) return;

    setNewMessage('');
    setLoading(true);
    setError('');

    try {
      const response = await api.post('/messages', {
        jobId,
        content,
      });

      setMessages(prev => [...prev, response.data]);

    } catch (error: any) {
      console.error('Failed to send message:', error);
      if (text === undefined) setNewMessage(content); // Restore message on error
      setError(error.response?.data?.code ? error.response.data.error : 'Message could not be sent. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  let lastDay = '';

  return (
    <div className="hm-backdrop fixed inset-0 z-[1100] flex flex-col" role="dialog" aria-modal="true" aria-label={`Chat with ${peerName || 'your contact'}`}>
      <div className="mx-auto flex h-full w-full max-w-md flex-col md:max-w-xl">
        <header className="flex items-center gap-3 px-4 pb-3 pt-4">
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Close chat" className="glass-circle">
              <Icon name="back" />
            </button>
          )}
          <Avatar name={peerName} size="sm" ring />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold">{peerName || 'Job chat'}</p>
            <p className="flex items-center gap-1.5 truncate text-xs text-slate-600">
              <i className="h-2 w-2 rounded-full bg-mint-600" />{subtitle || 'Job chat'}
            </p>
          </div>
          {peerId && <ReportBlock compact person={{ id: peerId, name: peerName || 'this person' }} jobId={jobId} onBlocked={onBlocked} />}
        </header>

        {error && <p role="alert" className="alert-error mx-4 mb-2">{error}</p>}

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-2">
          {loadingMessages && <p className="text-center text-sm text-slate-500">Loading conversation…</p>}
          {!loadingMessages && messages.length === 0 && (
            <div className="glass-card mx-auto mt-6 max-w-xs p-5 text-center text-sm text-slate-600">
              No messages yet. Say hello and agree the details of the job.
            </div>
          )}
          {messages.map((message) => {
            const isOwnMessage = message.senderId === user?.id;
            const day = new Date(message.createdAt).toDateString();
            const showDay = day !== lastDay;
            lastDay = day;
            return (
              <div key={message.id}>
                {showDay && (
                  <p className="mx-auto my-3 w-fit rounded-full bg-white/60 px-3 py-1 text-xs font-medium text-slate-600">
                    {day === new Date().toDateString() ? 'Today' : new Date(message.createdAt).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}
                  </p>
                )}
                <div className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[82%] rounded-3xl px-4 py-3 ${
                      isOwnMessage
                        ? 'rounded-br-lg bg-primary-400 text-[#261a00] shadow-amber'
                        : 'rounded-bl-lg border border-white/70 bg-white/70 text-ink backdrop-blur'
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words text-[15px] leading-6">{message.content}</p>
                    <p className={`mt-1 text-right text-[10px] ${isOwnMessage ? 'text-[#5c4300]' : 'text-slate-500'}`}>
                      {formatTime(message.createdAt)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {quickReplies.length > 0 && (
          <div className="flex gap-2 overflow-x-auto px-4 pb-2 pt-1">
            {quickReplies.map((reply) => (
              <button key={reply} type="button" disabled={loading} onClick={() => sendMessage(undefined, reply)} className="chip shrink-0 disabled:opacity-60">
                {reply}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={sendMessage} className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1">
          <div className="flex items-center gap-2 rounded-full border border-white/80 bg-white/80 py-1.5 pl-5 pr-1.5 shadow-glass backdrop-blur">
            <label htmlFor={`chat-${jobId}`} className="sr-only">Message</label>
            <input
              id={`chat-${jobId}`}
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="Type a message…"
              maxLength={2000}
              className="min-w-0 flex-1 bg-transparent py-2 text-[15px] placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send"
              disabled={loading || !newMessage.trim()}
              className="grid h-11 w-11 place-items-center rounded-full bg-primary-400 text-[#261a00] transition hover:bg-primary-300 disabled:opacity-50"
            >
              <Icon name="send" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
