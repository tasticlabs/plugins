---
name: backlog
description: "Improve a project's existing tests with mutastic: work the missed mutants one `mutastic next --format=agent` at a time, writing the test each asks for and proving it with `mutastic verify`, or proposing an ignore for a person to decide, until a budget of items or minutes runs out. Use when asked to improve or strengthen a project's tests with mutastic, raise its mutation score, or work through, burn down or chip away at missed or surviving mutants or mutation-testing debt, in Java, Kotlin, Rust or Swift. Also covers setting up mutastic in CI so only new misses fail the build (`mutastic baseline`, `mutastic run --fail-on-new`), and finding out why one mutant survived (`mutastic explain`). Not for checking a change you just made: that's the mutastic skill and the gate."
argument-hint: "[items, like 10, or minutes, like 30m] [:module]"
---

# Working through missed mutants, one at a time

A project that has never been mutation tested can have hundreds of mutants no test catches.
`mutastic next` hands them over one at a time, the one most worth a test first. You work through
them: write the test the head of the queue asks for, prove it, and ask for the next. The gate
guards a task's changed lines; this works on what was missed before the task, so you change tests
only, and every fix is proved.

Don't start with a full `mutastic run` to see the whole list: the first `next` runs the mutants
itself, and each `next` after it runs only the ones still uncaught.

## Before you start

1. **The budget.** The person sets it, as a number of items (`10`) or of minutes (`30m`). An item
   is one line's mutants: what one `next` hands you. With no budget given, use 10 items, and say
   so.
2. **Where you start.** Note the commit (`git rev-parse --short HEAD`) and the time
   (`date +%s`). If `git status --porcelain` shows changes already, note those files: the review
   has to tell them from yours.
3. **A mutastic with `next`.** Every edition has it: Java and Kotlin, Rust and Swift. If the first
   `next` says `unknown command next` and exits 2, this mutastic is too old: stop, and say that
   `curl -fsSL https://mutastic.io/install.sh | sh` updates it. In a build that holds a project
   of another edition (a Rust crate inside a Gradle build, say), `next` covers the one mutastic
   picked for the directory, and it says how to point it at the other: say so in the summary.

## The loop

1. **Ask for the next item.** `mutastic next --format=agent` (with the module, if the person named
   one: `mutastic next :app --format=agent`). It exits 1 with one task, and 0 when nothing missed
   is left. The task names the mutants on one line, why it's first, a test to add, and a
   `done when` command. Work the head of the queue, or decline it: don't go looking for an easier
   one.
