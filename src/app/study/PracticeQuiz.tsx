"use client";

import { useState } from "react";
import {
  checkPracticeAnswer,
  choosePracticeAnswer,
  nextPracticeQuestion,
  practiceSummary,
  startPractice,
  type PracticeQuestion,
} from "./practice-quiz";

export function PracticeQuiz({ questions }: { questions: PracticeQuestion[] }) {
  const allIndices = questions.map((_, index) => index);
  const [round, setRound] = useState(() => startPractice(allIndices));
  const index = round.indices[round.cursor];
  const question = index === undefined ? undefined : questions[index];
  const summary = practiceSummary(round, questions);

  if (!question) {
    return (
      <section className="card space-y-3" aria-label="Practice quiz result">
        <h2 className="text-xl font-semibold">Practice complete</h2>
        <p role="status" className="font-medium">{summary.correct} of {summary.total} correct</p>
        <p className="text-sm text-ink-500">This is a self-check from your notes, not a recorded course grade.</p>
        <div className="flex flex-wrap gap-2">
          {summary.missed.length > 0 && (
            <button type="button" className="btn-primary" onClick={() => setRound(startPractice(summary.missed))}>
              Retry {summary.missed.length} missed {summary.missed.length === 1 ? "question" : "questions"}
            </button>
          )}
          <button type="button" className="btn-ghost" onClick={() => setRound(startPractice(allIndices))}>
            Restart all questions
          </button>
        </div>
      </section>
    );
  }

  const checked = round.answers[index] !== undefined;
  return (
    <section className="card space-y-4" aria-label="Practice quiz">
      <p role="status" className="text-sm text-ink-500">Question {round.cursor + 1} of {summary.total}</p>
      <fieldset disabled={checked} className="space-y-3">
        <legend className="font-semibold">{question.prompt}</legend>
        {question.options.map((option, choice) => (
          <label key={choice} className="flex cursor-pointer items-start gap-3 rounded-xl border border-black/10 p-3 dark:border-white/15">
            <input
              type="radio"
              name={`practice-choice-${index}`}
              checked={round.selected === choice}
              onChange={() => setRound((previous) => choosePracticeAnswer(previous, choice, questions))}
              className="mt-1 shrink-0"
            />
            <span>{option}</span>
          </label>
        ))}
      </fieldset>
      {!checked ? (
        <button
          type="button" className="btn-primary" disabled={round.selected === null}
          onClick={() => setRound(checkPracticeAnswer)}
        >
          Check answer
        </button>
      ) : (
        <>
          <div className="rounded-xl border border-brand-500/30 p-3 text-sm" role="status">
            <p className="font-semibold">{round.answers[index] === question.answer ? "Correct!" : "Not quite."}</p>
            <p>Correct answer: {question.options[question.answer]}</p>
            <p className="mt-2 text-ink-500">{question.explanation}</p>
          </div>
          <button
            type="button" className="btn-primary"
            onClick={() => setRound(nextPracticeQuestion)}
          >
            {round.cursor + 1 === summary.total ? "See result" : "Next question"}
          </button>
        </>
      )}
    </section>
  );
}
