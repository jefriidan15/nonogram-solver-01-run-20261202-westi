# nonogram-solver-01

A fast, deterministic nonogram solver for make.fun's "Build the best nonogram solver" bounty.

- Exact DP line solver (forward/backward placement tables) to a fixed point.
- Full single-cell probing, then depth-first search over the most constrained line.
- Budgets counted in line solves (work), never the wall clock, so two runs write identical bytes.
- Node 22, no dependencies, no network. Reads `$MAKEFUN_INPUT_DIR`, writes `$MAKEFUN_OUTPUT_DIR`.

Run locally: `MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts`
