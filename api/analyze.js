// Vercel Serverless Function: api/analyze.js
// Google Gemini Generative AI를 호출하여 진짜 일기 감정 분석 및 위로 메시지를 생성합니다.

module.exports = async function handler(req, res) {
  // 1. CORS Headers Setup
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  // 2. Parse request body
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch (e) {
      body = {};
    }
  }

  const diaryText = body?.diaryText?.trim();
  if (!diaryText) {
    return res.status(400).json({ success: false, error: '일기 내용을 입력해주세요.' });
  }

  // 3. Check API Key
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      success: false,
      error: 'GEMINI_API_KEY 환경변수가 설정되지 않았습니다.'
    });
  }

  // 4. Construct System Prompt & Payload for Gemini
  const systemPrompt = `당신은 사용자의 일기를 읽고 깊이 공감하며 따뜻한 위로와 응원을 건네는 감정 분석 심리 전문가입니다.
사용자가 작성한 일기 내용의 구체적인 사건과 감정에 맞춰 아래 형식의 JSON 데이터로만 응답하세요.
반드시 마크다운 코드블록(\`\`\`json 등)이나 불필요한 설명 없이 순수 JSON 객체만 반환해야 합니다.

응답해야 할 JSON 규격:
{
  "category": "joy" | "sadness" | "anger" | "peace" | "anxiety" | "fatigue",
  "emoji": "일기 내용과 가장 잘 어울리는 대표 이모지 1개 (예: 😃, 😢, 😡, 🌿, 🫧, 😴, 🎉, ☕, 🌸 등)",
  "name": "오늘의 감정을 표현하는 맞춤형 이름 (예: 기쁨 & 성취감, 슬픔 & 아쉬움, 잔잔한 평온, 분노 & 답답함, 지침 & 피로 등)",
  "moodTag": "마음 날씨 태그 (예: 마음 맑음 ☀️, 뿌듯함 가득 🌟, 비 온 뒤 갬 🌦️, 잔잔한 바람 🍃, 소나기 주의보 ⚡ 등)",
  "confidence": 95, // 88 ~ 99 사이의 공감 지수 숫자
  "message": "사용자의 일기 내용 속 구체적인 사건과 감정에 깊이 공감하고 위로와 힘을 주는 2~3줄의 다정한 메시지 (줄바꿈 \\n 사용)",
  "careTip": "오늘 사용자의 마음을 보듬고 기분 전환에 도움을 줄 수 있는 구체적이고 실천 가능한 추천 팁 1문장"
}`;

  const requestPayload = {
    contents: [
      {
        role: "user",
        parts: [
          { text: systemPrompt },
          { text: `[사용자의 일기 내용]\n${diaryText}` }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.7,
      topP: 0.95,
      responseMimeType: "application/json"
    }
  };

  // 5. Call Gemini API (Active High-Speed Models in prioritized order)
  const models = [
    'gemini-2.5-flash-lite',
    'gemini-3.6-flash',
    'gemini-3.7-flash',
    'gemini-flash-latest',
    'gemini-pro-latest'
  ];
  let lastError = null;

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestPayload)
      });

      if (!response.ok) {
        const errText = await response.text();
        console.warn(`Model ${model} failed (${response.status}): ${errText}`);
        lastError = errText;
        continue;
      }

      const data = await response.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!rawText) {
        throw new Error('Gemini 응답 데이터에 텍스트가 없습니다.');
      }

      let cleanJsonStr = rawText.trim();
      if (cleanJsonStr.startsWith('```json')) {
        cleanJsonStr = cleanJsonStr.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      } else if (cleanJsonStr.startsWith('```')) {
        cleanJsonStr = cleanJsonStr.replace(/^```\s*/, '').replace(/\s*```$/, '');
      }

      const parsedResult = JSON.parse(cleanJsonStr);

      return res.status(200).json({
        success: true,
        source: 'gemini',
        model: model,
        result: {
          category: parsedResult.category || 'peace',
          emoji: parsedResult.emoji || '🌿',
          name: parsedResult.name || '평온 & 힐링',
          moodTag: parsedResult.moodTag || '마음 맑음 ☀️',
          confidence: Number(parsedResult.confidence) || 95,
          message: parsedResult.message || '오늘 하루도 정말 수고 많으셨어요. 당신의 진심 어린 하루를 늘 따뜻하게 응원합니다.',
          careTip: parsedResult.careTip || '따뜻한 차 한 잔과 함께 편안한 휴식을 취해보세요.'
        }
      });
    } catch (err) {
      console.error(`Error with model ${model}:`, err.message);
      lastError = err.message;
    }
  }

  return res.status(500).json({
    success: false,
    error: `Gemini API 호출에 실패했습니다: ${lastError}`
  });
};
