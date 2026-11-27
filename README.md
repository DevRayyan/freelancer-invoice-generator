<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/invoice-logo-light.svg">
    <img src="public/brand/invoice-logo.svg" alt="Freelancer Invoice" width="360">
  </picture>
</p>

<p align="center"><strong>Make a clean invoice in a minute and save it as a PDF. Free, no sign-up, and it runs in your browser.</strong></p>

<p align="center">
  <a href="https://devrayyan.github.io/freelancer-invoice-generator/"><strong>Live demo</strong></a> ·
  <a href="https://devrayyan.github.io/freelancer-invoice-generator/#sample">Open with a sample invoice</a> ·
  <a href="https://github.com/DevRayyan/freelancer-invoice-generator/issues">Report an issue</a>
</p>

Freelancers on Fiverr, Upwork and local clients often type invoices into Word or Excel and fix the totals by hand. Freelancer Invoice does the maths, lays out a clean invoice, and gives you a PDF. Your details are saved in your browser, so the next invoice takes seconds.

**Try it:** [open the demo with a sample invoice](https://devrayyan.github.io/freelancer-invoice-generator/#sample), change anything, and press **Save as PDF**.

## What you get

| Area | What it does |
|---|---|
| **Live preview** | The invoice builds on the right as you type. On a phone, switch between Edit and Preview |
| **PDF** | **Save as PDF** downloads the file straight away, drawn in Google Sans with real, selectable text (you can copy the IBAN), and named after the invoice number, for example `Invoice INV-003.pdf`. Long invoices continue on more pages. If an invoice has characters the PDF font cannot draw, such as Urdu script, the browser print dialog opens instead |
| **Money you can trust** | Totals are worked out in whole cents, so they never drift. Percent or flat discount, then tax, with the total in words |
| **Currencies** | PKR, USD, EUR, GBP, AED, SAR, INR, CAD and AUD |
| **Your branding** | Upload a logo and pick one of six colours, or any colour you like. A very pale colour is darkened so the white table header stays readable. You can also ask the chat: say *change the colour* and it shows the palette, say *make it green* and it just does it, then it asks if you want to download the PDF |
| **Remembers you** | Your details, payment info and the draft are saved in this browser. **New invoice** keeps them, clears the client and items, and counts the number up (INV-009 becomes INV-010) |
| **Fill it by chatting (optional)** | Describe the job in English or Roman Urdu, for example *Ali Traders ko logo design ka 15000 ka bill banao*, and the assistant fills in the client, items, prices, tax, discount, currency and dates. Keep chatting to change things. The chat is saved in your browser, so it survives a reload, and the last 12 exchanges go with every new message so it remembers the context. It also understands `$1k` (USD), `2 lakh`, the colour change above, and the commands *clear the invoice*, *new invoice* and *download it as PDF*. If something is missing, such as the issue date, it asks first. Everything it returns is checked before it touches the form |
| **AI help (optional)** | Rewrite an item line to read professionally, and write the email that sends the invoice, a payment reminder, or a thank-you note. The AI only uses what is on the invoice |

## How it works

- The PDF is built in the browser with [jsPDF](https://github.com/parallax/jsPDF), which is loaded only when you save. Latin subsets of Google Sans are embedded, so the PDF matches the site without adding a 5 MB font.
- Everything runs in the browser. There is no backend and no account. The draft is kept in `localStorage`.
- Money is stored and added as integer cents in [`src/lib/invoice.ts`](src/lib/invoice.ts). Discounts are capped so a total can never go below zero.
- The amount in words, for example *Sixty-eight thousand four hundred rupees only*, comes from [`src/lib/words.ts`](src/lib/words.ts).
- The AI features call [Groq](https://groq.com) with `openai/gpt-oss-120b`. The prompts forbid inventing amounts, dates or bank details. If there is no key, the AI features are hidden and the rest works.
- The chat assistant answers in JSON. [`src/lib/assistant.ts`](src/lib/assistant.ts) checks every field before it is applied: dates must be real, numbers plain and non-negative, currencies from the list, and unknown fields are ignored. The logo is never sent to the AI.

## Tech stack

- React 18, TypeScript and Vite 5
- Tailwind CSS 3 with Google Sans
- Groq chat completions for the optional AI help
- jsPDF for the PDF
- Vitest, with tests for the maths, dates, invoice numbers, amount in words and the chat assistant's validation

## Run it locally

You need Node.js 18 or newer. A Groq API key from [console.groq.com/keys](https://console.groq.com/keys) is only needed for the AI buttons.

```bash
git clone https://github.com/DevRayyan/freelancer-invoice-generator.git
cd freelancer-invoice-generator
npm install
cp .env.example .env
```

Put your key in `.env`:

```
VITE_GROQ_API_KEY=gsk_...
VITE_GROQ_MODEL=openai/gpt-oss-120b
```

```bash
npm run dev      # start the app
npm test         # run the tests
npm run build    # type-check and build to dist/
npm run deploy   # build and publish to the gh-pages branch
```

## A note on the API key

This is a static site, so any `VITE_` value is compiled into the JavaScript that visitors download. Anyone can read it. That is fine for a demo, but if you fork this:

- use your **own** key and set a spend limit in the Groq console, and
- for a real product, put the key behind a small server or serverless function instead.

## Project structure

| Path | Contents |
|---|---|
| `src/lib/invoice.ts` | The invoice model, totals, dates, invoice numbers and saved drafts |
| `src/lib/words.ts` | Amount in words |
| `src/lib/pdf.ts` | Draws the invoice PDF and downloads it |
| `src/lib/pdfFonts.ts` | The embedded Google Sans subsets (generated by `scripts/make-pdf-fonts.mjs`) |
| `src/lib/assistant.ts` | The chat assistant: prompt, and checking and applying its answer |
| `src/lib/ai.ts` | Prompts for the item rewrite and the email drafts |
| `src/lib/groq.ts` | Groq client |
| `src/components/` | Header, editor, preview and AI writer |
| `scripts/make-logo.mjs` | Builds the logo SVGs, with the wordmark converted to outlines |
| `scripts/deploy.mjs` | Publishes `dist/` to GitHub Pages |

## Not tax or legal advice

Check the tax rate and the wording your client or country needs before you send an invoice.

## License

[MIT](LICENSE)
