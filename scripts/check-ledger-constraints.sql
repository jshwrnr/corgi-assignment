-- Proves the DB refuses to reverse one charge twice. Runs in a transaction and always rolls back.
BEGIN;
INSERT INTO customers (id, business_name, contact_name, email) VALUES ('00000000-0000-0000-0000-0000000000c1', 'Check Co', 'X', 'x@check.test');
INSERT INTO policies (id, customer_id, policy_number, start_on, end_on) VALUES ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', 'CHK-1', '2026-10-01', '2027-10-01');
INSERT INTO ledger_entries (id, policy_id, type, amount_cents, effective_on, explanation) VALUES ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a1', 'endorsement_charge', 109808, '2026-11-01', '{}');
INSERT INTO ledger_entries (policy_id, type, amount_cents, reverses_entry_id, effective_on, explanation) VALUES ('00000000-0000-0000-0000-0000000000a1', 'correction_reversal', -109808, '00000000-0000-0000-0000-0000000000e1', '2026-11-22', '{}');
INSERT INTO ledger_entries (policy_id, type, amount_cents, reverses_entry_id, effective_on, explanation) VALUES ('00000000-0000-0000-0000-0000000000a1', 'correction_reversal', -109808, '00000000-0000-0000-0000-0000000000e1', '2026-11-22', '{}');
SELECT 'DUPLICATE REVERSAL ACCEPTED' AS result;
ROLLBACK;
