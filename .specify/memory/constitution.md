<!--
SYNC IMPACT REPORT
Version change: 1.0.0 → 1.1.0
Modified principles: N/A — no existing principle redefined
Added sections:
  - VI. Working Software Every Iteration (new principle)
  - Quality Gates: added "Runtime smoke verification" row
Rationale: Multiple "completed" tasks passed their test suites yet produced a
  non-bootable app (database never initialized, migration assets missing from
  the build, dev-server CSP blank screen, wrong PTY launcher). Root cause: tests
  mocked away the real startup/wiring path and nothing launched the actual app.
  Principle VI closes that gap — green tests are necessary but not sufficient.
Templates requiring updates:
  - .specify/templates/plan-template.md ✅ Constitution Check references this file dynamically — no change needed
  - .specify/templates/spec-template.md ✅ no change needed
  - .specify/templates/tasks-template.md ✅ per-story checkpoints + notes updated to require running-app verification
Deferred TODOs: None
-->

# Easy Agents Constitution

## Core Principles

### I. Code Quality

Every line of code MUST be clean, readable, and maintainable. Code is written once
but read many times — clarity is never optional, and complexity must always be
justified.

- All code MUST pass configured linting, formatting, and static-analysis checks
  before merge.
- Functions and modules MUST have a single, clearly defined responsibility (SRP).
- Magic numbers, unexplained logic, and dead code are PROHIBITED.
- Naming MUST be self-documenting; comments explain *why*, never *what*.
- Pull requests MUST be scoped to a single logical change; omnibus PRs are
  PROHIBITED.
- New abstractions MUST NOT be introduced speculatively — solve the problem at hand.

### II. Test-First Development (NON-NEGOTIABLE)

Tests MUST be written and confirmed failing before implementation begins. The
Red-Green-Refactor cycle is mandatory — shipping untested code is a constitution
violation regardless of deadline pressure.

- Every new feature or bug-fix MUST have a corresponding test authored first.
- Tests MUST be observed to fail before implementation and pass after; "green from
  the start" tests are invalid and MUST be investigated.
- Test code is production code: it MUST meet the same quality and readability
  standards as source code.
- Skipped or disabled tests MUST include a linked issue and a removal condition;
  indefinitely skipped tests are PROHIBITED.

### III. Comprehensive Test Coverage

Testing is layered: unit tests verify logic in isolation, integration tests verify
component contracts, and end-to-end tests verify complete user journeys. All three
layers MUST be present for any non-trivial feature.

- Unit test coverage on new code MUST reach a minimum of 80%.
- Contract tests MUST be written for every public API endpoint or inter-service
  interface before the endpoint ships.
- Integration tests MUST cover the happy path and at least one failure path per
  user story.
- Flaky tests MUST be fixed or removed within one sprint — silencing them with
  retries or skips is PROHIBITED.

### IV. User Experience Consistency

Every user-facing surface MUST follow established patterns. Inconsistency erodes
trust and raises cognitive load — predictability is a feature, not a nicety.

- UI components, error messages, and interaction flows MUST reuse existing patterns
  before a new pattern is introduced.
- Any new UX pattern MUST be documented in the design system before it ships.
- Error states MUST be informative (what went wrong), actionable (what the user can
  do), and tonally consistent across the product.
- Accessibility (WCAG 2.1 AA minimum) is a REQUIRED constraint for all user-facing
  features, not a post-launch concern.

### V. Performance by Design

Performance requirements are first-class constraints, not post-release
optimizations. Every feature MUST define and validate its performance budget
before shipping.

- Response time targets MUST be specified in the feature spec under Success
  Criteria (e.g., p95 latency ≤ X ms).
- Performance regressions detected in CI MUST be treated as build-breaking
  failures.
- Database queries MUST be reviewed for N+1 patterns and missing indexes before
  merge.
- Resource-intensive operations (bulk data loads, heavy computation, large
  allocations) MUST be profiled and benchmarked as part of the implementation plan.

