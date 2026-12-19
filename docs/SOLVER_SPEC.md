# Solver

1. Select non-archived confirmed guests, plus pending guests when the wedding policy enables them.
2. Collapse active mandatory together rules into components. Build pairwise separation links, constrain candidate tables using accessibility, permitted zones, table restrictions and locked seats, and report direct contradictions.
3. Place locked components first, prioritize prior placements for reseating, then use table eligibility and component pressure. Rank placements by retained tables, walking distance, family proximity and explicit preferences. When placement is blocked, try removing and relocating up to eight unlocked components. Try six deterministic order/tie-break passes.
4. For at most 20 components, a bounded exact fallback explores up to 12,000 search nodes. Proven infeasibility and partial output from a bounded search are distinct statuses. Insufficient total capacity is reported directly.
5. Materialize seats with locks first and old seat numbers where possible. Evaluate seeded table moves and component exchanges with simulated annealing, retaining the best valid candidate. Default seed is 42 and budget is 120 iterations. The HTTP worker times out at 10 seconds.
6. Independently validate guest eligibility, seat range, occupancy, locks, missing records, accessibility, location, together/separation rules and completeness. The service repeats hard validation before activation.

Soft rules earn their configured weight in proportion to satisfaction where applicable. Nearby tables use Manhattan distance of one grid unit from the first listed guest. Family proximity earns up to six points according to the share seated at the largest common table. Relationship weight rewards a shared table for supported positive relationships or distinct tables for conflict. A relationship record alone remains a preference. Enable a mandatory rule for a strict restriction. Reseating prioritizes number of guests with a changed seat, then grid distance, then preference score during candidate comparison. The heuristic searches a bounded neighborhood and makes no guarantee of global optimality.

The synthetic data includes 400 guests, 40 ten-seat tables and 392 confirmed guests. Declined guests remain excluded. The all-eligible regression test explicitly confirms the full 400-seat scale.
