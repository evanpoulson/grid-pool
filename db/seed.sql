-- GridPool sample data
-- All demo accounts use password: password123

SET timezone = 'America/Edmonton';
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Users 1-3 are operators, 4-7 are owners
INSERT INTO APP_USER (Email, First_name, Last_name, Password_hash) VALUES
('priya.sandhu@example.com', 'Priya', 'Sandhu', crypt('password123', gen_salt('bf', 12))),
('marcus.olsen@example.com', 'Marcus', 'Olsen', crypt('password123', gen_salt('bf', 12))),
('hannah.becker@example.com', 'Hannah', 'Becker', crypt('password123', gen_salt('bf', 12))),
('daniel.okafor@example.com', 'Daniel', 'Okafor', crypt('password123', gen_salt('bf', 12))),
('mei.tanaka@example.com', 'Mei', 'Tanaka', crypt('password123', gen_salt('bf', 12))),
('sofia.rossi@example.com', 'Sofia', 'Rossi', crypt('password123', gen_salt('bf', 12))),
('liam.carter@example.com', 'Liam', 'Carter', crypt('password123', gen_salt('bf', 12)));

INSERT INTO OPERATOR (User_ID, Access_level, Job_title) VALUES
(1, 'full', 'Operations Lead'),
(2, 'full', 'Dispatch Analyst'),
(3, 'view_only', 'Settlement Analyst');

INSERT INTO OWNER (User_ID, Join_date, Payout_method) VALUES
(4, '2026-09-02', 'direct_deposit'),
(5, '2026-09-18', 'e_transfer'),
(6, '2026-09-19', 'direct_deposit'),
(7, '2026-11-03', 'cheque');

INSERT INTO USER_PHONE (User_ID, Phone_number) VALUES
(1, '403-555-0142'),
(1, '587-555-0117'),
(2, '403-555-0168'),
(4, '403-555-0125'),
(5, '403-555-0191'),
(5, '587-555-0133'),
(6, '403-555-0176');

-- Sofia owns a house and a shop
INSERT INTO SITE (Site_type, Street, City, Postal_code, Owner_ID) VALUES
('residential', '214 Foxglove Rise NW', 'Calgary', 'T3K 4N2', 4),
('residential', '86 Larkspur Close NW', 'Calgary', 'T3G 5R7', 5),
('residential', '1507 Marigold St SW', 'Calgary', 'T2T 3B9', 6),
('commercial', '920 Quarry Lane SE', 'Calgary', 'T2G 4W1', 6),
('residential', '33 Copperleaf Mews SE', 'Calgary', 'T3M 2H6', 7);

INSERT INTO DEVICE
(Serial_number, Manufacturer, Model, Rated_power_kW, Install_date, Status, Site_ID)
VALUES
('TSL-PW3-004417', 'Tesla', 'Powerwall 3', 11.50, '2025-06-14', 'online', 1),
('CSI-HK6-118820', 'Canadian Solar', 'HiKu6 array', 6.40, '2024-08-02', 'online', 1),
('ENP-5P-220931', 'Enphase', 'IQ Battery 5P', 3.84, '2025-09-20', 'online', 2),
('WBX-Q2-071355', 'Wallbox', 'Quasar 2', 11.50, '2026-03-11', 'online', 2),
('LON-HM5-305512', 'LONGi', 'Hi-MO 5 array', 8.20, '2023-05-30', 'online', 3),
('TSL-PW3-009862', 'Tesla', 'Powerwall 3', 11.50, '2026-01-18', 'online', 4),
('CPT-HF-660174', 'ChargePoint', 'Home Flex', 11.50, '2025-11-05', 'online', 5),
('SLE-HB-482206', 'SolarEdge', 'Home Battery', 5.00, '2026-10-28', 'offline', 5),
('TSL-PW3-009826', 'Tesla', 'Powerwall 3', 11.50, '2026-01-18', 'offline', 3);

