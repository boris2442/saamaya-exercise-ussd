
-- SAAMAYA - Initial PostgreSQL migration
-- PostgreSQL

-- 1. CLIENTS
CREATE TABLE clients (
    id UUID PRIMARY KEY,
    msisdn VARCHAR(16) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(6) NOT NULL
);

-- 2. PIN CREDENTIALS
CREATE TABLE pin_credentials (
    id UUID PRIMARY KEY,
    client_id UUID NOT NULL UNIQUE,
    pin_hash VARCHAR(255) NOT NULL,
    failed_attempts SMALLINT NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ(6),
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT fk_pin_client
        FOREIGN KEY (client_id) REFERENCES clients(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_pin_failed_attempts
        CHECK (failed_attempts BETWEEN 0 AND 3)
);

-- 3. USSD SESSIONS
CREATE TABLE ussd_sessions (
    id UUID PRIMARY KEY,
    session_id VARCHAR(50) NOT NULL UNIQUE,
    client_id UUID NOT NULL,
    language VARCHAR(5) NOT NULL,
    current_step VARCHAR(40) NOT NULL,
    context JSONB NOT NULL DEFAULT '{}',
    status VARCHAR(20) NOT NULL,
    last_activity_at TIMESTAMPTZ(6) NOT NULL,
    expires_at TIMESTAMPTZ(6) NOT NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_session_client
        FOREIGN KEY (client_id) REFERENCES clients(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_session_language
        CHECK (language IN ('FR', 'EN')),

    CONSTRAINT chk_session_status
        CHECK (status IN ('ACTIVE', 'COMPLETED', 'EXPIRED', 'CANCELLED'))
);

CREATE INDEX idx_sessions_client_status
    ON ussd_sessions(client_id, status);

CREATE INDEX idx_sessions_expires_at
    ON ussd_sessions(expires_at);

-- 4. MERCHANTS
CREATE TABLE merchants (
    id UUID PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(6) NOT NULL
);

-- 5. PAYMENTS
CREATE TABLE payments (
    id UUID PRIMARY KEY,
    reference VARCHAR(50) NOT NULL UNIQUE,
    session_id UUID NOT NULL UNIQUE,
    merchant_id UUID NOT NULL,
    amount INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL,
    idempotency_key UUID NOT NULL UNIQUE,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT fk_payment_session
        FOREIGN KEY (session_id) REFERENCES ussd_sessions(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_payment_merchant
        FOREIGN KEY (merchant_id) REFERENCES merchants(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_payment_amount
        CHECK (amount BETWEEN 500 AND 100000),

    CONSTRAINT chk_payment_status
        CHECK (status IN ('PENDING', 'SUCCESS', 'FAILED'))
);

CREATE INDEX idx_payments_status_created
    ON payments(status, created_at);

-- 6. PAYMENT ATTEMPTS
CREATE TABLE payment_attempts (
    id UUID PRIMARY KEY,
    payment_id UUID NOT NULL,
    attempt_number SMALLINT NOT NULL,
    attempted_at TIMESTAMPTZ(6) NOT NULL,
    result VARCHAR(25) NOT NULL,
    error_message TEXT,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_attempt_payment
        FOREIGN KEY (payment_id) REFERENCES payments(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_payment_attempt_number
        UNIQUE (payment_id, attempt_number),

    CONSTRAINT chk_attempt_number
        CHECK (attempt_number >= 1),

    CONSTRAINT chk_attempt_result
        CHECK (result IN (
            'IN_PROGRESS',
            'SUCCESS',
            'FAILED',
            'TIMEOUT',
            'LATE_SUCCESS',
            'LATE_FAILED'
        ))
);

CREATE INDEX idx_attempts_payment
    ON payment_attempts(payment_id);

-- 7. PAYMENT NOTIFICATIONS
CREATE TABLE payment_notifications (
    id UUID PRIMARY KEY,
    payment_id UUID NOT NULL,
    external_event_id VARCHAR(100) NOT NULL,
    source VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL,
    message TEXT,
    received_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_notification_payment
        FOREIGN KEY (payment_id) REFERENCES payments(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_notification_event
        UNIQUE (source, external_event_id),

    CONSTRAINT chk_notification_status
        CHECK (status IN ('SUCCESS', 'FAILED'))
);

CREATE INDEX idx_notifications_payment
    ON payment_notifications(payment_id);

-- 8. PRODUCTS
CREATE TABLE products (
    id UUID PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name_fr VARCHAR(80) NOT NULL,
    name_en VARCHAR(80) NOT NULL,
    service_address VARCHAR(255) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    display_order SMALLINT NOT NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT chk_product_display_order
        CHECK (display_order > 0)
);

-- 9. OPERATORS
CREATE TABLE operators (
    id UUID PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    display_name VARCHAR(100) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 10. PRODUCT CHANGE LOGS
CREATE TABLE product_change_logs (
    id UUID PRIMARY KEY,
    product_id UUID NOT NULL,
    operator_id UUID NOT NULL,
    field_name VARCHAR(50) NOT NULL,
    old_value JSONB NOT NULL,
    new_value JSONB NOT NULL,
    changed_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_change_product
        FOREIGN KEY (product_id) REFERENCES products(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_change_operator
        FOREIGN KEY (operator_id) REFERENCES operators(id)
        ON DELETE RESTRICT
);

CREATE INDEX idx_product_logs_product_date
    ON product_change_logs(product_id, changed_at);

-- 11. PRODUCT HEALTH
CREATE TABLE product_health (
    product_id UUID PRIMARY KEY,
    consecutive_failures INTEGER NOT NULL DEFAULT 0,
    last_success_at TIMESTAMPTZ(6),
    last_error_at TIMESTAMPTZ(6),
    last_error_message TEXT,
    updated_at TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT fk_health_product
        FOREIGN KEY (product_id) REFERENCES products(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_consecutive_failures
        CHECK (consecutive_failures >= 0)
);




CREATE OR REPLACE FUNCTION prevent_final_payment_update()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status IN ('SUCCESS', 'FAILED') THEN
        RAISE EXCEPTION
            'Un paiement final ne peut plus être modifié.';
    END IF;

    IF NEW.status <> OLD.status
       AND NOT (
           OLD.status = 'PENDING'
           AND NEW.status IN ('SUCCESS', 'FAILED')
       ) THEN
        RAISE EXCEPTION
            'Transition de statut de paiement non autorisée.';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_prevent_final_payment_update
BEFORE UPDATE ON payments
FOR EACH ROW
EXECUTE FUNCTION prevent_final_payment_update();
