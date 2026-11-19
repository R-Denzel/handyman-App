import "dotenv/config";
import OpenAI from "openai";

const apiKey = process.env.OPENAI_API_KEY?.trim();

// Only create the client if the key exists (prevents server crash)
const openai = apiKey ? new OpenAI({ apiKey, timeout: 5000, maxRetries: 0 }) : null;

const SERVICE_CATEGORIES = {
  PLUMBING: "Plumbing",
  ELECTRICAL: "Electrical",
  CARPENTRY: "Carpentry",
  PAINTING: "Painting",
  APPLIANCE_REPAIR: "Appliance Repair",
  HVAC: "HVAC",
  GENERAL: "General",
};

/**
 * Convert audio to text using OpenAI Whisper API
 */
export async function speechToText(audioFile) {
  try {
    if (!openai) {
      // Server should not crash; just provide a clear message
      throw new Error(
        "OPENAI_API_KEY is missing. Speech-to-text is disabled until you set it in server/.env"
      );
    }

    const transcription = await openai.audio.transcriptions.create({
      file: audioFile,
      model: "whisper-1",
    });

    return transcription.text;
  } catch (error) {
    console.error("Speech-to-text error:", error);
    throw new Error("Failed to convert speech to text");
  }
}

/**
 * Categorize issue description into service category using OpenAI
 */
export async function categorizeIssue(description) {
  try {
    // If no OpenAI key, fallback immediately (no crash)
    if (!openai) {
      return categorizeByKeywords(description);
    }

    const prompt = `You are a service categorization assistant. Categorize the following service request into one of these categories: Plumbing, Electrical, Carpentry, Painting, Appliance Repair, HVAC, or General.

Service request: "${description}"

Respond with ONLY the category name (one word: Plumbing, Electrical, Carpentry, Painting, Appliance_Repair, HVAC, or General).`;

    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
      max_tokens: 10,
    });

    const categoryName = completion.choices[0].message.content
      .trim()
      .toUpperCase();

    const categoryMap = {
      PLUMBING: "PLUMBING",
      ELECTRICAL: "ELECTRICAL",
      CARPENTRY: "CARPENTRY",
      PAINTING: "PAINTING",
      "APPLIANCE REPAIR": "APPLIANCE_REPAIR",
      APPLIANCE_REPAIR: "APPLIANCE_REPAIR",
      HVAC: "HVAC",
      GENERAL: "GENERAL",
    };

    return categoryMap[categoryName] || "GENERAL";
  } catch (error) {
    console.error("Categorization error:", error);
    return categorizeByKeywords(description);
  }
}

/**
 * Fallback categorization using keyword matching
 */
function categorizeByKeywords(description) {
  const lowerDesc = (description || "").toLowerCase();

  const keywords = {
    PLUMBING: [
      "pipe",
      "leak",
      "water",
      "drain",
      "faucet",
      "toilet",
      "sink",
      "shower",
      "plumb",
    ],
    ELECTRICAL: [
      "wire",
      "electrical",
      "outlet",
      "switch",
      "circuit",
      "breaker",
      "light",
      "power",
    ],
    CARPENTRY: [
      "wood",
      "door",
      "cabinet",
      "furniture",
      "frame",
      "carpenter",
      "shelf",
    ],
    PAINTING: ["paint", "wall", "ceiling", "brush", "color"],
    APPLIANCE_REPAIR: [
      "appliance",
      "washer",
      "dryer",
      "oven",
      "refrigerator",
      "dishwasher",
      "microwave",
    ],
    HVAC: [
      "heating",
      "cooling",
      "air",
      "conditioning",
      "furnace",
      "ac",
      "hvac",
      "thermostat",
    ],
  };

  for (const [category, words] of Object.entries(keywords)) {
    if (words.some((word) => lowerDesc.includes(word))) {
      return category;
    }
  }

  return "GENERAL";
}

export { SERVICE_CATEGORIES };
