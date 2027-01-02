# Recall

**An AI agent that remembers what "kal pakka" really means.**

Recall helps small shops that sell on credit follow up on unpaid bills. It remembers every promise, excuse and
payment with [Hindsight](https://hindsight.vectorize.io/), then suggests who to message, call or visit today, and who
to leave alone. The shopkeeper approves every message.

[Live site](https://recall-payment-agent.vercel.app) ·
[Try to fool it](https://recall-payment-agent.vercel.app/#desk/fool) ·
[How we use Hindsight](docs/HINDSIGHT.md) ·
[Deploy it](DEPLOY.md)

![Fool Recall: the AI without memory accepts a second "kal pakka". Recall points out that 18 December was missed and asks for half today.](docs/images/fool-recall.png)

*The same excuse, sent to two copies of the same AI. Only the second one has a memory. These replies are live, not scripted.*

## The problem

> "Friday pakka." "Kal pakka." "Month end, pakka."

Every shop that sells on credit hears these. Reminder apps answer them all with the same text. But the owner knows that
one customer pays in two halves, another only picks up the phone, and a third has cash after the Saturday bazaar. That
knowledge lives in one person's head, and it is lost on a busy day.

Recall keeps it, and uses it.

## See it in 60 seconds

| | Do this | What you see |
| --- | --- | --- |
| 1 | **Fool Recall**: say "Friday pakka bhai", skip a day, then say "Kal pakka" | One AI believes you again. The other remembers Friday. |
| 2 | **Customers**, then **Ramesh Agarwal** | The Pakka Meter: what his promises have really been worth |
| 3 | **Add customer**, **Try a sample chat**, **Read this chat** | A Hinglish chat becomes promises, payments and missed dates |
| 4 | **Daily round**, **Start today's round** | 15 identical reminders become 6 messages, 2 calls, 2 visits and 7 people left alone |

## What makes it different

### The Pakka Meter

Other tools record a promise. Recall tells the owner how far to trust it: did money come after past promises, how late,
and how much? It is counted from the customer's record, not guessed by AI, and only the owner sees it.

![The Pakka Meter on Hawa for Ramesh: 2 of 4 promises brought money, about 8 days late and half of it. Below it, a suggested instalment plan.](docs/images/pakka-meter.png)

### WhatsApp chat in, memory out

Nobody wants to type in years of promises. Paste an exported chat, in English, Hindi or Hinglish. Recall finds the
promises, payments and reasons, and works out which promised days went by. Nothing is saved until the owner ticks it.

![A WhatsApp chat turned into eight dated events, each with a tick box: promises, a missed date, a reason and a payment.](docs/images/whatsapp-import.png)

### It keeps learning

- **Each customer:** advice changes with every promise, payment and missed date
- **The shop:** it learns which approach gets paid in which situation, and uses that for new customers, with no names shared
- **The owner:** change a draft once, and the next drafts follow your greeting, language and length

## Memory is the product

Take Hindsight away and Recall is one more reminder app. It uses all three operations:

| Operation | What Recall does with it | Code in `backend/memory.py` |
| --- | --- | --- |
| **Retain** | Saves each promise, reply, payment and message, tagged to its customer | `retain` |
| | Saves how the owner rewrites drafts, and how well each approach has worked | `retain_edit`, `retain_lesson` |
| **Recall** | Brings back one customer's history before a message is written | `recall`, `records` |
| | Brings back the owner's wording and what works in the shop | `recall_shop` |
| **Reflect** | Works out what a history means, and answers the owner's questions | `analyse`, `reflect` |
| | Sums up what it has learned about the shop and the owner's style | `learned` |
| | Writes the suggestion itself if Groq fails | `recommend` |

Every memory is tagged `customer:<id>`, so one customer's history never reaches another. Shop lessons hold only a
situation, an approach and a result. There is more in [docs/HINDSIGHT.md](docs/HINDSIGHT.md).

To watch it learn with nothing scripted, open **Watch it learn** and press **Run live**. It teaches a new Hindsight memory
one customer's history, step by step, and asks for advice along the way.

## How it works

```mermaid
flowchart LR
  A[WhatsApp chat, voice or typing] --> B[Ledger, saved online for each shop]
  B -->|retain| H[(Hindsight)]
  B --> D{Plain rules: message, call, visit or wait?}
  D --> G[Groq writes a draft]
  H -->|recall and reflect| G
  G --> C{Code checks the draft}
  C -->|rejected, with the reason| G
  C -->|passed| O[Owner edits and approves]
  O -->|retain| H
```

**The AI writes. Code checks. The owner decides.** In testing, the AI drafted a 2% discount nobody had approved, asked for
money by a date that had passed, and said an invoice was attached when it was not. Better prompts were not enough, so
[`backend/recommend.py`](backend/recommend.py) now rejects those drafts and asks again, with the reason.

- **Who to contact** is decided by plain rules in [`frontend/src/round.js`](frontend/src/round.js), so nobody is chased before the day they promised
- **Dates and words** from a chat always come from the chat itself, never from the model
- **Groq limits** are handled by moving to the next model. If no AI is available, Recall uses fixed rules and says so on screen

| Part | Built with |
| --- | --- |
| Website | React 19, Vite, Motion |
| Server | Python, FastAPI |
| Memory | Hindsight |
| AI models | Groq: `gpt-oss-120b`, then `qwen3.8-27b` and `gpt-oss-20b` |
| Hosting | Vercel |

## Run it yourself

You need Python 3.12, Node 22.12 or newer, and keys for [Hindsight](https://ui.hindsight.vectorize.io) and
[Groq](https://groq.com/). Without keys, the website still runs on fixed rules.

**Server**

```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env    # add your keys here, never in Git
uvicorn app:app --reload
```

**Website**, in a second terminal

```bash
cd frontend
npm install
npm run dev
```

Open the address it prints and choose **See the demo**. Click the shop name at the bottom left, then press
**Sync memory** once. The demo shop takes about two minutes.

**Tests**, with no keys needed

```bash
cd backend && pip install httpx && python test_app.py && python test_accounts.py
```

```bash
cd frontend && npm test
```

## Honest limits

- **The demo shop is invented**, with its customers and amounts. The AI and the memory are real.
- **Sign-in needs setting up** ([how](DEPLOY.md)). With it, each shop has its own memory that no other account can reach.
- **Bills are saved online once you sign in**, with a copy on the device. Changes made without internet wait there and go up later. Without sign-in they stay in one browser.
- **Deleting a customer erases their bills and their records in Hindsight.** Messages the owner edited stay, because Recall learns writing style from them.
- **The game says which replies you are getting.** If the server is not connected, it uses lines written in advance.
- **The slider in Watch it learn uses fixed rules.** *Run live* uses Hindsight.
- **The Pakka Meter needs history.** With one or two promises it is a hint, not a verdict.
- **Groq's free plan is small**, about 100 requests a day for each model.
- **A payment after a message is not proof** that the message caused it.

Each shop's customers and bills are saved online and backed up every night. Recall installs on a phone like an app, and on Android it takes exported chats straight from WhatsApp's share menu.

**Next:** a one-week trial with a real shopkeeper.

## Team

Built for HackwithHyderabad 4.0 by Rayyan Shaikh, Madhulika, Aryan UBale and Rekha Sree.
