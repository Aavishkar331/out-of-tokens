# The Chosen One (Allegedly)

**Every day I let AI do my work. This is the week it stops answering.**

A story game about a real daily problem: I have work I could learn from, I hand it to AI, and then I can't explain my own work. You play Pip, who skipped every lesson, lets a brass Oracle do his job, and is mistaken for the Chosen One. After three days the Oracle goes silent, in front of everyone.

## How to play

- Walk with arrows or WASD, or tap where you want to go. **E** talks.
- Three villagers need help each day, and you have three candles.
- **Ask the Oracle:** free, instant, impressive. You learn nothing, and it starts to fail the more you rely on it.
- **Do it yourself:** costs two candles. You play a real task about your own secret, and you learn real things from it.
- **Admit you can't:** costs a little Faith.
- Each night Inquisitor Vesk asks how your work was done. Type anything. She remembers your lies.
- On the last night you face the Eighth Bell without the Oracle.

At 100 Suspicion you are exposed. At 100 Faith you are sent up the tower early. There are 4 endings.

## The twist

Skill is not a number the game gives you. The final trial tests the same real skill as the week's jobs. If you let the Oracle do them all, *you, the player*, never saw the answers. Lies reset each run. Craft carries over.

## Modes

- **Story:** type something people think you can do but can't. AI builds the villagers, the jobs and the final trial around that exact skill. Say cooking and you get split stews. Say Kubernetes and you get crashing container ships.
- **Daily Storm:** the same secret for everyone, new each day, with a streak.
- **Circuit Workshop:** endless circuits against the clock.

## How AI is used

One serverless endpoint, `api/ai.js`, with eight jobs that all return JSON:

| Job | What it does |
| --- | --- |
| weave | Finds the skill inside the player's secret, then writes a title, prophecy and nine villagers who need that skill |
| facts | Writes true and false claims for **Strike the lies** |
| steps | Writes a real task, in order, with traps, for **Catch the next step** |
| lesson | Tamsin teaches one true thing before a job |
| oracle | Writes a confident answer for Pip, with a boast he will have to defend |
| question | Vesk picks a deed or a contradiction to press on |
| judge | Reads the player's typed answer against every earlier claim |
| chronicle | Writes the newspaper ending, then a kind note to the real player |

The AI judges words. Code decides all scores, so a strange reply can't break a run.

**Free models:** Groq `openai/gpt-oss-120b` first, then `qwen/qwen3.8-27b`, `llama-3.3-70b-versatile`, `openai/gpt-oss-20b`, then Gemini Flash-Lite. If none answer, the game says so and plays a handwritten story about electronics.

## The minigames

- **Strike the lies:** the Oracle makes claims about your subject, one at a time. Strike the false ones and let the true ones pass. You always see why. It is practice at catching an AI that sounds sure.
- **Catch the next step:** steps of a real task fall in three lanes. Stand under the one that comes next.
- **Wire the bell:** real circuits, used when the secret is electronics and in the Workshop.

## How puzzles are made and checked

Claims and steps come from the model with a low temperature and are checked for shape before play: a claim set needs both true and false items, and a task needs at least four different steps. Every claim shows the right answer afterwards. The model can still be wrong, which is rather the point of the game.

Circuits in `src/circuit.ts` are built from a working solution, scrambled, and solved with nodal analysis in real volts, ohms and amps. Any wiring that gives the bell the right current counts.

## Run it

```bash
npm install
npm run dev
```

`npm run dev` uses the handwritten text. For live AI, set `GROQ_API_KEY` (and optionally `GEMINI_API_KEY`) in Vercel, or run `vercel dev`.

## Known limits

- Free AI tiers have daily caps. Past them, you get the handwritten story instead of your own.
- Daily Storm streaks and best scores are stored in the browser. There is no online leaderboard.
- The game is in English only.

See [CREDITS.md](CREDITS.md).
