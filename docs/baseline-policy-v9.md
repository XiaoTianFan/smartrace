# Optimized baseline policy

Each searched track, stock-car configuration and travel direction uses its current validated optimization result as the default comparison baseline. The candidate and baseline begin with equal values in separate objects, so editing either cannot change the installed result or the other line.

## Application behavior

- A fresh study initializes both directions from their matching searched results.
- Restoring an older local session, shared study or imported/named preset replaces both available searched baselines with the current catalog results. It retains the candidate settings, active direction and vehicle configuration.
- This normalization runs on each restore, without relying on a one-time browser migration flag. A future catalog improvement can therefore refresh the default baseline for existing users as well as new users.
- Changing the car or physical car configuration replaces both baseline directions with the references for that configuration. An untouched candidate adopts the matching optimized seed; deliberate candidate edits remain intact.
- **Set as baseline** still creates an explicit comparison override for the current study. **Reset baseline** always restores the selected direction's searched result when one is available. It leaves the working candidate and the other direction unchanged.
- Reloading or importing a study reapplies the canonical searched baseline. Saved candidate experiments remain reusable.

The baseline delta in the main interface is now measured against the searched result. A new untouched stock study therefore starts at zero delta. The Model / Sources search report continues to compare the original static parameters, global search and final joint search, so the optimization's original improvement remains visible.

## Physical identity and custom configurations

A result is eligible only when its model version, track fingerprint, vehicle fingerprint, direction and both validation flags match. Track identity includes its geometry and elevation; vehicle identity includes its physical parameters. Renaming an otherwise stock vehicle configuration does not invalidate a result.

Custom vehicle physics or imported elevation may have no matching precomputed search. Such a configuration must not inherit the stock result's claim of optimality. Normalizing an existing custom study retains its existing comparison. Creating or explicitly resetting an unsearched study, or switching into an unsearched configuration, uses the generic line reference. The interface must describe that reset as a reference reset, without calling it optimized.

## Pure integration helpers

- `freshOptimizedStudy(track, profile, configuration?)` creates independent optimized baseline/candidate pairs.
- `normalizeStudyBaselines(session, track, profile)` updates searched baselines in both directions while preserving candidates. It is immutable and idempotent.
- `resetStudyBaseline(session, track, profile)` restores only the active direction's reference.
- `switchStudyVehicle(session, track, previousProfile, nextProfile, configuration?)` applies the new physical configuration's baseline policy while protecting edited candidates.

The optional catalog argument on these helpers supports deterministic fixtures and future catalog providers. No study schema change or optimization rerun is required by this policy.

## Verification

`tests/optimizedDefaults.test.ts` covers all 102 installed track/car/direction mappings, independent object copies, legacy local/shared/imported restoration, future catalog updates, reverse-direction reset, switching cars, physically identical renamed configurations, custom physics and elevation invalidation, and preservation of working candidate edits. It also retains the existing candidate-migration, corner-reset and portable-study checks.
