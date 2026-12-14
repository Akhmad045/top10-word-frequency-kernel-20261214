# Fastest Top-10 Word Frequency Sprint in Node

[![Bounty](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![Rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/Akhmad045/top10-word-frequency-kernel-20261214/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![Reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/Akhmad045/top10-word-frequency-kernel-20261214/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the make.fun bounty [Fastest Top-10 Word Frequency Sprint in Node](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636):
the ten most frequent lowercase words of the input text, least CPU wins.

`main.ts` (Node.js 22, standard library only) reads the only file in
`/input` and writes `<word> <count>` lines to `/output/<id>.out`, count
descending then word ascending. It makes one byte pass over the input
with no per-occurrence strings for common word lengths: words up to 3
letters count in a direct array indexed by a bijective base-27 packing,
words of 4–11 letters pack exactly into a double (27^11 < 2^53) and
count in a growing open-addressing table compared on the exact packing,
and longer words count in a `Map` keyed by the word itself — so hash
collisions, `constructor`, counts past 65,535 and 3,000-letter words
sharing long prefixes are all counted exactly. Inputs whose sampled
average word length is very high take a native latin1 split plus `Map`
path instead. Selection reads the 10th-highest count off a histogram,
then materialises only the words above it and the lexicographically
smallest words tied at it, comparing tied words byte-wise before
building any string.

Verified against the kit examples, synthetic versions of every hidden
test shape described in the rules (88k distinct, all-tied, few distinct,
1–2 letter, long shared-prefix words), edge cases and randomised fuzz
against a reference counter.

Referral code: `4g7knchf`
