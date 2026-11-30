require("dotenv").config();

const getGeminiClient = require("../config/gemini");

async function testGemini() {
  try {
    console.log("Connecting to Google Gemini API...");

    const ai = await getGeminiClient();

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      contents:
        "Perkenalkan dirimu sebagai EduMind AI dan jelaskan bagaimana kamu membantu siswa belajar pemrograman.",
      config: {
        systemInstruction:
          "Kamu adalah EduMind AI, asisten pembelajaran yang ramah dan profesional. Jawab menggunakan Bahasa Indonesia. Jelaskan konsep secara bertahap, berikan contoh, dan bantu siswa memahami materi.",
        temperature: 0.7,
        maxOutputTokens: 1024,
      },
    });

    console.log("\n========== GEMINI RESPONSE ==========\n");
    console.log(response.text || "Gemini returned an empty response.");
    console.log("\n=====================================");
    console.log("Gemini API connection successful!");
  } catch (error) {
    console.error("\nGemini API connection failed!");
    console.error("Error:", error.message);

    if (error.status) {
      console.error("HTTP Status:", error.status);
    }

    process.exitCode = 1;
  }
}

testGemini();
