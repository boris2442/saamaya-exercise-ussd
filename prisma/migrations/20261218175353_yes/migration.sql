-- DropForeignKey
ALTER TABLE "payment_attempts" DROP CONSTRAINT "fk_attempt_payment";

-- DropForeignKey
ALTER TABLE "payment_notifications" DROP CONSTRAINT "fk_notification_payment";

-- DropForeignKey
ALTER TABLE "payments" DROP CONSTRAINT "fk_payment_merchant";

-- DropForeignKey
ALTER TABLE "payments" DROP CONSTRAINT "fk_payment_session";

-- DropForeignKey
ALTER TABLE "pin_credentials" DROP CONSTRAINT "fk_pin_client";

-- DropForeignKey
ALTER TABLE "product_change_logs" DROP CONSTRAINT "fk_change_operator";

-- DropForeignKey
ALTER TABLE "product_change_logs" DROP CONSTRAINT "fk_change_product";

-- DropForeignKey
ALTER TABLE "product_health" DROP CONSTRAINT "fk_health_product";

-- DropForeignKey
ALTER TABLE "ussd_sessions" DROP CONSTRAINT "fk_session_client";

-- AddForeignKey
ALTER TABLE "pin_credentials" ADD CONSTRAINT "pin_credentials_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ussd_sessions" ADD CONSTRAINT "ussd_sessions_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "ussd_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_notifications" ADD CONSTRAINT "payment_notifications_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_change_logs" ADD CONSTRAINT "product_change_logs_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_change_logs" ADD CONSTRAINT "product_change_logs_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "operators"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_health" ADD CONSTRAINT "product_health_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "idx_attempts_payment" RENAME TO "payment_attempts_payment_id_idx";

-- RenameIndex
ALTER INDEX "uq_payment_attempt_number" RENAME TO "payment_attempts_payment_id_attempt_number_key";

-- RenameIndex
ALTER INDEX "idx_notifications_payment" RENAME TO "payment_notifications_payment_id_idx";

-- RenameIndex
ALTER INDEX "uq_notification_event" RENAME TO "payment_notifications_source_external_event_id_key";

-- RenameIndex
ALTER INDEX "idx_payments_status_created" RENAME TO "payments_status_created_at_idx";

-- RenameIndex
ALTER INDEX "idx_product_logs_product_date" RENAME TO "product_change_logs_product_id_changed_at_idx";

-- RenameIndex
ALTER INDEX "idx_sessions_client_status" RENAME TO "ussd_sessions_client_id_status_idx";

-- RenameIndex
ALTER INDEX "idx_sessions_expires_at" RENAME TO "ussd_sessions_expires_at_idx";
