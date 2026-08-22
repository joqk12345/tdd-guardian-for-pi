---
name: tdd-guardian-roles
description: Specialist role definitions for TDD Guardian planning, test design, adversarial specification review, implementation, coverage, mutation, and final review. Load when a TDD Guardian prompt asks you to adopt or dispatch a named specialist role.
---

# TDD Guardian roles for pi

Pi runs these roles in the current agent rather than through Claude Code's `Task` tool.

When a TDD Guardian prompt names a specialist:

1. Read the matching file under `../references/roles/`.
2. Adopt its constraints, tools policy, and output contract for that stage.
3. Load every `tdd-guardian-*` skill named by the role.
4. Complete only that stage, persist the requested artifact under `.pi/tdd-guardian/`, and return its verdict.
5. Do not claim to have spawned a Claude Code subagent.

Role files:

- `tdd-planner.md`
- `tdd-test-designer.md`
- `tdd-spec-adversary.md`
- `tdd-implementer.md`
- `tdd-coverage-auditor.md`
- `tdd-mutation-auditor.md`
- `tdd-reviewer.md`

If a prompt says `AskUserQuestion`, ask in the normal pi conversation. If it says to use `Task`, execute the named role directly as described above.
