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
  const [error, setError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchMessages();

    const socket = getSocket();
    const join = () => { socket.emit('join-job', jobId); fetchMessages(); };
    join();
    socket.on('connect', join);
    const receive = (message: Message & { jobId?: string }) => {
      if (message.jobId !== jobId) return;
      setMessages(prev => prev.some(item => item.id === message.id) ? prev : [...prev, message]);
    };
    socket.on('message', receive);

    return () => {
      socket.off('message', receive);
      socket.off('connect', join);
    };
  }, [jobId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const fetchMessages = async () => {
    try {
      const response = await api.get(`/messages/job/${jobId}`);
      setMessages(prev => [...response.data, ...prev.filter(item => !response.data.some((saved: Message) => saved.id === item.id))]);
    } catch (error) {
      console.error('Failed to fetch messages:', error);
      setError('Unable to load chat. Please refresh to retry.');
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

      setMessages(prev => prev.some(item => item.id === response.data.id) ? prev : [...prev, response.data]);
    } catch (error) {
      console.error('Failed to send message:', error);
      setNewMessage(content); // Restore message on error
      setError('Message was not sent. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow flex flex-col" style={{ height: '600px' }}>
      <div className="p-4 border-b">
        <h2 className="text-xl font-bold">Chat</h2>
        {error && <p role="alert" className="text-red-600">{error}</p>}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((message) => {
          const isOwnMessage = message.senderId === user?.id;
          return (
            <div
              key={message.id}
              className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                  isOwnMessage
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-200 text-gray-800'
                }`}
              >
                <p className="text-sm font-semibold mb-1">{message.sender.name}</p>
                <p>{message.content}</p>
                <p className="text-xs mt-1 opacity-75">
                  {new Date(message.createdAt).toLocaleTimeString()}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={sendMessage} className="p-4 border-t">
        <div className="flex gap-2">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
          <button
            type="submit"
            disabled={loading || !newMessage.trim()}
            className="bg-primary-600 text-white px-6 py-2 rounded-lg hover:bg-primary-700 transition disabled:opacity-50"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}


