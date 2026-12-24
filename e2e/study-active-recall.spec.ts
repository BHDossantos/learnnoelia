import { test, expect } from "./fixtures";

const questions = [
  { prompt: "Which is a cell organelle?", options: ["Nucleus", "Glass", "Sand", "Paper"], answer: 0, explanation: "A nucleus is a cell organelle." },
  { prompt: "Which gas do plants take in?", options: ["Oxygen", "Nitrogen", "Carbon dioxide", "Helium"], answer: 2, explanation: "Plants use carbon dioxide during photosynthesis." },
];

test("study tools recovers from offline and provides active recall without revealing the key", async ({ page }) => {
  let requests = 0;
  await page.route("**/api/study-tools", async (route) => {
    requests++;
    if (requests === 1) {
      await route.fulfill({ status: 503, json: { offline: true } });
      return;
    }
    await route.fulfill({ status: 200, json: { output: "quiz", data: { questions } } });
  });
  await page.goto("/study");
  await page.getByPlaceholder("Paste your notes, transcript, or a chapter here…").fill(
    "A nucleus is a cell organelle. Plants use carbon dioxide during photosynthesis.",
  );
  await page.getByRole("button", { name: /Practice quiz/ }).click();
  const generate = page.getByRole("button", { name: "Generate", exact: true });
  await generate.click();
  const offline = page.getByText("Study-tools generation isn't connected", { exact: false });
  await expect(offline).toBeVisible();
  await generate.click();
  await expect(offline).toHaveCount(0);
  await expect(page.getByText("Question 1 of 2", { exact: true })).toBeVisible();
  await expect(page.getByText(/Correct answer:/)).toHaveCount(0);
  await expect(page.getByText(questions[0].explanation, { exact: true })).toHaveCount(0);
  const check = page.getByRole("button", { name: "Check answer", exact: true });
  await expect(check).toBeDisabled();
  await page.getByRole("radio", { name: "Glass", exact: true }).check();
  await expect(check).toBeEnabled();
  await check.click();
  await expect(page.getByText("Not quite.", { exact: true })).toBeVisible();
  await expect(page.getByText("Correct answer: Nucleus", { exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Nucleus", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Next question", exact: true }).click();
  await expect(page.getByText("Question 2 of 2", { exact: true })).toBeVisible();
  await expect(page.getByText(/Correct answer:/)).toHaveCount(0);
  await page.getByRole("radio", { name: "Carbon dioxide", exact: true }).check();
  await check.click();
  await page.getByRole("button", { name: "See result", exact: true }).click();
  await expect(page.getByText("1 of 2 correct", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Retry 1 missed question", exact: true }).click();
  await expect(page.getByText("Question 1 of 1", { exact: true })).toBeVisible();
  await expect(page.getByText(/Correct answer:/)).toHaveCount(0);
  await page.getByRole("radio", { name: "Nucleus", exact: true }).check();
  await check.click();
  await page.getByRole("button", { name: "See result", exact: true }).click();
  await expect(page.getByText("1 of 1 correct", { exact: true })).toBeVisible();
});
