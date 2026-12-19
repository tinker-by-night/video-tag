# Copilot instructions

## User stories and feature changes

- For every request to add a feature or modify existing feature behavior, update
  [`USER_STORIES.md`](../USER_STORIES.md) in the same change. Add or revise the
  user story, preserve its priority unless the user changes it, and keep its
  regression-coverage status current.
- Do not add a user story for unrelated maintenance that does not change
  user-visible behavior.
- A **Must have** or **Nice to have** story requires strong regression-test
  coverage before its feature can be reported complete. Strong coverage means
  tests exercise every documented acceptance criterion, including relevant
  failure and boundary behavior, through the appropriate unit or workflow-level
  tests. Merely having a test with a related name is not sufficient.
- Do not report a test or feature as complete for a **Must have** or **Nice to
  have** story until its strong-coverage requirement is met and all applicable
  tests pass. If coverage is missing, partial, hanging, or failing, report the
  gap plainly; do not write missing tests unless the user asks for that work.

## Validation and completion

- Run the repository's applicable test cases for the change. Do not report a
  task as complete unless all test cases pass.
- A test command that fails, times out, hangs, skips required cases, or cannot
  be run does not satisfy this rule. Report the exact validation limitation and
  leave the task explicitly incomplete until the test suite passes.
- Run relevant type checks and builds when applicable, and report their
  results separately from test results.
