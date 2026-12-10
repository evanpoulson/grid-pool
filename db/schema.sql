-- GridPool PostgreSQL 16 schema
-- CPSC 471 Group 26 (T04): Kevin Hu, Evan Poulson

SET timezone = 'America/Edmonton';

-- TABLES
-- USER -> APP_USER and INTERVAL -> DISPATCH_INTERVAL to avoid Postgres reserved words.
-- No foreign key cascades on delete; history is kept via soft deactivation and retirement.

CREATE TABLE APP_USER (
    User_ID SERIAL,
    Email VARCHAR(100) NOT NULL UNIQUE,
    Password_hash VARCHAR(100) NOT NULL,
    First_name VARCHAR(50) NOT NULL,
    Last_name VARCHAR(50) NOT NULL,
    Account_status VARCHAR(12) NOT NULL DEFAULT 'active',
    PRIMARY KEY (User_ID),
    CHECK (Account_status IN ('active', 'deactivated'))
);

CREATE TABLE USER_PHONE (
    User_ID INT NOT NULL,
    Phone_number VARCHAR(20) NOT NULL,
    PRIMARY KEY (User_ID, Phone_number),
    FOREIGN KEY (User_ID) REFERENCES APP_USER(User_ID) ON DELETE RESTRICT
);

CREATE TABLE OPERATOR (
    User_ID INT NOT NULL,
    Access_level VARCHAR(10) NOT NULL DEFAULT 'view_only',
    Job_title VARCHAR(50),
    PRIMARY KEY (User_ID),
    FOREIGN KEY (User_ID) REFERENCES APP_USER(User_ID) ON DELETE RESTRICT,
    CHECK (Access_level IN ('view_only', 'full'))
);

CREATE TABLE OWNER (
    User_ID INT NOT NULL,
    Join_date DATE NOT NULL DEFAULT CURRENT_DATE,
    Payout_method VARCHAR(20) NOT NULL,
    PRIMARY KEY (User_ID),
    FOREIGN KEY (User_ID) REFERENCES APP_USER(User_ID) ON DELETE RESTRICT,
    CHECK (Payout_method IN ('direct_deposit', 'e_transfer', 'cheque'))
);

CREATE TABLE SITE (
    Site_ID SERIAL,
    Site_type VARCHAR(15) NOT NULL,
    Street VARCHAR(100) NOT NULL,
    City VARCHAR(50) NOT NULL,
    Postal_code CHAR(7) NOT NULL,
    Owner_ID INT NOT NULL,
    PRIMARY KEY (Site_ID),
    FOREIGN KEY (Owner_ID) REFERENCES OWNER(User_ID) ON DELETE RESTRICT,
    CHECK (Site_type IN ('residential', 'commercial'))
);

CREATE TABLE DEVICE (
    Serial_number VARCHAR(30) NOT NULL,
    Manufacturer VARCHAR(50) NOT NULL,
    Model VARCHAR(50) NOT NULL,
    Rated_power_kW NUMERIC(7,2) NOT NULL,
    Install_date DATE NOT NULL,
    Status VARCHAR(10) NOT NULL DEFAULT 'offline',
    Site_ID INT NOT NULL,
    PRIMARY KEY (Serial_number),
    FOREIGN KEY (Site_ID) REFERENCES SITE(Site_ID) ON DELETE RESTRICT,
    CHECK (Rated_power_kW > 0),
    CHECK (Status IN ('online', 'offline', 'retired')),
    CHECK (
        LENGTH(Serial_number) > 0
        AND Serial_number = UPPER(REGEXP_REPLACE(Serial_number, '\s+', '', 'g'))
    )
);

CREATE TABLE BATTERY (
    Serial_number VARCHAR(30) NOT NULL,
    Energy_capacity_kWh NUMERIC(7,2) NOT NULL,
    State_of_charge NUMERIC(5,2),
    PRIMARY KEY (Serial_number),
    FOREIGN KEY (Serial_number) REFERENCES DEVICE(Serial_number) ON DELETE RESTRICT,
    CHECK (Energy_capacity_kWh > 0),
    CHECK (State_of_charge BETWEEN 0 AND 100)
);

