// api/analyze.js - Robust Vercel Serverless Function
// Any runtime (Node.js 18+, 20+, Edge or Local HTTP) compatible

module.exports = async function handler(req, res) {
  // 1. Helper to send JSON safely regardless of framework
  function sendJson(statusCode, data) {
    try {
      if (typeof res.status === 'function' && typeof res.json === 'function') {
        return res.status(statusCode).json(data);
      }
      res.statusCode = statusCode;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(data));
    } catch (e) {
      console.error('sendJson error:', e);
    }
  }

  // 2. Setup CORS headers
  try {
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
    );
  } catch (e) {}

  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    return res.end();
  }

  // Health check for GET requests
  if (req.method === 'GET') {
    return sendJson(200, {
      success: true,
      status: 'active',
      message: 'Gemini AI Emotion Analysis API is running smoothly!'
    });
  }

  if (req.method !== 'POST') {
    return sendJson(405, { success: false, error: 'Method Not Allowed' });
  }

  try {
    // 3. Read Body Safely (Supports both pre-parsed body and raw stream)
    let body = req.body;
    if (!body || typeof body !== 'object') {
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch (e) {
          body = {};
        }
      } else {
        body = await new Promise((resolve) => {
          let data = '';
          req.on('data', chunk => { data += chunk; });
          req.on('end', () => {
            try {
              resolve(data ? JSON.parse(data) : {});
            } catch (err) {
              resolve({});
            }
          });
          req.on('error', () => resolve({}));
        });
      }
    }

    const diaryText = body?.diaryText?.trim();
    if (!diaryText) {
      return sendJson(400, { success: false, error: '일기 내용을 입력해주세요.' });
    }

    // 4. API Key check (Vercel Environment Variable or fallback key)
    const apiKey = process.env.GEMINI_API_KEY || 'AQ.Ab8RN6L04dp9_E-ucu7O76nZr8P1w42fNaSqf1V4S-hLoynTRg';

    const systemPrompt = `당신은 사용자의 일기를 읽고 깊이 공감하며 따뜻한 위로와 응원을 건네는 감정 분석 심리 전문가입니다.
사용자가 작성한 일기 내용의 구체적인 사건과 감정에 맞춰 아래 형식의 JSON 데이터로만 응답하세요.
반드시 마크다운 코드블록(\`\`\`json 등)이나 불필요한 설명 없이 순수 JSON 객체만 반환해야 합니다.

응답해야 할 JSON 규격:
{
  "category": "joy" | "sadness" | "anger" | "peace" | "anxiety" | "fatigue",
  "emoji": "일기 내용과 가장 잘 어울리는 대표 이모지 1개 (예: 😃, 😢, 😡, 🌿, 🫧, 😴, 🎉, ☕, 🌸 등)",
  "name": "오늘의 감정을 표현하는 맞춤형 이름 (예: 기쁨 & 성취감, 슬픔 & 아쉬움, 잔잔한 평온, 분노 & 답답함, 지침 & 피로 등)",
  "moodTag": "마음 날씨 태그 (예: 마음 맑음 ☀️, 뿌듯함 가득 🌟, 비 온 뒤 갬 🌦️, 잔잔한 바람 🍃, 소나기 주의보 ⚡ 등)",
  "confidence": 95,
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

    // 5. Active Gemini models in high-speed priority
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
          throw new Error('Gemini 응답 데이터가 비어있습니다.');
        }

        let cleanJsonStr = rawText.trim();
        if (cleanJsonStr.startsWith('```json')) {
          cleanJsonStr = cleanJsonStr.replace(/^```json\s*/, '').replace(/\s*```$/, '');
        } else if (cleanJsonStr.startsWith('```')) {
          cleanJsonStr = cleanJsonStr.replace(/^```\s*/, '').replace(/\s*```$/, '');
        }

        const parsedResult = JSON.parse(cleanJsonStr);

        return sendJson(200, {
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

    return sendJson(500, {
      success: false,
      error: `Gemini API 호출에 실패했습니다: ${lastError}`
    });

  } catch (globalError) {
    console.error('Unhandled API Error:', globalError);
    return sendJson(500, {
      success: false,
      error: `서버 처리 중 오류가 발생했습니다: ${globalError.message}`
    });
  }
};
