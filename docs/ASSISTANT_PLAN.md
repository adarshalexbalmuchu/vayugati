# Assistant plan: conversational, cached, cheap (3 Dec 2026)

Status: plan only. Nothing here is built yet. Owner decides each phase.

## Why

The owner's point (3 Dec 2026): the "chatbot" does not chat, it obeys orders. It turns a message into one to three map actions plus a one-line reply (limit 280 characters) and never states a figure itself; figures come back as cards built in the browser. Follow-ups work only by accident, and the reply format is at its size limit (adding one small action made every request fail with "compiled grammar is too large").

## Fine-tuning: not an option

Training Haiku on our data is not available (the only Claude fine-tuning found was Claude 3 Haiku on Amazon Bedrock, now past its end of life) and would also be wrong for us: the model would remember figures loosely and could not name a source. Our rule is that every figure is a published fact with its source. So the data is read at answer time, never learned.

## What it costs today (measured 3 Dec 2026, claude-haiku-5-5, $0.10 / $0.50 per million tokens)

- About 7,800 input tokens per question with only two layers described; the real site sends all layers (up to 32,000 characters), so more.
- Cache reads and writes: zero. Nothing is marked cacheable, and the layer list sits in the user message.
- Output: about 70 tokens. Cost is almost all input.
- About $0.001 per question now (about $1 per 1,000). The real cost problem is not money. It is the 100 questions per hour shared limit, the in-process limit state on one Render instance, and speed.

## Best route

### 1. Answer from lookups, not from memory (the core change)
Replace the single structured reply with tool calls the server runs itself (Messages API tool use, `tool_choice` auto):
- Lookup tools: `district_facts`, `rank_districts`, `groups_in_district` (tribes, castes), `wells_in_district`, `place_info`, `river_info`. Each returns a short plain text with the figure and its source, taken from the data we already ship in `ingest/app/jh_pack/`.
- Map tools: `set_layers`, `go_to`, `zoom`, `follow_water`, `style_layers`. They return "queued" and the server passes the list to the browser as today.
- This removes the grammar size limit (small tools instead of one large reply format), so new abilities become new tools.
- Answers become real sentences (limit raised from 280 to about 700 characters), with the map moving only when it helps.

### 2. Figures stay published facts (guard)
Because the model now writes the sentence, check it in code before returning:
- Every number in the reply must appear in a tool result from that same turn, or the number is removed and the card shown instead.
- Replies carry the source name from the tool result.
- General background (what fluoride is, how a district is named) is allowed only if labelled "General background" and contains no figures. No health advice (existing rule).
- Test: a fixed set of questions where the model is tempted to guess (figures we do not hold: arsenic, rain, air quality) must refuse plainly.

### 3. Conversation
- Browser already sends the last 6 turns; raise to 10 and send the districts and layers mentioned so "and in Dumka?" resolves.
- Keep the answer card list in the transcript so "show me more" works.
- Optional later: stream the reply as it is written (server-sent events) so the first words appear in about a second.

### 4. Prompt caching (cost and speed)
- Move the layer list out of the user message into the cached system part, after the fixed instructions. The per-turn text (map state, question) goes last.
- One cache breakpoint after the fixed part, plus automatic caching of the growing conversation.
- Use the 1-hour cache lifetime: traffic is sparse, so the 5-minute lifetime would go cold between questions.
- Haiku 5.5 caches prefixes from 512 tokens, so our 8,000 are well above the minimum.
- Log `cache_read_input_tokens` on every call and show it in `/health`; a zero across repeated questions means something is changing the start of the prompt.
- Expected: input cost about a tenth for the fixed part, and faster first words.

### 5. Answer cache (cost and load)
- Remember the finished reply for first-turn questions, keyed by: normalised question, open district, layers on, data version (the code commit). About 500 entries, 24 hours.
- Suggestion buttons and repeat questions then cost nothing and answer instantly. Cache hits do not use the visitor's hourly allowance.
- Never cached: follow-ups (they depend on the conversation).

### 6. Model settings
- Set effort explicitly to `low` (Haiku 5.5 defaults to `medium` and thinks by default); look-ups and routing do not need deep thinking. Confirm on the evaluation that answers do not get worse.
- `max_tokens` about 700; keep the one retry.

### 7. Load and limits
- Make the endpoint asynchronous (the async client) so waiting for the model does not hold one of the server's limited worker threads.
- Cap simultaneous model calls (about 8); extra visitors get "busy, try again in a moment" instead of a hang.
- Timeouts: 25 seconds per call, two retries (already two attempts).
- Limits: today 20 per visitor per hour and 100 shared per hour. At about $0.001 per question, 600 shared per hour would cost under $1 an hour at worst. Owner to choose the numbers.
- Limit counters live in server memory (one instance). Fine now; needs a shared store only if the server is ever scaled to several copies.

### 8. Test before and after (do this first)
- Collect about 40 real questions, including the poor ones pasted on 1 Dec 2026 and the suggestion buttons.
- For each, record: right figure, source named, no invented figure, right map action, answered in plain sentences.
- Run before changing anything (baseline), then after each phase. A phase that makes a score worse is reverted.
- Real model calls cost about $0.001 each, so a full run of 40 is a few cents.

## Order

1. Baseline question set and scorer (no change to the product).
2. Prompt caching and effort `low` (small change, measurable, no behaviour change).
3. Answer cache and async/limits.
4. Lookup tools and the number guard (the large change), behind the same endpoint.
5. Longer conversation memory and the rename ("Ask the map" or similar).
6. Optional: streaming replies.

## Open decisions for the owner

- Name on screen: "Map assistant" is now wrong as a description of a command box; once it chats, keep "Map assistant" or pick another.
- Hourly limits (see 7).
- Whether general background (clearly labelled, no figures) is allowed at all.

## Risks

- Two model calls per question when a lookup is needed (about twice the time). Answered by caching, `low` effort and the answer cache; streaming later if still slow.
- A model-written sentence can misstate a figure; the number guard in 2 is the defence and needs its own tests.
- The change must keep the district rule, the no-air-readings rule and the ISRM position unchanged.
