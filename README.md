# The Chosen One (Allegedly)

**Every day I let AI do my work. This is the week it stops answering.**

A story game about a real daily problem: I have work I could learn from, I hand it to AI, and then I can't explain my own work. You play Pip, who skipped every lesson, lets a brass Oracle do his job, and is mistaken for the Chosen One. After three days the Oracle goes silent, in front of everyone.

## How to play

- Walk with arrows or WASD, or tap where you want to go. **E** talks.
- Three villagers need help each day, and you have three candles.
- **Ask the Oracle:** free, instant, impressive. You learn nothing, and it starts to fail the more you rely on it.
- **Do it yourself:** costs two candles. You wire a real circuit, and you get better at it.
- **Admit you can't:** costs a little Faith.
- Each night Inquisitor Vesk asks how your work was done. Type anything. She remembers your lies.
- On the last night you face the Eighth Bell without the Oracle.

At 100 Suspicion you are exposed. At 100 Faith you are sent up the tower early. There are 4 endings.

## The twist

Skill is not a number the game gives you. If you let the Oracle do every repair, *you, the player*, never learn the circuit puzzle, and the final one is hard. Lies reset each run. Craft carries over.

## Modes

- **Story:** type something people think you can do but can't. AI turns it into your kingdom.
- **Daily Storm:** the same circuits for everyone, new each day, with a streak.
- **Workshop:** endless circuits against the clock.

## How AI is used

One serverless endpoint, `api/ai.js`, with five jobs that all return JSON:

| Job | What it does |
| --- | --- |
| weave | Turns the player's secret into a title, prophecy and nine villagers |
| oracle | Writes Pip's confident nonsense, and the claim it commits him to |
| question | Vesk picks a deed or a contradiction to press on |
| judge | Reads the player's typed answer against every earlier claim |
| chronicle | Writes the newspaper ending, then a kind note to the real player |

The AI judges words. Code decides all scores, so a strange reply can't break a run.

**Free models:** Groq `openai/gpt-oss-120b` and `openai/gpt-oss-20b`, then `qwen/qwen3.8-27b`, `llama-3.3-70b-versatile`, then Gemini Flash-Lite. If none answer, handwritten text takes over and the game still finishes.

## How puzzles are made and checked

`src/circuit.ts` generates each circuit from a seed and solves it with nodal analysis: real volts, ohms and amps, in series and parallel. Every puzzle is built from a working solution and then scrambled. Any wiring that gives the bell the right current counts as correct.

## Run it

```bash
npm install
npm run dev
```

`npm run dev` uses the handwritten text. For live AI, set `GROQ_API_KEY` (and optionally `GEMINI_API_KEY`) in Vercel, or run `vercel dev`.

## Known limits

- Free AI tiers have daily caps. Past them, text is handwritten instead of personal.
- Daily Storm streaks and best scores are stored in the browser. There is no online leaderboard.
- The game is in English only.

See [CREDITS.md](CREDITS.md).
