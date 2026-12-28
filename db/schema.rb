# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_23_000001) do
  create_table "active_storage_attachments", charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.string "name", null: false
    t.string "record_type", null: false
    t.bigint "record_id", null: false
    t.bigint "blob_id", null: false
    t.datetime "created_at", null: false
    t.index ["blob_id"], name: "index_active_storage_attachments_on_blob_id"
    t.index ["record_type", "record_id", "name", "blob_id"], name: "index_active_storage_attachments_uniqueness", unique: true
  end

  create_table "active_storage_blobs", charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.string "key", null: false
    t.string "filename", null: false
    t.string "content_type"
    t.text "metadata"
    t.string "service_name", null: false
    t.bigint "byte_size", null: false
    t.string "checksum"
    t.datetime "created_at", null: false
    t.index ["key"], name: "index_active_storage_blobs_on_key", unique: true
  end

  create_table "active_storage_variant_records", charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.bigint "blob_id", null: false
    t.string "variation_digest", null: false
    t.index ["blob_id", "variation_digest"], name: "index_active_storage_variant_records_uniqueness", unique: true
  end

  create_table "catalog_entries", charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.string "name", null: false
    t.index ["name"], name: "index_catalog_entries_on_name", unique: true
  end

  create_table "drop_accesses", charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.bigint "supplier_id", null: false
    t.bigint "drop_id", null: false
    t.index ["drop_id"], name: "index_drop_accesses_on_drop_id"
    t.index ["supplier_id", "drop_id"], name: "index_drop_accesses_on_supplier_id_and_drop_id", unique: true
    t.index ["supplier_id"], name: "index_drop_accesses_on_supplier_id"
  end

  create_table "drops", charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.string "public_id", null: false
    t.integer "version", default: 1, null: false
    t.integer "position", default: 0, null: false
    t.json "payload", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["public_id"], name: "index_drops_on_public_id", unique: true
  end

  create_table "products", charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.string "public_id", null: false
    t.bigint "supplier_id", null: false
    t.bigint "purchase_order_id", null: false
    t.string "creator", null: false
    t.json "source_fields"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["public_id"], name: "index_products_on_public_id", unique: true
    t.index ["purchase_order_id"], name: "index_products_on_purchase_order_id"
    t.index ["supplier_id"], name: "index_products_on_supplier_id"
  end

  create_table "purchase_orders", charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.bigint "supplier_id", null: false
    t.string "number", limit: 100
    t.json "comparison"
    t.string "description"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["supplier_id", "number"], name: "index_purchase_orders_on_supplier_id_and_number", unique: true
    t.index ["supplier_id"], name: "index_purchase_orders_on_supplier_id"
  end

  create_table "revisions", charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.string "owner_type", null: false
    t.bigint "owner_id", null: false
    t.string "field", limit: 64, null: false
    t.integer "version", null: false
    t.text "value", null: false
    t.string "author", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["owner_type", "owner_id", "field", "version"], name: "unique_field_version", unique: true
    t.index ["owner_type", "owner_id"], name: "index_revisions_on_owner"
    t.check_constraint "`version` > 0", name: "positive_version"
  end

  create_table "suppliers", charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.string "public_id", null: false
    t.string "name", null: false
    t.integer "lock_version", default: 0, null: false
    t.boolean "contract_workflow", default: false, null: false
    t.integer "pilot_days", default: 15, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["name"], name: "index_suppliers_on_name", unique: true
    t.index ["public_id"], name: "index_suppliers_on_public_id", unique: true
  end

  create_table "users", charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.string "email", null: false
    t.string "encrypted_password", null: false
    t.bigint "supplier_id"
    t.boolean "admin", default: false, null: false
    t.boolean "enabled", default: true, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.boolean "manager", default: false, null: false
    t.string "display_name"
    t.integer "lock_version", default: 0, null: false
    t.index ["email"], name: "index_users_on_email", unique: true
    t.index ["supplier_id"], name: "index_users_on_supplier_id"
    t.check_constraint "((`admin` = true) and (`supplier_id` is null)) or ((`admin` = false) and (`supplier_id` is not null))", name: "user_has_one_role"
  end

  add_foreign_key "active_storage_attachments", "active_storage_blobs", column: "blob_id"
  add_foreign_key "active_storage_variant_records", "active_storage_blobs", column: "blob_id"
  add_foreign_key "drop_accesses", "drops"
  add_foreign_key "drop_accesses", "suppliers"
  add_foreign_key "products", "purchase_orders"
  add_foreign_key "products", "suppliers"
  add_foreign_key "purchase_orders", "suppliers"
  add_foreign_key "users", "suppliers"
end
