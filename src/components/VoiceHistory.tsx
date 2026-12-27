import { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './FirebaseProvider';
import { VoiceInteraction } from '../types';
import { format } from 'date-fns';
import { MessageSquare, Calendar, History } from 'lucide-react';
import { motion } from 'motion/react';

interface VoiceHistoryProps {
  familyId: string;
}

export default function VoiceHistory({ familyId }: VoiceHistoryProps) {
  const [history, setHistory] = useState<VoiceInteraction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!familyId) return;

    const path = `families/${familyId}/voiceHistory`;
    const q = query(
      collection(db, path),
      orderBy('timestamp', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setHistory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as VoiceInteraction)));
      setLoading(false);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, path);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [familyId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}>
            <History className="w-6 h-6 text-editorial-accent opacity-50" />
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {history.length === 0 ? (
        <div className="text-center py-12 px-6 bg-editorial-bg/30 rounded-[32px] border border-dashed border-editorial-accent/20">
          <MessageSquare className="w-8 h-8 text-editorial-accent/30 mx-auto mb-4" />
          <p className="text-sm font-serif italic text-gray-500">No voice history yet. Talk to Atheer to start a conversation.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {history.map((item) => (
            <motion.div 
              key={item.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-6 bg-white border border-editorial-accent/5 rounded-[28px] shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2 text-[10px] editorial-caps text-editorial-accent">
                   <Calendar className="w-3 h-3" />
                   {item.timestamp ? format(new Date(item.timestamp), 'MMM d, h:mm a') : 'Recent'}
                </div>
                <span className="text-[10px] bg-editorial-bg px-2 py-0.5 rounded-full text-editorial-accent border border-editorial-accent/5">
                  {item.language === 'ar-SA' ? 'Arabic' : 'English'}
                </span>
              </div>
              
              <div className="space-y-4">
                <div className="flex gap-3">
                  <div className="w-6 h-6 rounded-full bg-editorial-accent/10 flex items-center justify-center flex-shrink-0">
                    <span className="text-[10px] font-bold text-editorial-accent italic">U</span>
                  </div>
                  <p className="text-sm text-editorial-ink font-medium leading-relaxed italic">"{item.userText}"</p>
                </div>
                
                <div className="flex gap-3">
                  <div className="w-6 h-6 rounded-full bg-editorial-ink flex items-center justify-center flex-shrink-0">
                    <span className="text-[10px] font-bold text-white italic">A</span>
                  </div>
                  <p className="text-sm text-gray-600 leading-relaxed font-serif">{item.aiResponse}</p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
