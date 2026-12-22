<p align="center">
  <a href="https://therobotdidnot.live"><img src="docs/banner.png" alt="Out of Tokens. A burnt robot stands in a fire." width="100%"></a>
</p>

<h1 align="center">Out of Tokens</h1>

<p align="center">
  <b>Your robot does exactly what you say. Every word costs a token.</b><br><br>
  <a href="https://therobotdidnot.live"><b>▶ Play it: therobotdidnot.live</b></a><br><br><a href="https://www.youtube.com/watch?v=6pcqiN56Kv8"><b>Watch the 70 second demo</b></a><br><br>
  <sub>Backup link: <a href="https://the-chosen-one-five.vercel.app">the-chosen-one-five.vercel.app</a></sub>
</p>

<p align="center"><img src="docs/play.gif" alt="The robot walks into a fire, then a river, then loses the homework to a dog" width="560"></p>

## The real problem

Every day I tell an AI what to do. It does exactly what I said, which is never what I meant. I explain again, and again, and then I hit my limit. This game is that day.

You are stuck in bed on exam morning and can only type to a robot. "Bring coffee" sends it straight through a fire, because you never said to avoid the fire.

## How to play

Type what you want and press Enter. Any words, any language.

| You type | What happens |
|---|---|
| `bring coffee` | It walks straight through the fire. |
| `light the honey` | It sets your honey on fire. |
| `please could you kindly go and get my...` | You run out of tokens mid-sentence. |

- A word costs 1 token. Words over 8 letters cost more, and gluing words together does not help.
- The robot never fixes your sentence. Leave something out, and you find out what.
- One pool of tokens for the whole run. When it is empty, you start the area again, or the whole story.

<table>
  <tr>
    <td><img src="docs/forest.png" alt="Forest level with a sleeping bear and bees"></td>
    <td><img src="docs/river.png" alt="River level with a boat"></td>
  </tr>
  <tr>
    <td><img src="docs/exam.png" alt="Exam day level with a fire, a locked door and a sleeping roommate"></td>
    <td><img src="docs/out-of-tokens.png" alt="Red screen: Out of tokens"></td>
  </tr>
</table>

## Modes

| Mode | What it is |
|---|---|
| **Story** | 17 handmade levels in five areas, 74 tokens for all of them |
| **Daily** | The same three rooms for everyone, new each day, with a streak |
| **Endless** | Start with 30 tokens. New rooms forever, and each one pays a little back |
| **?** | There is one more, if you find it |

Judging? Add `?open` to the URL to jump to any level.

## The twist

It is prompt golf. The skill you practise is the real one: before you press send, ask what you left out.

## How the AI is used

The AI is the control scheme. Without it there is no game.

```mermaid
flowchart LR
  A["You type anything"] --> B["Language model<br>picks the moves"]
  B --> C["Game rules<br>decide what happens"]
  C --> D["You watch<br>what you forgot"]
  D --> A
```

`api/plan.js` gives a language model the room and a list of moves: walk, go, take, drop, give, throw, use, light, open, hit, jump, act and wait, plus ways to move like run and crawl. It picks the moves from your sentence:

```
"sneak past him, grab my laptop, no fire"
-> give laptop to you | avoid fire | quiet
```

- **It understands** slang, other languages and shorthand like `~fire key->door notes->me`.
- **It must not help.** An early version told the AI that the roommate wakes up if he hears a noise, so it started sneaking on its own. Now it is never told what is dangerous.
- **It cannot invent a win.** `src/sim.ts` runs the moves with fixed rules, so the same plan always ends the same way.
- **Nothing is cached.** Every message goes to a live model.

**Free models, in order:** Groq `openai/gpt-oss-120b`, Groq `qwen/qwen3.8-27b`, Gemini Flash-Lite, Groq `openai/gpt-oss-20b`. If none answer, a small offline parser takes over for simple sentences, and the robot says so.

## How the puzzles are checked

Story levels are handmade. Daily and Endless rooms are built by `src/rooms.ts` from parts: fire, locked door, sleeping roommate, chicken, lookalike items. Each room is simulated before you see it. It must be solvable, and leaving out any part of the solution must make it fail.

## Scoring

- **Story and Daily:** tokens used. Fewer is better.
- **Endless:** rooms cleared. Each room has a par and up to three stars.
- Scores save to an online leaderboard under the name you pick at the start.

## Built with

TypeScript, Vite and canvas on the front. Vercel functions, Groq, Gemini and Upstash Redis on the back.

| File | What it does |
|---|---|
| `src/sim.ts` | The rules of the world, and what a word costs |
| `src/rooms.ts` | Levels, and the room generator |
| `src/view.ts` | Drawing and animation |
| `src/main.ts` | Modes, screens, scores |
| `api/plan.js` | Sentence in, robot moves out |
| `api/board.js` | Leaderboard |

## Run it

```bash
npm install
npm run dev
```

This uses the offline parser. For the AI, set `GROQ_API_KEY` (and optionally `GEMINI_API_KEY`) and run `vercel dev`. The leaderboard needs an Upstash Redis database connected to the project. Without one, the game still works.

## Known limits

- Free AI plans have daily caps. Past them you get the offline parser, which only knows simple English.
- Smaller backup models sometimes misread unusual shorthand.
- Leaderboard scores are checked for sane values, not replayed on the server, so a determined cheater could fake one.

## Credits

Made by [Aavishkar](https://github.com/Aavishkar331) for LARPATHON 2026. Pixel art and music from the CC0 Ninja Adventure pack by Pixel-Boy and AAA. Everything else is in [CREDITS.md](CREDITS.md).
