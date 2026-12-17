# Team tasks

Three small, real jobs. Each one touches different files, so nobody's work clashes.
Pick one each. Do it yourself: a judge may ask you about it.

| Task | What you do | File | Tools |
| --- | --- | --- | --- |
| 1. Excuses | Teach Recall real excuses it misses | `frontend/src/whatsapp.js` and its test | Browser, or Node to run the test |
| 2. Memory | Explain how Recall uses Hindsight (required for submission) | `docs/HINDSIGHT.md` | Browser |
| 3. Testing | Play with the live site on your phone and report what you find | `docs/TEST-REPORT.md` | Phone and browser |

## Before you start

1. Accept the invitation to this repository from your email or GitHub notifications.
2. Sign in to GitHub **as yourself**. Work done in the browser is then counted under your name.

Using Git on your own computer instead? Set the email that is on your GitHub account, or the commit will not show
as yours:

    git config user.name "Your Name"
    git config user.email "your-github-email"

## How to send your work (no install needed)

1. Open the file on GitHub and press the pencil. For a new file, use **Add file**, then **Create new file**, and type
   the full name, such as `docs/HINDSIGHT.md`.
2. Make your change, then press **Commit changes**.
3. Write a short message saying what you did. Choose **Create a new branch** and start a pull request.
4. Ask a teammate to read it and merge it.

## Task 1: excuses

Without AI, Recall spots excuses with a word list called `EXCUSE` in `frontend/src/whatsapp.js`.

1. Ask two people who sell on credit, or your family, what customers really say. Collect five excuses.
2. Add the key words to `EXCUSE`, with `|` between them. Use words that only appear in excuses, not common ones like "hai".
3. Add one line for each excuse near the end of `frontend/src/whatsapp.test.mjs`, above the last line:

       assert.equal(readByRules([{ date: today, sender: 'customer', text: 'YOUR EXCUSE HERE' }])[0]?.type, 'reply')

4. If you have Node, check it: `node frontend/src/whatsapp.test.mjs` should print "WhatsApp checks passed."

## Task 2: how we use Hindsight

Read "How Recall uses Hindsight" in the README and open `backend/memory.py`. Then write `docs/HINDSIGHT.md` in your own
words, about one page:

- What goes wrong for a shopkeeper when the AI has no memory?
- What do retain, recall and reflect each do in Recall? Give one example of each from the app.
- What did you see when you played Fool Recall with and without memory? Add a screenshot.

## Task 3: test report

Use the live site on your phone. Do not enter real customers. In `docs/TEST-REPORT.md`, write for each test what you did,
what you expected and what happened, with your phone model and browser:

- Fool Recall: play it three times, with three different kinds of excuse
- Add customer: try the sample WhatsApp chat
- Daily round: read every message. Would you send it?
- Anything confusing, slow, badly translated or cut off

Report problems honestly. A bug we know about is better than one a judge finds.

## Rules

- Never commit `.env`, passwords or keys.
- Never add a real customer's name, number or chat.
- One task, one pull request.
