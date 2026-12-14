-- What a contact message is about (CONTACT_TOPICS in @eco/validation).
ALTER TABLE "contact_messages" ADD COLUMN "topic" VARCHAR(30) NOT NULL DEFAULT 'general';
