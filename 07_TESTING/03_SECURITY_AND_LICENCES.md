# Security and licence check

The builder checked this, not an outside reviewer.

## Security

| Area | Evidence |
|---|---|
| One team cannot read another | One access check in `src/server/book.ts`; integration and browser tests |
| Passwords | scrypt; only a hash of each session token is stored; attempts are rate limited |
| Cross-site requests | Forged request refused in a browser test |
| Script injection | Content policy uses a per-request nonce and contains no `unsafe` rule; tested |
| Private links | 192-bit random, replaceable, marked `noindex` and `no-referrer` |
| Uploads | Receipt type is read from the file itself, with a size limit |
| Exports | Cells that a spreadsheet could run as formulas are neutralised; tested |
| Secrets | None in the repository. `.env.example` holds names only |

**Residual risks**
- Anyone who is forwarded a family link can see that family's balance until the treasurer replaces it.
- A dishonest treasurer can still enter false records. Second approval and reconciliation make that easier to notice, not impossible.
- No off-site backup exists until you set one up. See `../09_DOCUMENTATION/03_OPERATIONS.md`.

## Licences
Read from `package-lock.json`.

- **Runtime:** MIT, Apache-2.0, ISC, BSD-3-Clause and 0BSD; OFL-1.1 for the two fonts; CC-BY-4.0 for browser data in `caniuse-lite`.
- **LGPL-3.0:** only in the optional `sharp` image library that Next.js can install. Dueline does not use Next.js image resizing. Used unmodified as a separate library, it should not affect your own code.
- **Development only:** also MPL-2.0, Python-2.0, BlueOak and CC0. These tools are not shipped.

No copied proprietary code or design was used. This is a reading of licence names, not legal advice.
