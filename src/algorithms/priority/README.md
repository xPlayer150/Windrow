# Priority (Weighted Sum Model)

`weights.ts` holds the WSM weights, their normalization and display rounding.

Next stage: `score.ts` computes per-segment criterion scores x_ij in [0, 1],
P_i = Σ w_j x_ij, weather urgency U_i, and OP_i = P_i (1 + λ U_i).
Each result keeps its criterion breakdown so the map can explain it.
