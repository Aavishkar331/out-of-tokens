# Out of Tokens

**Your robot does exactly what you say. Every word costs a token.**

## The real problem

Every day I tell an AI what to do. It does exactly what I said, which is never what I meant. I explain again, and again, and then I hit my limit. This game is that day.

You are stuck in bed on exam morning. You can't move. You can only type to a robot, and it takes every word literally. "Bring coffee" sends it straight through a fire, because you never said to avoid the fire.

## How to play

Type what you want and press Enter. Use any words, in any language.

- Each word costs 1 token. Words over 8 letters cost more, and gluing words together does not help.
- The robot never fixes your sentence. If you leave something out, you find out what.
- You get one pool of tokens for the whole run. Run out and you start over.

## Modes

- **Story:** seventeen handmade levels across five places (bedroom, playground, forest, river, exam day), 74 tokens for all of them. Finished areas can be replayed on their own. Add `?open` to the URL to jump to any level. There is one more, if you find it.
- **Daily:** the same three rooms for everyone, new each day, with one shared pool and a streak.
- **Endless:** 30 tokens, new rooms forever. Each room pays back a little.

## The twist

It is prompt golf. The skill you practise is the real one: before you press send, ask what you left out.

## How AI is used

The AI is the control scheme. `api/plan.js` gives a language model the room and a list of moves (walk, go, take, drop, give, throw, use, light, open, hit, jump, act, wait) and ways to move (run, crawl, jump), and it picks the moves from the player's sentence:

```
"sneak past him, grab my laptop, no fire"
-> give laptop to you | avoid fire | quiet
```

It understands slang, other languages and made-up shorthand like `~fire key->door notes->me`, but it is told to do only what was said: never help, never complete, never warn. The game never shows the moves it picked: you watch the robot and work out what you forgot to say.

The AI never decides what happens. `src/sim.ts` runs the program with fixed rules, so the same plan always gives the same result. Temperature is 0. Every message is sent to the model, nothing is cached.

**Free models:** Groq `openai/gpt-oss-120b`, then `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`, then Gemini Flash-Lite. If none answer, a small offline parser takes over for simple sentences.

## How rooms are made and checked

Story rooms are handmade. Daily and Endless rooms are built by `src/rooms.ts` from parts: fire, locked door, sleeping roommate, chicken, lookalike items. Each one is simulated before you see it. It must be solvable, and removing any single word group from the solution must make it fail, so every room needs all of it.

## Scoring

Story and Daily: your score is the tokens you used, fewer is better. Endless: each room has a par, and three stars at or under it, two within 3 tokens, one after that. Your score is how many rooms you clear.

## Run it

```bash
npm install
npm run dev
```

`npm run dev` uses the offline parser. For the AI, set `GROQ_API_KEY` (and optionally `GEMINI_API_KEY`) in Vercel, or run `vercel dev`.

## Leaderboard

`api/board.js` keeps the best score per player in Redis (Upstash, free plan) for Daily, Story and Endless. A player is a random id in the browser, plus the name they type. Without a database the game works and the board says it is asleep.

## Known limits

- Leaderboard scores are checked for sane values, not replayed on the server, so a determined cheater could fake one.
- Free AI tiers have daily caps. Past them you get the offline parser, which only knows simple English.
- Scores and streaks are stored in your browser. There is no online leaderboard.

See [CREDITS.md](CREDITS.md).
