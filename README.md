# Sketch to mockup

Draw a rough wireframe and an AI designs the real thing behind your pencil lines.

Boxes, squiggles and crosses become a navigation bar, a hero, a signup form, cards and pictures, designed in place within a second or two of lifting the pencil. Your sketch stays on top like tracing paper, and you can switch it off. The arrows flip the whole page between three looks, and a note on any box ("signup for a yoga studio, ask for phone") steers what the AI makes there.

It is an experiment, and a small, complete example of an app built on the [db3 framework](https://db3.ai/framework).

[![Deploy to db3](https://db3.ai/deploy-button.svg)](https://db3.ai/deploy?repo=github.com/steve-obrien/sketch-mockup-ai)

## How it works

1. **The sketch stays vector.** Each stroke is read in the browser as soon as it ends (`shared/sketch.ts`): a closed loop is a box, an X inside a box is an image, a squiggle is text (a tall one is a heading), and two or more thin boxes inside a box make a form. Boxes nest inside the smallest box around them, which gives a layout tree with exact positions and your notes.
2. **The AI designs one section at a time.** When you pause in a section, only that section's part of the tree is sent (`server/design/generateSection.ts`). The AI returns HTML with Tailwind classes and must keep every drawn box exactly where you drew it.
3. **Results stream back.** `POST /api/designs/:id/generate` answers with JSON lines. Each section is sent, and saved, the moment it is finished, so the page fills in without polling.
4. **Mockups are safe HTML.** The server strips scripts and handlers and builds just the CSS each section uses with Tailwind (`server/design/compileTailwind.ts`). Each section is shown in a sandboxed frame with scripts off, under the SVG pencil layer.
5. **Versions are three looks.** A look is a set of colours, fonts and corner radius (`shared/directions.ts`). Version N of every section uses look N, so the whole page changes together. A page brief lets the AI suggest three looks that suit it. Other looks are designed only when you flip to them.
6. **The database is the source of truth.** The design, its strokes, looks and every generated section are saved (`server/models/Design.ts`), so a refresh brings everything back.

## What it uses from the db3 framework

- `App` for configuration, logging and health checks.
- `ActiveRecord` models and generated migrations for designs.
- The `Ai` service for every model call, which records each request and applies rate limits.
- The `db3` command line tool for migrations and the server build.

## Deploy it on db3

Click **Deploy to db3** above. Sign in to db3 (or create an account), paste an OpenAI key when it asks, and press Deploy. db3 gives you your own copy of this code, a MariaDB database and a public address. Nothing runs on your computer. `db3.app.json` tells db3 how to run the app and which variables to ask for.

## Run it locally

You need Node.js 24 and MariaDB.

```sh
npm install
cp .env.example .env   # set the DB_* values and STUDIO_OPENAI_API_KEY
npm run db:migrate
npm run dev
```

Open http://localhost:5173 and press **Load sample sketch**, or draw.

- **P** pencil, **B** box, **V** select (drag to move a box and everything in it)
- **S** cycles Sketch / Both / Design
- **← →** switch look
- **⌘Z** undo, **Backspace** delete the selected shape

Without `STUDIO_OPENAI_API_KEY` you can still draw, but the AI cannot design anything. The model is set in `server/config.ts`.

## Tests

```sh
npm test
```

Tests use real MariaDB databases they create and drop (`TEST_DB_*` in `.env`). Only the AI call is replaced with a fake.

## Not built yet

- Resize handles, zoom and pan, and a phone artboard beside the desktop one.
- Accounts. There is no login, so run it locally rather than on a public address.
- Export to HTML, and handing a design to a coding AI.
- Sending a picture of the sketch to the AI. The framework's text and structured calls take text today, and the layout tree already carries the geometry.

The framework packages are in `vendor/`, packed from the framework repository, until the matching versions are published on npm.