### VI. Working Software Every Iteration (NON-NEGOTIABLE)

A passing test suite is necessary but NEVER sufficient. Every iteration MUST
produce an application that actually launches and performs the delivered
behavior when run the way a user runs it. "Green tests, broken app" is a
constitution violation — the running artifact, not the test report, is the
definition of done.

- Each user story MUST be verified by launching the real application and
  exercising the story end-to-end through its actual entry point (UI, CLI, or
  API) before it is marked complete — automated tests alone NEVER satisfy this.
- Tests MUST NOT mock, stub, or bypass the application's own startup and wiring
  path (database initialization, migration runs, IPC/route/handler
  registration, dependency composition) in a way that lets a non-bootable build
  pass. At least one automated test per feature MUST exercise the real
  initialization path end-to-end.
- Runtime assets required at execution time (migrations, schema/SQL files,
  static bundles, icons, config) MUST be verified present and loadable in the
  actual build output — BOTH the development run AND the packaged artifact — not
  merely in source. Asset-bundling is part of the feature, not an afterthought.
- The application MUST boot cleanly on a fresh environment (no pre-existing
  state) with zero unhandled errors in the console/log as part of every story's
  acceptance.
- Swallowing startup or wiring failures (empty `catch` blocks around
  composition/initialization code, silent fallbacks) is PROHIBITED. Such
  failures MUST surface loudly and fail the boot.

## Development Standards

All contributors MUST adhere to the following baseline practices across every
feature cycle:

- **Branching**: Feature work MUST live on a dedicated branch; direct commits to
  `main` are PROHIBITED.
- **Code Review**: Every PR requires at least one approval from a peer who was not
  the primary author.
- **CI Gate**: Linting, formatting, type-checking, and the full test suite MUST
  pass in CI before merge.
- **Dependencies**: New dependencies MUST be justified in the PR description;
  trivial utility functionality MUST NOT become a dependency.
- **Documentation**: Public APIs and significant architectural decisions MUST be
  documented inline or in `/docs` before the PR merges.

## Quality Gates

The following measurable gates MUST pass for a feature to be considered shippable.
Any gate failure MUST block merge; exceptions require documented rationale in the
PR and a follow-up issue created before the merge proceeds.

| Gate | Threshold | Enforcement |
|---|---|---|
| Unit test coverage (new code) | ≥ 80% | CI required |
| Linting / formatting / type-check | 0 errors | CI required |
| Contract tests | 100% of new endpoints covered | CI required |
| Integration tests | Happy path + ≥ 1 failure path per story | PR review |
| Performance budget | p95 latency within spec target | CI benchmark |
| Accessibility audit | WCAG 2.1 AA, 0 critical violations | PR review |
| Runtime smoke verification | App launches and the story works end-to-end in both the dev run and the packaged build, with 0 unhandled startup errors | Per-story acceptance |
| Peer code review | ≥ 1 approval from non-author | PR merge gate |

## Governance

This constitution supersedes all other development guidelines and team conventions.
Any practice that conflicts with these principles MUST be resolved in favor of the
constitution.

**Amendment Procedure**:
1. Propose the change in a dedicated PR with a written rationale.
2. The PR MUST remain open for at least 48 hours to allow team review.
3. Amendment requires consensus (unanimous approval from all active maintainers).
4. On approval: bump the version per the semantic rules below, update
   `LAST_AMENDED_DATE`, and propagate changes to all dependent templates.

**Versioning Policy**: Semantic versioning applies — MAJOR for principle removals
or redefinitions, MINOR for new sections or materially expanded guidance, PATCH
for clarifications and wording fixes.

**Compliance Review**: Constitution compliance MUST be verified at every PR review.
Violations MUST be flagged and resolved before merge; repeated violations from the
same contributor warrant a team process discussion.

**Version**: 1.1.0 | **Ratified**: 2026-06-19 | **Last Amended**: 2026-06-19
