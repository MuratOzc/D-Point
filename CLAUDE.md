# Working on D Point

- One job, one branch, one pull request. Never push to master. Merge with rebase, once the checks are green.
- Push a branch and open its pull request only after the owner says to merge. Until then the work stays on this computer.
- One job, one result. Report the change when it works; whatever is left over becomes a job of its own. If a job takes twice its planned time, stop and report.
- Every agent works in its own copy of the repository.
- Anything players can see, hear or feel is merged only after the owner's yes, with pictures before and after on Low and High.
- If a decision about the game is missing, ask the owner.
- Commits follow Conventional Commits: `fix(battle): stop tanks sliding on ice`. A hook checks them.
- While working, run only the tests of what you change: `node tools/test.ts quick <path>`. Run `npm run check` once before the push. GitHub runs the rest.
- See and measure the game with `node tools/debug.mjs --help`. No windows, no sound.
- No code file over 400 lines. No comments that repeat the code. No plans or old ideas in files, commits or pull requests.