CREATE TABLE SOLAR_ARRAY (
    Serial_number VARCHAR(30) NOT NULL,
    Panel_count INT NOT NULL,
    Peak_output_kW NUMERIC(7,2) NOT NULL,
    PRIMARY KEY (Serial_number),
    FOREIGN KEY (Serial_number) REFERENCES DEVICE(Serial_number) ON DELETE RESTRICT,
    CHECK (Panel_count > 0),
    CHECK (Peak_output_kW > 0)
);

CREATE TABLE EV_CHARGER (
    Serial_number VARCHAR(30) NOT NULL,
    Max_charge_kW NUMERIC(7,2) NOT NULL,
    Is_bidirectional BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (Serial_number),
    FOREIGN KEY (Serial_number) REFERENCES DEVICE(Serial_number) ON DELETE RESTRICT,
    CHECK (Max_charge_kW > 0)
);

CREATE TABLE DEVICE_VERIFICATION (
    Verification_ID SERIAL,
    Serial_number VARCHAR(30) NOT NULL,
    Operator_ID INT NOT NULL,
    Verified_on TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    Result VARCHAR(10) NOT NULL,
    Notes VARCHAR(200),
    PRIMARY KEY (Verification_ID),
    FOREIGN KEY (Serial_number) REFERENCES DEVICE(Serial_number) ON DELETE RESTRICT,
    FOREIGN KEY (Operator_ID) REFERENCES OPERATOR(User_ID) ON DELETE RESTRICT,
    CHECK (Result IN ('approved', 'rejected'))
);

CREATE TABLE PORTFOLIO (
    Portfolio_ID SERIAL,
    Portfolio_name VARCHAR(60) NOT NULL UNIQUE,
    Created_date DATE NOT NULL DEFAULT CURRENT_DATE,
    Operator_ID INT NOT NULL,
    PRIMARY KEY (Portfolio_ID),
    FOREIGN KEY (Operator_ID) REFERENCES OPERATOR(User_ID) ON DELETE RESTRICT
);

-- Surrogate PK + TIMESTAMPTZ bounds allow full history, same-day portfolio moves,
-- and rejoining a prior portfolio without key collisions.
CREATE TABLE ENROLLMENT (
    Enrollment_ID SERIAL,
    Serial_number VARCHAR(30) NOT NULL,
    Portfolio_ID INT NOT NULL,
    Enrolled_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    Ended_at TIMESTAMPTZ,
    Revenue_share_pct NUMERIC(5,2) NOT NULL,
    PRIMARY KEY (Enrollment_ID),
    FOREIGN KEY (Serial_number) REFERENCES DEVICE(Serial_number) ON DELETE RESTRICT,
    FOREIGN KEY (Portfolio_ID) REFERENCES PORTFOLIO(Portfolio_ID) ON DELETE RESTRICT,
    CHECK (Revenue_share_pct BETWEEN 0 AND 100),
    CHECK (Ended_at IS NULL OR Ended_at >= Enrolled_at)
);

-- Prices are in $/MWh (AESO pool price). Pool_price stays NULL until cleared.
CREATE TABLE DISPATCH_INTERVAL (
    Interval_ID SERIAL,
    Start_time TIMESTAMPTZ NOT NULL UNIQUE,
    End_time TIMESTAMPTZ NOT NULL,
    Pool_price NUMERIC(7,2),
    Status VARCHAR(10) NOT NULL DEFAULT 'upcoming',
    PRIMARY KEY (Interval_ID),
    CHECK (End_time > Start_time),
    CHECK (Pool_price >= 0),
    CHECK (Status IN ('upcoming', 'active', 'cleared', 'settled')),
    CHECK (Status IN ('upcoming', 'active') OR Pool_price IS NOT NULL)
);