INSERT INTO BATTERY (Serial_number, Energy_capacity_kWh, State_of_charge) VALUES
('TSL-PW3-004417', 13.50, 82),
('ENP-5P-220931', 5.00, 64),
('TSL-PW3-009862', 13.50, 91),
('SLE-HB-482206', 9.70, 40),
('TSL-PW3-009826', 13.50, NULL);

INSERT INTO SOLAR_ARRAY (Serial_number, Panel_count, Peak_output_kW) VALUES
('CSI-HK6-118820', 16, 6.40),
('LON-HM5-305512', 20, 8.20);

INSERT INTO EV_CHARGER (Serial_number, Max_charge_kW, Is_bidirectional) VALUES
('WBX-Q2-071355', 11.50, TRUE),
('CPT-HF-660174', 11.50, FALSE);

-- WBX-Q2-071355 was rejected once and approved on the second check.
-- TSL-PW3-009826 is a rejected duplicate. SLE-HB-482206 is pending verification.
INSERT INTO DEVICE_VERIFICATION
(Serial_number, Operator_ID, Verified_on, Result, Notes)
VALUES
('TSL-PW3-004417', 1, '2026-09-04 10:15', 'approved', 'Serial matches nameplate photo'),
('CSI-HK6-118820', 1, '2026-09-04 10:22', 'approved', 'Serial matches invoice'),
('ENP-5P-220931', 1, '2026-09-21 14:05', 'approved', 'Serial matches nameplate photo'),
('WBX-Q2-071355', 1, '2026-09-21 14:12', 'rejected', 'Photo unreadable, asked to resend'),
('WBX-Q2-071355', 1, '2026-09-22 09:30', 'approved', 'New photo, serial matches'),
('LON-HM5-305512', 2, '2026-09-20 11:40', 'approved', 'Serial matches invoice'),
('TSL-PW3-009862', 2, '2026-09-20 11:48', 'approved', 'Serial matches nameplate photo'),
('TSL-PW3-009826', 2, '2026-09-20 11:55', 'rejected',
 'Duplicate. Nameplate reads TSL-PW3-009862, already registered at site 4'),
('CPT-HF-660174', 2, '2026-11-05 16:20', 'approved', 'Serial matches nameplate photo');

INSERT INTO PORTFOLIO (Portfolio_name, Created_date, Operator_ID) VALUES
('Calgary North', '2026-09-01', 1),
('Calgary South', '2026-09-15', 2),
('Airdrie Pilot', '2026-11-10', 1);

-- WBX-Q2-071355 moved from Calgary North to Calgary South on Oct 15; old row is kept.
INSERT INTO ENROLLMENT
(Serial_number, Portfolio_ID, Enrolled_at, Ended_at, Revenue_share_pct)
VALUES
('TSL-PW3-004417', 1, '2026-09-05 00:00', NULL, 80),
('CSI-HK6-118820', 1, '2026-09-05 00:00', NULL, 80),
('ENP-5P-220931', 1, '2026-09-22 00:00', NULL, 75),
('WBX-Q2-071355', 1, '2026-09-22 00:00', '2026-10-15 00:00', 75),
('WBX-Q2-071355', 2, '2026-10-15 00:00', NULL, 78),
('LON-HM5-305512', 2, '2026-09-20 00:00', NULL, 80),
('TSL-PW3-009862', 2, '2026-09-20 00:00', NULL, 85),
('CPT-HF-660174', 2, '2026-11-06 00:00', NULL, 70);

-- Intervals 1 and 2 are settled; 3 to 5 are upcoming and ready for live demo
INSERT INTO DISPATCH_INTERVAL (Start_time, End_time, Pool_price, Status) VALUES
('2026-11-12 12:00', '2026-11-12 13:00', 148.20, 'settled'),
('2026-11-12 18:00', '2026-11-12 19:00', 687.35, 'settled'),
('2026-12-15 18:00', '2026-12-15 19:00', NULL, 'upcoming'),
('2026-12-15 19:00', '2026-12-15 20:00', NULL, 'upcoming'),
('2026-12-16 12:00', '2026-12-16 13:00', NULL, 'upcoming');

