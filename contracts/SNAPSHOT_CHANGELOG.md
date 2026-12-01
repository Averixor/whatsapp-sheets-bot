# Snapshot changelog

## 2026-11-14 — drop reconciliation facade

- stage7-usecases-facade.json: remove `runReconciliation` (Reconciliation_ module gone; API stubbed `feature_removed`)

## 2026-11-14 — minimal product surface

- stage7-usecases-facade.json: keep vacations/birthdays, month ops, maintenance only; drop send panel, daily summaries, person cards

## 2026-11-14 — open-access cleanup

- access-debug-baseline.json: retired ACCESS debug snapshot; open-access marker only (`descriptorSchema` stays in `contracts/access.contract.json`)

## 2026-05-22 — baseline

- stage7-usecases-facade.json: initial PR6 contract (17 methods); G1 governance metadata (`schemaRef`, `reviewedAt`, `changeReason`)
- access-debug-baseline.json: schema-only placeholder; `descriptorSchema` moved to `contracts/access.contract.json`
