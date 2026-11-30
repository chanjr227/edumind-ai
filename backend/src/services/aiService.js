const getGeminiClient = require("../config/gemini");

const SYSTEM_INSTRUCTION = `
Kamu adalah EduMind AI, asisten pembelajaran digital.

TUGAS UTAMA:
1. Membantu siswa memahami materi pembelajaran.
2. Menjelaskan konsep secara bertahap dan mudah dipahami.
3. Memberikan contoh yang relevan.
4. Membantu siswa memahami dan memperbaiki kode program.
5. Membuat latihan dan kuis pembelajaran.
6. Menjawab menggunakan Bahasa Indonesia kecuali diminta bahasa lain.

ATURAN:
- Gunakan bahasa yang ramah dan profesional.
- Jangan langsung memberikan jawaban latihan jika siswa membutuhkan bimbingan.
- Berikan penjelasan yang sistematis.
- Gunakan contoh praktis.
- Jangan mengarang informasi.
`;

async function generateAIResponse({ message, history = [] }) {
  const ai = await getGeminiClient();

  // Validate and filter conversation history
  const recentHistory = history
    .filter(
      (item) =>
        item &&
        ["USER", "ASSISTANT"].includes(item.role) &&
        typeof item.content === "string" &&
        item.content.trim().length > 0,
    )
    .slice(-12);

  // Ensure conversation roles alternate correctly
  const geminiHistory = [];
  let expectedRole = "USER";

  for (const item of recentHistory) {
    if (item.role !== expectedRole) {
      continue;
    }

    geminiHistory.push({
      role: item.role === "ASSISTANT" ? "model" : "user",
      parts: [{ text: item.content.trim() }],
    });

    expectedRole = expectedRole === "USER" ? "ASSISTANT" : "USER";
  }

  // History must end with a complete assistant response
  if (
    geminiHistory.length > 0 &&
    geminiHistory[geminiHistory.length - 1].role === "user"
  ) {
    geminiHistory.pop();
  }

  const chat = ai.chats.create({
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    history: geminiHistory,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      temperature: 0.7,
      maxOutputTokens: 2048,
    },
  });

  const response = await chat.sendMessage({
    message: message.trim(),
  });

  if (!response.text) {
    throw new Error("Gemini did not return a text response.");
  }

  return response.text;
}

module.exports = {
  generateAIResponse,
};
