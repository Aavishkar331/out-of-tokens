# Out of Tokens

**Your robot does exactly what you say. Every word costs a token.**

## The real problem

Every day I tell an AI what to do. It does exactly what I said, which is never what I meant. I explain again, and again, and then I hit my limit. This game is that day.

You are stuck in bed on exam morning. You can't move. You can only type to a robot, and it takes every word literally. "Bring coffee" sends it straight through a fire, because you never said to avoid the fire.

## How to play

Type what you want and press Enter. Use any words, in any language.

- Each word costs 1 token. Words over 8 letters cost more.
- The robot never fixes your sentence. If you leave something out, you find out what.
- Every room has a par. Clear it, then try to say it in fewer.

## Modes

- **Story:** ten handmade rooms.
- **Daily:** the same three rooms for everyone, new each day, with a streak.
- **Endless:** 30 tokens, new rooms forever. Each room pays back a little.

## The twist

It is prompt golf. The skill you practise is the real one: before you press send, ask what you left out.

## How AI is used

The AI is the control scheme. `api/plan.js` asks a language model to compile the player's sentence into a tiny program:

```
"sneak past him, grab my laptop, no fire"
-> give laptop to you | avoid fire | quiet
```

It is told to act as a strict compiler: never help, never complete, never warn. The game shows what it understood, so a mistake is never a mystery.

The AI never decides what happens. `src/sim.ts` runs the program with fixed rules, so the same plan always gives the same result. Temperature is 0 and answers are cached.

**Free models:** Groq `openai/gpt-oss-120b`, then `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`, `llama-3.3-70b-versatile`, then Gemini Flash-Lite. If none answer, a small offline parser takes over for simple sentences.

## How rooms are made and checked

Story rooms are handmade. Daily and Endless rooms are built by `src/rooms.ts` from parts: fire, locked door, sleeping roommate, chicken, lookalike items. Each one is simulated before you see it. It must be solvable, and removing any single word group from the solution must make it fail, so every room needs all of it.

## Scoring

The score is the tokens in your winning attempt. Three stars at or under par, two within 3 tokens of it, one after that.

## Run it

```bash
npm install
npm run dev
```

`npm run dev` uses the offline parser. For the AI, set `GROQ_API_KEY` (and optionally `GEMINI_API_KEY`) in Vercel, or run `vercel dev`.

## Known limits

- Free AI tiers have daily caps. Past them you get the offline parser, which only knows simple English.
- Scores and streaks are stored in your browser. There is no online leaderboard.

See [CREDITS.md](CREDITS.md).
