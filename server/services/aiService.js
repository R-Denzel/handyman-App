import OpenAI from 'openai';

// Create the client lazily so the server can start without an OpenAI key.
// Without a key, categorization falls back to keyword matching.
let openaiClient = null;
function getOpenAI() {
  if (!process.env.OPENAI_API_KEY) return null;
  if (!openaiClient) {
    openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openaiClient;
}

const SERVICE_CATEGORIES = {
  PLUMBING: 'Plumbing',
  ELECTRICAL: 'Electrical',
  CARPENTRY: 'Carpentry',
  PAINTING: 'Painting',
  APPLIANCE_REPAIR: 'Appliance Repair',
  HVAC: 'HVAC',
  TILING: 'Tiling',
  TAILORING: 'Tailoring',
  GENERAL: 'General',
};

/**
 * Convert audio to text using OpenAI Whisper API
 * Note: This requires the audio file to be properly formatted
 * For web usage, you may need to convert the audio blob to a File object first
 */
export async function speechToText(audioFile) {
  const openai = getOpenAI();
  if (!openai) {
    throw new Error('Speech-to-text requires OPENAI_API_KEY');
  }
  try {
    // Ensure audioFile is a File object or readable stream
    const transcription = await openai.audio.transcriptions.create({
      file: audioFile,
      model: 'whisper-1',
    });
    
    return transcription.text;
  } catch (error) {
    console.error('Speech-to-text error:', error);
    throw new Error('Failed to convert speech to text');
  }
}

/**
 * Categorize issue description into service category. The text goes to OpenAI only
 * when the customer turned that on (User.aiSuggestions); otherwise keywords are used.
 */
export async function categorizeIssue(description, { allowAi = false } = {}) {
  const openai = allowAi ? getOpenAI() : null;
  if (!openai) {
    return categorizeByKeywords(description);
  }
  try {
    const prompt = `You are a service categorization assistant. Categorize the following service request into one of these categories: Plumbing, Electrical, Carpentry, Painting, Appliance Repair, HVAC, Tiling, Tailoring, or General.

Service request: "${description}"

Respond with ONLY the category name (one word: Plumbing, Electrical, Carpentry, Painting, Appliance_Repair, HVAC, Tiling, Tailoring, or General).`;

    const completion = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
      max_tokens: 10,
    });

    const categoryName = completion.choices[0].message.content.trim().toUpperCase();
    
    // Map response to enum value
    const categoryMap = {
      'PLUMBING': 'PLUMBING',
      'ELECTRICAL': 'ELECTRICAL',
      'CARPENTRY': 'CARPENTRY',
      'PAINTING': 'PAINTING',
      'APPLIANCE REPAIR': 'APPLIANCE_REPAIR',
      'APPLIANCE_REPAIR': 'APPLIANCE_REPAIR',
      'HVAC': 'HVAC',
      'TILING': 'TILING',
      'TAILORING': 'TAILORING',
      'GENERAL': 'GENERAL',
    };

    return categoryMap[categoryName] || 'GENERAL';
  } catch (error) {
    console.error('Categorization error:', error);
    // Fallback to simple keyword matching
    return categorizeByKeywords(description);
  }
}

/**
 * Fallback categorization using keyword matching
 */
function categorizeByKeywords(description) {
  const lowerDesc = description.toLowerCase();
  
  const keywords = {
    TILING: ['tile', 'tiles', 'tiling', 'grout'],
    PLUMBING: ['pipe', 'leak', 'water', 'drain', 'faucet', 'toilet', 'sink', 'shower', 'plumb'],
    ELECTRICAL: ['wire', 'electrical', 'outlet', 'switch', 'circuit', 'breaker', 'light', 'power'],
    CARPENTRY: ['wood', 'door', 'cabinet', 'furniture', 'frame', 'carpenter', 'shelf'],
    PAINTING: ['paint', 'wall', 'ceiling', 'brush', 'color'],
    APPLIANCE_REPAIR: ['appliance', 'washer', 'dryer', 'oven', 'refrigerator', 'dishwasher', 'microwave'],
    TAILORING: ['tailor', 'sew', 'stitch', 'hem', 'dress', 'trousers', 'curtain', 'zip', 'zipper'],
    HVAC: ['heating', 'cooling', 'air', 'conditioning', 'furnace', 'ac', 'hvac', 'thermostat'],
  };

  // Match at word starts ("leaking" matches "leak"), but short keywords like
  // "ac" and "air" must be whole words so "replace" or "repair" don't match.
  const matches = (word) =>
    new RegExp(word.length <= 3 ? `\\b${word}\\b` : `\\b${word}`).test(lowerDesc);

  for (const [category, words] of Object.entries(keywords)) {
    if (words.some(matches)) {
      return category;
    }
  }

  return 'GENERAL';
}

export { SERVICE_CATEGORIES };
