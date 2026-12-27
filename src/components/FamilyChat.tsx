import { useState, useEffect, useRef } from 'react';
import { collection, query, orderBy, limit, onSnapshot, addDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './FirebaseProvider';
import { Message, UserProfile } from '../types';
import { Send } from 'lucide-react';
import { format } from 'date-fns';

interface FamilyChatProps {
  familyId: string;
  profile: UserProfile;
}

export default function FamilyChat({ familyId, profile }: FamilyChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const path = `families/${familyId}/messages`;
    const q = query(
      collection(db, 'families', familyId, 'messages'),
      orderBy('timestamp', 'desc'), // newest 50, shown oldest first
      limit(50)
    );

    return onSnapshot(q, (snap) => {
      setMessages(snap.docs.map(d => ({ id: d.id, ...d.data() } as Message)).reverse());
    }, (err) => handleFirestoreError(err, OperationType.LIST, path));
  }, [familyId]);

  useEffect(() => {
    scrollRef.current?.scrollTo(0, scrollRef.current.scrollHeight);
  }, [messages]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    const path = `families/${familyId}/messages`;
    try {
      await addDoc(collection(db, 'families', familyId, 'messages'), {
        senderId: profile.uid,
        senderName: profile.displayName,
        text: newMessage,
        timestamp: new Date().toISOString()
      });
      setNewMessage("");
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-3xl border border-editorial-accent/10 shadow-sm overflow-hidden">
      <div className="p-4 border-b border-editorial-accent/5 bg-editorial-soft flex items-center justify-between">
        <h3 className="editorial-caps text-editorial-accent">Family Chat</h3>
        <span className="text-[10px] text-gray-400 uppercase tracking-widest">{messages.length === 50 ? 'Latest 50' : messages.length} messages</span>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((m) => (
          <div key={m.id} className={`flex flex-col ${m.senderId === profile.uid ? 'items-end' : 'items-start'}`}>
            <div className={`max-w-[80%] p-3 rounded-2xl text-sm ${
              m.senderId === profile.uid
                ? 'bg-editorial-accent text-white rounded-tr-none'
                : 'bg-editorial-bg text-editorial-ink rounded-tl-none'
            }`}>
              <p className="font-bold text-[10px] mb-1 opacity-70">{m.senderName}</p>
              <p>{m.text}</p>
            </div>
            <p className="text-[9px] text-gray-400 mt-1 uppercase tracking-tighter">
              {format(new Date(m.timestamp), 'p')}
            </p>
          </div>
        ))}
      </div>

      <form onSubmit={sendMessage} className="p-4 border-t border-editorial-accent/5 bg-white">
        <div className="flex gap-2">
          <input
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 bg-editorial-bg border-none rounded-xl px-4 py-2 text-sm focus:ring-1 focus:ring-editorial-accent"
          />
          <button className="p-2 bg-editorial-accent text-white rounded-xl hover:bg-black transition">
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
