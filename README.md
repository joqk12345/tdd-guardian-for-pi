# TDD Guardian for pi

A git-installable [pi package](https://pi.dev/packages) port of [xiaolai/tdd-guardian-for-claude](https://github.com/xiaolai/tdd-guardian-for-claude). It provides strict TDD workflows, test-lane gates, coverage merging, mutation testing guidance, critical-path thresholds, adversarial specification review, and red receipts.

## Pi resources

- **Extension**: blocks stale `git commit`/`git push` Bash calls through pi's `tool_call` event and runs enabled task-completion gates after `agent_end`.
- **11 prompt templates**: `/tdd-guardian-init`, `/tdd-guardian-workflow`, `/tdd-guardian-plan`, `/tdd-guardian-design-tests`, `/tdd-guardian-implement`, `/tdd-guardian-gate`, `/tdd-guardian-probe`, `/tdd-guardian-status`, `/tdd-guardian-audit-coverage`, `/tdd-guardian-audit-mutation`, and `/tdd-guardian-review`.
- **10 skills**: policy, lane selection, test matrices, tooling catalog, coverage, mutation, review, initialization, workflow, and specialist roles.
- **Tool**: `tdd_guardian_receipt` records and verifies red-test evidence without needing to know the installed package path.

## Install

From a GitHub repository containing this package:

```bash
pi install git:github.com/YOUR_NAME/tdd-guardian-for-pi
```

Try a checkout without permanently installing it:

```bash
pi -e ./extensions/tdd-guardian.ts
```

For local package development:

```bash
pi install ./tdd-guardian-for-pi
```

Then open a target project and run:

```text
/tdd-guardian-init
```

Initialization writes project state under `.pi/tdd-guardian/`. Enforcement is opt-in: `enforceOnTaskCompleted` and `blockCommitWithoutFreshGate` both default to `false`.

## Publish as a git-backed pi package

1. Create an empty GitHub repository.
2. Add it as `origin`, commit, and push:

   ```bash
   git remote add origin git@github.com:YOUR_NAME/tdd-guardian-for-pi.git
   git add .
   git commit -m "feat: port TDD Guardian to pi"
   git push -u origin main
   ```

3. Keep the `pi-package` keyword in `package.json`; this is the gallery discoverability tag used by [pi.dev/packages](https://pi.dev/packages).
4. Test the public source with `pi -e git:github.com/YOUR_NAME/tdd-guardian-for-pi` before sharing it.
5. Add your final Git repository URL to `package.json` as the `repository` field once the destination is known.

## Lifecycle mapping

The upstream engine retains the config token `taskCompleted` for compatibility. In this port it means pi's post-agent gate (`agent_end`). A failing post-agent gate is displayed and queued into context for the next turn. Commit/push enforcement is synchronous and can block the Bash tool call.

## Development

```bash
npm test
```

The runtime gate engine has no third-party dependencies. Pi supplies the extension peer dependencies.

## Provenance and license

Imported from upstream version `0.9.0`, commit `4e6e3c20069125e6d81cc7ca7227876e3911f1b4`. See [UPSTREAM.md](UPSTREAM.md) and [LICENSE](LICENSE).
