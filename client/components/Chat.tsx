'use client';

import { useEffect, useState, useRef } from 'react';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { getSocket } from '@/lib/socket';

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
}

export default function Chat({ jobId }: ChatProps) {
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

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || loading) return;

    const content = newMessage.trim();
    setNewMessage('');
    setLoading(true);
    setError('');

    try {
      const response = await api.post('/messages', {
        jobId,
        content,
      });

      setMessages(prev => [...prev, response.data]);

    } catch (error) {
      console.error('Failed to send message:', error);
      setNewMessage(content); // Restore message on error
      setError('Message could not be sent. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="flex h-[min(650px,75vh)] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 p-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.12em] text-slate-400">Live conversation</p>
          <h2 className="mt-1 text-lg font-black">Job chat</h2>
        </div>
        <span className="flex items-center gap-2 text-xs font-bold text-teal-700"><i className="h-2 w-2 rounded-full bg-teal-500" />Connected</span>
      </div>

      {error && <p role="alert" className="border-b border-red-100 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700">{error}</p>}

      <div className="flex-1 space-y-4 overflow-y-auto bg-[#fbfaf7] p-4">
        {loadingMessages && <p className="text-center text-sm text-slate-400">Loading conversation…</p>}
        {!loadingMessages && messages.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No messages yet. Send a note to get started.</p>}
        {messages.map((message) => {
          const isOwnMessage = message.senderId === user?.id;
          return (
            <div key={message.id} className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 shadow-sm sm:max-w-md ${
                  isOwnMessage
                    ? 'rounded-br-md bg-primary-600 text-white'
                    : 'rounded-bl-md border border-slate-100 bg-white text-slate-800'
                }`}
              >
                {!isOwnMessage && <p className="mb-1 text-xs font-bold text-slate-500">{message.sender.name}</p>}
                <p className="break-words text-sm leading-6">{message.content}</p>
                <p className={`mt-1 text-right text-[10px] ${isOwnMessage ? 'text-orange-100' : 'text-slate-400'}`}>
                  {new Date(message.createdAt).toLocaleTimeString()}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={sendMessage} className="border-t border-slate-100 p-3 sm:p-4">
        <div className="flex gap-2">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Type a message..."
            className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-primary-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !newMessage.trim()}
            className="rounded-xl bg-primary-600 px-5 py-3 text-sm font-bold text-white hover:bg-primary-700 disabled:opacity-50"
          >
            Send
          </button>
        </div>
      </form>
    </section>
  );
}