-- Portfolio 1 exportable = 21.74 kW, Portfolio 2 exportable = 31.20 kW (excludes non-bidirectional charger)
INSERT INTO OFFERS (Portfolio_ID, Interval_ID, Offered_kW, Offer_price) VALUES
(1, 1, 21.74, 60.00),
(2, 1, 31.20, 65.00),
(1, 2, 21.74, 120.00),
(2, 2, 31.20, 125.00);

INSERT INTO DISPATCHED (Serial_number, Interval_ID, Target_kW, Command) VALUES
('TSL-PW3-004417', 1, 11.50, 'discharge'),
('CSI-HK6-118820', 1, 6.40, 'discharge'),
('ENP-5P-220931', 1, 3.84, 'discharge'),
('WBX-Q2-071355', 1, 11.50, 'discharge'),
('LON-HM5-305512', 1, 8.20, 'discharge'),
('TSL-PW3-009862', 1, 11.50, 'discharge'),
('CPT-HF-660174', 1, 0, 'curtail'),
('TSL-PW3-004417', 2, 11.50, 'discharge'),
('CSI-HK6-118820', 2, 6.40, 'discharge'),
('ENP-5P-220931', 2, 3.84, 'discharge'),
('WBX-Q2-071355', 2, 11.50, 'discharge'),
('LON-HM5-305512', 2, 8.20, 'discharge'),
('TSL-PW3-009862', 2, 11.50, 'discharge'),
('CPT-HF-660174', 2, 0, 'curtail');

INSERT INTO READING (Serial_number, Reading_time, Power_kW, Energy_kWh, Interval_ID) VALUES
('TSL-PW3-004417', '2026-11-12 13:00', 9.90, 9.850, 1),
('CSI-HK6-118820', '2026-11-12 13:00', 3.10, 2.940, 1),
('ENP-5P-220931', '2026-11-12 13:00', 3.70, 3.600, 1),
('WBX-Q2-071355', '2026-11-12 13:00', 7.40, 7.200, 1),
('LON-HM5-305512', '2026-11-12 13:00', 3.95, 3.810, 1),
('TSL-PW3-009862', '2026-11-12 13:00', 11.20, 10.900, 1),
('CPT-HF-660174', '2026-11-12 13:00', -0.30, -0.350, 1),
('TSL-PW3-004417', '2026-11-12 19:00', 10.80, 10.650, 2),
('CSI-HK6-118820', '2026-11-12 19:00', 0, 0, 2),
('ENP-5P-220931', '2026-11-12 19:00', 3.60, 3.550, 2),
('WBX-Q2-071355', '2026-11-12 19:00', 9.50, 9.300, 2),
('LON-HM5-305512', '2026-11-12 19:00', 0, 0, 2),
('TSL-PW3-009862', '2026-11-12 19:00', 11.30, 11.050, 2),
('CPT-HF-660174', '2026-11-12 19:00', -0.20, -0.200, 2);

INSERT INTO SETTLEMENT (Total_revenue, Settled_on, Portfolio_ID, Interval_ID) VALUES
(2.43, '2026-11-12 13:20', 1, 1),
(3.25, '2026-11-12 13:20', 2, 1),
(9.76, '2026-11-12 19:20', 1, 2),
(13.99, '2026-11-12 19:20', 2, 2);

INSERT INTO PAYMENT (Amount, Paid_on, Status, Settlement_ID, Owner_ID) VALUES
(1.52, '2026-11-13', 'paid', 1, 4),
(0.40, '2026-11-13', 'paid', 1, 5),
(0.83, '2026-11-13', 'paid', 2, 5),
(1.82, '2026-11-13', 'paid', 2, 6),
(5.86, NULL, 'pending', 3, 4),
(1.83, NULL, 'pending', 3, 5),
(4.99, NULL, 'pending', 4, 5),
(6.46, NULL, 'pending', 4, 6);
