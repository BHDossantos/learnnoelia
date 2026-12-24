export type PracticeQuestion = {
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
};

export type PracticeRound = {
  indices: number[];
  cursor: number;
  selected: number | null;
  answers: Record<number, number>;
};

// The provider can return valid JSON with an invalid quiz structure. Never
// display an ungradeable or ambiguous question as an actual assessment.
export function validPracticeQuestions(value: unknown): value is PracticeQuestion[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 10) return false;
  return value.every((item: unknown) => {
    if (!item || typeof item !== "object") return false;
    const q = item as Partial<PracticeQuestion>;
    return typeof q.prompt === "string" && q.prompt.trim().length > 0 &&
      Array.isArray(q.options) && q.options.length === 4 &&
      q.options.every((option) => typeof option === "string" && option.trim().length > 0) &&
      new Set(q.options.map((option) => option.trim().toLowerCase())).size === 4 &&
      Number.isInteger(q.answer) && q.answer! >= 0 && q.answer! < q.options.length &&
      typeof q.explanation === "string" && q.explanation.trim().length > 0;
  });
}

export function startPractice(indices: number[]): PracticeRound {
  return { indices: [...indices], cursor: 0, selected: null, answers: {} };
}

export function choosePracticeAnswer(round: PracticeRound, choice: number, questions: PracticeQuestion[]): PracticeRound {
  const index = round.indices[round.cursor];
  if (index === undefined || round.answers[index] !== undefined ||
      !Number.isInteger(choice) || choice < 0 || choice >= (questions[index]?.options.length ?? 0)) return round;
  return { ...round, selected: choice };
}

export function checkPracticeAnswer(round: PracticeRound): PracticeRound {
  const index = round.indices[round.cursor];
  if (index === undefined || round.selected === null || round.answers[index] !== undefined) return round;
  return { ...round, answers: { ...round.answers, [index]: round.selected } };
}

export function nextPracticeQuestion(round: PracticeRound): PracticeRound {
  const index = round.indices[round.cursor];
  if (index === undefined || round.answers[index] === undefined) return round;
  return { ...round, cursor: round.cursor + 1, selected: null };
}

export function practiceSummary(round: PracticeRound, questions: PracticeQuestion[]) {
  const answered = round.indices.filter((index) => round.answers[index] !== undefined);
  const missed = answered.filter((index) => round.answers[index] !== questions[index]?.answer);
  return { total: round.indices.length, answered: answered.length, correct: answered.length - missed.length, missed };
}
