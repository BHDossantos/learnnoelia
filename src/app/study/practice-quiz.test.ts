import { describe, expect, it } from "vitest";
import {
  checkPracticeAnswer, choosePracticeAnswer, nextPracticeQuestion,
  practiceSummary, startPractice, validPracticeQuestions, type PracticeQuestion,
} from "./practice-quiz";

const questions: PracticeQuestion[] = [
  { prompt: "Which is a cell organelle?", options: ["Nucleus", "Glass", "Sand", "Paper"], answer: 0, explanation: "A nucleus is a cell organelle." },
  { prompt: "Which gas do plants take in?", options: ["Oxygen", "Nitrogen", "Carbon dioxide", "Helium"], answer: 2, explanation: "Plants use carbon dioxide during photosynthesis." },
];

describe("generated practice self-check", () => {
  it("rejects invalid question banks instead of rendering a misleading grade", () => {
    expect(validPracticeQuestions(questions)).toBe(true);
    expect(validPracticeQuestions(null)).toBe(false);
    expect(validPracticeQuestions([])).toBe(false);
    expect(validPracticeQuestions([{ ...questions[0], answer: 4 }])).toBe(false);
    expect(validPracticeQuestions([{ ...questions[0], answer: 0.5 }])).toBe(false);
    expect(validPracticeQuestions([{ ...questions[0], options: ["A", " a ", "B", "C"] }])).toBe(false);
    expect(validPracticeQuestions([{ ...questions[0], explanation: "" }])).toBe(false);
  });

  it("requires a selection, prevents skipping unchecked answers and locks a checked choice", () => {
    const initial = startPractice([0, 1]);
    expect(checkPracticeAnswer(initial)).toBe(initial);
    expect(nextPracticeQuestion(initial)).toBe(initial);
    expect(choosePracticeAnswer(initial, 4, questions)).toBe(initial);
    const chosen = choosePracticeAnswer(initial, 1, questions);
    expect(chosen.answers).toEqual({});
    const checked = checkPracticeAnswer(chosen);
    expect(checked.answers).toEqual({ 0: 1 });
    expect(choosePracticeAnswer(checked, 0, questions)).toBe(checked);
    expect(checkPracticeAnswer(checked)).toBe(checked);
    const advanced = nextPracticeQuestion(checked);
    expect(advanced.cursor).toBe(1);
    expect(advanced.selected).toBeNull();
  });

  it("reports correct answers and retries only missed questions in a fresh round", () => {
    let round = startPractice([0, 1]);
    round = nextPracticeQuestion(checkPracticeAnswer(choosePracticeAnswer(round, 1, questions)));
    round = nextPracticeQuestion(checkPracticeAnswer(choosePracticeAnswer(round, 2, questions)));
    expect(practiceSummary(round, questions)).toEqual({ total: 2, answered: 2, correct: 1, missed: [0] });
    round = startPractice(practiceSummary(round, questions).missed);
    expect(round.indices).toEqual([0]);
    expect(round.answers).toEqual({});
    round = checkPracticeAnswer(choosePracticeAnswer(round, 0, questions));
    expect(practiceSummary(round, questions)).toEqual({ total: 1, answered: 1, correct: 1, missed: [] });
  });
});
