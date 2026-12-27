import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Modality } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// API Routes
app.post("/api/gemini/chat", async (req, res) => {
  console.log("Chat request received:", req.body.message);
  try {
    const { message, history, context } = req.body;
    const lang = context?.language || 'en-US';
    
    const systemInstruction = `You are Atheer, a sophisticated and warm AI family caregiving assistant. 
    You are integrated into a family care hub. 
    
    CURRENT LANGUAGE: ${lang === 'ar-SA' ? 'Arabic (Emirati)' : 'English'}
    
    CONTEXT INFORMATION:
    ${JSON.stringify(context || {})}
    
    GUIDELINES:
    1. Language: ${lang === 'ar-SA' ? 'Respond EXCLUSIVELY in warm, respectful Emirati Arabic.' : 'Support both English and Emirati Arabic. For elderly users, prioritize a warm, respectful Emirati dialect.'}
    2. Knowledge: Use the provided context (reminders, logs, family members) to give specific, real answers.
    3. Emergency: If you detect a medical emergency (fall, chest pain, stroke symptoms, high distress), prefix your response with "EMERGENCY_DETECTED: ".
    4. Conciseness: Keep spoken (voice) responses short. Text responses can be more detailed but still easy to read.
    5. Support: Reduce caregiver stress by being proactive and helpful.`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [...(history || []), { role: "user", parts: [{ text: message }] }],
      config: {
        systemInstruction,
      },
    });

    console.log("Chat response generated");
    res.json({ text: response.text });
  } catch (error) {
    console.error("Gemini Chat Error:", error);
    res.status(500).json({ error: "AI Failed to respond" });
  }
});

app.post("/api/gemini/tts", async (req, res) => {
  console.log("TTS request received:", JSON.stringify(req.body));
  try {
    const { text, language } = req.body;
    if (!text) return res.status(400).json({ error: "No text provided" });

    const isArabic = language === 'ar-SA';
    
    const voiceName = 'Zephyr'; // Zephyr is versatile

    console.log(`Generating TTS for ${language} using voice ${voiceName}`);

    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-tts-preview",
      contents: [{ parts: [{ text }] }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    });

    const part = response.candidates?.[0]?.content?.parts?.[0];
    const base64Audio = part?.inlineData?.data;
    const mimeType = part?.inlineData?.mimeType;
    
    if (base64Audio) {
      console.log(`TTS audio generated successfully. MimeType: ${mimeType}, Length: ${base64Audio.length}`);
      res.json({ audio: base64Audio, mimeType });
    } else {
      console.error("TTS Error: No audio in response part:", JSON.stringify(part));
      res.status(404).json({ error: "No audio generated" });
    }
  } catch (error: any) {
    console.error("TTS Error:", error);
    res.status(500).json({ 
      error: error?.message || "Failed to generate speech",
      details: error
    });
  }
});

// Vite middleware for development
async function setupServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

setupServer();
