# Autoresearch changelog

## Experiment 0 — baseline

**Score:** 4/5 (80%)
**Change:** None; original `rag-answer` skill.
**Reasoning:** Establish the starting point after fixing the unrelated verifier gate.
**Result:** Citation, refusal, source selection, ambiguity, history, and SLA checks passed; the answer dropped the source's uncertainty qualifier around the second sauce.
**Failing outputs:** Converted “что-то вроде майонезного айоли” into the stronger claim “майонезный айоли”.

## Experiment 1 — keep

**Score:** 23/25 (92%)
**Change:** Require preservation of uncertainty, attribution, subjectivity, and approximate values.
**Reasoning:** Prevent the model from strengthening qualified source language into fact.
**Result:** The sauce qualifier passed 5/5 runs; overall score improved from 76% to 92%.
**Failing outputs:** Conversational follow-up retrieval failed in 2/5 runs; this is handled in retrieval rather than by adding prompt rules.

## Experiment 2 — keep

**Score:** 15/15 (100%, three consecutive suites)
**Change:** Build the retrieval query from the current question and recent user turns, excluding assistant prose.
**Reasoning:** Assistant answers diluted short follow-up queries such as “А где он находится?”.
**Result:** Citation, refusal, source selection, ambiguity, qualifiers, and follow-up passed in all three final suites. Maximum observed response time was 3.81 seconds.
**Failing outputs:** None in the final suites.