CREATE TABLE OFFERS (
    Portfolio_ID INT NOT NULL,
    Interval_ID INT NOT NULL,
    Offered_kW NUMERIC(9,2) NOT NULL,
    Offer_price NUMERIC(7,2) NOT NULL,
    PRIMARY KEY (Portfolio_ID, Interval_ID),
    FOREIGN KEY (Portfolio_ID) REFERENCES PORTFOLIO(Portfolio_ID) ON DELETE RESTRICT,
    FOREIGN KEY (Interval_ID) REFERENCES DISPATCH_INTERVAL(Interval_ID) ON DELETE RESTRICT,
    CHECK (Offered_kW > 0),
    CHECK (Offer_price >= 0)
);

CREATE TABLE DISPATCHED (
    Serial_number VARCHAR(30) NOT NULL,
    Interval_ID INT NOT NULL,
    Target_kW NUMERIC(7,2) NOT NULL,
    Command VARCHAR(10) NOT NULL,
    PRIMARY KEY (Serial_number, Interval_ID),
    FOREIGN KEY (Serial_number) REFERENCES DEVICE(Serial_number) ON DELETE RESTRICT,
    FOREIGN KEY (Interval_ID) REFERENCES DISPATCH_INTERVAL(Interval_ID) ON DELETE RESTRICT,
    CHECK (Target_kW >= 0),
    CHECK (Command IN ('charge', 'discharge', 'curtail'))
);

-- Power_kW and Energy_kWh are positive when exporting, negative when drawing.
CREATE TABLE READING (
    Serial_number VARCHAR(30) NOT NULL,
    Reading_time TIMESTAMPTZ NOT NULL,
    Power_kW NUMERIC(7,2) NOT NULL,
    Energy_kWh NUMERIC(9,3) NOT NULL,
    Interval_ID INT NOT NULL,
    PRIMARY KEY (Serial_number, Reading_time),
    FOREIGN KEY (Serial_number) REFERENCES DEVICE(Serial_number) ON DELETE RESTRICT,
    FOREIGN KEY (Interval_ID) REFERENCES DISPATCH_INTERVAL(Interval_ID) ON DELETE RESTRICT
);

CREATE TABLE SETTLEMENT (
    Settlement_ID SERIAL,
    Total_revenue NUMERIC(12,2) NOT NULL,
    Settled_on TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    Portfolio_ID INT NOT NULL,
    Interval_ID INT NOT NULL,
    PRIMARY KEY (Settlement_ID),
    UNIQUE (Portfolio_ID, Interval_ID),
    FOREIGN KEY (Portfolio_ID) REFERENCES PORTFOLIO(Portfolio_ID) ON DELETE RESTRICT,
    FOREIGN KEY (Interval_ID) REFERENCES DISPATCH_INTERVAL(Interval_ID) ON DELETE RESTRICT,
    CHECK (Total_revenue >= 0)
);

CREATE TABLE PAYMENT (
    Payment_ID SERIAL,
    Amount NUMERIC(12,2) NOT NULL,
    Paid_on DATE,
    Status VARCHAR(10) NOT NULL DEFAULT 'pending',
    Settlement_ID INT NOT NULL,
    Owner_ID INT NOT NULL,
    PRIMARY KEY (Payment_ID),
    UNIQUE (Settlement_ID, Owner_ID),
    FOREIGN KEY (Settlement_ID) REFERENCES SETTLEMENT(Settlement_ID) ON DELETE RESTRICT,
    FOREIGN KEY (Owner_ID) REFERENCES OWNER(User_ID) ON DELETE RESTRICT,
    CHECK (Amount >= 0),
    CHECK (Status IN ('pending', 'paid', 'failed')),
    CHECK (Status <> 'paid' OR Paid_on IS NOT NULL)
);

-- INDEXES

CREATE UNIQUE INDEX one_open_enrollment
    ON ENROLLMENT (Serial_number) WHERE Ended_at IS NULL;

CREATE INDEX idx_enrollment_active_portfolio
    ON ENROLLMENT (Portfolio_ID) WHERE Ended_at IS NULL;

CREATE INDEX idx_enrollment_device_window
    ON ENROLLMENT (Serial_number, Enrolled_at, Ended_at);

CREATE INDEX idx_verification_latest
    ON DEVICE_VERIFICATION (Serial_number, Verified_on DESC, Verification_ID DESC);

