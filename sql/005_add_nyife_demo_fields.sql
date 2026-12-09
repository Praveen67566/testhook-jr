BEGIN;

SET ROLE jr_leads_owner;

/*
 * Additive fields for the four-step WhatsApp API demo form.
 * Dates and time remain the requested local schedule, not a UTC booking.
 * Existing leads retain NULL for these optional fields.
 */
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS website VARCHAR(2048) NULL,
  ADD COLUMN IF NOT EXISTS whatsapp_need VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS monthly_customers VARCHAR(120) NULL,
  ADD COLUMN IF NOT EXISTS biggest_challenge TEXT NULL,
  ADD COLUMN IF NOT EXISTS demo_date_end VARCHAR(10) NULL,
  ADD COLUMN IF NOT EXISTS demo_timezone VARCHAR(50) NULL,
  ADD COLUMN IF NOT EXISTS cta VARCHAR(500) NULL;

RESET ROLE;

COMMIT;
