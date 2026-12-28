import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Modality } from "@google/genai";
import dotenv from "dotenv";
import firebaseConfig from "./firebase-applet-config.json";
import { agentRoute } from "./server/agent";
import { limitPerUser, requireUser } from "./server/auth";
import { medicineRoute } from "./server/medicine";
import { pushRoutes } from "./server/push";
import { weekRoute } from "./server/week";

dotenv.config();

const app = express();
const PORT = 3000;
// The page on GitHub Pages sends its requests to this server
const PAGES_ORIGIN = "https://pelle-dead-ohlin.github.io";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

app.use("/api", (req, res, next) => {
  res.vary("Origin");
  if (req.headers.origin === PAGES_ORIGIN) {
    res.set({
      "Access-Control-Allow-Origin": PAGES_ORIGIN,
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "3600",
    });
  }
  // Browsers ask first before sending a request to another site
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// API Routes. Only signed-in users may spend the Gemini quota. One question to the agent takes up to four requests.
app.use("/api/gemini", requireUser(firebaseConfig.projectId), limitPerUser(40, 600));

app.use("/api/push", requireUser(firebaseConfig.projectId), limitPerUser(60, 1000));

// Read only after it is clear who is asking. A photo needs more room than a whole conversation.
app.use("/api/gemini/medicine", express.json({ limit: "4mb" }));
app.use(express.json({ limit: "300kb" }));

app.use("/api/push", pushRoutes(process.env.GEMINI_API_KEY));
app.post("/api/gemini/agent", agentRoute(ai));
app.post("/api/gemini/medicine", medicineRoute(ai));
app.post("/api/gemini/week", weekRoute(ai));

const MAX_MESSAGE_CHARS = 2000;
const MAX_CONTEXT_CHARS = 20000;

// Only answers, and does nothing. Pages from before the agent, which can stay open for days, still ask here.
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
