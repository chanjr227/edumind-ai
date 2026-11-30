const getGeminiClient = require("../config/gemini");

async function generateAIResponse({ message, history = [] }) {
  const ai = await getGeminiClient();

  const recentHistory = history
    .filter(
      (item) =>
        item &&
        ["user", "assistant"].includes(item.role) &&
        typeof item.content === "string" &&
        item.content.trim().length > 0,
    )
    .slice(-12);

  const geminiHistory = recentHistory.map((item) => ({
    role: item.role === "assistant" ? "model" : "user",
    parts: [{ text: item.content.trim() }],
  }));

  const chat = ai.chats.create({
    model: process.env.GEMINI_MODEL,
    history: geminiHistory,
    config: {
      systemInstruction: `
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
        - Jangan langsung memberikan jawaban latihan jika siswa
          membutuhkan bimbingan.
        - Berikan penjelasan yang sistematis.
        - Gunakan contoh praktis.
        - Jangan mengarang informasi.
      `,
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