CREATE INDEX idx_site_owner ON SITE (Owner_ID);
CREATE INDEX idx_device_site ON DEVICE (Site_ID);
CREATE INDEX idx_portfolio_operator ON PORTFOLIO (Operator_ID);
CREATE INDEX idx_offers_interval ON OFFERS (Interval_ID);
CREATE INDEX idx_dispatched_interval ON DISPATCHED (Interval_ID);
CREATE INDEX idx_reading_interval ON READING (Interval_ID);
CREATE INDEX idx_settlement_interval ON SETTLEMENT (Interval_ID);
CREATE INDEX idx_payment_owner ON PAYMENT (Owner_ID);

-- VIEWS

-- Derived exportable capacity per portfolio.
-- Non-bidirectional EV chargers participate via curtailment (0 kW export).
CREATE VIEW PORTFOLIO_CAPACITY AS
SELECT p.Portfolio_ID,
       p.Portfolio_name,
       COUNT(d.Serial_number) AS Online_devices,
       COALESCE(
           SUM(CASE WHEN c.Is_bidirectional = FALSE THEN 0 ELSE d.Rated_power_kW END),
           0
       ) AS Total_capacity_kW
FROM PORTFOLIO p
LEFT JOIN ENROLLMENT e
    ON e.Portfolio_ID = p.Portfolio_ID
   AND e.Ended_at IS NULL
LEFT JOIN DEVICE d
    ON d.Serial_number = e.Serial_number
   AND d.Status = 'online'
LEFT JOIN EV_CHARGER c
    ON c.Serial_number = d.Serial_number
GROUP BY p.Portfolio_ID, p.Portfolio_name;

-- Net positive energy exported by dispatched devices, matched to the enrollment
-- active at the start of the interval.
CREATE VIEW DELIVERED_ENERGY AS
SELECT r.Interval_ID,
       e.Portfolio_ID,
       s.Owner_ID,
       r.Serial_number,
       SUM(r.Energy_kWh) AS Energy_kWh,
       e.Revenue_share_pct
FROM READING r
JOIN DISPATCHED x
    ON x.Serial_number = r.Serial_number
   AND x.Interval_ID = r.Interval_ID
JOIN DISPATCH_INTERVAL i
    ON i.Interval_ID = r.Interval_ID
JOIN ENROLLMENT e
    ON e.Serial_number = r.Serial_number
   AND e.Enrolled_at <= i.Start_time
   AND (e.Ended_at IS NULL OR e.Ended_at > i.Start_time)
JOIN DEVICE d
    ON d.Serial_number = r.Serial_number
JOIN SITE s
    ON s.Site_ID = d.Site_ID
GROUP BY r.Interval_ID, e.Portfolio_ID, s.Owner_ID, r.Serial_number, e.Revenue_share_pct
HAVING SUM(r.Energy_kWh) > 0;

CREATE VIEW OWNER_EARNINGS AS
SELECT o.User_ID AS Owner_ID,
       u.First_name,
       u.Last_name,
       COUNT(y.Payment_ID) AS Payments,
       COALESCE(SUM(CASE WHEN y.Status = 'paid' THEN y.Amount END), 0) AS Paid,
       COALESCE(SUM(CASE WHEN y.Status = 'pending' THEN y.Amount END), 0) AS Pending
FROM OWNER o
JOIN APP_USER u ON u.User_ID = o.User_ID
LEFT JOIN PAYMENT y ON y.Owner_ID = o.User_ID
GROUP BY o.User_ID, u.First_name, u.Last_name;

-- TRIGGERS

-- Disjoint user roles: operator or owner, never both
CREATE FUNCTION check_user_role() RETURNS trigger AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM OPERATOR WHERE User_ID = NEW.User_ID)
       OR EXISTS (SELECT 1 FROM OWNER WHERE User_ID = NEW.User_ID) THEN
        RAISE EXCEPTION 'user % already has a role', NEW.User_ID;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER one_role BEFORE INSERT ON OPERATOR
    FOR EACH ROW EXECUTE FUNCTION check_user_role();