2. **Read the code and its tests,** then write the test, in the test class or module the task
   names. Assert what the code should do, from its documentation, its name and its callers. The
   suggested test is a start, and it pins today's value, whatever that is. One test that says what
   the line is for can catch all its mutants; you needn't write each suggestion. If today's value
   looks wrong, see [When something's unexpected](#when-somethings-unexpected): don't pin a bug.
3. **Prove it.** Run the task's `done when` command as written, every id in it:
   `mutastic verify m6cb7282e,madf99876`. Exit 0 means the tests catch each one: the item is fixed.
   Exit 1 means one is still missed: read which, and change your test. After three tries that
   don't get there, stop (see below): `next` hands the same item back, so it can't be skipped.
4. **Or decline it.** When a mutant's case can't happen in practice, or the change is one no caller
   can see, don't contrive a test. Propose ignoring it, for a person to decide, with the kind and
   a two-sentence reason: the one case where the mutant differs, and why that can't happen. The
   task's `decline` line has the command; propose each id it names:

   ```sh
   mutastic ignore m5a0bdd3e --propose --as=accepted-risk --reason="Differs only in which way the load-test wobble leans. That can't matter because its doc promises no direction."
   ```

   The kinds are `equivalent`, `unreachable`, `telemetry`, `deprecated` and `accepted-risk`. When
   a mutant could be caught only by changing production code (a `new Random()` inside the method,
   say), that's a decline too, as `accepted-risk`, with the change that would make it testable in
   the reason. A proposed mutant isn't queued again: `next` counts it as waiting on a person and
   moves on.
5. **Record it:** fixed, with its ids and the tests you added; or declined, with its ids, kind and
   reason.
6. **Check the stops below,** then go back to step 1. The task's last line says to run `next`
   again; a newer mutastic may end with `next:` lines naming the command to run: they say the same
   thing, and you can follow them.

## When to stop

- **The budget's spent.** Stop after the item that uses the last of a count. With minutes, don't
  start an item once the time's up.
- **Three declines in a row.** The head of the queue may be noise mutastic should filter, which is
  for a person to judge. A fix sets the count back to zero.
- **Nothing's left:** `next` exits 0. When proposals are all that's left, it says so, and exits 0
  too.
- **Anything unexpected,** below.

Don't stop to ask whether to go on: the budget is the person's answer.

## When something's unexpected

Stop, and say what happened, with the command and its output, when:

- `next` or `verify` exits 2, 3 or 4: a usage error or a build mutastic can't read (2), tests that
  fail with no mutant (3), or mutastic itself going wrong (4).
- **A test you wrote fails on today's code.** Either your test is wrong (fix it), or you've found
  a bug. If it's a bug, don't change the test to pass and don't fix the code: leave the test
  failing, say what it shows, and stop.
- **Three tries at one item haven't caught it.**
- `verify` passed, but the next `next` hands back the same mutant, or hands back one you proposed
  (a mutastic that old needs updating).

## Rules

- **Tests only.** Never change production code, not even to make it easier to test.
- **Every fix is proved** by its `verify`. Never report an item fixed that `verify` didn't pass.
- **Never delete, disable, skip or loosen a test,** yours included, and never add a retry: the gate
  counts the tests.
- **Never decide an ignore.** Always `--propose`. Never run `mutastic ignore` without it, or with
  `--accept` or `--remove`, never write or prune a baseline while working the backlog, and never
  edit a file in `.mutastic/` yourself: the person decides those.
- **Don't commit** unless the person asked you to. The review is a diff from where you started.
- Leave `mutastic gate check` to the gate. With only tests changed, it has nothing to hold, unless
  a test was taken away.

## The summary

When you stop, check the guardrails, then report. `git diff --stat <start>` and
`git status --porcelain` should show only test files and `.mutastic/proposals.yaml`, besides the
changes that were there before you started. If anything else changed, say so first.

Then a short summary, in this shape:

```
backlog: 3 fixed, 1 declined; stopped because the budget of 4 items is spent

Fixed
  m2e491c40                 Rates.lateFee, line 10    RatesTest#theSeventhDayIsStillFreeAndTheEighthIsCharged
  md4db94d8 and 2 more      Rates.inCredit, line 18   RatesTest#aZeroBalanceIsNotInCredit

Declined, for you to decide
  m5a0bdd3e  Rates.jitter, line 23  accepted-risk: its doc promises no direction for the wobble

Left: 2 lines with missed mutants (mutastic next --top=5 lists them)

To review
  git diff 69ecf2d                      the tests added, and nothing else
  mutastic ignore --accept m5a0bdd3e    accept a proposal, or --remove it to say it needs a test
  WindowTest pins the end day as closed: the doc says "up to end", which could mean either
```

- **Left** comes from one more `mutastic next --top=5` at the end, unless the last `next` already
  said nothing is left: its first line says how many are queued ("the first 3 of 4 lines").
- **To review** names any test that pins behaviour you weren't sure was intended, and any bug you
  found.
- In a long session, `git diff <start>` and `.mutastic/proposals.yaml` hold the record, if you
  need to rebuild it.

## Nearby requests

**"Set up mutastic in CI", "fail the build only on new problems".** A project whose score can't
reach the threshold yet fails a plain `mutastic run` on its backlog. Record the backlog once, and
fail only on misses that aren't in it:

```sh
mutastic baseline                 # writes .mutastic/baseline.yaml: every mutant no test catches now
mutastic run --fail-on-new        # in CI: passes while every miss is in the baseline
mutastic baseline --prune         # later: drops the baseline's mutants that tests catch now
```

The person asked for this, so writing the baseline is theirs to review: commit it with the CI
change, and say what it holds (how many mutants). `--fail-on-new` doesn't apply the threshold.
With a baseline, `next` offers new misses first, and the gate holds only new ones. On a pull
request, `mutastic run --since=origin/main --format=agent` checks only the branch's lines. The
[docs](https://docs.mutastic.io) have each CI's setup.

**"Why did this mutant survive?"** `mutastic explain <id>` (with the directory or module, if not
the current one) runs that one mutant's tests and says everything known of it: its card, what its
operator does, which tests reach it and what they saw, and its result in the last full run. It
exits 0 whatever the result. Then write the test, or propose the ignore, as in the loop.
