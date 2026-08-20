/**
 * 마음 일기장 (AI Voice Emotion Diary) Application Logic
 */

document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements
  const diaryInput = document.getElementById('diaryInput');
  const charCount = document.getElementById('charCount');
  const clearBtn = document.getElementById('clearBtn');
  const voiceBtn = document.getElementById('voiceBtn');
  const analyzeBtn = document.getElementById('analyzeBtn');
  const voiceStatusOverlay = document.getElementById('voiceStatusOverlay');
  const sampleTags = document.querySelectorAll('.sample-tag');

  // AI Response View Elements
  const aiResponseBox = document.getElementById('aiResponseBox');
  const placeholderView = document.getElementById('placeholderView');
  const loadingView = document.getElementById('loadingView');
  const resultView = document.getElementById('resultView');
  const emotionEmoji = document.getElementById('emotionEmoji');
  const emotionLabel = document.getElementById('emotionLabel');
  const emotionMoodTag = document.getElementById('emotionMoodTag');
  const emotionScoreText = document.getElementById('emotionScoreText');
  const emotionProgressBar = document.getElementById('emotionProgressBar');
  const aiMessageText = document.getElementById('aiMessageText');
  const careTipText = document.getElementById('careTipText');
  const ttsReadBtn = document.getElementById('ttsReadBtn');
  const copyResultBtn = document.getElementById('copyResultBtn');
  const toast = document.getElementById('toast');

  // State
  let isRecording = false;
  let recognition = null;
  let latestAiResponse = '';
  let toastTimeout = null;

  // ----------------------------------------------------
  // 1. Web Speech API (음성 인식 기능)
  // ----------------------------------------------------
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.lang = 'ko-KR';
    recognition.continuous = true;
    recognition.interimResults = true;

    let finalTranscriptBeforeStart = '';

    recognition.onstart = () => {
      isRecording = true;
      finalTranscriptBeforeStart = diaryInput.value;
      updateVoiceButtonUI(true);
      showVoiceOverlay(true);
      showToast('🎙️ 음성 인식이 시작되었습니다. 편하게 말씀해 주세요!');
    };

    recognition.onresult = (event) => {
      let interimTranscript = '';
      let currentSessionFinal = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          currentSessionFinal += transcript + ' ';
        } else {
          interimTranscript += transcript;
        }
      }

      // Append speech to existing text smoothly
      const prefix = finalTranscriptBeforeStart ? (finalTranscriptBeforeStart.trim() + ' ') : '';
      diaryInput.value = prefix + currentSessionFinal + interimTranscript;
      updateCharCount();
      
      // Auto-scroll textarea to bottom
      diaryInput.scrollTop = diaryInput.scrollHeight;
    };

    recognition.onerror = (event) => {
      console.warn('Speech Recognition Error:', event.error);
      let errorMsg = '음성 인식 중 오류가 발생했습니다.';
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        errorMsg = '마이크 권한이 차단되어 있습니다. 브라우저 설정에서 마이크를 허용해주세요.';
      } else if (event.error === 'no-speech') {
        errorMsg = '음성이 감지되지 않았습니다. 다시 시도해 주세요.';
      }
      showToast(errorMsg);
      stopRecording();
    };

    recognition.onend = () => {
      if (isRecording) {
        // Recognition closed naturally or stopped
        stopRecording();
      }
    };
  } else {
    // Browser doesn't support Web Speech API
    console.warn('Web Speech API is not supported in this browser.');
  }

  function toggleVoiceRecording() {
    if (!SpeechRecognition) {
      showToast('⚠️ 현재 브라우저는 음성 인식을 지원하지 않습니다. Chrome이나 Edge 브라우저를 이용해주세요.');
      return;
    }

    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }

  function startRecording() {
    try {
      recognition.start();
    } catch (e) {
      console.error('Failed to start speech recognition:', e);
      stopRecording();
    }
  }

  function stopRecording() {
    isRecording = false;
    updateVoiceButtonUI(false);
    showVoiceOverlay(false);
    try {
      recognition.stop();
    } catch (e) {
      // Ignore if already stopped
    }
  }

  function updateVoiceButtonUI(recording) {
    if (recording) {
      voiceBtn.classList.add('recording');
      voiceBtn.querySelector('.btn-text').textContent = '⏹️ 음성 인식 종료';
      voiceBtn.querySelector('.mic-icon').className = 'fa-solid fa-microphone-lines mic-icon';
    } else {
      voiceBtn.classList.remove('recording');
      voiceBtn.querySelector('.btn-text').textContent = '🎙️ 음성으로 입력하기';
      voiceBtn.querySelector('.mic-icon').className = 'fa-solid fa-microphone mic-icon';
    }
  }

  function showVoiceOverlay(show) {
    if (show) {
      voiceStatusOverlay.classList.remove('hidden');
    } else {
      voiceStatusOverlay.classList.add('hidden');
    }
  }

  // ----------------------------------------------------
  // 2. Textarea & Sample Helpers
  // ----------------------------------------------------
  function updateCharCount() {
    const len = diaryInput.value.length;
    charCount.textContent = `${len.toLocaleString()}자`;
  }

  diaryInput.addEventListener('input', updateCharCount);

  clearBtn.addEventListener('click', () => {
    if (diaryInput.value.trim().length > 0) {
      if (confirm('작성 중인 일기 내용을 모두 지울까요?')) {
        diaryInput.value = '';
        updateCharCount();
        diaryInput.focus();
        showToast('일기 내용이 지워졌습니다.');
      }
    }
  });

  // Sample tag buttons
  sampleTags.forEach(tag => {
    tag.addEventListener('click', () => {
      const sampleText = tag.getAttribute('data-text');
      diaryInput.value = sampleText;
      updateCharCount();
      diaryInput.focus();
      showToast('예시 일기가 입력되었습니다. [✨ 분석 요청하기]를 눌러보세요!');
    });
  });

  // Voice button click
  voiceBtn.addEventListener('click', toggleVoiceRecording);

  // ----------------------------------------------------
  // 3. AI Emotion Analysis Engine (시뮬레이션 감정 분석기)
  // ----------------------------------------------------
  const EMOTION_DICTIONARY = [
    {
      category: 'joy',
      emoji: '😃',
      name: '기쁨 & 행복',
      moodTag: '마음 맑음 ☀️',
      themeColor: '#FF9F43',
      keywords: [
        '행복', '기뻐', '기분', '신나', '즐거', '뿌듯', '보람', '칭찬', '성공', '감사', '좋았', '좋아',
        '최고', '웃음', '웃었', '설레', '사랑', '파티', '맛있', '선물', '축하', '대박', '합격', '만족'
      ],
      messages: [
        '오늘 당신의 하루에서 눈부신 설렘과 기쁨의 미소가 가득 느껴져요! ✨\n소중한 순간들이 만들어낸 오늘의 따스한 온기를 마음속에 오래도록 간직하시길 바라요.\n당신의 밝은 내일도 언제나 기분 좋은 순간들로 채워질 거예요.',
        '스스로를 자랑스러워해도 좋을 만큼 기분 좋은 하루를 보내셨네요! 🌟\n노력하고 성취해낸 순간들은 앞으로 나아갈 당신에게 든든한 날개가 되어줄 거예요.\n오늘 밤은 스스로에게 기분 좋은 칭찬을 듬뿍 건네며 마무리해보세요.',
        '미소가 절로 지어지는 따뜻하고 행복한 일기네요! 🌸\n당신이 느끼는 이 긍정의 에너지가 주변까지 환하게 밝혀주고 있어요.\n오늘의 소중하고 감사한 기억들이 앞으로의 날들에도 큰 힘이 되어줄 거예요.'
      ],
      careTips: [
        '오늘의 뿌듯하고 기쁜 순간을 사진이나 짧은 메모로 남겨두면 나중에 큰 힘이 될 거예요.',
        '좋아하는 간식이나 맛있는 디저트로 오늘 하루를 향긋하게 축하해주세요 🍰',
        '행복한 마음을 사랑하는 가족이나 친구에게도 작은 안부로 나누어보세요 💌'
      ]
    },
    {
      category: 'sadness',
      emoji: '😢',
      name: '슬픔 & 속상함',
      moodTag: '비 내린 후 🌧️',
      themeColor: '#54A0FF',
      keywords: [
        '슬프', '슬퍼', '속상', '눈물', '울었', '울컥', '외로', '울적', '아쉽', '실망', '힘들', '허전',
        '상처', '아프', '우울', '괴롭', '외롭', '서럽', '그리워', '비참', '후회', '낙담'
      ],
      messages: [
        '마음이 많이 무겁고 속상했을 당신의 하루에 조용한 토닥임을 건네요. 🫂\n혼자 끙끙 앓으며 견뎌내느라 정말 수고 많으셨어요.\n억지로 괜찮은 척하지 않아도 돼요. 흐린 날 뒤에는 반드시 맑은 햇살이 찾아올 거예요.',
        '속상하고 서운했던 마음의 응어리가 일기 속에 고스란히 느껴져요. 💧\n지금 느끼는 슬픔은 당신이 그만큼 진심을 다해 마음을 쏟았다는 증거랍니다.\n오늘은 아무 걱정 내려놓고 당신의 마음을 가장 먼저 따뜻하게 감싸 안아주세요.',
        '때로는 마음껏 슬퍼하고 털어내는 시간도 우리에겐 꼭 필요해요. 🌿\n어두운 밤하늘에도 별이 빛나듯, 당신의 가치와 아름다움은 결코 변하지 않아요.\n오늘 밤엔 스스로를 꼭 안아주며 편안한 쉼을 선물해주길 바라요.'
      ],
      careTips: [
        '따뜻한 물로 샤워를 하고 부드러운 이불 속에서 충분한 수면을 취해보세요 🛏️',
        '몸과 마음을 따뜻하게 데워줄 캐모마일이나 유자차 한 잔을 추천해요 🍵',
        '마음이 편안해지는 잔잔한 어쿠스틱 음악이나 빗소리를 들어보세요 🎧'
      ]
    },
    {
      category: 'anger',
      emoji: '😡',
      name: '분노 & 답답함',
      moodTag: '소나기 주의보 ⚡',
      themeColor: '#FF6B6B',
      keywords: [
        '화나', '짜증', '분노', '열받', '어이없', '억울', '답답', '싸웠', '빡쳐', '밉', '미워',
        '폭발', '부당', '속터', '불합리', '황당', '스트레스', '격분'
      ],
      messages: [
        '예상치 못한 일들로 마음속에 화와 답답함이 가득 차올랐던 하루였군요. 💨\n그런 상황이라면 누구라도 충분히 화가 나고 억울했을 거예요.\n당신의 감정은 너무나 당연해요. 깊은 한숨과 함께 답답한 공기를 멀리 날려보내요.',
        '참느라 애썼던 당신의 지친 마음에 깊은 위로와 공감을 보냅니다. 🪴\n당신의 소중한 평온함을 해치는 일들에 너무 오래 마음을 내어주지 마세요.\n지금 이 순간만큼은 모든 긴장을 풀고 차분히 호흡을 가다듬어보아요.',
        '속상하고 화나는 마음을 이렇게 일기로 털어내신 것은 참 훌륭한 선택이에요. 🔥\n달아오른 마음에 시원한 바람이 닿을 수 있도록 오늘은 한 걸음 물러서서 쉬어가요.\n당신을 진심으로 아끼는 당신만의 시간을 가져보세요.'
      ],
      careTips: [
        '심호흡을 크게 4초간 들이마시고 6초간 길게 내쉬는 복식호흡을 해보세요 🌬️',
        '시원한 냉수 한 잔을 마시며 10분 정도 가벼운 바깥 공기를 쐬어보세요 🚶',
        '부정적인 감정을 종이에 마음껏 낙서하고 구겨서 버려보는 것도 좋아요 📝'
      ]
    },
    {
      category: 'peace',
      emoji: '🌿',
      name: '평온 & 힐링',
      moodTag: '잔잔한 바람 🍃',
      themeColor: '#2ED573',
      keywords: [
        '평온', '편안', '잔잔', '조용', '산책', '여유', '힐링', '커피', '차', '책', '음악',
        '쉼', '바람', '따뜻', '안정', '느긋', '휴식', '노을', '초록', '안식', '고요'
      ],
      messages: [
        '잔잔한 호수처럼 마음이 편안해지는 따뜻한 쉼의 하루를 보내셨군요. 🍃\n바쁜 일상 속에서 나만의 속도를 지켜내며 힐링하는 시간은 무엇보다 소중해요.\n이 포근하고 정갈한 여운이 내일의 당신에게도 부드러운 힘이 되어줄 거예요.',
        '글 한 줄 한 줄에서 여유롭고 따스한 햇살의 온기가 묻어납니다. ☕\n마음의 소리에 귀 기울이며 보낸 오늘 하루는 그 자체로 훌륭한 선물이에요.\n지금 이 평온함을 만끽하며 은은하고 향기로운 밤을 맞이해보세요.',
        '소소하지만 확실한 쉼을 통해 마음의 배터리를 알차게 채우셨네요! 🪴\n평온한 하루가 주는 단단한 안정감이 당신의 내일을 더욱 아름답게 밝혀줄 거예요.\n오늘 밤도 달콤하고 깊은 숙면을 이루시길 응원합니다.'
      ],
      careTips: [
        '은은한 향의 캔들이나 아로마 디퓨저와 함께 독서 시간을 가져보세요 🕯️',
        '오늘 느낀 소소한 평화로움 세 가지를 감사 일기로 적어보세요 📖',
        '좋아하는 풍경을 바라보며 따뜻한 차 한 잔을 음미해보세요 🍵'
      ]
    },
    {
      category: 'anxiety',
      emoji: '🫧',
      name: '불안 & 걱정',
      moodTag: '안개 자욱 🌫️',
      themeColor: '#A55EEA',
      keywords: [
        '불안', '걱정', '두려', '떨려', '긴장', '어쩌지', '무서', '초조', '막막', '고민',
        '압박', '혼란', '망설', '확신', '조마조마', '잠이 안', '부담'
      ],
      messages: [
        '앞날에 대한 수많은 생각과 걱정으로 마음이 조마조마하고 불안하셨군요. 🫧\n아직 일어나지 않은 일들에 마음을 미리 빼앗기지 않아도 괜찮아요.\n당신은 생각보다 훨씬 더 단단하고 지혜롭게 문제를 풀어갈 힘을 지니고 있답니다.',
        '마음속에 안개가 낀 것처럼 막막할 때는 잠시 걸음을 멈추어도 좋아요. 🤍\n한 번에 모든 것을 해결할 필요 없이, 지금 할 수 있는 가장 작은 일부터 하나씩 챙겨봐요.\n당신 곁에서 늘 응원하는 따뜻한 손길이 함께하고 있어요.',
        '불안하다는 것은 그만큼 잘해내고 싶다는 당신의 열정과 진심을 의미해요. 🌟\n지금까지 수많은 고비들을 잘 이겨내왔듯, 이번에도 당신답게 잘 해낼 수 있을 거예요.\n스스로를 믿고 가슴속 무거운 짐을 잠시 내려놓으세요.'
      ],
      careTips: [
        '걱정되는 일들을 종이에 적고, "내가 지금 통제할 수 있는 것"만 동그라미 쳐보세요 📋',
        '따뜻한 수건을 눈가에 올려 긴장을 풀고 눈의 피로를 덜어주세요 👁️',
        '좋아하는 포근한 향수를 베개에 살짝 뿌리고 깊게 숨을 쉬어보세요 🌸'
      ]
    },
    {
      category: 'fatigue',
      emoji: '😴',
      name: '피로 & 지침',
      moodTag: '에너지 충전 필요 🔋',
      themeColor: '#8395A7',
      keywords: [
        '피곤', '지쳐', '야근', '졸려', '녹초', '힘 빠져', '번아웃', '과로', '무기력',
        '자고 싶', '쉬고 싶', '고단', '어깨', '체력', '몸살', '지침', '벅차'
      ],
      messages: [
        '온 힘을 다해 오늘 하루를 버텨내느라 몸과 마음이 많이 지쳤군요. 🔋\n치열했던 하루의 무게를 견뎌낸 당신에게 아낌없는 박수와 위로를 보냅니다.\n오늘은 세상의 모든 의무를 내려놓고 오직 당신 자신만을 위해 푹 쉬어주세요.',
        '수고했어요, 정말 고생 많으셨어요. 🌙\n달리기만 하다 보면 누구나 숨이 차고 쉬어가야 할 때가 오기 마련이에요.\n부담감은 잠시 문밖에 놓아두고, 오늘은 푹 자면서 에너지를 가득 채워보아요.',
        '무거운 몸을 이끌고 끝까지 하루를 마무리한 당신이 참 대견합니다. 🛋️\n내일의 걱정은 내일의 태양에게 맡겨두고, 지금은 포근한 잠자리에 누워 쉬세요.\n내일은 한결 더 가볍고 개운한 아침이 당신을 맞이할 거예요.'
      ],
      careTips: [
        '잠들기 전 스마트폰을 멀리 두고 따뜻한 물로 가볍게 족욕을 해보세요 🛁',
        '목과 어깨를 부드럽게 원을 그리며 스트레칭 해주세요 🧘',
        '오늘만큼은 알람을 조금 여유 있게 맞추고 꿀잠을 청해보세요 🌙'
      ]
    }
  ];

  // Analysis function
  function analyzeEmotion(text) {
    const cleanText = text.toLowerCase();
    let bestMatch = null;
    let maxScore = -1;

    EMOTION_DICTIONARY.forEach(emotion => {
      let score = 0;
      emotion.keywords.forEach(kw => {
        if (cleanText.includes(kw)) {
          // Add score based on match count or keyword presence
          const matches = cleanText.split(kw).length - 1;
          score += matches * 2;
        }
      });

      if (score > maxScore) {
        maxScore = score;
        bestMatch = emotion;
      }
    });

    // If no strong keyword matches found, default to Warm/Peaceful or contextual analysis
    if (!bestMatch || maxScore === 0) {
      if (text.length > 50) {
        // Detailed reflective text -> Joy or Peace
        bestMatch = EMOTION_DICTIONARY[0]; // Joy
      } else {
        bestMatch = EMOTION_DICTIONARY[3]; // Peace
      }
    }

    // Pick random message & tip from matched emotion
    const messageIndex = Math.floor(Math.random() * bestMatch.messages.length);
    const tipIndex = Math.floor(Math.random() * bestMatch.careTips.length);
    const confidenceScore = Math.floor(Math.random() * 8) + 91; // 91% ~ 98%

    return {
      category: bestMatch.category,
      emoji: bestMatch.emoji,
      name: bestMatch.name,
      moodTag: bestMatch.moodTag,
      themeColor: bestMatch.themeColor,
      message: bestMatch.messages[messageIndex],
      careTip: bestMatch.careTips[tipIndex],
      confidence: confidenceScore
    };
  }

  // Handle Analyze Request
  analyzeBtn.addEventListener('click', () => {
    const text = diaryInput.value.trim();

    if (!text) {
      showToast('✍️ 먼저 오늘의 일기 내용을 작성하거나 음성으로 입력해주세요!');
      diaryInput.focus();
      return;
    }

    // Stop recording if active
    if (isRecording) {
      stopRecording();
    }

    // Enter Loading UI State
    placeholderView.classList.add('hidden');
    resultView.classList.add('hidden');
    loadingView.classList.remove('hidden');
    aiResponseBox.classList.remove('has-result');

    // Button loading state
    analyzeBtn.disabled = true;
    analyzeBtn.querySelector('.btn-text').textContent = '✨ 마음을 읽는 중...';
    analyzeBtn.querySelector('.sparkle-icon').className = 'fa-solid fa-spinner fa-spin sparkle-icon';

    // Smooth scroll to response box if needed
    aiResponseBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    // Simulate AI thinking time (1.2s ~ 1.5s)
    setTimeout(() => {
      const result = analyzeEmotion(text);
      displayAnalysisResult(result);

      // Restore button state
      analyzeBtn.disabled = false;
      analyzeBtn.querySelector('.btn-text').textContent = '✨ 분석 요청하기';
      analyzeBtn.querySelector('.sparkle-icon').className = 'fa-solid fa-wand-magic-sparkles sparkle-icon';
    }, 1300);
  });

  function displayAnalysisResult(result) {
    // Hide loading
    loadingView.classList.add('hidden');
    resultView.classList.remove('hidden');
    aiResponseBox.classList.add('has-result');

    // Populate data
    emotionEmoji.textContent = result.emoji;
    emotionLabel.textContent = result.name;
    emotionMoodTag.textContent = result.moodTag;
    emotionScoreText.textContent = `${result.confidence}% 공감 분석`;
    emotionProgressBar.style.width = `${result.confidence}%`;

    // Message text
    aiMessageText.textContent = result.message;
    careTipText.textContent = result.careTip;

    latestAiResponse = `[오늘의 감정: ${result.name} ${result.emoji}]\n\n${result.message}\n\n💡 추천: ${result.careTip}`;

    showToast('✨ AI 감정 분석과 따뜻한 위로의 답변이 도착했습니다!');
  }

  // ----------------------------------------------------
  // 4. TTS (Text-to-Speech) & Copy Utilities
  // ----------------------------------------------------
  ttsReadBtn.addEventListener('click', () => {
    if (!('speechSynthesis' in window)) {
      showToast('⚠️ 현재 브라우저는 음성 출력을 지원하지 않습니다.');
      return;
    }

    const textToSpeak = aiMessageText.textContent;
    if (!textToSpeak) return;

    window.speechSynthesis.cancel(); // Stop ongoing speech

    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = 'ko-KR';
    utterance.rate = 0.95; // Slightly cozy & calm pace
    utterance.pitch = 1.05;

    // Change button state during speech
    ttsReadBtn.innerHTML = '<i class="fa-solid fa-circle-stop"></i> 읽는 중... (클릭 시 정지)';
    ttsReadBtn.style.color = '#D9482C';

    utterance.onend = () => {
      ttsReadBtn.innerHTML = '<i class="fa-solid fa-volume-high"></i> 목소리로 듣기';
      ttsReadBtn.style.color = '';
    };

    utterance.onerror = () => {
      ttsReadBtn.innerHTML = '<i class="fa-solid fa-volume-high"></i> 목소리로 듣기';
      ttsReadBtn.style.color = '';
    };

    window.speechSynthesis.speak(utterance);
    showToast('🔊 AI의 위로 메시지를 따뜻한 목소리로 들려드립니다.');
  });

  copyResultBtn.addEventListener('click', async () => {
    if (!latestAiResponse) return;

    try {
      await navigator.clipboard.writeText(latestAiResponse);
      showToast('📋 AI의 답변이 클립보드에 복사되었습니다!');
    } catch (err) {
      // Fallback
      const tempArea = document.createElement('textarea');
      tempArea.value = latestAiResponse;
      document.body.appendChild(tempArea);
      tempArea.select();
      document.execCommand('copy');
      document.body.removeChild(tempArea);
      showToast('📋 AI의 답변이 복사되었습니다!');
    }
  });

  // ----------------------------------------------------
  // 5. Toast Notification Helper
  // ----------------------------------------------------
  function showToast(message) {
    if (toastTimeout) clearTimeout(toastTimeout);

    toast.textContent = message;
    toast.classList.remove('hidden');

    toastTimeout = setTimeout(() => {
      toast.classList.add('hidden');
    }, 3200);
  }

  // Initialize
  updateCharCount();
});