CREATE TRIGGER one_role BEFORE INSERT ON OWNER
    FOR EACH ROW EXECUTE FUNCTION check_user_role();

-- Disjoint device subtypes: battery, solar array, or EV charger
CREATE FUNCTION check_device_type() RETURNS trigger AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM BATTERY WHERE Serial_number = NEW.Serial_number)
       OR EXISTS (SELECT 1 FROM SOLAR_ARRAY WHERE Serial_number = NEW.Serial_number)
       OR EXISTS (SELECT 1 FROM EV_CHARGER WHERE Serial_number = NEW.Serial_number) THEN
        RAISE EXCEPTION 'device % already has a type', NEW.Serial_number;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER one_type BEFORE INSERT ON BATTERY
    FOR EACH ROW EXECUTE FUNCTION check_device_type();
CREATE TRIGGER one_type BEFORE INSERT ON SOLAR_ARRAY
    FOR EACH ROW EXECUTE FUNCTION check_device_type();
CREATE TRIGGER one_type BEFORE INSERT ON EV_CHARGER
    FOR EACH ROW EXECUTE FUNCTION check_device_type();

-- Device must not be retired and its latest verification must be approved
CREATE FUNCTION check_device_enrollable() RETURNS trigger AS $$
DECLARE
    v_status VARCHAR(10);
    v_result VARCHAR(10);
BEGIN
    SELECT Status INTO v_status
    FROM DEVICE
    WHERE Serial_number = NEW.Serial_number;

    IF v_status = 'retired' THEN
        RAISE EXCEPTION 'device % is retired and cannot be enrolled', NEW.Serial_number;
    END IF;

    SELECT Result INTO v_result
    FROM DEVICE_VERIFICATION
    WHERE Serial_number = NEW.Serial_number
    ORDER BY Verified_on DESC, Verification_ID DESC
    LIMIT 1;

    IF v_result IS NULL OR v_result <> 'approved' THEN
        RAISE EXCEPTION 'device % has not been verified', NEW.Serial_number;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER verified_first BEFORE INSERT ON ENROLLMENT
    FOR EACH ROW EXECUTE FUNCTION check_device_enrollable();

-- Hour-ending reading check: reading must fall in (Start_time, End_time]
CREATE FUNCTION check_reading_interval() RETURNS trigger AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM DISPATCH_INTERVAL
        WHERE Interval_ID = NEW.Interval_ID
          AND NEW.Reading_time > Start_time
          AND NEW.Reading_time <= End_time
    ) THEN
        RAISE EXCEPTION 'reading at % is outside interval %',
            NEW.Reading_time, NEW.Interval_ID;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER inside_interval BEFORE INSERT OR UPDATE ON READING
    FOR EACH ROW EXECUTE FUNCTION check_reading_interval();

-- Block DELETE on 15 of 18 tables to preserve operational and payment history.
-- Only USER_PHONE, SITE, and PORTFOLIO allow DELETE (still guarded by ON DELETE RESTRICT).
CREATE FUNCTION keep_history() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'rows in % are kept as history, no deleting', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER no_delete BEFORE DELETE ON APP_USER
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON OPERATOR
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON OWNER
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON DEVICE
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON BATTERY
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON SOLAR_ARRAY
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON EV_CHARGER
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON DEVICE_VERIFICATION
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON ENROLLMENT
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON DISPATCH_INTERVAL
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON OFFERS
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON DISPATCHED
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON READING
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON SETTLEMENT
    FOR EACH ROW EXECUTE FUNCTION keep_history();
CREATE TRIGGER no_delete BEFORE DELETE ON PAYMENT
    FOR EACH ROW EXECUTE FUNCTION keep_history();

-- STORED PROCEDURES

