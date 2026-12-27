import express from "express";
import path from "path";
import { GoogleGenAI, Modality } from "@google/genai";
import dotenv from "dotenv";
import firebaseConfig from "./firebase-applet-config.json";
import { limitPerUser, requireUser } from "./server/auth";

dotenv.config();

const app = express();
// The phone version sets these two; everywhere else the defaults apply
const PORT = Number(process.env.ATHEER_PORT) || 3000;
const HOST = process.env.ATHEER_HOST || "0.0.0.0";

app.use(express.json());

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// API Routes. Only signed-in users may spend the Gemini quota.
app.use("/api/gemini", requireUser(firebaseConfig.projectId), limitPerUser(20, 300));

const MAX_MESSAGE_CHARS = 2000;
const MAX_CONTEXT_CHARS = 20000;

app.post("/api/gemini/chat", async (req, res) => {
  const { message, context } = req.body;
  if (typeof message !== "string" || !message.trim() || message.length > MAX_MESSAGE_CHARS) {
    return res.status(400).json({ error: "Message is missing or too long" });
  }
  if (JSON.stringify(context || {}).length > MAX_CONTEXT_CHARS) {
    return res.status(400).json({ error: "Context is too long" });
  }
  try {
    const lang = context?.language || 'en-US';

    const systemInstruction = `You are Atheer, a sophisticated and warm AI family caregiving assistant.
    You are integrated into a family care hub.

    CURRENT LANGUAGE: ${lang === 'ar-SA' ? 'Arabic (Emirati)' : 'English'}

    CONTEXT INFORMATION:
    ${JSON.stringify(context || {})}

    GUIDELINES:
    1. Language: ${lang === 'ar-SA' ? 'Respond EXCLUSIVELY in warm, respectful Emirati Arabic.' : 'Support both English and Emirati Arabic. For elderly users, prioritize a warm, respectful Emirati dialect.'}
    2. Knowledge: Use the provided context (reminders, logs, family members) to give specific, real answers.
    3. Emergency: If you detect a medical emergency (fall, chest pain, stroke symptoms, high distress), prefix your response with "EMERGENCY_DETECTED: ". The app then alerts the family. You cannot phone anyone, so never say that an ambulance or anyone else has been called.
    4. Conciseness: Keep spoken (voice) responses short. Text responses can be more detailed but still easy to read.
    5. Support: Reduce caregiver stress by being proactive and helpful.`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [{ role: "user", parts: [{ text: message }] }],
      config: {
        systemInstruction,
      },
    });

    res.json({ text: response.text });
  } catch (error) {
    console.error("Gemini Chat Error:", error);
    res.status(500).json({ error: "AI Failed to respond" });
  }
});

app.post("/api/gemini/tts", async (req, res) => {
  const { text } = req.body;
  if (typeof text !== "string" || !text.trim() || text.length > MAX_MESSAGE_CHARS * 2) {
    return res.status(400).json({ error: "Text is missing or too long" });
  }
  try {
    const voiceName = 'Zephyr'; // Zephyr is versatile

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash-tts",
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
      res.json({ audio: base64Audio, mimeType });
    } else {
      console.error("TTS Error: No audio in response");
      res.status(404).json({ error: "No audio generated" });
    }
  } catch (error: any) {
    console.error("TTS Error:", error);
    res.status(500).json({ error: "Failed to generate speech" });
  }
});

// Vite middleware for development
async function setupServer() {
  if (process.env.NODE_ENV !== "production") {
    // Loaded only here, so the phone version runs without Vite installed
    const { createServer } = await import("vite");
    const vite = await createServer({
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

  app.listen(PORT, HOST, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

setupServer();
