-- Attendance without GPS: when a phone cannot give a location, staff can still
-- check in or out with their selfie; the reason is saved and shown to Admins.
-- Additive and idempotent: safe to run more than once; changes no existing rows.
ALTER TABLE staff_attendance ALTER COLUMN check_in_lat DROP NOT NULL;
ALTER TABLE staff_attendance ALTER COLUMN check_in_lng DROP NOT NULL;
ALTER TABLE staff_attendance ADD COLUMN IF NOT EXISTS check_in_no_gps TEXT;
ALTER TABLE staff_attendance ADD COLUMN IF NOT EXISTS check_out_no_gps TEXT;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'staff_attendance_check_in_gps_or_reason') THEN
    ALTER TABLE staff_attendance ADD CONSTRAINT staff_attendance_check_in_gps_or_reason
      CHECK ((check_in_lat IS NOT NULL AND check_in_lng IS NOT NULL) OR check_in_no_gps IS NOT NULL);
  END IF;
END $$;