CREATE PROCEDURE prepare_offer(p_portfolio INT, p_interval INT, p_price NUMERIC)
LANGUAGE plpgsql AS $$
DECLARE
    v_capacity NUMERIC;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM DISPATCH_INTERVAL
        WHERE Interval_ID = p_interval AND Status = 'upcoming'
    ) THEN
        RAISE EXCEPTION 'interval % is not open for offers', p_interval;
    END IF;

    SELECT Total_capacity_kW INTO v_capacity
    FROM PORTFOLIO_CAPACITY
    WHERE Portfolio_ID = p_portfolio;

    IF v_capacity IS NULL OR v_capacity <= 0 THEN
        RAISE EXCEPTION 'portfolio % has no exportable online capacity to offer', p_portfolio;
    END IF;

    INSERT INTO OFFERS (Portfolio_ID, Interval_ID, Offered_kW, Offer_price)
    VALUES (p_portfolio, p_interval, v_capacity, p_price);
END;
$$;

CREATE PROCEDURE dispatch_portfolio(p_portfolio INT, p_interval INT)
LANGUAGE plpgsql AS $$
DECLARE
    v_inserted INT;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM OFFERS
        WHERE Portfolio_ID = p_portfolio AND Interval_ID = p_interval
    ) THEN
        RAISE EXCEPTION 'portfolio % has no offer for interval %',
            p_portfolio, p_interval;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM DISPATCH_INTERVAL
        WHERE Interval_ID = p_interval
          AND Status IN ('upcoming', 'active')
    ) THEN
        RAISE EXCEPTION 'interval % is already over', p_interval;
    END IF;

    INSERT INTO DISPATCHED (Serial_number, Interval_ID, Target_kW, Command)
    SELECT d.Serial_number,
           p_interval,
           CASE WHEN c.Is_bidirectional = FALSE THEN 0 ELSE d.Rated_power_kW END,
           CASE WHEN c.Is_bidirectional = FALSE THEN 'curtail' ELSE 'discharge' END
    FROM ENROLLMENT e
    JOIN DEVICE d ON d.Serial_number = e.Serial_number
    LEFT JOIN EV_CHARGER c ON c.Serial_number = d.Serial_number
    WHERE e.Portfolio_ID = p_portfolio
      AND e.Ended_at IS NULL
      AND d.Status = 'online';

    GET DIAGNOSTICS v_inserted = ROW_COUNT;

    IF v_inserted = 0 THEN
        RAISE EXCEPTION 'portfolio % has no online devices to dispatch', p_portfolio;
    END IF;

    UPDATE DISPATCH_INTERVAL
    SET Status = 'active'
    WHERE Interval_ID = p_interval AND Status = 'upcoming';
END;
$$;

CREATE PROCEDURE settle_interval(p_interval INT)
LANGUAGE plpgsql AS $$
DECLARE
    v_price NUMERIC;
    v_portfolio INT;
    v_settlement INT;
BEGIN
    SELECT Pool_price INTO v_price
    FROM DISPATCH_INTERVAL
    WHERE Interval_ID = p_interval AND Status = 'cleared';

    IF v_price IS NULL THEN
        RAISE EXCEPTION 'interval % is not cleared or is already settled', p_interval;
    END IF;

    FOR v_portfolio IN
        SELECT Portfolio_ID FROM OFFERS
        WHERE Interval_ID = p_interval
        ORDER BY Portfolio_ID
    LOOP
        INSERT INTO SETTLEMENT (Total_revenue, Portfolio_ID, Interval_ID)
        SELECT COALESCE(ROUND(SUM(Energy_kWh) / 1000 * v_price, 2), 0),
               v_portfolio,
               p_interval
        FROM DELIVERED_ENERGY
        WHERE Interval_ID = p_interval AND Portfolio_ID = v_portfolio
        RETURNING Settlement_ID INTO v_settlement;

        INSERT INTO PAYMENT (Amount, Settlement_ID, Owner_ID)
        SELECT ROUND(SUM(Energy_kWh / 1000 * v_price * Revenue_share_pct / 100), 2),
               v_settlement,
               Owner_ID
        FROM DELIVERED_ENERGY
        WHERE Interval_ID = p_interval AND Portfolio_ID = v_portfolio
        GROUP BY Owner_ID;
    END LOOP;

    UPDATE DISPATCH_INTERVAL
    SET Status = 'settled'
    WHERE Interval_ID = p_interval;
END;
$$;
