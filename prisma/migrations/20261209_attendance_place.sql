-- Attendance: the place name (street, area, district) where a staff member
-- checked in and out, looked up from the GPS point on OpenStreetMap.
-- Additive and idempotent: safe to run more than once; changes no existing rows.
ALTER TABLE staff_attendance ADD COLUMN IF NOT EXISTS check_in_place TEXT;
ALTER TABLE staff_attendance ADD COLUMN IF NOT EXISTS check_out_place TEXT;
