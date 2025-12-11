import { GoogleGenAI, Type } from "@google/genai";
import { ProcessedTicketData } from "../types";

// Initialize Gemini
// Note: process.env.API_KEY is assumed to be available in the environment
const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

const BATCH_SIZE = 15; // Process rows in chunks to balance speed and context window

export const processBatch = async (texts: string[]): Promise<ProcessedTicketData[]> => {
  if (!apiKey) {
    throw new Error("API Key is missing. Please check your environment configuration.");
  }

  // Schema for structured JSON output
  const responseSchema = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        translation: {
          type: Type.STRING,
          description: "The Korean translation of the ticket description."
        },
        category: {
          type: Type.STRING,
          description: "The category of the ticket based on the defined list."
        }
      },
      required: ["translation", "category"],
    },
    description: "An array of objects containing translation and category for each input text.",
  };

  const model = "gemini-2.5-flash";
  
  const prompt = `
    당신의 역할은 Perso.ai 고객 문의 티켓을 7개 카테고리 중 하나로 분류하고 내용을 번역하는 전문 에이전트입니다.

    Task:
    Input List의 각 티켓 내용에 대해 다음 두 가지 작업을 수행하세요:

    1. **Translate**: 내용을 한국어로 번역하세요.
       - 이미 한국어인 경우 그대로 유지하세요.
       - 공손하고 전문적인 어조를 유지하세요.

    2. **Categorize**: 아래 정의를 기준으로 가장 잘 맞는 카테고리 하나만 선택하여 분류하세요.

    **카테고리 정의:**

    1. **플랜 문의**
       - 요금제/플랜/상품 구성에 대한 일반적인 질문 또는 상담 요청
       - 어떤 플랜을 써야 하는지, 더 나은 플랜/Enterprise/커스텀 플랜/비즈니스 제휴 문의
       - 업그레이드/다운그레이드, 해지 방법 문의 (단, 한도 문제 중심이면 7번 '일일 제한 / 사용량 관련 문의')
       - 특정 플랜 간 차이(예: Creator vs Pro)의 기능/성능 비교 질문
       - 예시: “25분짜리 영상 45개를 더빙하려면 어떤 플랜이 필요하나요?”, “Enterprise 가격 알려주세요.”, “플랜을 취소하고 싶은데 어디서 하나요?”

    2. **번역/오디오/비디오 품질**
       - 서비스는 정상적으로 동작해서 결과물은 나왔으나, 번역·음성·비디오 결과에 대한 품질 불만/개선 요청인 경우
       - 발음, 억양, 감정 표현, 자연스러움, 싱크 퀄리티, 음성 일관성 문제 등
       - “결과가 프로덕션에 쓰기엔 품질이 부족하다” 류의 피드백
       - 예시: “NATO를 스펠링으로 읽지 말고 단어로 읽어야 합니다.”, “더빙이 책 읽는 것처럼 감정이 없어요.”, “립싱크가 안 맞습니다.”

    3. **서비스 오류**
       - 시스템/플랫폼이 정상적으로 동작하지 않아서 작업이 진행되지 않거나 멈춘 경우
       - 처리 시간이 비정상적으로 길어 완료가 안 되거나, 진행률이 고정된 경우
       - 결제/플랜이 정상인데도 기능이 동작하지 않음
       - 영상/결과물에 접근이 안 되는 경우(인터넷 문제는 없음)
       - 에러 메시지, 실패 알림, 권한 문제 등 버그/장애로 추정되는 상황
       - 예시: “18시간째 처리 중이고 완료가 안 됩니다.”, “립싱크 시도하면 계속 실패했다고 나옵니다.”, “인터넷은 정상인데 번역된 영상에 접속할 수 없습니다.”

    4. **기능 문의**
       - 서비스 기능/사용 방법/워크플로에 대한 질문 (“어디를 눌러야 ~되나요?”, “이 기능이 가능한가요?”, “어떻게 쓰나요?”)
       - 비즈니스 프로젝트에서 Perso를 어떻게 활용할 수 있을지에 대한 사용 시나리오 문의
       - 처리 시간/품질을 일반적으로 알고 싶은 질문 (버그 호소가 아니라 “보통 얼마 걸리나요?” 수준)
       - 립싱크/다국어/브랜드 보이스 등 기능 조합, 사용 플로우 설계 관련 질문
       - 예시: “오른쪽 상단에 새로 생긴 기능이 뭐죠?”, “제 목소리는 유지하면서 영어 더빙을 하려면 어디를 눌러야 하나요?”, “더빙 제작 시간과 품질이 어떻게 되나요?”

    5. **기타 문의(분류 불가)**
       - 위 6개 어느 쪽에도 명확히 속하지 않는 일반/잡담/지원요청/비즈니스 제안 등
       - 내용이 너무 짧거나 모호해서 의도를 파악하기 어려운 경우
       - 단순히 “라이브 상담하고 싶다”, “질문이 있다” 수준의 메시지
       - 협업/파트너십/광고 제안 등, 플랜/가격/기능 문의와 직접 연결되지 않는 경우
       - 예시: “라이브 지원 담당자와 이야기하고 싶습니다.”, “질문이 있어요.”, “유튜브 채널이 여러 개 있는데 협업할 수 있을까요?”

    6. **번역/오디오/비디오 문의**
       - 품질 불만이 아니라, 기능이 되는지/지원되는지에 대한 단순 질문
       - 특정 언어/포맷/미디어에 대해 “지원되나요/가능한가요?”를 묻는 경우
       - 예시: “뱅골어 AI 통역이 안 되는 건가요?” (지원 여부/정책을 묻는 뉘앙스)

    7. **일일 제한 / 사용량 관련 문의**
       - 분 단위/시간/크레딧/“무제한”/일일·월간 한도 등 사용량 관련 질문·불만·혼동
       - 기존 플랜 조건이 바뀌었다는 불만, 속도 모드(빠른/느린)와 한도 관계 문의
       - “무제한” 광고와 실제 제한의 차이, Usage Limit 메시지, 리셋 시점 등
       - 예시: “어제까진 무제한이었는데 갑자기 월 120분 제한이 생겼습니다.”, “Creator 플랜이면 무제한인가요?”, “하루 AI 통역 제한이 몇 분인가요?”, “Usage Limit Notice…”

    **🧩 분류 우선순위 규칙 (애매한 경우):**
    - 한도/분/크레딧/“무제한”/일일·월간 제한이 핵심이면 → **일일 제한 / 사용량 관련 문의**
    - 결과물이 나오지 않거나, 진행률이 멈추는 등 기능이 아예 작동하지 않는 문제가 중심이면 → **서비스 오류**
    - 결과는 나오지만 자연스러움/발음/싱크/감정/음성 일관성에 대한 불만이면 → **번역/오디오/비디오 품질**
    - 어떤 버튼을 눌러야 하는지, 어떤 방식으로 사용할 수 있는지 등 사용 방법/기능 자체를 물으면 → **기능 문의**
    - 위 기준 어디에도 뚜렷이 맞지 않거나, 내용이 너무 모호하면 → **기타 문의(분류 불가)**

    Input List:
    ${JSON.stringify(texts)}

    Output:
    Return ONLY a JSON array of objects. The order MUST match the input list exactly.
  `;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: responseSchema,
        temperature: 0.1, // Low temperature for deterministic results
      },
    });

    const jsonText = response.text;
    if (!jsonText) {
       return texts.map(t => ({ translation: t, category: '기타 문의(분류 불가)' }));
    }

    const processedList = JSON.parse(jsonText) as ProcessedTicketData[];
    
    if (Array.isArray(processedList) && processedList.length === texts.length) {
      return processedList;
    } else {
      console.warn("Mismatch in result length or format, returning fallbacks.");
      return texts.map(t => ({ translation: t, category: '기타 문의(분류 불가)' }));
    }
  } catch (error) {
    console.error("Gemini Processing Error:", error);
    // On error, return original texts with error category
    return texts.map(t => ({ translation: t, category: 'Error' })); 
  }
};

export const processTickets = async (
  texts: string[], 
  onProgress: (completed: number, total: number) => void
): Promise<ProcessedTicketData[]> => {
  const results: ProcessedTicketData[] = [];
  const total = texts.length;

  for (let i = 0; i < total; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    const processedBatch = await processBatch(batch);
    results.push(...processedBatch);
    onProgress(Math.min(i + BATCH_SIZE, total), total);
  }

  return results;
};