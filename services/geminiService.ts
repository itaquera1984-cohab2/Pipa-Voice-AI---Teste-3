import { GoogleGenAI, Type } from "@google/genai";
import { Student } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const analyzeReadingFluency = async (
  steps: [string, string, string], 
  ppm: number,
  contextoSimulado: string = ""
): Promise<{ report: string; classification: string; longPauseDetected: boolean }> => {
  try {
    const defaultContext = "O aluno deve ler palavras simples, pseudopalavras e um texto curto adequado à sua faixa etária.";
    const referenceContext = contextoSimulado.trim() ? contextoSimulado : defaultContext;

    const prompt = `
      Atue como um especialista em avaliação de fluência leitora (padrão CAED/alfabetização).
      
      CONTEXTO DE REFERÊNCIA (Simulado/Prova Base):
      "${referenceContext}"

      Analise o seguinte circuito de leitura de um aluno com base no contexto de referência acima:
      
      1. LEITURA DE PALAVRAS ISOLADAS:
      "${steps[0]}"
      
      2. LEITURA DE PSEUDOPALAVRAS (Decodificação):
      "${steps[1]}"
      
      3. LEITURA DE TEXTO CONECTADO:
      "${steps[2]}"
      
      DADOS QUANTITATIVOS (Do Texto):
      - Velocidade: ${ppm} PPM
      
      DIRETRIZES DE CLASSIFICAÇÃO (OBRIGATÓRIAS):

      1. IDENTIFICAÇÃO DE SOLETRAÇÃO (NÍVEL 2):
      - Se o áudio contiver a enunciação de letras individuais seguidas ou não da palavra (ex: 'C-A-S-A' ou 'C... A... S... A...'), o aluno deve ser OBRIGATORIAMENTE classificado como 'Nível 2'.
      - Mesmo que ele acerte todas as letras da palavra, se houve soletração, ele não é Nível 1 (pré-leitor), ele já iniciou a decodificação alfabética.

      2. IDENTIFICAÇÃO DE SILABAÇÃO (NÍVEL 3):
      - Se o áudio contiver a emissão de sons por sílabas (ex: 'CA-SA', 'BO-NE-CA'), com pausas rítmicas entre elas, o aluno deve ser classificado como 'Nível 3'.
      - Diferencie a silabação da leitura hesitante (Nível 4). Na silabação, o esforço é na junção fonética.

      3. REGRA DE SILÊNCIO E PAUSA:
      - Pausas silenciosas ou tentativas frustradas de decodificação superiores a 4 segundos entre os fonemas confirmam o status de 'Requer Apoio Pedagógico' (longPauseDetected = true).

      CATEGORIAS OFICIAIS:
      - "Nível 1": Aluno não identifica nenhuma palavra ou apenas letras isoladas (Pré-leitor).
      - "Nível 2": Demonstra SOLETRAÇÃO (letras isoladas) ou lê pouquíssimas palavras.
      - "Nível 3": Demonstra SILABAÇÃO (sílabas isoladas) ou lê mais de 10 palavras.
      - "Nível 4": Lê as listas e iniciou a leitura do texto, mas com muitas pausas/hesitações (PPM entre 20 e 50).
      - "Leitor Iniciante": Lê o texto com poucas pausas, mas sem entonação (PPM 50 a 80).
      - "Leitor Fluente": Leitura fluida, respeitando pontuação e com PPM acima de 80.

      CRITÉRIO DE COMPARAÇÃO:
      Compare a transcrição do áudio (o que o aluno leu) com o CONTEXTO DE REFERÊNCIA (o que ele deveria ler). 
      Avalie a precisão (palavras lidas corretamente vs. erros/omissões).

      SAÍDA DE DADOS:
      Retorne ESTRITAMENTE um JSON com os campos:
      - report: Uma BREVE JUSTIFICATIVA PEDAGÓGICA (ex: 'O aluno demonstrou soletração rítmica em 60% das palavras apresentadas').
      - classification: A categoria oficial identificada.
      - longPauseDetected: Booleano indicando se houve pausas > 4 segundos.
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            report: { type: Type.STRING },
            classification: { type: Type.STRING },
            longPauseDetected: { type: Type.BOOLEAN }
          },
          required: ["report", "classification", "longPauseDetected"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    return {
      report: result.report || "Não foi possível gerar a análise.",
      classification: result.classification || "Nível 1",
      longPauseDetected: !!result.longPauseDetected
    };
  } catch (error) {
    console.error("Error analyzing fluency:", error);
    return {
      report: "Erro ao conectar com a IA. Verifique sua conexão ou tente novamente.",
      classification: "Nível 1",
      longPauseDetected: false
    };
  }
};

export const generateClassAnalysis = async (
  className: string,
  students: Student[]
): Promise<string> => {
  try {
    const evaluated = students.filter(s => s.ppm > 0);
    
    if (evaluated.length === 0) return "Não há dados suficientes para gerar um parecer da turma.";

    // Summarize data to send to AI to save tokens/complexity
    const summary = evaluated.map(s => `- Aluno: ${s.name}, Nível: ${s.status}, PPM: ${s.ppm}`).join("\n");
    const counts = evaluated.reduce((acc, s) => {
      acc[s.status] = (acc[s.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const prompt = `
      Atue como um coordenador pedagógico sênior.
      Analise os dados consolidados da turma "${className}":
      
      Total Avaliados: ${evaluated.length}
      Distribuição: ${JSON.stringify(counts)}
      
      Lista Detalhada:
      ${summary}
      
      Gere um PARECER TÉCNICO DA TURMA (Máx 200 palavras) contendo:
      1. **Visão Geral**: Qual o perfil predominante da sala?
      2. **Pontos de Atenção**: Quais alunos ou grupos precisam de intervenção imediata?
      3. **Estratégia Coletiva**: Sugira 2 atividades para a turma toda baseadas no nível médio.
      
      Use tom profissional e acolhedor.
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
    });

    return response.text || "Não foi possível gerar o parecer da turma.";

  } catch (error) {
    console.error("Error generating class analysis:", error);
    return "Erro ao conectar com a IA para análise de turma.";
  }
};

export const detectEarlyPattern = async (
  transcript: string
): Promise<{ pattern: 'Soletração' | 'Silabação' | 'Nenhum'; confidence: number }> => {
  try {
    const prompt = `
      Analise a seguinte transcrição de áudio de uma criança em fase de alfabetização:
      "${transcript}"

      Identifique se o padrão de leitura é predominantemente:
      1. "Soletração": Enunciação de letras individuais (ex: C-A-S-A).
      2. "Silabação": Emissão de sons por sílabas (ex: CA-SA).
      3. "Nenhum": Leitura de palavras inteiras ou padrão não identificado.

      Retorne um JSON com:
      - pattern: "Soletração", "Silabação" ou "Nenhum".
      - confidence: Um valor de 0 a 100 representando o grau de confiança na detecção.
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            pattern: { type: Type.STRING, enum: ["Soletração", "Silabação", "Nenhum"] },
            confidence: { type: Type.NUMBER }
          },
          required: ["pattern", "confidence"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    return {
      pattern: (result.pattern as any) || "Nenhum",
      confidence: result.confidence || 0
    };
  } catch (error) {
    console.error("Error detecting early pattern:", error);
    return { pattern: "Nenhum", confidence: 0 };
  }
};
