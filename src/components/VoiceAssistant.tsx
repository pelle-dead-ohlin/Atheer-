import { useState, useRef } from 'react';
import { Mic, MicOff, Volume2, Loader2, Languages } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db, OperationType, handleFirestoreError } from './FirebaseProvider';
import { collection, addDoc } from 'firebase/firestore';

interface VoiceAssistantProps {
  onCommand?: (command: string) => void;
  profile: any;
  context: any;
}

export default function VoiceAssistant({ onCommand, profile, context }: VoiceAssistantProps) {
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastResponse, setLastResponse] = useState("");
  const [lang, setLang] = useState(profile?.preferences?.language || 'ar-SA');
  const recognitionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const getAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    return audioContextRef.current;
  };

  const toggleLanguage = () => {
    setLang((prev: string) => prev === 'en-US' ? 'ar-SA' : 'en-US');
  };

  const startListening = async () => {
    if (isListening) {
      stopListening();
      return;
    }
    if (isProcessing) return;

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Speech recognition is not supported in this browser. Please use Chrome or Edge.");
      return;
    }

    try {
      setLastResponse(lang === 'ar-SA' ? "جارٍ طلب الوصول للميكروفون..." : "Requesting microphone...");
      
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      
      const ctx = getAudioContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      setIsListening(true);

      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch (e) {}
      }

      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = lang;

      recognitionRef.current.onstart = () => {
        setLastResponse(lang === 'ar-SA' ? "أنا أسمعك الآن..." : "Ready. I'm listening...");
      };

      recognitionRef.current.onspeechstart = () => {
        setLastResponse(lang === 'ar-SA' ? "أسمعك..." : "Hearing...");
      };

      recognitionRef.current.onresult = (event: any) => {
        const result = event.results[event.resultIndex];
        const transcript = result[0].transcript;
        
        if (result.isFinal) {
          setIsListening(false);
          setLastResponse(lang === 'ar-SA' ? `أفكر في: "${transcript}"` : `Thinking about: "${transcript}"`);
          handleCommand(transcript);
          stopStream();
        } else {
          setLastResponse(lang === 'ar-SA' ? `أسمع: "${transcript}"` : `Hearing: "${transcript}"`);
        }
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error("Mic error:", event.error);
        setIsListening(false);
        stopStream();
        
        if (event.error === 'no-speech') {
          setLastResponse(lang === 'ar-SA' ? "لم أسمع شيئاً. حاول مرة أخرى؟" : "I didn't hear anything. Try again?");
        } else if (event.error === 'not-allowed') {
          setLastResponse(lang === 'ar-SA' ? "تم رفض الإذن باستخدام الميكروفون." : "Microphone permission denied.");
        } else if (event.error === 'network') {
          setLastResponse(lang === 'ar-SA' ? "خطأ في الشبكة." : "Network error during recognition.");
        } else {
          setLastResponse(lang === 'ar-SA' ? `خطأ: ${event.error}` : `Voice error: ${event.error}`);
        }
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
        stopStream();
      };

      recognitionRef.current.start();
    } catch (err: any) {
      console.error("Mic startup failed:", err);
      setIsListening(false);
      stopStream();
      if (err.name === 'NotAllowedError') {
        setLastResponse(lang === 'ar-SA' ? "تم رفض الوصول للميكروفون." : "Mic access was denied.");
      } else {
        setLastResponse(lang === 'ar-SA' ? "تعذر تشغيل الميكروفون." : "Could not start microphone.");
      }
    }
  };

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (e) {}
    }
    stopStream();
    setIsListening(false);
  };

  const saveToHistory = async (userText: string, aiResponse: string) => {
    if (!profile?.familyId || !profile?.uid) return;
    const path = `families/${profile.familyId}/voiceHistory`;
    try {
      await addDoc(collection(db, path), {
        userId: profile.uid,
        userText,
        aiResponse,
        timestamp: new Date().toISOString(),
        language: lang
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleCommand = async (text: string) => {
    setIsProcessing(true);
    setLastResponse(lang === 'ar-SA' ? "أفكر..." : "Thinking...");
    try {
      const response = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          context: {
            userProfile: profile,
            activeReminders: context.reminders,
            recentLogs: context.healthLogs,
            language: lang
          }
        })
      });
      const data = await response.json();
      let responseText = data.text;
      
      if (responseText.startsWith("EMERGENCY_DETECTED: ")) {
        responseText = responseText.replace("EMERGENCY_DETECTED: ", "");
        if (onCommand) onCommand("EMERGENCY"); 
      }
      
      const cleanedText = responseText.replace(/EMERGENCY_DETECTED: /g, "").trim();
      setLastResponse(cleanedText);
      
      // Save to history
      saveToHistory(text, cleanedText);
      
      console.log("Requesting TTS for:", cleanedText);
      const ttsResponse = await fetch('/api/gemini/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          text: cleanedText,
          language: lang
        })
      });

      if (!ttsResponse.ok) {
        const errorData = await ttsResponse.json();
        console.error("TTS Fetch Error:", errorData);
        throw new Error(errorData.error || "TTS failed");
      }

      const ttsData = await ttsResponse.json();
      
      if (ttsData.audio) {
        console.log(`TTS audio received (${ttsData.mimeType}), starting playback...`);
        const ctx = getAudioContext();
        if (ctx.state === 'suspended') await ctx.resume();

        const binaryString = atob(ttsData.audio);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        
        console.log(`Audio bytes decoded: ${len} bytes`);
        
        let audioBuffer: AudioBuffer;

        if (ttsData.mimeType && ttsData.mimeType.includes('pcm')) {
          // Handle Raw PCM
          const sampleRateMatch = ttsData.mimeType.match(/rate=(\d+)/);
          const sampleRate = sampleRateMatch ? parseInt(sampleRateMatch[1]) : 24000;
          
          // Ensure even length for Int16
          const pcmData = len % 2 === 0 ? bytes.buffer : bytes.buffer.slice(0, len - 1);
          const pcm16 = new Int16Array(pcmData);
          const float32 = new Float32Array(pcm16.length);
          for (let i = 0; i < pcm16.length; i++) {
            float32[i] = pcm16[i] / 32768.0;
          }

          audioBuffer = ctx.createBuffer(1, float32.length, sampleRate);
          audioBuffer.getChannelData(0).set(float32);
          console.log(`Created PCM buffer: ${float32.length} samples at ${sampleRate}Hz`);
        } else {
          // Handle Encoded Audio (WAV, MP3, etc.)
          try {
            audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
            console.log(`Decoded audio: ${audioBuffer.duration}s`);
          } catch (e) {
            console.error("Failed to decode audio data, trying as raw PCM-16:", e);
            const pcmData = len % 2 === 0 ? bytes.buffer : bytes.buffer.slice(0, len - 1);
            const pcm16 = new Int16Array(pcmData);
            const float32 = new Float32Array(pcm16.length);
            for (let i = 0; i < pcm16.length; i++) {
              float32[i] = pcm16[i] / 32768.0;
            }
            audioBuffer = ctx.createBuffer(1, float32.length, 24000);
            audioBuffer.getChannelData(0).set(float32);
          }
        }

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(ctx.destination);
        source.start();
        console.log("Playback started.");
      } else {
        console.warn("No audio data in TTS response");
      }
      
      if (onCommand) onCommand(responseText);
    } catch (error) {
      console.error("Voice Error:", error);
      setLastResponse(lang === 'ar-SA' ? "لم أستطع سماعك بوضوح." : "I couldn't hear you clearly.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center">
      <AnimatePresence>
        {lastResponse && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className={`mb-8 p-8 bg-white/90 backdrop-blur-xl rounded-[32px] shadow-2xl max-w-sm text-center border border-editorial-accent/10 ${lang === 'ar-SA' ? 'rtl' : 'ltr'}`}
          >
            <p className="text-editorial-ink font-serif italic text-lg leading-relaxed">{lastResponse}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center gap-6">
        <button
          onClick={toggleLanguage}
          className="w-12 h-12 rounded-full bg-white shadow-lg flex items-center justify-center text-editorial-accent border border-editorial-accent/10 hover:bg-black hover:text-white transition-all transform active:scale-90"
          title={lang === 'ar-SA' ? "Switch to English" : "التبديل إلى العربية"}
        >
          <Languages className="w-6 h-6" />
        </button>

        <div className="relative group">
          <div className={`absolute -inset-4 bg-editorial-accent/20 rounded-full blur-xl transition-all duration-1000 ${isListening ? 'scale-150 opacity-100' : 'scale-100 opacity-0 group-hover:opacity-50'}`}></div>
          <button
            onClick={isListening ? stopListening : startListening}
            disabled={isProcessing}
            className={`relative w-24 h-24 rounded-full flex items-center justify-center shadow-2xl transition-all transform active:scale-95 z-10 ${
              isListening 
                ? 'bg-red-500 scale-110 shadow-red-500/50' 
                : isProcessing 
                  ? 'bg-gray-400' 
                  : 'bg-editorial-accent hover:bg-black'
            }`}
          >
            {isProcessing ? (
              <Loader2 className="w-10 h-10 text-white animate-spin" />
            ) : isListening ? (
              <div className="relative">
                <MicOff className="w-10 h-10 text-white" />
                <div className="absolute inset-0 animate-ping bg-white/20 rounded-full scale-150"></div>
              </div>
            ) : (
              <div className="relative">
                <Mic className="w-10 h-10 text-white" />
                {lang === 'ar-SA' && <span className="absolute -top-1 -right-1 flex h-3 w-3"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span><span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span></span>}
              </div>
            )}
          </button>
        </div>
      </div>
      
      <p className="mt-4 editorial-caps text-editorial-accent bg-white/50 backdrop-blur-md px-5 py-2 rounded-full border border-editorial-accent/10 shadow-sm">
        {isListening ? (lang === 'ar-SA' ? "أنا أسمع..." : "Listening...") : (lang === 'ar-SA' ? "المس للتحدث إلى أثير" : "Tap to speak to Atheer")}
      </p>
    </div>
  );
}
