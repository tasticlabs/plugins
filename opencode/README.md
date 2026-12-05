# opencode-mutastic

[mutastic](https://mutastic.io) for [opencode](https://opencode.ai): mutation testing for Java, Kotlin,
Rust and Swift, checked while the agent is still in the code. It plants small bugs in the lines a task changed,
and the gate holds "done" until the tests catch them, handing the agent the test to write for
each one it misses.

```sh
opencode plugin opencode-mutastic        # for this project
opencode plugin opencode-mutastic -g     # for every project
```

It needs [mutastic](https://docs.mutastic.io/getting-started/install/) 1.0.0 or later, and a project
in git that mutastic reads (Java or Kotlin built with Gradle or Maven, Rust built with Cargo, or
Swift built with SwiftPM or Xcode); anywhere else it stays out of the way. The docs say
more: [mutastic for opencode](https://docs.mutastic.io/agents/other-agents/).

`/mutastic-backlog` works through the project's backlog of missed mutants one `mutastic next` at a
time, writing tests only, until the budget you give it runs out: `/mutastic-backlog 10` for ten
items, `/mutastic-backlog 30m` for half an hour.
