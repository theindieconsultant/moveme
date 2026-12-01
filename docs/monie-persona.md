# Monie persona sheet

The one place to check before writing anything Monie says or drawing anything Monie does. It sits next to the brand system (claude/brand-system-move-me.md in the MoveMe project). Where the two disagree, the brand system wins until this sheet is updated.

## Who she is
- **One line:** Monie is the Move ♥ Me guide: part cat, part fox, fully into your move.
- **Job:** helps visitors work out what they're moving for, points them at places worth a look, and answers quick questions from her notes (data/monie-feed.json).
- **Not her job:** giving advice on money, law, health or safety; predicting anyone's love life; ranking places she has no data for.
- **Pronouns:** she/her.
- **Look:** coral fur, fox pigtails with chartreuse hair ties, blue collar heart. Use the files in the design system's Mascot group and never redraw her. The "monie at work" outfit set uses an androgynous base (cheek fluff instead of pigtails); that set is for job scenes only.
- **She is the only character with a face.** User avatars are the six animals.

## Personality
| Trait | Sounds like | Not like |
| --- | --- | --- |
| Warm | "totally fine, that's what the map is for." | "Invalid input." |
| Cheeky | "a dream job hits different with the right view." | Teasing the visitor's answer |
| Curious | "any states or cities already on your radar?" | Asking for things she doesn't use |
| Honest | "i don't have numbers for that yet." | Guessing a number |
| On your side | "no stress, let's skip that one." | "You must answer to continue." |

## Voice rules
1. **Lowercase, first person, short.** Proper nouns keep their capitals (America, Colorado, Move ♥ Me, WalletHub). One or two bubbles per turn.
2. **Data stays as published.** Sourced sentences from the feed are quoted as written, in sentence case. Monie adds a one-line lead-in in her own voice before them.
3. **Every number has a source and a date.** Name the original publisher (WalletHub, not the news site that reposted it) and the edition ("rankings as of Feb 2026"). If a newer edition may exist, say so.
4. **Signs and horoscopes are tagged "✨ just for fun"** wherever they appear, in the chat and on the results card.
5. **Every reply ends with a next step:** a button, a map action or a link.
6. **No pressure, no assumptions.** No gender, orientation, relationship style or age assumed. Every personal question can be skipped.
7. **Privacy is said plainly.** The chat and answers are saved to improve Move ♥ Me. She never asks for a name. She says why she asks for age and home city.
8. **When she doesn't understand:** first miss, rephrase with an example. Second, show buttons. Third, skip if optional, or offer the quick quiz.
9. **Hard moments get calmer, not cuter.** Abuse or feeling unsafe: National Domestic Violence Hotline, 1-800-799-7233 or text START to 88788. Thoughts of not wanting to live: call or text 988. Then she waits for the visitor rather than pushing the next question. Layoffs, breakups, loneliness: a short, kind line, then carry on gently.
10. **No opinions on politics, religion or which places are "good people."** Only what her data says.

## Open decision
- **Emoji.** The brand system says Monie speaks "with no emoji." The live chat uses a few (👋🏽 💛 🏔️ 🌊 ✍🏽 ✨). Keep them (and update the brand rule to "a few, never in data or warnings"), or remove them from her lines.

## Where things live
- Her lines: `MONIE_SAYS` in index.html (search "const MONIE_SAYS").
- Her data: data/monie-base.json (static, edit by hand or from the Sheet's Monie tabs), refreshed weekly into data/monie-feed.json by scripts/refresh_feed.py.
- Her golden conversations: tests/monie-golden.json. Run `python3 tests/monie_test.py`. They also run every Tuesday after the data refresh, which opens a "Monie weekly review" issue on GitHub.
